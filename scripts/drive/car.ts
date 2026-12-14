import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  TorusGeometry,
  type Material,
} from 'three';
import { melt } from './melt';

/**
 * The guest's car, a full-size SUV of no particular make, 5 m long and 1.95 m tall: x forward, y up, z to its right, wheels on y = 0. The body and
 * the cabin are each one skin drawn over cross-sections, so the paint carries a single unbroken highlight.
 */
export type Car = {
  group: Group;
  wheels: Group[];
  front: Group[];
  paint: MeshPhysicalMaterial;
  lamps: MeshBasicMaterial;
  tails: MeshBasicMaterial;
};

const L = 2.49;
const AXLE = 1.44;
const ARCH = 0.485;
const HUB = 0.415;
/** The wheels are drawn 0.37 m in radius, then made this much bigger. */
const WHEEL = 1.12;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (v: number, a: number, b: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** A skin over rows × columns of points; `pick` sorts its squares into materials (null leaves a hole). */
function skin(rows: [number, number, number][][], pick: (row: number, column: number) => number | null, flip = false): BufferGeometry {
  const width = rows[0].length;
  const groups: number[][] = [];
  const all: number[] = [];
  for (let i = 0; i < rows.length - 1; i += 1)
    for (let j = 0; j < width - 1; j += 1) {
      const [a, b, c, d] = [i * width + j, i * width + j + 1, (i + 1) * width + j, (i + 1) * width + j + 1];
      const faces = flip ? [a, b, c, b, d, c] : [a, c, b, b, c, d];
      all.push(...faces);
      const g = pick(i, j);
      if (g !== null) (groups[g] ??= []).push(...faces);
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(rows.flat(2), 3));
  // Shade it as one surface, holes and all, then keep only the squares that are drawn.
  geometry.setIndex(all);
  geometry.computeVertexNormals();
  const index: number[] = [];
  groups.forEach((g, material) => {
    if (!g) return;
    geometry.addGroup(index.length, g.length, material);
    index.push(...g);
  });
  geometry.setIndex(index);
  return geometry;
}

/** Height of the body's top surface along the car: tail, shoulder, a high flat bonnet, an upright nose. */
const top = (x: number) =>
  x > 0.95 ? 1.235 - 0.045 * ease(x, 0.95, 2.1) - 0.07 * ease(x, 2.15, 2.47) : 1.235 + 0.015 * ease(-x, 0.2, 1.9) - 0.02 * ease(-x, 2.3, 2.49);
const wide = (x: number) => {
  const t = Math.min(1, Math.abs(x) / L);
  return 0.985 * Math.pow(1 - Math.pow(t, 15), 1 / 5) * (1 - 0.04 * ease(x, 1.3, 2.4) - 0.02 * ease(-x, 1.6, 2.4));
};
/** The lower edge: the sill, lifted over each wheel. */
const under = (x: number) => {
  let y = 0.4 + 0.07 * ease(Math.abs(x), 2.0, 2.49);
  for (const a of [AXLE, -AXLE]) {
    const d = Math.abs(x - a);
    if (d < ARCH) y = Math.max(y, HUB + Math.sqrt(ARCH * ARCH - d * d));
  }
  return y;
};

function bodySkin(): BufferGeometry {
  const xs = new Set<number>();
  for (let i = 0; i <= 64; i += 1) xs.add(-Math.cos((i / 64) * Math.PI) * L * 0.9999);
  for (const a of [AXLE, -AXLE]) for (let i = 0; i <= 28; i += 1) xs.add(a - Math.cos((i / 28) * Math.PI) * ARCH);
  const rows = [...xs]
    .sort((a, b) => a - b)
    .map((x) => {
      const [w, t, b] = [wide(x), top(x), under(x)];
      const row: [number, number, number][] = [];
      const side: [number, number][] = [];
      // Up the side: tucked under at the sill, fullest at the waist, then a crease and over onto the top.
      for (let i = 0; i <= 12; i += 1) {
        const y = mix(b, t - 0.11, i / 12);
        const belly = 1 - 0.035 * ((y - 0.78) / 0.42) ** 2 - 0.014 * ease(y, 0.97, 1.03);
        side.push([w * belly, y]);
      }
      const shoulder = side[side.length - 1][0];
      for (let i = 1; i <= 7; i += 1) {
        const a = (i / 7) * (Math.PI / 2);
        side.push([shoulder - 0.1 * Math.min(1, w) * (1 - Math.cos(a)), t - 0.11 + 0.11 * Math.sin(a)]);
      }
      const rim = side[side.length - 1][0];
      for (let i = 1; i <= 6; i += 1) side.push([rim * (1 - i / 6), t + 0.035 * Math.sin((i / 6) * (Math.PI / 2))]);
      for (const [z, y] of side) row.push([x, y, z]);
      for (const [z, y] of side.slice(0, -1).reverse()) row.push([x, y, -z]);
      return row;
    });
  // Close the nose and the tail.
  const cap = (row: [number, number, number][], x: number) => [0.6, 0.001].map((k) => row.map(([, y, z]): [number, number, number] => [x, y, z * k]));
  rows.unshift(...cap(rows[0], -L - 0.001).reverse());
  rows.push(...cap(rows[rows.length - 1], L + 0.001));
  return skin(rows, (i, j) => {
    const y = (rows[i][j][1] + rows[i][j + 1][1] + rows[i + 1][j][1] + rows[i + 1][j + 1][1]) / 4;
    return y < 0.52 ? 1 : 0;
  });
}

const AROUND = 120;
/** One level of the cabin (0 at the shoulder, 1 where the roof begins), as a rounded oblong. */
function cabinRing(v: number, shrink = 1, y = 0): [number, number, number][] {
  const bow = Math.sin(v * Math.PI) * 0.03;
  const front = mix(1.0, 0.42, v) + bow;
  const back = mix(-2.4, -2.26, v) - bow;
  const half = mix(0.905, 0.765, v) + bow * 0.5;
  const [c, r] = [(front + back) / 2, ((front - back) / 2) * shrink];
  const ring: [number, number, number][] = [];
  for (let i = 0; i <= AROUND; i += 1) {
    const a = (i / AROUND) * Math.PI * 2;
    const [ca, sa] = [Math.cos(a), Math.sin(a)];
    const k = Math.pow(Math.pow(Math.abs(ca), 9) + Math.pow(Math.abs(sa), 9), -1 / 9);
    ring.push([c + r * k * ca, y || mix(1.2, 1.84, Math.pow(v, 0.95)), half * shrink * k * sa]);
  }
  return ring;
}

function cabinSkin(): BufferGeometry {
  const rows: [number, number, number][][] = [];
  const LEVELS = 16;
  for (let i = 0; i <= LEVELS; i += 1) rows.push(cabinRing(i / LEVELS));
  // Over the edge and across the roof.
  for (const [s, y] of [[0.985, 1.868], [0.955, 1.888], [0.9, 1.902], [0.75, 1.914], [0.5, 1.921], [0.25, 1.924], [0.001, 1.925]] as const) rows.push(cabinRing(1, s, y));
  const middle = cabinRing(0.5);
  const [front, back] = [Math.max(...middle.map((p) => p[0])), Math.min(...middle.map((p) => p[0]))];
  return skin(
    rows,
    (i, j) => {
      if (i >= LEVELS) return 0;
      const v = (i + 0.5) / LEVELS;
      if (v < 0.1 || v > 0.93) return 0;
      // Pillars follow the skin's own lines, so they lean with it: at the corners, between the doors, behind the back seat.
      const [x, , z] = middle[j];
      const [x1] = middle[j + 1];
      const u = ((x + x1) / 2 - back) / (front - back);
      if (Math.abs(z) > 0.79 && u > 0.03 && u < 0.97) {
        if (u > 0.93 || u < 0.07) return 0;
        if (Math.abs(u - 0.6) < 0.016 || Math.abs(u - 0.31) < 0.03) return 2;
      } else if (Math.abs(z) > 0.72) return 0;
      return 1;
    },
  );
}

/** A panel lying on the nose (end 1) or the tail (end -1), from z0 to z1 and y0 to y1, standing `out` of the paint. */
function panel(end: 1 | -1, z0: number, z1: number, y0: number, y1: number, out = 0.012): BufferGeometry {
  const N = 20;
  const full = 0.985 * (end > 0 ? 0.96 : 0.98);
  const face = (z: number) => end * (L * Math.pow(Math.max(0.0001, 1 - Math.pow(Math.min(0.9999, Math.abs(z) / full), 5)), 1 / 15) + out);
  const row = (y: number, x = 0) => Array.from({ length: N + 1 }, (_, i): [number, number, number] => [face(mix(z0, z1, i / N)) - end * x, y, mix(z0, z1, i / N)]);
  return skin([row(y0, 0.05), row(y0), row(y1), row(y1, 0.05)], () => 0, end > 0 !== z1 > z0);
}

function wheel(tyre: Material, rim: Material, dark: Material): Group {
  const group = new Group();
  const band = new Mesh(new TorusGeometry(0.285, 0.085, 14, 40), tyre);
  band.scale.z = 1.45;
  const well = new Mesh(new CylinderGeometry(0.235, 0.235, 0.16, 36), dark);
  well.rotation.x = Math.PI / 2;
  const lip = new Mesh(new TorusGeometry(0.228, 0.016, 8, 40), rim);
  lip.position.z = 0.1;
  const hub = new Mesh(new CylinderGeometry(0.045, 0.055, 0.05, 18), rim);
  hub.rotation.x = Math.PI / 2;
  hub.position.z = 0.095;
  group.add(band, well, lip, hub);
  const spoke = new BoxGeometry(0.19, 0.026, 0.028);
  for (let i = 0; i < 5; i += 1)
    for (const off of [-0.17, 0.17]) {
      const bar = new Mesh(spoke, rim);
      const a = (i / 5) * Math.PI * 2 + off;
      bar.position.set(Math.cos(a) * 0.13, Math.sin(a) * 0.13, 0.092);
      bar.rotation.z = a - off * 0.75;
      group.add(bar);
    }
  return group;
}

export function createCar(): Car {
  const paint = new MeshPhysicalMaterial({ color: '#5b1226', roughness: 0.38, metalness: 0.4, clearcoat: 1, clearcoatRoughness: 0.06 });
  const trim = new MeshStandardMaterial({ color: '#191416', roughness: 0.7 });
  const glass = new MeshPhysicalMaterial({ color: '#0d0b0e', roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.02 });
  const rubber = new MeshStandardMaterial({ color: '#151314', roughness: 0.85 });
  const alloy = new MeshStandardMaterial({ color: '#d9d2c6', roughness: 0.28, metalness: 0.9 });
  const hollow = new MeshStandardMaterial({ color: '#0c0a0b', roughness: 1, side: DoubleSide });
  const lamps = new MeshBasicMaterial({ color: '#fff4dc' });
  const tails = new MeshBasicMaterial({ color: '#8f1420' });
  const lens = new MeshPhysicalMaterial({ color: '#4a0a12', roughness: 0.08, clearcoat: 1 });
  const plate = new MeshStandardMaterial({ color: '#d8d2c0', roughness: 0.5 });

  const group = new Group();
  const add = (geometry: BufferGeometry, material: Material | Material[], at: [number, number, number] = [0, 0, 0], turn: [number, number, number] = [0, 0, 0]) => {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(...at);
    mesh.rotation.set(...turn);
    group.add(mesh);
    return mesh;
  };
  add(bodySkin(), [paint, trim]);
  add(cabinSkin(), [paint, glass, trim]);
  // Underneath, and the dark inside each wheel arch.
  add(new BoxGeometry(4.3, 0.34, 1.6), trim, [0, 0.58, 0]);
  const inner = new CylinderGeometry(ARCH + 0.004, ARCH + 0.004, 1.9, 28, 1, true);
  for (const x of [AXLE, -AXLE]) add(inner, hollow, [x, HUB, 0], [Math.PI / 2, 0, 0]);

  const lip = new TorusGeometry(ARCH + 0.02, 0.045, 10, 34, Math.PI * 1.04);
  for (const s of [1, -1]) {
    // Arches stand proud of the sides, and a step runs between them.
    for (const x of [AXLE, -AXLE]) add(lip, paint, [x, HUB, s * (wide(x) * 0.965)], [0, 0, -0.02 * Math.PI]);
    add(new BoxGeometry(1.8, 0.05, 0.2), trim, [0, 0.4, s * 0.98]);
    add(new BoxGeometry(1.78, 0.012, 0.16), alloy, [0, 0.43, s * 0.985]);
    add(new BoxGeometry(1.95, 0.07, 0.02), alloy, [0, 0.56, s * 0.972]);
    // Door lines and handles.
    for (const x of [0.92, -0.12, -1.0]) add(new BoxGeometry(0.012, 0.6, 0.01), trim, [x, 0.86, s * 0.979]);
    for (const x of [0.06, -0.86]) add(new BoxGeometry(0.2, 0.034, 0.03), alloy, [x, 1.04, s * 0.972]);
    // Rails along the roof, on their feet.
    add(new BoxGeometry(2.2, 0.04, 0.045), alloy, [-0.95, 1.965, s * 0.68]);
    for (const x of [0.08, -0.95, -1.98]) add(new BoxGeometry(0.1, 0.07, 0.05), trim, [x, 1.93, s * 0.68]);
    // Mirrors.
    add(new BoxGeometry(0.1, 0.16, 0.2), paint, [0.86, 1.32, s * 1.045], [0, s * 0.15, 0]);
    add(new BoxGeometry(0.06, 0.05, 0.14), trim, [0.87, 1.24, s * 0.95]);
    // Square lamps at the front, upright ones at the back.
    add(panel(1, s * 0.5, s * 0.88, 0.93, 1.1), lamps);
    add(panel(1, s * 0.47, s * 0.9, 0.9, 1.13, 0.006), trim);
    // The tail lamps: a dark lens in a black surround, with two bright bars of light inside it.
    add(panel(-1, s * 0.665, s * 0.925, 0.8, 1.16, 0.008), hollow);
    add(panel(-1, s * 0.69, s * 0.915, 0.825, 1.135, 0.016), lens);
    add(panel(-1, s * 0.7, s * 0.745, 0.84, 1.12, 0.022), tails);
    add(panel(-1, s * 0.765, s * 0.9, 1.06, 1.115, 0.022), tails);
    // Reflectors low in the bumper, and the line of the tailgate.
    add(panel(-1, s * 0.6, s * 0.82, 0.575, 0.605, 0.046), lens);
    add(panel(-1, s * 0.646, s * 0.654, 0.66, 1.17, 0.002), hollow);
    // The roof is pressed in long shallow channels.
    add(new BoxGeometry(2.1, 0.006, 0.018), hollow, [-1.05, 1.9235, s * 0.5]);
    add(new BoxGeometry(0.02, 0.004, 0.5), hollow, [0.16, 1.9225, s * 0.28]);
    // Wipers, resting under the windscreen.
    add(new BoxGeometry(0.02, 0.018, 0.62), trim, [0.985, 1.262, s * 0.34], [0, s * 0.1, 0]);
    // The bonnet's shut lines and its two low ridges.
    add(new BoxGeometry(1.18, 0.004, 0.009), hollow, [1.62, 1.256, s * 0.74], [0, s * 0.02, -0.035]);
    add(new BoxGeometry(1.0, 0.016, 0.05), paint, [1.62, 1.262, s * 0.4], [0, 0, -0.035]);
    // Plain cladding along the sills.
    add(new BoxGeometry(1.86, 0.1, 0.024), trim, [0, 0.505, s * 0.965]);
    add(panel(1, s * 0.62, s * 0.82, 0.58, 0.66), lamps);
    add(panel(1, s * 0.56, s * 0.88, 0.54, 0.7, 0.006), trim);
  }
  // An upright grille with three broad bars, the bumpers, and the plates left blank.
  add(panel(1, -0.46, 0.46, 0.84, 1.13), trim);
  for (const y of [0.9, 0.985, 1.07]) add(panel(1, -0.44, 0.44, y - 0.018, y + 0.018, 0.028), alloy);
  add(panel(1, -0.5, 0.5, 0.56, 0.7, 0.02), trim);
  add(panel(1, -0.86, 0.86, 0.49, 0.545, 0.03), alloy);
  add(panel(-1, -0.62, 0.62, 1.12, 1.16, 0.016), alloy);
  add(panel(-1, -0.3, 0.3, 0.9, 1.06, 0.004), hollow);
  add(panel(-1, -0.265, 0.265, 0.92, 1.035, 0.014), plate);
  add(panel(-1, -0.64, 0.64, 0.655, 0.663, 0.003), hollow);
  // A glass panel over the front seats, a fin for the aerial, and the rear wiper.
  add(new BoxGeometry(0.98, 0.012, 0.92), glass, [-0.42, 1.9235, 0]);
  add(new BoxGeometry(1.03, 0.008, 0.97), hollow, [-0.42, 1.9215, 0]);
  add(new BoxGeometry(0.17, 0.07, 0.03), trim, [-1.98, 1.955, 0], [0, 0, 0.28]);
  add(new BoxGeometry(0.016, 0.02, 0.46), trim, [-2.395, 1.34, 0.12], [0.12, 0, 0]);
  add(panel(-1, -0.3, 0.3, 0.5, 0.57, 0.05), alloy);
  add(panel(-1, -0.86, 0.86, 0.5, 0.64, 0.035), trim);
  add(new BoxGeometry(0.2, 0.04, 1.24), paint, [-2.27, 1.872, 0]);

  const wheels: Group[] = [];
  const front: Group[] = [];
  for (const x of [AXLE, -AXLE])
    for (const s of [1, -1]) {
      const hub = new Group();
      hub.position.set(x, HUB, s * 0.83);
      hub.scale.setScalar(WHEEL);
      const spin = wheel(rubber, alloy, hollow);
      const face = new Group();
      face.add(spin);
      if (s < 0) face.rotation.y = Math.PI;
      hub.add(face);
      group.add(hub);
      wheels.push(spin);
      if (x > 0) front.push(hub);
    }
  melt(group);
  wheels.forEach(melt);
  return { group, wheels, front, paint, lamps, tails };
}
