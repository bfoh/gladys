import { BASE, CAP_H, LAMP, LEAF, POST, WALL, planeMatrix, poly, project, pt, type V3 } from './model';

/**
 * The parts of the drawing that never move, as SVG markup, worked out once on the server.
 * Painted back to front: base, right wall, right post, (leaf), left post, left wall.
 */
const face = (cls: string, points: readonly V3[]) => `<path class="${cls}" d="${poly(points)}"/>`;
const line = (cls: string, points: readonly V3[]) => `<path class="${cls}" d="M${points.map((p) => pt(project(p))).join('L')}"/>`;
const group = (cls: string, inner: string) => `<g class="${cls}">${inner}</g>`;

type Box = { x0: number; x1: number; y0: number; y1: number };

const front = (b: Box, z0: number, z1: number, cls = 'f-front') =>
  face(cls, [[b.x0, b.y0, z0], [b.x1, b.y0, z0], [b.x1, b.y0, z1], [b.x0, b.y0, z1]]);
const side = (b: Box, z0: number, z1: number, cls = 'f-side') =>
  face(cls, [[b.x0, b.y0, z0], [b.x0, b.y1, z0], [b.x0, b.y1, z1], [b.x0, b.y0, z1]]);
const lid = (b: Box, z: number, cls = 'f-top') =>
  face(cls, [[b.x0, b.y0, z], [b.x1, b.y0, z], [b.x1, b.y1, z], [b.x0, b.y1, z]]);
const grow = (b: Box, o: number): Box => ({ x0: b.x0 - o, x1: b.x1 + o, y0: b.y0 - o, y1: b.y1 + o });

/** Engraver's shading on a face turned from the light: upright rules from edge to edge. */
function rules(b: Box, z0: number, z1: number, step: number): string {
  let out = '';
  for (let y = b.y0 + step; y < b.y1 - 0.5; y += step) out += line('l-faint', [[b.x0, y, z0], [b.x0, y, z1]]);
  return out;
}

/** One rounded moulding running round a box: a half-round in section, mitred at the corners. */
function moulding(b: Box, z0: number, h: number, out: number, round: number, ends = true): string {
  const steps = 8;
  const ring = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const g = ends ? grow(b, out + round * Math.sin(Math.PI * t)) : { ...grow(b, out + round * Math.sin(Math.PI * t)), x0: b.x0, x1: b.x1 };
    return { g, z: z0 + h * t };
  });
  const along = (pick: (g: Box, z: number) => V3) => ring.map(({ g, z }) => pick(g, z));
  const a = along((g, z) => [g.x0, g.y0, z]);
  const r = along((g, z) => [g.x1, g.y0, z]);
  const l = along((g, z) => [g.x0, g.y1, z]);
  const at = (i: number) => ring[i];
  const course = (i: number, cls: string) => {
    const { g, z } = at(i);
    return line(cls, [[g.x0, g.y1, z], [g.x0, g.y0, z], [g.x1, g.y0, z]]);
  };
  return (
    face('f-front', [...a, ...[...r].reverse()]) +
    face('f-side', [...a, ...[...l].reverse()]) +
    course(6, 'l-light') +
    course(2, 'l-faint') +
    course(1, 'l-faint')
  );
}

function cap(b: Box, z: number): string {
  const top = grow(b, 5);
  return (
    moulding(b, z, 7, 1.5, 2.6) +
    moulding(b, z + 7.6, 7.4, 3, 2.8) +
    moulding(b, z + 15.6, 8, 4.4, 3) +
    lid(top, z + CAP_H - 1) +
    lid(grow(b, 2.4), z + CAP_H - 0.6, 'f-top f-inset')
  );
}

