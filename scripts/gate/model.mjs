/**
 * The lodge's gate as solid geometry, modelled from reference/property-original.jpeg.
 * Centimetres: x along the wall (0 = middle of the opening), y up, z towards the viewer.
 * Every mesh carries `aux`: x = how open the surface is (1) or how deep in a crevice (0), y = a tint, 0 to 1.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const KIND = { post: 0, wall: 1, iron: 2, gold: 3, paver: 4, slab: 5, mesh: 6, socket: 7, bulb: 8, glass: 9, floor: 10, kerb: 11 };

export const POST = { w: 60, h: 226, x: 86 }; // centres at -86 and +86; the opening between them is 112
export const CAP = 25;
export const WALL = { z: -30, d: 26, h: 168, left: [-212, -112], right: [112, 222] };
export const SLAB = { x0: -226, x1: 236, z0: -176, z1: 58, t: 9 };
export const LEAF = { w: 108, h: 196, y: 4, z: -36, hinge: 54 };
export const LAMP_Y = POST.h + CAP;
export const BULB_Y = LAMP_Y + 15;

/* ---------- Small tools ---------- */

const fract = (v) => v - Math.floor(v);
const hash3 = (x, y, z) => fract(Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453);
const mixn = (a, b, t) => a + (b - a) * t;
function noise3(x, y, z) {
  const [ix, iy, iz] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const s = (t) => t * t * (3 - 2 * t);
  const [fx, fy, fz] = [s(x - ix), s(y - iy), s(z - iz)];
  const at = (a, b, c) => hash3(ix + a, iy + b, iz + c);
  return (
    mixn(
      mixn(mixn(at(0, 0, 0), at(1, 0, 0), fx), mixn(at(0, 1, 0), at(1, 1, 0), fx), fy),
      mixn(mixn(at(0, 0, 1), at(1, 0, 1), fx), mixn(at(0, 1, 1), at(1, 1, 1), fx), fy),
      fz,
    ) * 2 - 1
  );
}
let seed = 7;
const rand = () => fract(Math.sin((seed += 1) * 91.345) * 47453.5453);

function aux(geo, open = 1, tint = 0.5) {
  const n = geo.attributes.position.count;
  const a = new Float32Array(n * 2);
  for (let i = 0; i < n; i += 1) {
    a[i * 2] = typeof open === 'function' ? open(i) : open;
    a[i * 2 + 1] = tint;
  }
  geo.setAttribute('aux', new THREE.BufferAttribute(a, 2));
  return geo;
}

function clean(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'aux'].includes(name)) g.deleteAttribute(name);
  if (!g.attributes.aux) aux(g);
  return g;
}
const merge = (list) => mergeGeometries(list.map(clean), false);

const box = (x0, x1, y0, y1, z0, z1, r = 0.3, tint = 0.5) =>
  aux(new RoundedBoxGeometry(x1 - x0, y1 - y0, z1 - z0, 2, Math.min(r, (x1 - x0) / 2.01, (y1 - y0) / 2.01, (z1 - z0) / 2.01)), 1, tint).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);

/**
 * Walks a profile round a rectangle: each step is { y, o } with o the distance outside the rectangle.
 * `crease` starts a fresh edge there. Hand-plastered, so nothing is perfectly flat or square.
 */
