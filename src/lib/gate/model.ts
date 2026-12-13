/**
 * The lodge's gate as a small measured model, drawn from reference/property-original.jpeg.
 * One set of sizes and one camera: the static drawing, the swinging leaf and the close-ups all
 * read from here. Units are roughly centimetres, judged by eye from the photograph (not surveyed).
 * x runs along the wall, y runs into the compound, z is up.
 */
export type V3 = readonly [number, number, number];
export type V2 = readonly [number, number];

const RAD = Math.PI / 180;
/** The viewer stands in front of the gate and to its left, a little above eye level. */
const AZIMUTH = 27 * RAD;
const ELEVATION = 17 * RAD;
const [ca, sa, ce, se] = [Math.cos(AZIMUTH), Math.sin(AZIMUTH), Math.cos(ELEVATION), Math.sin(ELEVATION)];

export const project = ([x, y, z]: V3): V2 => [x * ca - y * sa, -(z * ce + (x * sa + y * ca) * se)];

export const POST = { w: 60, h: 226, left: 0, right: 172 } as const;
export const WALL = { y0: 17, y1: 43, h: 168, left: -92, right: 322 } as const;
export const BASE = { x0: -108, x1: 338, y0: -56, y1: 178, t: 9 } as const;
export const LEAF = { w: 108, h: 196, z: 4, t: 5, y: 51 } as const;
/** Top of the three mouldings: where a lamp stands. */
export const CAP_H = 25;
export const LAMP = { z: POST.h + CAP_H, h: 33, r: 13 } as const;

/** Fully open (just past square to the wall), and the angle at which the leaf squarely faces the viewer. */
export const OPEN = 100;
export const FACING = 27;

const n = (v: number) => Math.round(v * 100) / 100;
export const pt = (p: V2) => `${n(p[0])} ${n(p[1])}`;
export const poly = (points: readonly V3[]) => `M${points.map((p) => pt(project(p))).join('L')}Z`;

/** SVG matrix that lays flat art (u right, v down, in units) onto the plane at `o`. */
export function planeMatrix(o: V3, u: V3, v: V3): string {
  const [ox, oy] = project(o);
  const [ux, uy] = project(u);
  const [vx, vy] = project(v);
  return `matrix(${[ux, uy, vx, vy, ox, oy].map((k) => Math.round(k * 1e4) / 1e4).join(' ')})`;
}

const HINGE_X = POST.right - 2;

/** Everything about the leaf that changes with its angle (degrees from shut). */
export function leafAt(angle: number) {
  const a = angle * RAD;
  // Along the leaf from its hinge, and its thickness direction (into the compound when shut).
  const d: V2 = [-Math.cos(a), Math.sin(a)];
  const back: V2 = [Math.sin(a), Math.cos(a)];
  const at = (along: number, z: number, deep = 0): V3 => [
    HINGE_X + d[0] * along + back[0] * deep,
    LEAF.y + d[1] * along + back[1] * deep,
    z,
  ];
  const top = LEAF.z + LEAF.h;
  return {
    face: planeMatrix(at(LEAF.w, top), [-d[0], -d[1], 0], [0, 0, -1]),
    top: poly([at(0, top), at(LEAF.w, top), at(LEAF.w, top, LEAF.t), at(0, top, LEAF.t)]),
    edge: poly([at(LEAF.w, LEAF.z), at(LEAF.w, top), at(LEAF.w, top, LEAF.t), at(LEAF.w, LEAF.z, LEAF.t)]),
    /** The free edge only faces the viewer until the leaf passes square-on. */
    edgeShown: angle < FACING,
    /** 0 when the face is square to the viewer, towards 1 as it turns away. */
    shade: 1 - Math.cos((angle - FACING) * RAD),
    foot: `M${pt(project(at(0, 0)))}L${pt(project(at(LEAF.w, 0)))}`,
  };
}

/** The path the free edge sweeps across the paving, as a plan would draw it. */
export function swingArc(): string {
  const points: string[] = [];
  for (let a = 0; a <= OPEN; a += 2) {
    const r = a * RAD;
    points.push(pt(project([HINGE_X - Math.cos(r) * LEAF.w, LEAF.y + Math.sin(r) * LEAF.w, 0])));
  }
  return `M${points.join('L')}`;
}

/** The drawing's frame: the base and the lamps' glow, with a little air. */
export const VIEW = (() => {
  const { x0, x1, y0, y1 } = BASE;
  const xs = [project([x0, y1, 0])[0], project([x1, y0, 0])[0]];
  const x = Math.min(...xs) - 18;
  const y = project([POST.right + POST.w / 2, POST.w / 2, LAMP.z + LAMP.h])[1] - 44;
  return { x, y, w: Math.max(...xs) + 18 - x, h: project([x0, y0, -16])[1] + 22 - y };
})();

export const lampAt = (side: 'left' | 'right'): V2 => project([POST[side] + POST.w / 2, POST.w / 2, LAMP.z]);

/* ---------- Looking closer ---------- */

export type PartId = 'lamp' | 'cap' | 'ornament' | 'spears';

/** What the drawing centres on for each part, how far it moves in, and where the leaf should be. */
export const CLOSER: Record<PartId, { at: V2; zoom: number; angle?: number }> = (() => {
  const onLeaf = (along: number, z: number): V2 => {
    const a = FACING * RAD;
    return project([HINGE_X - Math.cos(a) * along, LEAF.y + Math.sin(a) * along, z]);
  };
  const [lx, ly] = lampAt('left');
  return {
    lamp: { at: [lx, ly - 14], zoom: 4.6 },
    cap: { at: project([6, 0, POST.h + 8]), zoom: 4 },
    ornament: { at: onLeaf(73, 91), zoom: 3.9, angle: FACING },
    spears: { at: onLeaf(54, LEAF.z + LEAF.h + 2), zoom: 3.9, angle: FACING },
  };
})();
