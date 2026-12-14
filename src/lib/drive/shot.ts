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
  /** How far the arrows on the line have run ahead of their places on the road, metres. */
  flow: number;
  /** How far the lodge's big gate stands open, 0–1. */
  open: number;
  /** The car's brake lights, and its lamps: both 0–1. */
  brake: number;
  lamps: number;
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
  /** Metres along at which it turns in at the gate, passes it, and stands parked. */
  readonly entry: number;
  readonly gate: number;
  readonly parked: number;
  /** The middle of each of those junctions on the ground. */
  readonly junctions: [number, number][];

  constructor() {
    const pts: [number, number][] = [];
    for (let i = 0; i < way.route.length; i += 2) pts.push([way.route[i], way.route[i + 1]]);
    const along = [0];
    for (let i = 1; i < pts.length; i += 1) along.push(along[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const total = along[along.length - 1];
    // Past either end the road carries on straight, so rounding does not pull the ends in.
    let k = 1;
    const at = (s: number): [number, number] => {
      while (k < pts.length - 1 && along[k] < s) k += 1;
      while (k > 1 && along[k - 1] > s) k -= 1;
      const t = (s - along[k - 1]) / (along[k] - along[k - 1]);
      return [pts[k - 1][0] + (pts[k][0] - pts[k - 1][0]) * t, pts[k - 1][1] + (pts[k][1] - pts[k - 1][1]) * t];
    };
    const soft = (s: number): [number, number] => {
      let [x, z, w] = [0, 0, 0];
      for (let d = -14; d <= 14; d += 1) {
        const g = Math.exp(-((d / 4.8) ** 2) / 2);
        const p = at(s + d);
        x += p[0] * g;
        z += p[1] * g;
        w += g;
      }
      return [x / w, z / w];
    };
    const line: [number, number][] = [];
    for (let s = -2; s <= total + 2; s += STEP) line.push(soft(s));
    const turnIn = along[pts.length - 2];
    const [first, second] = way.corners.map((i) => along[i]);
    for (let i = 2; i < line.length - 2; i += 1) {
      const [p, a, b] = [line[i], line[i - 2], line[i + 2]];
      const heading = Math.atan2(b[1] - a[1], b[0] - a[0]);
      // In the middle of its own lane, which is narrower on each road than on the last; down the middle for the gate.
      const s = i - 2;
      const lane = (2.25 - 0.4 * ramp(s, first - 18, first + 18) - 0.35 * ramp(s, second - 18, second + 18)) * (1 - ramp(s, turnIn - 24, turnIn - 6));
      this.x.push(p[0] - Math.sin(heading) * lane);
      this.z.push(p[1] + Math.cos(heading) * lane);
      const last = this.heading[this.heading.length - 1];
      this.heading.push(last === undefined ? heading : last + Math.atan2(Math.sin(heading - last), Math.cos(heading - last)));
    }
    this.length = (this.x.length - 1) * STEP;
    this.turns = way.corners.map((i) => along[i]) as [number, number, number];
    this.junctions = way.corners.map((i) => pts[i]);
    this.entry = turnIn;
    this.gate = turnIn + 7.4;
    this.parked = this.gate + 5.9;
  }

  private read(list: number[], s: number): number {
    const i = Math.max(0, Math.min(list.length - 1.0001, s / STEP));
    const k = Math.floor(i);
    return list[k] + (list[k + 1] - list[k]) * (i - k);
  }
  at(s: number) {
    return { x: this.read(this.x, s), z: this.read(this.z, s), heading: this.read(this.heading, s) };
  }
  /** The road's own direction here, with its small kinks taken out. */
  along(s: number): number {
    let [sum, w] = [0, 0];
    for (let d = -2.8; d <= 2.8; d += 0.2) {
      const g = Math.exp(-(d * d) / 2);
      sum += this.read(this.heading, s + 5 + d * 13) * g;
      w += g;
    }
    return sum / w;
  }
  /**
   * The way the camera looks at this point of the road. Along the open road it holds one long, level line and lets
   * the car follow the bends; round a turning it swings with the car, without hurry; and from the last street on it
   * looks at the lodge and turns no more.
   */
  view(s: number): number {
    const [, two, three] = this.turns;
    const last = this.read(this.heading, (two + three) / 2 + 10);
    const near = Math.min(...this.turns.slice(0, 2).map((t) => Math.abs(s - t)));
    const wide = 21 + 71 * ramp(near, 55, 260);
    let [sum, w] = [0, 0];
    for (let d = -2.8; d <= 2.8; d += 0.2) {
      const g = Math.exp(-(d * d) / 2);
      const to = s + d * wide;
      sum += (to > (two + three) / 2 + 10 ? last : this.read(this.heading, to)) * g;
      w += g;
    }
    return sum / w;
  }
}

const DEG = Math.PI / 180;
/** Pictures after the car has stopped: the gate closes, and the house is looked at for a moment. */
const AFTER = 62;
/** Pictures in the wide film before its long run was given more. */
export const BASE = 520;

/**
 * The long run down Dumanafo Road, for the wide film. Seen that wide, any difference between the camera's line and
 * the road's shows as a car that swings about, so here the camera turns with the road and the car points one way.
 * It also moves less from picture to picture than the marks on the road are apart: more, and they seem to run
 * backwards. `pictures` is how many more that takes than the upright film's pace would.
 */
const RUN = { pictures: 110, arrows: 7 } as const;

export function createDrive(set: 'd' | 'm' = 'd') {
  const path = new Path();
  const { parked, gate, entry } = path;
  const [one, two, three] = path.turns;
  const start = one - 215;

  // ---- The car's speed, in metres for each step of the scroll ----
  // One even pull away, a steady run, and a slowing for every turning: never a surge between two of them.
  const open = curve([
    [start, 2.2],
    [one - 130, 2.9],
    [one - 45, 1.9],
    [one - 8, 1.15],
    [one + 14, 1.25],
    [one + 90, 3.2],
    [one + 260, 5.5],
    [two - 330, 5.5],
    [two - 100, 2.9],
    [two - 10, 1.15],
    [two + 14, 1.2],
    [(two + three) / 2, 2.1],
    [three - 9, 1.05],
    [three + 12, 1.05],
    [entry - 8, 0.82],
    [gate, 0.6],
    [parked, 0.6],
  ]);
  /** The whole run, with the open road taken no faster than `most`. */
  const roll = (most: number) => {
    const pace = (s: number) => {
      const v = open(s);
      if (s < one) return v;
      const near = Math.max(0, 0.8 - Math.abs(v - most));
      return Math.min(v, most) - near ** 2 / 3.2;
    };
    const out = [start];
    for (let s = start, i = 0; s < parked - 0.02 && i < 3000; i += 0.25) {
      const v = Math.min(pace(s) * (0.05 + 0.95 * ramp(i, 0, 26)), Math.sqrt(2 * 0.034 * (parked + 0.02 - s)) + 0.004);
      out.push((s += v * 0.25));
    }
    return out;
  };
  let raw = roll(9);
  if (set === 'd') {
    // Find the speed that takes exactly RUN.pictures more, so that the two ends of the film stay as they were.
    const reach = (list: number[]) => {
      const i = list.findIndex((s) => s >= two - 60);
      return i - (list[i] - (two - 60)) / (list[i] - list[i - 1]);
    };
    const goal = reach(raw) + (RUN.pictures * (raw.length - 1 + AFTER * 4)) / (BASE - 1);
    let [slow, fast] = [1.5, 5.5];
    for (let i = 0; i < 40; i += 1) {
      const most = (slow + fast) / 2;
      if (reach(roll(most)) > goal) slow = most;
      else fast = most;
    }
    raw = roll(slow);
  }
  for (let i = 0; i < AFTER * 4; i += 1) raw.push(parked);
  // A last easing of the whole run, so that braking begins and ends without a jolt.
  const run = raw.map((_, i) => {
    let [sum, w] = [0, 0];
    for (let d = -16; d <= 16; d += 2) {
      const g = Math.exp(-((d / 7) ** 2) / 2);
      sum += raw[Math.max(0, Math.min(raw.length - 1, i + d))] * g;
      w += g;
    }
    return sum / w;
  });
  const steps = run.length - 1;
  const travel = (p: number) => {
    const i = clamp01(p) * steps;
    const k = Math.min(steps - 1, Math.floor(i));
    return run[k] + (run[k + 1] - run[k]) * (i - k);
  };
  /** The point of the section at which the car has come this far. */
  const when = (s: number) => {
    let [a, b] = [0, steps];
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (run[m] < s) a = m;
      else b = m;
    }
    return b / steps;
  };
  const still = when(parked - 0.05);

  // ---- The camera ----
  // It stays with the car. It never climbs away from it: from the first picture to the last the car is the subject.
  const range = curve([
    [start, 15.5],
    [start + 12, 17.5],
    [start + 95, 41],
    [one - 60, 47],
    [one + 20, 47],
    [one + 260, 53],
    [two - 260, 53],
    [two - 60, 47],
    [two + 20, 46],
    [three, 45],
    [entry, 42],
    [parked, 40],
  ]);
  const pitch = curve([
    [start, 13],
    [start + 12, 14.5],
    [start + 95, 25],
    [one - 60, 31],
    [one + 20, 31],
    [one + 260, 26],
    [two - 260, 26],
    [two - 60, 31],
    [two + 20, 31],
    [three, 30],
    [entry, 27],
    [parked, 25],
  ]);
  /** Off the line of the road, in degrees: the car is seen a little from one side, never flat from behind. */
  const aside = curve([
    [start, -34],
    [start + 12, -32],
    [start + 110, -9],
    [one - 40, -5],
    [one + 60, -6],
    [one + 300, -12],
    [two - 300, -12],
    [two - 50, 4],
    [two + 40, 6],
    [three, 4],
    [parked, 3],
  ]);
  const bearings: number[] = [];
  for (let s = Math.floor(start) - 2; s <= parked + 2; s += 2) bearings.push(path.view(s) / DEG + 90);
  const bearing = (s: number) => {
    const i = Math.max(0, Math.min(bearings.length - 1.001, (s - Math.floor(start) + 2) / 2));
    const k = Math.floor(i);
    return bearings[k] + (bearings[k + 1] - bearings[k]) * (i - k);
  };
  /** 1 along the open road, where the camera keeps to the road's own line. */
  const level = (s: number) => (set === 'd' ? ramp(s, one + 40, one + 140) * (1 - ramp(s, two - 170, two - 62)) : 0);
  const yaws: number[] = [];
  const flows = [0];
  for (let s = Math.floor(start) - 2; s <= parked + 2; s += 2) {
    const k = level(s);
    yaws.push((bearing(s) + aside(s)) * (1 - k) + (k ? path.along(s) / DEG + 90 - 3 : 0) * k);
    flows.push(flows[flows.length - 1] + 2 * ramp(level(s + 1), 0, 1));
  }
  const reading = (list: number[], s: number) => {
    const i = Math.max(0, Math.min(list.length - 1.001, (s - Math.floor(start) + 2) / 2));
    const k = Math.floor(i);
    return list[k] + (list[k + 1] - list[k]) * (i - k);
  };
  // The arrows run on ahead at two thirds of the car's speed, and are back in their places at the end.
  const whole = flows[flows.length - 1];
  const share = whole ? (Math.round((whole * 0.66) / RUN.arrows) * RUN.arrows) / whole : 0;
  const hour = (p: number) => {
    const s = travel(p);
    return { gold: ramp(s, one - 40, two - 160), night: ramp(p, when(two - 90), when(entry - 2)) };
  };

  const shot = (p: number, aspect: number): Shot => {
    const tall = aspect < 1;
    const travelled = travel(p);
    const here = path.at(travelled);
    // Once the gate is shut the camera sinks a little and settles on the house.
    const rest = ramp(p, still, 1);
    const arrive = ramp(p, when(entry - 14), still + (1 - still) * 0.45);
    const close = ramp(travelled, start + 60, start);
    const span = range(travelled) * (tall ? 1.22 + 0.56 * arrive + 0.3 * close : 1 + 0.14 * arrive);
    const yaw = (set === 'd' ? reading(yaws, travelled) : bearing(travelled) + aside(travelled)) * DEG;
    const dip = (pitch(travelled) + (tall ? 2 - 2 * close : 0) - 3.5 * rest) * DEG;

    // The aim is a fixed way in front of the car as the camera sees it, so the car keeps its place on the screen
    // while the road runs under it. At the end it passes to the lodge.
    const lead = span * (tall ? 0.16 : 0.13) * (1 - close * 0.8);
    const house = tall ? [4.4, 2.5] : [3.2, 3.5];
    const tx = (here.x + Math.sin(yaw) * lead) * (1 - arrive) + house[0] * arrive;
    const tz = (here.z - Math.cos(yaw) * lead) * (1 - arrive) + house[1] * arrive;
    const ty = 1.1 + 1.5 * arrive + 0.7 * rest;

    const flat = Math.cos(dip) * span;
    const eye: Vec3 = [tx - Math.sin(yaw) * flat, ty + Math.sin(dip) * span, tz + Math.cos(yaw) * flat];
    const bend = path.at(travelled + 3.5).heading - path.at(travelled - 1).heading;
    const slowing = (travel(p) - travel(p - 4 / steps)) - (travel(p + 4 / steps) - travel(p));
    return {
      eye,
      target: [tx, ty, tz],
      fov: 30,
      focus: tall ? [0.5, 0.5] : [FOCUS, 0.5],
      range: span,
      car: { ...here, steer: Math.max(-0.55, Math.min(0.55, bend * 1.0)), travelled },
      drawn: gate - 3.5,
      flow: reading(flows, travelled) * share,
      open: ramp(p, when(entry - 26), when(entry - 7)) * (1 - ramp(p, still + 0.004, still + (1 - still) * 0.62)),
      brake: Math.max(ramp(slowing, 0.01, 0.06), ramp(p, when(parked - 3), when(parked - 1))) * (1 - ramp(p, still, still + 0.015)),
      lamps: 1 - ramp(p, still + (1 - still) * 0.5, still + (1 - still) * 0.75),
      ...hour(p),
    };
  };
  /** Where each direction begins, as a share of the section: the list beside the film follows these. */
  const begins = [0, when(one - 95), when(one + 12), when(two + 12)] as const;
  /** Where a press on each direction brings the scroll. */
  const stops = [when(start + 70), when(one - 10), when(two - 10), when(three - 10)] as const;
  return { path, shot, travel, when, hour, begins, stops, still, start, /** Steps of even scroll in the whole drive. */ pictures: steps / 4 };
}
export type Drive = ReturnType<typeof createDrive>;

/** The words stand to the left of the film on a wide screen, so it looks to the right of its middle. */
export const FOCUS = 0.64;
/** The shapes the film was made in: scripts/drive/track.mjs. */
export const FRAME = { d: { width: 1600, height: 1000, count: BASE + RUN.pictures }, m: { width: 720, height: 1280, count: 340 } } as const;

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

/** The paper's colour through the day: ivory, late sun, a warm dusk, then the deep wine of the lit page. */
const HOURS: readonly (readonly [number, number, number])[] = [[245, 239, 230], [243, 223, 196], [104, 56, 62], [50, 19, 28]];
export function paperAt({ gold, night }: Pick<Shot, 'gold' | 'night'>): string {
  const blend = (a: readonly number[], b: readonly number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);
  const day = blend(HOURS[0], HOURS[1], gold);
  const now = night < 0.5 ? blend(day, HOURS[2], night * 2) : blend(HOURS[2], HOURS[3], night * 2 - 1);
  return `rgb(${now.map(Math.round).join(', ')})`;
}