function loft(cx, cz, w, d, profile, { r = 1.1, step = 2.6, wobble = 0.22 } = {}) {
  const ringOf = (o) => {
    const hw = Math.max(0.01, w / 2 + o);
    const hd = Math.max(0.01, d / 2 + o);
    return { hw, hd, rr: Math.min(r, hw, hd), nx: Math.max(4, Math.round(w / step)), nz: Math.max(4, Math.round(d / step)) };
  };
  const ring = (o) => {
    const { hw, hd, rr, nx, nz } = ringOf(o);
    const pts = [];
    const arc = (x, z, from) => {
      for (let i = 1; i < 5; i += 1) {
        const a = from - (Math.PI / 2) * (i / 5);
        pts.push([x + Math.cos(a) * rr, z + Math.sin(a) * rr]);
      }
    };
    const side = (x0, z0, x1, z1, n) => {
      for (let i = 0; i <= n; i += 1) {
        // The first and last steps are tiny, so the arris stays crisp instead of rounding off across a whole step.
        const t = i === 0 ? 0 : i === n ? 1 : i === 1 ? 0.12 / n : i === n - 1 ? 1 - 0.12 / n : i / n;
        pts.push([mixn(x0, x1, t), mixn(z0, z1, t)]);
      }
    };
    side(-hw + rr, hd, hw - rr, hd, nx);
    arc(hw - rr, hd - rr, Math.PI / 2);
    side(hw, hd - rr, hw, -hd + rr, nz);
    arc(hw - rr, -hd + rr, 0);
    side(hw - rr, -hd, -hw + rr, -hd, nx);
    arc(-hw + rr, -hd + rr, -Math.PI / 2);
    side(-hw, -hd + rr, -hw, hd - rr, nz);
    arc(-hw + rr, hd - rr, Math.PI);
    return pts;
  };
  const pos = [];
  const open = [];
  const index = [];
  let count = 0;
  let before = -1;
  profile.forEach((p, k) => {
    const pts = ring(p.o);
    const put = () => {
      const start = count;
      for (const [x, z] of pts) {
        const [px, pz] = [x + cx, z + cz];
        const a = wobble * (noise3(px * 0.06, p.y * 0.05, pz * 0.06) * 1.1 + noise3(px * 0.21, p.y * 0.19, pz * 0.21) * 0.5);
        const l = Math.hypot(x, z) || 1;
        pos.push(px + (x / l) * a, p.y + (p.lid ? a * 0.8 : 0), pz + (z / l) * a);
        open.push(p.open ?? 1);
        count += 1;
      }
      return start;
    };
    const start = put();
    if (before >= 0) {
      const n = pts.length;
      for (let i = 0; i < n; i += 1) {
        const j = (i + 1) % n;
        index.push(before + i, before + j, start + i, before + j, start + j, start + i);
      }
    }
    before = p.crease && k < profile.length - 1 ? put() : start;
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  aux(g, (i) => open[i]);
  return g;
}

/** Straight run between two profile points, in steps short enough for the plaster to wander. */
const run = (y0, y1, o, step = 4) => {
  const n = Math.max(1, Math.round((y1 - y0) / step));
  return Array.from({ length: n + 1 }, (_, i) => ({ y: mixn(y0, y1, i / n), o }));
};
/** A rounded moulding: a half round standing `bulge` proud, with a dark groove under it. */
const round = (y, h, o, bulge) =>
  Array.from({ length: 13 }, (_, i) => {
    const t = i / 12;
    const s = Math.sin(Math.PI * t);
    return { y: y + h * t, o: o + bulge * Math.pow(s, 0.72), open: 0.35 + 0.65 * Math.min(1, s * 1.9) };
  });
const lid = (y, o, inset, steps = 8) => Array.from({ length: steps + 1 }, (_, i) => ({ y: y - (i ? 0 : 0.5), o: o - ((inset + o) * i) / steps, lid: true }));
const last = (list) => {
  list[list.length - 1] = { ...list[list.length - 1], crease: true };
  return list;
};

/* ---------- Posts and walls ---------- */

function post(cx) {
  const h = POST.h;
  return loft(cx, -POST.w / 2, POST.w, POST.w, [
    ...last(run(0, 12, 2.6)),
    { y: 13.2, o: 1.4 },
    { y: 13.6, o: 0, crease: true, open: 0.5 },
    ...run(13.6, h - 3, 0),
    ...last([{ y: h - 1, o: 0.2, open: 0.7 }, { y: h, o: 1, open: 0.45 }]),
    ...last(round(h, 7.2, 1.2, 3)),
    ...last(round(h + 7.6, 7.6, 2.6, 3.3)),
    ...round(h + 15.6, 8.4, 3.8, 3.7),
    ...lid(h + CAP - 0.6, 4.4, POST.w / 2),
  ], { r: 0.8 });
}

function wall([x0, x1]) {
  const h = WALL.h;
  return loft((x0 + x1) / 2, WALL.z, x1 - x0, WALL.d, [
    ...last(run(0, h - 10, 0)),
    ...last([{ y: h - 10, o: 0.9, open: 0.4 }, { y: h - 9.4, o: 1.6 }, { y: h - 1.2, o: 2.4 }, { y: h, o: 2, open: 0.5 }]),
    ...last(round(h, 8, 2, 2.6)),
    ...round(h + 8.4, 9, 3.6, 3.4),
    ...lid(h + 17.6, 4, WALL.d / 2),
  ], { r: 0.9, wobble: 0.3 });
}
const wallFoot = ([x0, x1]) => loft((x0 + x1) / 2, WALL.z, x1 - x0, WALL.d, [...run(0, 11, 2.4), { y: 12, o: 1.6 }, { y: 12.4, o: -0.5 }], { r: 0.9 });

/* ---------- Ground ---------- */

function ground() {
  const { x0, x1, z0, z1, t } = SLAB;
  const lane = 56;
  const deep = 10;
  const [cz, d] = [(z0 + z1) / 2, z1 - z0];
  // Cast concrete with a worn arris, in two pours either side of the paved way, over a wider footing.
  const pour = (a, b) => loft((a + b) / 2, cz, b - a, d, [...run(-t, -0.8, 0, 3), { y: -0.25, o: -0.25 }, { y: 0, o: -0.9 }, { y: 0, o: -3, lid: true }, { y: 0, o: -30, lid: true }, { y: 0, o: -(b - a) / 2, lid: true }], { r: 1.2, step: 8, wobble: 0.1 });
  const slab = [
    pour(x0, -lane - 7),
    pour(lane + 7, x1),
    box(-lane - 6, lane + 6, -t, -3.4, z0 + 0.5, z1 - 1.5, 0.3),
    loft((x0 + x1) / 2, cz, x1 - x0, d, [{ y: -t - 8, o: 5 }, { y: -t - 0.8, o: 5 }, { y: -t - 0.2, o: 4.7 }, { y: -t, o: 4, lid: true }, { y: -t, o: -40, lid: true }], { r: 1.4, step: 8, wobble: 0.08 }),
  ];
  const kerb = [];
  for (const side of [-1, 1]) {
    for (let z = z1 - 0.4; z > z0 + 4; z -= 39.2) {
      const a = Math.max(z0, z - 38.6);
      kerb.push(box(side > 0 ? lane + 0.6 : -lane - 6.4, side > 0 ? lane + 6.4 : -lane - 0.6, -6, 0.5 + rand() * 0.15, a, z, 0.5, rand()));
    }
  }
  const paver = [];
  let row = 0;
  for (let z = z1 - 0.4; z > z0 + 2; z -= deep + 0.55, row += 1) {
    for (let x = -lane - (row % 2 ? 10.2 : 0); x < lane - 1; x += 20.4) {
      const a = Math.max(-lane, x);
      const b = Math.min(lane, x + 19.8);
      if (b - a < 3) continue;
      const g = box(a, b, -5, 0, z - deep, z, 0.55, rand());
      const [mx, mz] = [(a + b) / 2, z - deep / 2];
      g.translate(-mx, 0, -mz).rotateX((rand() - 0.5) * 0.016).rotateZ((rand() - 0.5) * 0.012).rotateY((rand() - 0.5) * 0.008).translate(mx, (rand() - 0.5) * 0.4, mz);
      paver.push(g);
    }
  }
  return { slab: merge(slab), kerb: merge(kerb), paver: merge(paver) };
}

/* ---------- The gilding ---------- */

const bez = (p, t) => {
  const s = 1 - t;
  const f = (i) => s * s * s * p[0][i] + 3 * s * s * t * p[1][i] + 3 * s * t * t * p[2][i] + t * t * t * p[3][i];
  return [f(0), f(1)];
};

/**
 * One cast leaf or stem: a spine (cubic), a width that swells and tapers, a raised back and a vein
 * cut along it. `curl` rolls the tip into a small ball, as the casting does.
 */
function lobe(p, width, { thick = 0.62, lift = 1.6, vein = 0.35, tip = 0.12, root = 0.55, belly = 0.4, ball = 0 } = {}) {
  const N = 20;
  const M = 14;
  const pos = [];
  const open = [];
  const index = [];
  for (let i = 0; i <= N; i += 1) {
    const t = i / N;
    const [x, y] = bez(p, t);
    const [ax, ay] = bez(p, Math.max(0, t - 0.01));
    const [bx, by] = bez(p, Math.min(1, t + 0.01));
    const l = Math.hypot(bx - ax, by - ay) || 1;
    const [nx, ny] = [-(by - ay) / l, (bx - ax) / l];
    const swell = t < belly ? mixn(root, 1, Math.sin((t / belly) * Math.PI * 0.5)) : mixn(tip, 1, Math.cos(((t - belly) / (1 - belly)) * Math.PI * 0.5));
    const end = Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, (t - 0.93) / 0.07), 2)));
    const w = width * swell * (i === N ? 0.02 : Math.max(0.25, end));
    const rise = lift * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, t * 1.05)));
    for (let j = 0; j <= M; j += 1) {
      const a = (j / M) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const groove = s > 0 ? vein * Math.exp(-Math.pow(c / 0.28, 2)) : 0;
      const h = w * thick * (s > 0 ? Math.pow(s, 0.8) - groove : s * 0.7);
      pos.push(x + nx * c * w, y + ny * c * w, rise + h);
      open.push(s > 0 ? Math.min(1, 0.45 + 0.75 * s) * (1 - groove * 1.1) : 0.15);
    }
  }
  const row = M + 1;
  for (let i = 0; i < N; i += 1) for (let j = 0; j < M; j += 1) index.push(i * row + j, i * row + j + 1, (i + 1) * row + j, i * row + j + 1, (i + 1) * row + j + 1, (i + 1) * row + j);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  aux(g, (i) => open[i]);
  const out = [clean(g)];
  if (ball) {
    const [x, y] = p[3];
    out.push(clean(aux(new THREE.SphereGeometry(ball, 20, 14), 0.95).scale(1, 1, 0.82).translate(x, y, lift * 0.45 + 0.5)));
  }
  return out;
}

