/**
 * The drive to the lodge, as a function of the scroll: for any point of the section (0–1), where the car is,
 * where the camera stands and how late in the day it is. No three.js in here, so the page can place its own
 * labels over the pictures it shows where live 3D is not available.
 */

export type Town = {
  route: number[];
  corners: number[];
  streets: number[][];
  houses: number[];
  trees: number[];
};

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
  car: { x: number; z: number; heading: number; size: number; steer: number; lean: number; travelled: number };
  /** Metres of the route drawn so far. */
  drawn: number;
  /** 0 noon, 1 the last sun. */
  gold: number;
  /** 0 day, 1 lamplight. */
  night: number;
  /** 0–1 as the car pulls up and the lodge takes over. */
  arrive: number;
};

const STEP = 2;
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
  /** Metres along at which the car has made each turn: onto Dumanafo Road, off it, and into the lodge's street. */
  readonly turns: [number, number, number];

  constructor(town: Town) {
    const pts: [number, number][] = [];
    for (let i = 0; i < town.route.length; i += 2) pts.push([town.route[i] / 10, town.route[i + 1] / 10]);
    const along = [0];
    for (let i = 1; i < pts.length; i += 1) along.push(along[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const total = along[along.length - 1];
    const at = (s: number): [number, number] => {
      // Past either end the road carries on straight, so rounding does not pull the ends in.
      const i = s <= 0 ? 1 : s >= total ? pts.length - 1 : along.findIndex((v) => v >= s);
      const t = (s - along[i - 1]) / (along[i] - along[i - 1]);
      return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t];
    };
    const soft = (s: number): [number, number] => {
      let [x, z, w] = [0, 0, 0];
      for (let d = -18; d <= 18; d += 2) {
        const g = Math.exp(-((d / 7.5) ** 2) / 2);
        const p = at(s + d);
        x += p[0] * g;
        z += p[1] * g;
        w += g;
      }
      return [x / w, z / w];
    };
    for (let s = 0; s <= total; s += STEP) {
      const [p, a, b] = [soft(s), soft(s - 3), soft(s + 3)];
      const heading = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const lane = 2.6;
      this.x.push(p[0] - Math.sin(heading) * lane);
      this.z.push(p[1] + Math.cos(heading) * lane);
      const last = this.heading[this.heading.length - 1];
      this.heading.push(last === undefined ? heading : last + Math.atan2(Math.sin(heading - last), Math.cos(heading - last)));
    }
    this.length = (this.x.length - 1) * STEP;
    // The last turn joins two streets of the same class, so the map data does not mark it: find the bend.
    const second = along[town.corners[1]];
    let third = second + 40;
    let most = 0;
    for (let s = second + 40; s < total - 20; s += STEP) {
      const i = Math.round(s / STEP);
      const bend = Math.abs((this.heading[i + 5] ?? this.heading[i]) - this.heading[i - 5]);
      if (bend > most) [most, third] = [bend, s];
    }
    this.turns = [along[town.corners[0]], second, third];
  }

  private read(list: number[], s: number): number {
    const i = Math.max(0, Math.min(list.length - 1.0001, s / STEP));
    const k = Math.floor(i);
    return list[k] + (list[k + 1] - list[k]) * (i - k);
  }
  at(s: number) {
    return { x: this.read(this.x, s), z: this.read(this.z, s), heading: this.read(this.heading, s) };
  }
}

/** Where each direction begins, as a share of the section: the list beside the map follows these. */
export const STEPS = [0.1, 0.335, 0.69, 0.835] as const;
/** Where a press on each direction brings the scroll. */
export const STEP_STOPS = [0.2, 0.375, 0.765, 0.97] as const;

const DEG = Math.PI / 180;
type Keys = readonly (readonly [p: number, range: number, pitch: number, yaw: number])[];
/** Yaw is the way the camera looks, in degrees from north towards east; pitch is how far it looks down. */
const WIDE: Keys = [
  [0, 3250, 63, 35],
  [0.1, 3000, 60, 35],
  [0.215, 215, 33, 30],
  [0.34, 165, 31, 46],
  [0.43, 330, 35, 60],
  [0.6, 360, 34, 64],
  [0.7, 210, 31, 50],
  [0.775, 150, 30, 20],
  [0.86, 120, 25, -8],
  [0.94, 92, 14, -15],
  [1, 84, 12, -18],
];
/** Upright phones: the first view looks up the road, so the whole drive fits a tall screen. */
const TALL: Keys = [
  [0, 4250, 63, 55],
  [0.1, 3900, 60, 55],
  [0.215, 290, 36, 40],
  [0.34, 230, 34, 48],
  [0.43, 430, 38, 62],
  [0.6, 460, 37, 64],
  [0.7, 290, 34, 50],
  [0.775, 215, 33, 18],
  [0.86, 170, 27, -8],
  [0.94, 162, 15, -17],
  [1, 152, 13, -19],
];