function post(x: number): string {
  const b: Box = { x0: x, x1: x + POST.w, y0: 0, y1: POST.w };
  const foot = grow(b, 3);
  return (
    front(foot, 0, 13) + side(foot, 0, 13) + rules(foot, 0, 13, 5) + lid(foot, 13) +
    front(b, 13, POST.h) + side(b, 13, POST.h) + rules(b, 13, POST.h, 4) +
    // The light rakes the front: a pale edge on the near corner, a rule under the cap.
    line('l-light', [[b.x0 + 1.6, b.y0, 13], [b.x0 + 1.6, b.y0, POST.h]]) +
    line('l-faint', [[b.x0, b.y0, POST.h - 5], [b.x1, b.y0, POST.h - 5]]) +
    cap(b, POST.h) +
    group('spill', lid(grow(b, 4.9), LAMP.z - 1, 'f-spill') + front(b, POST.h - 74, POST.h, 'f-fall'))
  );
}

function wall(x0: number, x1: number, cut: boolean): string {
  const b: Box = { x0, x1, y0: WALL.y0, y1: WALL.y1 };
  const foot: Box = { ...b, y0: b.y0 - 3 };
  let out = front(foot, 0, 11) + lid({ ...foot, y1: b.y0 }, 11) + front(b, 11, WALL.h);
  // A sunk panel, edged where the render steps back from the capping.
  out += `<path class="l-faint f-none" d="${poly([[x0 + 10, b.y0, 22], [x1 - 10, b.y0, 22], [x1 - 10, b.y0, WALL.h - 12], [x0 + 10, b.y0, WALL.h - 12]])}"/>`;
  if (cut) {
    // Where the drawing stops, the wall is cut: section hatching, as on an architect's sheet.
    out += side(b, 0, WALL.h, 'f-cut');
    const d = b.y1 - b.y0;
    for (let z = -d; z < WALL.h; z += 6) {
      const z0 = Math.max(0, z);
      const z1 = Math.min(WALL.h, z + d);
      if (z1 - z0 < 1) continue;
      out += line('l-faint', [[x0, b.y0 + (z0 - z), z0], [x0, b.y0 + (z1 - z), z1]]);
    }
  }
  out += moulding(b, WALL.h, 8, 1.5, 2.6, false) + moulding(b, WALL.h + 8.6, 9, 3.4, 3, false);
  if (cut) {
    const end: V3[] = [];
    for (const [z, h, o, r] of [[WALL.h, 8, 1.5, 2.6], [WALL.h + 8.6, 9, 3.4, 3]] as const) {
      for (let i = 0; i <= 8; i += 1) end.push([x0, b.y0 - o - r * Math.sin((Math.PI * i) / 8), z + (h * i) / 8]);
    }
    out += face('f-cut', [...end, [x0, b.y1 + 3.4, WALL.h + 17.6], [x0, b.y1, WALL.h]]);
  }
  return out + lid({ ...b, y0: b.y0 - 3.4, y1: b.y1 + 3.4 }, WALL.h + 17.6);
}

