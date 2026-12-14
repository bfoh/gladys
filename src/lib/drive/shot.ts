import way from './route.json';

/**
 * The drive to the lodge, as a function of the scroll: for any point of the section (0–1), where the car is,
 * where the camera flies and how late in the day it is. Two things read it: scripts/drive/track.mjs, which hands
 * every frame's camera to Blender, and the page, which hangs its names and turning signs over those frames.
 * Metres from the lodge's pin, x east, z south, y up. True scale throughout.
 */

type Vec3 = [number, number, number];
export type Shot = {
  eye: Vec3;
  target: Vec3;
  /** Degrees, top to bottom. */
  fov: number;
  /** Where the target sits on the screen, 0–1 from the top left. */
  focus: [number, number];
  /** From the eye to the target, metres. */
  range: number;
  car: { x: number; z: number; heading: number; steer: number; travelled: number };
  /** Metres of the route drawn so far. */
  drawn: number;
  /** How far the lodge's big gate stands open, 0–1. */
  open: number;
  /** 0 the middle of the afternoon, 1 the last sun. */
  gold: number;
  /** 0 day, 1 lamplight. */
  night: number;
};

const STEP = 1;
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const ramp = (v: number, from: number, to: number) => {
  const t = clamp01((v - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** A curve through [x, y] points that never overshoots them (Fritsch–Carlson). */
function curve(points: readonly (readonly [number, number])[]): (x: number) => number {
  const n = points.length;
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i += 1) slope.push((points[i + 1][1] - points[i][1]) / (points[i + 1][0] - points[i][0]));
  const m = points.map((_, i) => {
    if (i === 0 || i === n - 1) return 0;
    const [a, b] = [slope[i - 1], slope[i]];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return (x) => {
    if (x <= points[0][0]) return points[0][1];
    if (x >= points[n - 1][0]) return points[n - 1][1];
    let i = 0;
    while (x > points[i + 1][0]) i += 1;
    const h = points[i + 1][0] - points[i][0];
    const t = (x - points[i][0]) / h;
    const [t2, t3] = [t * t, t * t * t];
    return (
      (2 * t3 - 3 * t2 + 1) * points[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * points[i + 1][1] + (t3 - t2) * h * m[i + 1]
    );
  };
}

/** The line the car drives: the route with its corners rounded, kept to the right of the road as in Ghana. */
export class Path {
  readonly x: number[] = [];
  readonly z: number[] = [];
  readonly heading: number[] = [];
  readonly length: number;
  /** Metres along at which the car makes each turn: onto Dumanafo Road, off it, and into the lodge's street. */
  readonly turns: [number, number, number];
  /** The middle of each of those junctions on the ground. */
  readonly junctions: [number, number][];

  constructor() {
    const pts: [number, number][] = [];
    for (let i = 0; i < way.route.length; i += 2) pts.push([way.route[i], way.route[i + 1]]);
    const along = [0];
    for (let i = 1; i < pts.length; i += 1) along.push(along[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const total = along[along.length - 1];
    const at = (s: number): [number, number] => {
      // Past either end the road carries on straight, so rounding does not pull the ends in.
      const i = s <= 0 ? 1 : s >= total ? pts.length - 1 : Math.max(1, along.findIndex((v) => v >= s));
      const t = (s - along[i - 1]) / (along[i] - along[i - 1]);
      return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t];
    };
    const soft = (s: number): [number, number] => {
      let [x, z, w] = [0, 0, 0];
      for (let d = -13; d <= 13; d += 1) {
        const g = Math.exp(-((d / 4.6) ** 2) / 2);
        const p = at(s + d);
        x += p[0] * g;
        z += p[1] * g;
        w += g;
      }
      return [x / w, z / w];
    };
    for (let s = 0; s <= total; s += STEP) {
      const [p, a, b] = [soft(s), soft(s - 2), soft(s + 2)];
      const heading = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const lane = 1.55;
      this.x.push(p[0] - Math.sin(heading) * lane);
      this.z.push(p[1] + Math.cos(heading) * lane);
      const last = this.heading[this.heading.length - 1];
      this.heading.push(last === undefined ? heading : last + Math.atan2(Math.sin(heading - last), Math.cos(heading - last)));
    }
    this.length = (this.x.length - 1) * STEP;
    // The last turn joins two streets of the same class, so the map data does not mark it: find the bend.
    const second = way.corners[1];
    let third = second + 1;
    let most = 0;
    for (let i = second + 2; i < pts.length - 2; i += 1) {
      const turn = (j: number) => Math.atan2(pts[j + 1][1] - pts[j][1], pts[j + 1][0] - pts[j][0]);
      const bend = Math.abs(Math.sin((turn(i) - turn(i - 1)) / 2));
      if (bend > most) [most, third] = [bend, i];
    }
    const corners = [way.corners[0], second, third];
    this.turns = corners.map((i) => along[i]) as [number, number, number];
    this.junctions = corners.map((i) => pts[i]);
  }

  private read(list: number[], s: number): number {
    const i = Math.max(0, Math.min(list.length - 1.0001, s / STEP));
    const k = Math.floor(i);
    return list[k] + (list[k + 1] - list[k]) * (i - k);
  }
  at(s: number) {
    return { x: this.read(this.x, s), z: this.read(this.z, s), heading: this.read(this.heading, s) };
  }
  /** The heading a drone behind the car would hold: the road's, with the corners taken wide. */
  drift(s: number): number {
    let [sum, w] = [0, 0];
    for (let d = -60; d <= 60; d += 3) {
      const g = Math.exp(-((d / 20) ** 2) / 2);
      sum += this.read(this.heading, s + d) * g;
      w += g;
    }
    return sum / w;
  }
}

/** Where each direction begins, as a share of the section: the list beside the film follows these. */
export const STEPS = [0.1, 0.255, 0.335, 0.728] as const;
/** Where a press on each direction brings the scroll. */
export const STEP_STOPS = [0.2, 0.3, 0.69, 0.79] as const;

const DEG = Math.PI / 180;
/** `behind`: 1 looks the way the car is going, 0 holds the map's own view; `aside` swings the camera off that line, in degrees. */
type Keys = readonly (readonly [p: number, range: number, pitch: number, behind: number, aside: number])[];
const WIDE: Keys = [
  [0, 3150, 64, 0, 0],
  [0.09, 2900, 61, 0, 0],
  [0.195, 118, 36, 1, 10],
  [0.255, 88, 33, 1, 8],
  [0.31, 82, 35, 1, 2],
  [0.37, 92, 33, 1, -8],
  [0.43, 190, 37, 1, -10],
  [0.51, 430, 41, 1, -8],
  [0.58, 240, 38, 1, -4],
  [0.645, 92, 35, 1, 0],
  [0.7, 80, 36, 1, 4],
  [0.765, 74, 37, 1, 6],
  [0.81, 70, 34, 1, 12],
  [0.875, 60, 24, 0, -12],
  [0.94, 50, 15, 0, -8],
  [1, 46, 12.5, 0, -6],
];
/** Upright phones stand further back for the same width of road. */
const TALL: Keys = WIDE.map(([p, range, pitch, behind, aside]) => [p, range * (p < 0.15 ? 1.32 : p > 0.85 ? 1.6 : 1.25), pitch + (p > 0.85 ? 1 : 3), behind, aside]);
/** The way the camera looks before it joins the car, in degrees from north towards east. */
const MAP_YAW = { wide: 35, tall: 55 };

export function createDrive() {
  const path = new Path();
  const [one, two, three] = path.turns;
  const stop = path.length - 15.5;
  // Slowly up to every turning, a breath there, and round it; quickly along the open road.
  const travel = curve([
    [0.1, one - 300],
    [0.195, one - 190],
    [0.255, one - 62],
    [0.285, one - 24],
    [0.305, one - 12],
    [0.35, one + 26],
    [0.39, one + 92],
    [0.43, one + 190],
    [0.51, one + (two - one) * 0.5],
    [0.585, two - 270],
    [0.645, two - 72],
    [0.68, two - 22],
    [0.698, two - 11],
    [0.74, two + 24],
    [0.772, three - 30],
    [0.79, three - 11],
    [0.825, three + 14],
    [0.885, stop - 12],
    [0.945, stop],
  ]);
  const keyed = (keys: Keys) => ({
    range: curve(keys.map((k) => [k[0], Math.log(k[1])])),
    pitch: curve(keys.map((k) => [k[0], k[2]])),
    behind: curve(keys.map((k) => [k[0], k[3]])),
    aside: curve(keys.map((k) => [k[0], k[4]])),
  });
  const cameras = { wide: keyed(WIDE), tall: keyed(TALL) };
  /** Degrees from north towards east, kept on one turn so it never spins the long way round. */
  const bearing = (s: number) => path.drift(s) / DEG + 90;

  const shot = (p: number, aspect: number): Shot => {
    const frame = aspect < 1 ? 'tall' : 'wide';
    const cam = cameras[frame];
    const travelled = travel(p);
    const here = path.at(travelled);
    const range = Math.exp(cam.range(p));
    const arrive = ramp(p, 0.82, 0.92);
    const fixed = p < 0.5 ? MAP_YAW[frame] : 0;
    const behind = cam.behind(p);
    // The camera leads the car into a corner a little, as a pilot would.
    const yaw = (fixed * (1 - behind) + bearing(travelled + 9) * behind + cam.aside(p)) * DEG;
    const pitch = cam.pitch(p) * DEG;

    // From the middle of the whole way to the road ahead of the car, then to the lodge's gate. The aim moves
    // in step with the range, so the car crosses the screen evenly and never leaves it.
    const far = Math.exp(cam.range(0.09));
    const near = Math.exp(cam.range(0.195));
    const close = p >= 0.195 ? 1 : clamp01((far - range) / (far - near));
    const middle = frame === 'wide' ? [-860, 110] : [-760, 150];
    const ahead = path.at(Math.min(stop, travelled + range * 0.14));
    const gate = frame === 'wide' ? [5.6, -1] : [4, -1];
    const tx = (middle[0] + (ahead.x - middle[0]) * close) * (1 - arrive) + gate[0] * arrive;
    const tz = (middle[1] + (ahead.z - middle[1]) * close) * (1 - arrive) + gate[1] * arrive;
    const ty = 1 + 3.2 * arrive;

    const flat = Math.cos(pitch) * range;
    const eye: Vec3 = [tx - Math.sin(yaw) * flat, ty + Math.sin(pitch) * range, tz + Math.cos(yaw) * flat];
    const bend = path.at(travelled + 5).heading - path.at(travelled - 1).heading;
    return {
      eye,
      target: [tx, ty, tz],
      fov: 30,
      focus: frame === 'tall' ? [0.5, 0.45] : [FOCUS, 0.5],
      range,
      car: { ...here, steer: Math.max(-0.55, Math.min(0.55, bend * 0.9)), travelled },
      drawn: (path.length - 11) * ramp(p, 0.008, 0.085),
      open: ramp(p, 0.86, 0.94),
      ...hourAt(p),
    };
  };
  return { path, shot, travel };
}
export type Drive = ReturnType<typeof createDrive>;

/** The words stand to the left of the film on a wide screen, so it looks to the right of its middle. */
export const FOCUS = 0.64;
/** The shapes the film was made in: scripts/drive/track.mjs. */
export const FRAME = { d: { width: 1600, height: 1000, count: 250 }, m: { width: 720, height: 1280, count: 170 } } as const;

/** Where a point of the model lands on a picture `aspect` wide: 0–1 from the top left, or null behind the camera. */
export function project(shot: Shot, aspect: number, [x, y, z]: Vec3): [number, number] | null {
  const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const f = sub(shot.target, shot.eye).map((v) => v / shot.range) as Vec3;
  const r: Vec3 = [-f[2], 0, f[0]];
  const rl = Math.hypot(r[0], r[2]);
  r[0] /= rl;
  r[2] /= rl;
  const u: Vec3 = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const d = sub([x, y, z], shot.eye);
  const depth = dot(d, f);
  if (depth < 1) return null;
  const k = 1 / (Math.tan((shot.fov * DEG) / 2) * depth);
  return [shot.focus[0] + (dot(d, r) * k) / aspect / 2, shot.focus[1] - (dot(d, u) * k) / 2];
}

/** How late it is at any point of the drive. */
export const hourAt = (p: number) => ({ gold: ramp(p, 0.3, 0.68), night: ramp(p, 0.69, 0.86) });

/** The paper's colour through the day: ivory, late sun, a warm dusk, then the deep wine of the lit page. */
const HOURS: readonly (readonly [number, number, number])[] = [[245, 239, 230], [243, 223, 196], [104, 56, 62], [50, 19, 28]];
export function paperAt({ gold, night }: Pick<Shot, 'gold' | 'night'>): string {
  const blend = (a: readonly number[], b: readonly number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);
  const day = blend(HOURS[0], HOURS[1], gold);
  const now = night < 0.5 ? blend(day, HOURS[2], night * 2) : blend(HOURS[2], HOURS[3], night * 2 - 1);
  return `rgb(${now.map(Math.round).join(', ')})`;
}