/** A quarter of the casting, up and to the right of its centre, traced from the photograph. */
const quarter = () => [
  // The stem: out of the bud, up, then away to the right and over into the crest.
  ...lobe([[0.9, 1.2], [1.5, 6], [2, 10.4], [6.6, 13.4]], 1.9, { root: 0.85, tip: 0.8, lift: 1.9, vein: 0.16, thick: 0.75 }),
  ...lobe([[4.8, 12], [9.6, 14.2], [15.4, 16.4], [13.2, 21.8]], 2.5, { root: 0.6, tip: 0.5, lift: 2.2, thick: 0.62, vein: 0.3 }),
  ...lobe([[13.8, 18.8], [13.6, 22.8], [9.4, 23.2], [10.4, 26.2]], 2.1, { root: 0.85, tip: 0.4, lift: 2.1, ball: 1.25, vein: 0.28 }),
  // Crest leaves, turning back towards the middle: three fingers of one leaf.
  ...lobe([[13, 20.8], [11.2, 23], [8.6, 22.6], [6.8, 20.2]], 1.9, { tip: 0.16, root: 0.8 }),
  ...lobe([[13, 19], [11, 20.6], [9, 19.8], [8, 17.6]], 1.65, { tip: 0.16, lift: 1.4, root: 0.8 }),
  ...lobe([[12.4, 17.4], [10.6, 18.4], [9.6, 17.6], [9.4, 16.2]], 1.2, { tip: 0.18, lift: 1.1, root: 0.8 }),
  ...lobe([[12.6, 21.4], [14.8, 22.2], [15.8, 23.8], [15.2, 25.8]], 1.35, { tip: 0.14, lift: 1.4, root: 0.8 }),
  // Outward spur and its little scroll.
  ...lobe([[11.8, 16.6], [15.4, 17.4], [17.4, 15.4], [16, 12.8]], 1.75, { tip: 0.16, root: 0.7 }),
  ...lobe([[8.6, 14.2], [11.2, 14], [13, 13.6], [14, 11.6]], 1.5, { tip: 0.14, lift: 1.4, root: 0.7 }),
  // The broad acanthus leaf folding down to the right, finger beside finger.
  ...lobe([[2.6, 9], [6.2, 13], [12.4, 12.2], [14.2, 6.6]], 2.4, { root: 0.6, tip: 0.14, lift: 2.1, vein: 0.42, thick: 0.55 }),
  ...lobe([[4.6, 10.4], [8.8, 11.6], [11, 9.4], [11, 5.6]], 1.9, { tip: 0.16, vein: 0.4, lift: 1.9, root: 0.7 }),
  ...lobe([[3.6, 9.4], [6.6, 10.2], [8.4, 8.4], [8.2, 5.4]], 1.6, { tip: 0.2, vein: 0.36, lift: 1.7, root: 0.7 }),
  ...lobe([[2.8, 8], [4.6, 8.8], [5.8, 7.6], [5.6, 5.8]], 1.2, { tip: 0.34, vein: 0.3, ball: 0.8, lift: 1.5 }),
  // Inner sprig with its ball, and a small leaf beside it.
  ...lobe([[2, 8.8], [1.4, 11.4], [1.6, 13.4], [2.6, 15]], 1.2, { root: 0.9, tip: 0.7, ball: 1.35, lift: 1.6, vein: 0.18 }),
  ...lobe([[3.8, 11.4], [4, 13.4], [4.9, 14.8], [6.2, 15.6]], 1.15, { tip: 0.4, ball: 0.85, lift: 1.4, root: 0.8 }),
  // Petals gathered at the bud.
  ...lobe([[0.4, 0.2], [2.8, 0.8], [4.4, 2.4], [3.6, 5]], 1.75, { tip: 0.34, lift: 2.3, ball: 1.05, root: 0.8 }),
  ...lobe([[0.4, 1.2], [1.2, 3], [1.9, 4.8], [1.2, 7]], 1.35, { tip: 0.24, lift: 2.7, root: 0.8 }),
];