/** The model's base: a thick sheet with a stepped edge, a paved way through the gate and a plain yard. */
function base(): string {
  const b: Box = BASE;
  const lower = grow(b, 5);
  const t = BASE.t;
  let out =
    front(lower, -t - 6, -t) + side(lower, -t - 6, -t) + lid(lower, -t) +
    front(b, -t, 0) + side(b, -t, 0) + lid(b, 0, 'f-yard');
  const g = grow(b, -6);
  out += `<path class="l-faint f-none" d="${poly([[g.x0, g.y0, 0], [g.x1, g.y0, 0], [g.x1, g.y1, 0], [g.x0, g.y1, 0]])}"/>`;

  // Paving, laid in running bond between two kerbs, the width of the opening.
  const x0 = POST.w;
  const x1 = POST.right;
  out += lid({ x0: x0 - 5, x1: x1 + 5, y0: b.y0, y1: b.y1 }, 0, 'f-kerb');
  out += lid({ x0, x1, y0: b.y0, y1: b.y1 }, 0, 'f-paving');
  const rows = Math.round((b.y1 - b.y0) / 11.3);
  const deep = (b.y1 - b.y0) / rows;
  let joints = '';
  for (let i = 0; i < rows; i += 1) {
    const y = b.y0 + i * deep;
    if (i) joints += `M${pt(project([x0, y, 0]))}L${pt(project([x1, y, 0]))}`;
    for (let x = x0 + (i % 2 ? 14 : 28); x < x1 - 1; x += 28) joints += `M${pt(project([x, y, 0]))}L${pt(project([x, y + deep, 0]))}`;
  }
  out += `<path class="l-joint" d="${joints}"/>`;

  // Afternoon shade from the wall and posts, gone once the lamps are the only light.
  const reach = (h: number): [number, number] => [h * 0.36, h * 0.3];
  const cast = (x: number, w: number, y: number, h: number) => {
    const [dx, dy] = reach(h);
    return poly([[x, y, 0], [x + w, y, 0], [Math.min(x + w + dx, b.x1), Math.min(y + dy, b.y1), 0], [Math.min(x + dx, b.x1), Math.min(y + dy, b.y1), 0]]);
  };
  out += `<path class="shade" d="${cast(WALL.left, POST.left - WALL.left, WALL.y1, WALL.h)}${cast(0, POST.w, POST.w, POST.h)}${cast(POST.right, POST.w, POST.w, POST.h)}${cast(POST.right + POST.w, WALL.right - POST.right - POST.w, WALL.y1, WALL.h)}"/>`;
  // Lamplight on the paving.
  const pool = planeMatrix([(x0 + x1) / 2, -12, 0], [1, 0, 0], [0, 1, 0]);
  return `${out}<circle class="pool" r="104" transform="${pool}" fill="url(#gate-pool)" clip-path="url(#gate-ground)"/>`;
}

export const groundClip = poly([[BASE.x0, BASE.y0, 0], [BASE.x1, BASE.y0, 0], [BASE.x1, BASE.y1, 0], [BASE.x0, BASE.y1, 0]]);

/** The egg lamp, around its own foot at (0, 0): amber glass over a visible bulb, on a dark socket. */
export function lamp(): string {
  const { h, r } = LAMP;
  // Blunt at the foot, drawn to a soft point at the top, as in the photograph.
  const egg = `M${-r * 0.5} -3C${-r * 0.92} ${-h * 0.18} ${-r * 1.12} ${-h * 0.5} ${-r * 0.72} ${-h * 0.76}C${-r * 0.5} ${-h * 0.92} ${-r * 0.24} ${-h} 0 ${-h}C${r * 0.24} ${-h} ${r * 0.5} ${-h * 0.92} ${r * 0.72} ${-h * 0.76}C${r * 1.12} ${-h * 0.5} ${r * 0.92} ${-h * 0.18} ${r * 0.5} -3Z`;
  return (
    '<ellipse class="lamp-foot" cx="0" cy="-.4" rx="8.4" ry="2.6"/>' +
    '<path class="lamp-foot" d="M-6.8 -1.2V-4.2A6.8 2 0 0 1 6.8 -4.2V-1.2A6.8 2 0 0 1 -6.8 -1.2Z"/>' +
    `<path class="glass-back" d="${egg}"/>` +
    // Screw cap with its threads, then the bulb and its filament.
    '<path class="bulb-cap" d="M-2.7 -4.4H2.7V-9.6H-2.7Z"/><path class="l-thread" d="M-2.7 -5.6L2.7 -6.2M-2.7 -7L2.7 -7.6M-2.7 -8.4L2.7 -9"/>' +
    '<path class="bulb" d="M-2.6 -9.6C-2.6 -12.4 -5.9 -13.6 -5.9 -18A5.9 5.9 0 0 1 5.9 -18C5.9 -13.6 2.6 -12.4 2.6 -9.6Z"/>' +
    '<path class="filament" d="M-1.4 -10V-15.4L-2.8 -18.4L-1.2 -17L0 -19L1.2 -17L2.8 -18.4L1.4 -15.4V-10"/>' +
    `<path class="glass" d="${egg}"/>` +
    `<path class="glint" d="M${-r * 0.72} ${-h * 0.3}C${-r * 0.86} ${-h * 0.5} ${-r * 0.7} ${-h * 0.7} ${-r * 0.42} ${-h * 0.84}"/>` +
    `<path class="glint glint--small" d="M${r * 0.66} ${-h * 0.24}C${r * 0.76} ${-h * 0.36} ${r * 0.76} ${-h * 0.44} ${r * 0.72} ${-h * 0.52}"/>`
  );
}