/** `beside`: the words stand to the left of the scene, so it looks to the right of the middle. */
export function createDrive(town: Town, beside = true) {
  const path = new Path(town);
  const [one, two, three] = path.turns;
  const stop = path.length - 30;
  const travel = curve([
    [0.13, 0],
    [0.2, 110],
    [0.335, one - 26],
    [0.385, one + 60],
    [0.55, one + (two - one) * 0.52],
    [0.7, two - 130],
    [0.755, two - 8],
    [0.79, two + 34],
    [0.845, three - 4],
    [0.93, stop],
  ]);
  const keyed = (keys: Keys) => ({
    range: curve(keys.map((k) => [k[0], Math.log(k[1])])),
    pitch: curve(keys.map((k) => [k[0], k[2]])),
    yaw: curve(keys.map((k) => [k[0], k[3]])),
  });
  const cameras = { wide: keyed(WIDE), tall: keyed(TALL) };

  const shot = (p: number, aspect: number): Shot => {
    const frame = aspect < 1 ? 'tall' : 'wide';
    const cam = cameras[frame];
    const travelled = travel(p);
    const here = path.at(travelled);
    // Squarer screens stand further back, so nothing is lost at the sides.
    const range = Math.exp(cam.range(p)) * (frame === 'wide' ? Math.max(1, 1.55 / aspect, aspect / 1.85) : Math.max(1, 0.56 / aspect));
    const [pitch, yaw] = [cam.pitch(p) * DEG, cam.yaw(p) * DEG];
    const arrive = ramp(p, 0.86, 0.96);

    // From the middle of the drive to the car, then a little ahead of it, then to the lodge's gate.
    // The aim moves in step with the range, so the car crosses the screen evenly and never leaves it.
    const [far, nearer] = [Math.exp(cam.range(0.1)), Math.exp(cam.range(0.34))];
    const close = p >= 0.34 ? 1 : clamp01((far - Math.exp(cam.range(p))) / (far - nearer));
    const middle = frame === 'wide' ? [-1050, 160] : [-950, 190];
    const ahead = path.at(Math.min(stop, travelled + range * 0.1));
    const gate = frame === 'wide' ? [8.5, 6] : [12.5, 6];
    const tx = (middle[0] + (ahead.x - middle[0]) * close) * (1 - arrive) + gate[0] * arrive;
    const tz = (middle[1] + (ahead.z - middle[1]) * close) * (1 - arrive) + gate[1] * arrive;
    const ty = 2 + 6.2 * arrive;

    const flat = Math.cos(pitch) * range;
    const eye: Vec3 = [tx - Math.sin(yaw) * flat, ty + Math.sin(pitch) * range, tz + Math.cos(yaw) * flat];

    const bend = path.at(travelled + 7).heading - path.at(travelled - 1).heading;
    // The car is drawn far larger than life from above, and settles to the model's scale at the gate.
    const size = Math.min(27, 1.15 + range / 62) * (1 - 0.2 * arrive);
    return {
      eye,
      target: [tx, ty, tz],
      fov: 30,
      focus: frame === 'tall' ? [0.5, 0.43] : beside ? [0.665, 0.5 - 0.02 * arrive] : [0.5, 0.45],
      range,
      car: { ...here, size, steer: Math.max(-0.5, Math.min(0.5, bend * 1.1)), lean: Math.max(-0.05, Math.min(0.05, -bend * 0.09)), travelled },
      drawn: (path.length - 10) * ramp(p, 0.01, 0.12),
      ...hourAt(p),
      arrive,
    };
  };
  return { path, shot };
}
export type Drive = ReturnType<typeof createDrive>;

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
export const hourAt = (p: number) => ({ gold: ramp(p, 0.2, 0.5), night: ramp(p, 0.49, 0.57) });

/** The paper's colour through the day: ivory, late sun, a warm dusk, then the deep wine of the lit page. */
const HOURS: readonly (readonly [number, number, number])[] = [[245, 239, 230], [243, 223, 196], [150, 94, 95], [50, 19, 28]];
export function paperAt({ gold, night }: Pick<Shot, 'gold' | 'night'>): string {
  const blend = (a: readonly number[], b: readonly number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);
  const day = blend(HOURS[0], HOURS[1], gold);
  const now = night < 0.5 ? blend(day, HOURS[2], night * 2) : blend(HOURS[2], HOURS[3], night * 2 - 1);
  return `rgb(${now.map(Math.round).join(', ')})`;
}