function mirrored(list, sx, sy) {
  return list.map((g) => {
    const m = g.clone();
    m.scale(sx, sy, 1);
    if (sx * sy < 0) {
      // A mirror turns every triangle inside out: swap two corners back.
      for (const a of Object.values(m.attributes)) {
        const n = a.itemSize;
        for (let i = 0; i < a.count; i += 3)
          for (let k = 0; k < n; k += 1) {
            const t = a.array[(i + 1) * n + k];
            a.array[(i + 1) * n + k] = a.array[(i + 2) * n + k];
            a.array[(i + 2) * n + k] = t;
          }
      }
    }
    return m;
  });
}

function casting() {
  const q = quarter();
  const bud = clean(aux(new THREE.SphereGeometry(1.5, 24, 16), 0.95).scale(1, 1.35, 0.8).translate(0, 0, 2.7));
  return merge([...mirrored(q, 1, 1), ...mirrored(q, -1, 1), ...mirrored(q, 1, -1), ...mirrored(q, -1, -1), bud]);
}

/** A gilded spearhead: drawn out to a point, four soft edges, two rings and a flared foot. */
function spear() {
  const prof = [[0.9, 0], [1.9, 0.3], [2.1, 1], [1.7, 1.8], [1.35, 2.3], [2.2, 2.7], [2.5, 3.3], [2.2, 3.9], [1.3, 4.3], [1.15, 5], [1.7, 6], [2.7, 7.6], [3.15, 9.2], [3, 10.8], [2.5, 12.8], [1.85, 15], [1.2, 17.4], [0.65, 19.8], [0.12, 22]];
  const g = new THREE.LatheGeometry(new THREE.SplineCurve(prof.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(90), 40);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i += 1) {
    const y = p.getY(i);
    const k = THREE.MathUtils.smoothstep(y, 4.6, 8) * 0.26;
    const a = Math.atan2(p.getZ(i), p.getX(i));
    const f = 1 - k * (0.5 - 0.5 * Math.cos(a * 4)) * 1;
    p.setXYZ(i, p.getX(i) * f, y, p.getZ(i) * f);
  }
  g.computeVertexNormals();
  return aux(g, (i) => {
    const y = p.getY(i);
    return Math.abs(y - 2.3) < 0.35 || Math.abs(y - 4.6) < 0.5 ? 0.4 : 1;
  });
}