/* ---------- The leaf: flat art in its own plane, u from the free edge, v down from the top ---------- */

/** A quarter of the scrollwork, growing up and right from the centre; the other three are its mirrors. */
const SCROLL =
  // The stem: an S that swells as it leaves the knot and ends in a curl.
  'M0 -2.2C2.6 -4.6 3 -7.2 3.2 -10C3.5 -14.4 5.4 -18.4 9.4 -20.2C12.8 -21.7 16.2 -20 16.2 -16.9C16.2 -14.5 14.1 -13.2 12.3 -14C11 -14.6 10.8 -16.2 11.8 -17C10.2 -17.2 8.6 -15.8 8 -13.6C7.2 -10.6 7.2 -6.8 4.6 -3.8C3.2 -2.2 1.6 -1 0 -.6Z' +
  // Leaves springing from it: outward, upward, and one back towards the middle.
  'M6.9 -10.2C9.2 -11.6 12 -11.2 13.6 -9.4C12 -9.6 11.2 -9 10.4 -7.8C9.4 -6.4 7.4 -6.4 6.2 -7.2Z' +
  'M8.2 -19.6C7.6 -22.2 8.6 -24.8 11.2 -26C10.8 -24.4 11.4 -23.4 12.6 -22.6C13.4 -22 13.6 -21.2 13.2 -20.6C11.6 -21 9.8 -20.6 8.2 -19.6Z' +
  'M3.6 -13.4C1.8 -14.2 .8 -16 1.2 -18.2C2 -17 3 -16.8 4.2 -17C4.4 -16 4 -14.6 3.6 -13.4Z' +
  'M15.8 -18.8C17.6 -19.4 19.2 -18.8 20 -17.2C18.8 -17.4 18 -17 17.2 -16C16.8 -16.8 16.4 -17.8 15.8 -18.8Z';

const FOUR = ['', 'scale(-1 1)', 'scale(1 -1)', 'scale(-1 -1)'];

export const ORNAMENT = { u: 35, v: 109 } as const;

function spear(u: number): string {
  return (
    `<g transform="translate(${u} 0)"><path class="gilt" d="M-1 0V-4.4H1V0ZM-2.5 -4.4H2.5V-6H-2.5Z"/>` +
    '<path class="gilt" d="M0 -22C1.4 -17.4 3.9 -14.6 3.9 -11.4C3.9 -8.8 2 -7.4 1.1 -6H-1.1C-2 -7.4 -3.9 -8.8 -3.9 -11.4C-3.9 -14.6 -1.4 -17.4 0 -22Z"/>' +
    '<path class="gilt-line" d="M0 -20V-7"/></g>'
  );
}