/* ---------- The leaf: x runs from the free edge (-108) to the hinge (0), y up from its foot, front at z = 0 ---------- */

function leaf() {
  const { w, h } = LEAF;
  const X = (u) => u - w;
  const Y = (v) => h - v;
  const iron = [];
  const gold = [];
  const bar = (u0, u1, v0, v1, z0 = -4.6, z1 = 0, r = 0.35) => iron.push(box(X(u0), X(u1), Y(v1), Y(v0), z0, z1, r));
  // The frame.
  bar(0, 5, 0, h);
  bar(w - 5, w, 0, h);
  bar(4, w - 4, 0, 11, -4.5, -0.1);
  bar(4, w - 4, 55, 62, -4.5, -0.1);
  bar(4, w - 4, 143, 150, -4.5, -0.1);
  bar(4, w - 4, h - 6, h, -4.5, -0.1);
  bar(64, 69, 61, 144, -4.5, -0.1);
  // Head: three pressed slats, hung in front of perforated sheet.
  for (const v of [16.5, 30, 43.5]) {
    const s = new THREE.Shape();
    s.moveTo(-1.4, -4.6);
    s.lineTo(-0.2, -4.6);
    s.quadraticCurveTo(0.9, -4.5, 1, -3.4);
    s.quadraticCurveTo(2.1, 0, 1, 3.4);
    s.quadraticCurveTo(0.9, 4.5, -0.2, 4.6);
    s.lineTo(-1.4, 4.6);
    const g = new THREE.ExtrudeGeometry(s, { depth: w - 9, bevelEnabled: false, curveSegments: 10 });
    g.rotateY(Math.PI / 2); // depth -> x, shape x -> -z
    g.scale(1, 1, -1);
    const gg = clean(g);
    flip(gg);
    iron.push(aux(gg.translate(X(4.5), Y(v + 4.4), -1.6)));
  }
  const sheet = clean(aux(new THREE.PlaneGeometry(w - 8, 46), 0.8)).translate(X(w / 2), Y(33), -3.6);
  // Waist: back plate, two stepped picture frames.
  iron.push(box(X(4), X(65), Y(144), Y(61), -5, -3.8, 0.1));
  const frame = (u0, u1, v0, v1, t, z0, z1) => {
    bar(u0, u1, v0, v0 + t, z0, z1);
    bar(u0, u1, v1 - t, v1, z0, z1);
    bar(u0, u0 + t, v0 + t * 0.5, v1 - t * 0.5, z0, z1);
    bar(u1 - t, u1, v0 + t * 0.5, v1 - t * 0.5, z0, z1);
  };
  frame(5, 64, 62, 143, 3.2, -4, -0.9);
  frame(9.4, 59.6, 66.4, 138.6, 1.5, -4, -2.1);
  // Black scrolls behind the gilding: rings left and right, above and below.
  const c = [X(34.5), Y(102.5)];
  const ring = (x, y, r, from = 0, sweep = Math.PI * 2, tube = 0.85) => iron.push(aux(new THREE.TorusGeometry(r, tube, 12, 48, sweep), 0.9).rotateZ(from).translate(c[0] + x, c[1] + y, -2.6));
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      ring(sx * 15.6, sy * 11.4, 5.7, (sx > 0 ? -2.5 : -0.64) + (sy > 0 ? 0 : 0), Math.PI * 1.62);
      iron.push(aux(new THREE.SphereGeometry(1.5, 18, 12), 0.95).translate(c[0] + sx * 14.6, c[1] + sy * 10.2, -2.6));
    }
  }
  for (const sy of [-1, 1]) {
    ring(0, sy * 22, 7.6, sy > 0 ? -0.35 : Math.PI - 0.35, Math.PI + 0.7);
    iron.push(aux(new THREE.SphereGeometry(1.4, 18, 12), 0.95).translate(c[0], c[1] + sy * 20.6, -2.6));
  }
  gold.push(casting().translate(c[0], c[1], -2.6));
  // The fluted sheet beside it, with its punched beads.
  const fu = [69, w - 5];
  const flute = new THREE.PlaneGeometry(fu[1] - fu[0], 82, 160, 1);
  {
    const p = flute.attributes.position;
    for (let i = 0; i < p.count; i += 1) {
      const t = (p.getX(i) / (fu[1] - fu[0]) + 0.5) * 3;
      const f = fract(t);
      const s = (a, b) => THREE.MathUtils.smoothstep(f, a, b);
      p.setZ(i, 2.3 * (s(0.08, 0.3) - s(0.7, 0.92)));
    }
    flute.computeVertexNormals();
    iron.push(aux(flute, (i) => 0.45 + 0.55 * Math.min(1, p.getZ(i) / 1.6)).translate(X((fu[0] + fu[1]) / 2), Y(102.5), -4.2));
  }
  for (let k = 0; k < 3; k += 1) {
    const u = fu[0] + ((k + 0.5) / 3) * (fu[1] - fu[0]);
    for (const [from, n] of [[78, 4], [94, 7], [119, 4]])
      for (let i = 0; i < n; i += 1) for (const s of [-1.1, 1.1]) iron.push(aux(new THREE.SphereGeometry(0.48, 10, 8)).scale(1, 1, 0.7).translate(X(u + s), Y(from + i * 2.5 + (s > 0 ? 1.1 : 0)), -1.9));
  }
  // Foot: crossing ribs riveted where they meet, a raised point in every lozenge.
  const foot = { u0: 5, u1: w - 5, v0: 150, v1: h - 6 };
  iron.push(box(X(4), X(w - 4), Y(h - 5), Y(149), -5, -3.4, 0.1));
  const nx = 5;
  const nz = 2;
  const cw = (foot.u1 - foot.u0) / nx;
  const ch = (foot.v1 - foot.v0) / nz;
  const rib = (u0, v0, u1, v1) => {
    const [a, b] = [new THREE.Vector3(X(u0), Y(v0), -3.1), new THREE.Vector3(X(u1), Y(v1), -3.1)];
    const len = a.distanceTo(b);
    const g = aux(new THREE.CylinderGeometry(0.75, 0.75, len, 12), 0.95);
    g.rotateZ(Math.atan2(b.y - a.y, b.x - a.x) - Math.PI / 2).translate((a.x + b.x) / 2, (a.y + b.y) / 2, -3);
    iron.push(g);
  };
  for (let i = 0; i < nx; i += 1) {
    for (let j = 0; j < nz; j += 1) {
      const [u, v] = [foot.u0 + i * cw, foot.v0 + j * ch];
      rib(u, v, u + cw, v + ch);
      rib(u + cw, v, u, v + ch);
      iron.push(aux(new THREE.SphereGeometry(1.15, 16, 10)).scale(1, 1, 0.6).translate(X(u + cw / 2), Y(v + ch / 2), -2.3));
    }
  }
  const pyramid = (u, v) => {
    const [a, b, z] = [cw * 0.37, ch * 0.37, 2.5];
    const tip = [0, 0, z];
    const ringPts = [[a, 0, 0], [0, b, 0], [-a, 0, 0], [0, -b, 0]];
    const pos = [];
    ringPts.forEach((q, i) => pos.push(...q, ...ringPts[(i + 1) % 4], ...tip));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    iron.push(aux(g, (i) => (i % 3 === 2 ? 1 : 0.5)).translate(X(u), Y(v), -3.4));
  };
  for (let i = 0; i <= nx; i += 1) for (let j = 0; j < nz; j += 1) if (i > 0 && i < nx) pyramid(foot.u0 + i * cw, foot.v0 + (j + 0.5) * ch);
  for (let i = 0; i < nx; i += 1) for (let j = 1; j < nz; j += 1) pyramid(foot.u0 + (i + 0.5) * cw, foot.v0 + j * ch);
  // Spearheads on their studs, and the hinge knuckles.
  for (const u of [13, 40.3, 67.6, 95]) {
    iron.push(aux(new THREE.CylinderGeometry(0.85, 0.85, 3.4, 14)).translate(X(u), h + 1.4, -2.2));
    gold.push(clean(spear()).translate(X(u), h + 2.6, -2.2));
  }
  for (const y of [26, 100, 170]) iron.push(aux(new THREE.CylinderGeometry(1.7, 1.7, 13, 20)).translate(0.6, y, -2.3), aux(new THREE.CylinderGeometry(1.95, 1.95, 1, 20)).translate(0.6, y, -2.3));
  return { iron: merge(iron), gold: merge(gold), mesh: sheet };
}