function leaf(): string {
  const { w, h } = LEAF;
  const rail = (v: number, t: number) => `<rect class="iron" x="0" y="${v}" width="${w}" height="${t}"/><path class="iron-light" d="M0 ${v + 0.9}H${w}"/>`;
  let out = [12, 40, 68, 96].map(spear).join('');
  out += `<rect class="iron" width="${w}" height="${h}"/>`;

  // Head: three broad slats over perforated sheet.
  out += `<rect x="5" y="7" width="${w - 10}" height="50" fill="url(#gate-mesh)"/>`;
  for (const v of [13, 28, 43]) {
    out += `<rect class="iron-slat" x="4" y="${v}" width="${w - 8}" height="9.5"/><path class="iron-light" d="M4 ${v + 1.6}H${w - 4}"/><path class="iron-dark" d="M4 ${v + 8}H${w - 4}"/>`;
  }
  out += rail(0, 6) + rail(57, 8);

  // Waist: the gilded panel, and the ribbed one beside it.
  out += '<rect class="iron-sunk" x="6" y="68" width="58" height="82"/><rect class="iron-edge" x="9.5" y="71.5" width="51" height="75"/><rect class="iron-edge iron-edge--fine" x="11.5" y="73.5" width="47" height="71"/>';
  out += '<rect class="iron-sunk" x="69" y="68" width="33" height="82"/>';
  for (let u = 72; u <= 99; u += 4.5) out += `<path class="iron-light" d="M${u} 69V149"/><path class="iron-dark" d="M${u + 1.4} 69V149"/>`;
  out += rail(150, 7);

  // Foot: quilted sheet, every lozenge raised to a point.
  out += `<rect x="5" y="157" width="${w - 10}" height="${h - 163}" fill="url(#gate-quilt)"/>` + rail(h - 6, 6);
  out += `<rect class="iron-edge" x=".6" y=".6" width="${w - 1.2}" height="${h - 1.2}"/><path class="iron-light" d="M4.4 6V${h - 6}M${w - 4.4} 6V${h - 6}"/>`;

  // Black ironwork behind the gilding, then the gilding.
  const iron = FOUR.map((t) => `<path transform="${t}" d="M0 -3C5 -5 18 -3 18.6 -11C19 -16.4 12.6 -17.4 12 -13C11.6 -10.2 15 -9.6 15.4 -11.6M2 -27C9 -33 19 -31 20 -24C20.6 -19.6 15.4 -18.6 15 -22"/>`).join('');
  const gold = FOUR.map((t) => `<path class="gilt" transform="${t}" d="${SCROLL}"/>`).join('');
  const vein = FOUR.map((t) => `<path class="gilt-line" transform="${t}" d="M1.4 -3.4C4.4 -6.4 4.8 -10 5.4 -13.2C6 -16.4 8 -18.8 10.8 -19.4C13.2 -19.8 14.8 -18.4 14.6 -16.8M8 -8.6C9.4 -8.4 11 -9.6 12 -9.8M10 -21.4C9.8 -23 10 -24 10.6 -25"/>`).join('');
  out += `<g transform="translate(${ORNAMENT.u} ${ORNAMENT.v})"><g class="iron-scroll">${iron}</g>${gold}${vein}<path class="gilt" d="M0 -4.4C2.2 -3 2.6 -1.4 2.6 0S2.2 3 0 4.4C-2.2 3 -2.6 1.4 -2.6 0S-2.2 -3 0 -4.4Z"/><circle class="gilt-line" r="1.2"/></g>`;
  return out;
}

/** Three barrel hinges on the right-hand post. */
function hinges(): string {
  return [34, 104, 172]
    .map((z) => {
      const [x, y] = project([POST.right - 1.2, LEAF.y, z]);
      return `<path class="hinge" d="M${(x - 2).toFixed(2)} ${y.toFixed(2)}v-11a2 .8 0 0 1 4 0v11a2 .8 0 0 1 -4 0Z"/><path class="iron-light" d="M${(x - 2).toFixed(2)} ${(y - 5.4).toFixed(2)}h4"/>`;
    })
    .join('');
}

export const backArt = base() + wall(POST.right + POST.w, WALL.right, false) + post(POST.right) + hinges();
export const frontArt = post(POST.left) + wall(WALL.left, POST.left, true);
export const leafArt = leaf();
export const lampArt = lamp();