/** Turns every triangle of a non-indexed geometry over, normals too. */
function flip(g) {
  for (const a of Object.values(g.attributes)) {
    const n = a.itemSize;
    for (let i = 0; i < a.count; i += 3)
      for (let k = 0; k < n; k += 1) {
        const t = a.array[(i + 1) * n + k];
        a.array[(i + 1) * n + k] = a.array[(i + 2) * n + k];
        a.array[(i + 2) * n + k] = t;
      }
  }
  g.computeVertexNormals();
}

/* ---------- The lamps ---------- */

const lathe = (pts, n = 64, smooth = 80) => new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(smooth), n);

function lamp() {
  // Blunt at the foot, widest a third of the way up, drawn to a soft point, as in the photograph.
  const egg = lathe([[6, 2.2], [8.6, 4], [11.6, 7.4], [13.2, 11.6], [13.2, 15.6], [11.7, 20], [9, 24.6], [5.6, 28.6], [2.4, 30.9], [0.01, 31.5]]);
  const socket = merge([
    aux(new THREE.CylinderGeometry(7, 7.6, 2.4, 48)).translate(0, 1.2, 0),
    aux(new THREE.TorusGeometry(6.8, 0.6, 12, 48)).rotateX(Math.PI / 2).translate(0, 2.5, 0),
    aux(new THREE.CylinderGeometry(2.5, 2.9, 4.6, 28), 0.8).translate(0, 4.4, 0),
  ]);
  const bulb = lathe([[2.1, 6.4], [2.25, 8], [2.7, 10], [3.9, 12.6], [4.75, 15.2], [4.7, 17.6], [3.7, 19.8], [1.9, 21.1], [0.01, 21.5]], 48);
  return { egg: clean(aux(egg)), socket, bulb: clean(aux(bulb)) };
}

/** Everything, as a three.js group in metres, with the leaf on its own hinge. */
export function buildGate(materialFor) {
  const root = new THREE.Group();
  root.scale.setScalar(0.01);
  const add = (parent, geo, kind) => {
    const mesh = new THREE.Mesh(geo, materialFor(kind));
    mesh.userData.kind = kind;
    parent.add(mesh);
    return mesh;
  };
  add(root, merge([post(-POST.x), post(POST.x)]), KIND.post);
  add(root, merge([wall(WALL.left), wall(WALL.right)]), KIND.wall);
  add(root, merge([wallFoot(WALL.left), wallFoot(WALL.right)]), KIND.post);
  const g = ground();
  add(root, g.slab, KIND.slab);
  add(root, g.kerb, KIND.kerb);
  add(root, g.paver, KIND.paver);

  const hinge = new THREE.Group();
  hinge.position.set(LEAF.hinge, LEAF.y, LEAF.z);
  root.add(hinge);
  const l = leaf();
  add(hinge, l.iron, KIND.iron);
  add(hinge, l.gold, KIND.gold);
  add(hinge, l.mesh, KIND.mesh);

  const glass = [];
  for (const sx of [-1, 1]) {
    const at = new THREE.Group();
    at.position.set(sx * POST.x, LAMP_Y, -POST.w / 2);
    at.rotation.y = sx;
    root.add(at);
    const p = lamp();
    add(at, p.socket, KIND.socket);
    add(at, p.bulb, KIND.bulb);
    glass.push(add(at, p.egg, KIND.glass));
  }
  const floor = new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2).translate(0, -SLAB.t - 8, 0);
  const floorMesh = add(root, clean(aux(floor)), KIND.floor);
  return { root, hinge, glass, floor: floorMesh };
}
