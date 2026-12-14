#!/usr/bin/env node
// Works out the drive to the lodge ("Find us") and the world it is filmed in, from OpenStreetMap data.
//   node scripts/drive/town.mjs [saved-overpass.json]
// Writes src/lib/drive/route.json (the way, for the page) and media-src/drive/world.json (streets, buildings,
// trees, for scripts/drive/world.py). Metres from the lodge's pin, x east, z south, at true scale.
// The streets, the mapped buildings and the route are real. Where the map has streets but no houses, plain
// houses are set along them, and trees between: the page's credit says so, keep it there.
// Map data © OpenStreetMap contributors (ODbL).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = (p) => fileURLToPath(new URL(`../../${p}`, import.meta.url));
const { coordinates } = JSON.parse(readFileSync(root('property-config.json'), 'utf8'));
const { latitude, longitude } = coordinates;
const LAT = 110_574;
const LON = 111_320 * Math.cos((latitude * Math.PI) / 180);

/** What the model covers, metres from the pin. */
const AREA = { west: -3900, east: 2500, north: -3300, south: 2300 };
/** Where a person would look closely: houses are dense here. */
const NEAR = 260;
/** Where the drive begins: this far down the main road before the turning. */
const RUN_UP = 620;

let data;
if (process.argv[2]) data = JSON.parse(readFileSync(process.argv[2], 'utf8'));
else {
  const box = [latitude - 3200 / LAT, longitude - 4200 / LON, latitude + 3600 / LAT, longitude + 3600 / LON].join(',');
  const response = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'static-map-builder/1.0' },
    body: new URLSearchParams({ data: `[out:json][timeout:90];(way["highway"](${box});way["building"](${box}););out geom tags;` }),
  });
  if (!response.ok) throw new Error(`Overpass answered ${response.status}`);
  data = await response.json();
}

const place = (g) => [(g.lon - longitude) * LON, -(g.lat - latitude) * LAT];
const inside = ([x, z], by = 0) => x > AREA.west - by && x < AREA.east + by && z > AREA.north - by && z < AREA.south + by;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** The same numbers every time it is run. */
let seed = 20261214;
const random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const between = (a, b) => a + (b - a) * random();

function simplify(points, tolerance) {
  if (points.length < 3) return points;
  const [a, b] = [points[0], points[points.length - 1]];
  const length = dist(a, b);
  let far = 0;
  let index = 0;
  for (let i = 1; i < points.length - 1; i += 1) {
    const p = points[i];
    const d = length ? Math.abs((b[1] - a[1]) * p[0] - (b[0] - a[0]) * p[1] + b[0] * a[1] - b[1] * a[0]) / length : dist(p, a);
    if (d > far) [far, index] = [d, i];
  }
  if (far <= tolerance) return [a, b];
  return [...simplify(points.slice(0, index + 1), tolerance).slice(0, -1), ...simplify(points.slice(index), tolerance)];
}

// ---- Streets ----
const CLASS = { primary: 0, trunk: 0, tertiary: 1, secondary: 1, residential: 2, unclassified: 2, living_street: 2, service: 3, track: 3 };
const HALF = [5.2, 3.9, 2.9, 1.9];
const SPEED = [60, 40, 22, 12];
const streets = [];
const graph = new Map();
const at = new Map();
const link = (a, b, length, kind) => graph.set(a, [...(graph.get(a) ?? []), { to: b, length, kind }]);
for (const way of data.elements) {
  const kind = CLASS[way.tags?.highway];
  if (kind === undefined || !way.geometry) continue;
  const points = way.geometry.map(place);
  const keys = way.geometry.map((g) => `${g.lat},${g.lon}`);
  for (let i = 0; i < points.length; i += 1) {
    at.set(keys[i], points[i]);
    if (!i) continue;
    const length = dist(points[i - 1], points[i]);
    link(keys[i - 1], keys[i], length, kind);
    if (way.tags.oneway !== 'yes') link(keys[i], keys[i - 1], length, kind);
  }
  // Cut the long roads where they leave the model.
  let run = [];
  for (const p of [...points, null]) {
    if (p && inside(p, 260)) run.push(p);
    else {
      if (run.length > 1) streets.push({ kind, points: simplify(run, 0.3) });
      run = [];
    }
  }
}

// ---- The route: the quickest way by road from the Kumasi end of the main road ----
const nearest = [...at].filter(([k]) => graph.get(k)?.some((e) => e.kind <= 2)).sort((a, b) => Math.hypot(...a[1]) - Math.hypot(...b[1]))[0][0];
const start = [...at].filter(([k, p]) => p[0] < -1500 && graph.get(k)?.some((e) => e.kind === 0)).sort((a, b) => a[1][0] - b[1][0])[0][0];
const cost = new Map([[start, 0]]);
const back = new Map();
const open = new Set([start]);
while (open.size) {
  let here = null;
  for (const k of open) if (here === null || cost.get(k) < cost.get(here)) here = k;
  open.delete(here);
  if (here === nearest) break;
  for (const e of graph.get(here) ?? []) {
    const c = cost.get(here) + e.length / SPEED[e.kind];
    if (c >= (cost.get(e.to) ?? Infinity)) continue;
    cost.set(e.to, c);
    back.set(e.to, { from: here, kind: e.kind });
    open.add(e.to);
  }
}
let legs = [];
for (let k = nearest; k !== start; k = back.get(k).from) legs.unshift({ point: at.get(k), kind: back.get(k).kind });
const turnOff = legs.findIndex((l) => l.kind !== 0);
let run = 0;
let first = turnOff - 1;
while (first > 0 && run < RUN_UP) run += dist(legs[first].point, legs[(first -= 1)].point);
legs = legs.slice(first);

// ---- The line of the road ----
// Map data is clicked in by hand, a point every 10 to 30 m, so even a straight road comes as a row of small kinks.
// A drive along that line sways. The two main roads are drawn through the middle of their own points instead, over
// about a hundred metres: they keep every real bend and move less than the width of a lane.
/** Points every `step` metres along a line. */
function evenly(points, step) {
  const out = [points[0]];
  let left = step;
  for (let i = 1; i < points.length; i += 1) {
    let [a, b] = [points[i - 1], points[i]];
    let d = dist(a, b);
    while (d >= left) {
      a = [a[0] + ((b[0] - a[0]) * left) / d, a[1] + ((b[1] - a[1]) * left) / d];
      out.push(a);
      d = dist(a, b);
      left = step;
    }
    left -= d;
  }
  if (dist(out.at(-1), points.at(-1)) > step / 2) out.push(points.at(-1));
  else out[out.length - 1] = points.at(-1);
  return out;
}
/** A line eased over `soft` metres. Its two ends stay where they are. */
function flow(points, soft, step = 4) {
  const p = evenly(points, step);
  const n = p.length;
  const reach = Math.ceil((soft * 3) / step);
  const at = (i) => (i < 0 ? [2 * p[0][0] - p[Math.min(n - 1, -i)][0], 2 * p[0][1] - p[Math.min(n - 1, -i)][1]] : i >= n ? [2 * p[n - 1][0] - p[Math.max(0, 2 * n - 2 - i)][0], 2 * p[n - 1][1] - p[Math.max(0, 2 * n - 2 - i)][1]] : p[i]);
  return p.map((_, i) => {
    let [x, z, w] = [0, 0, 0];
    for (let k = -reach; k <= reach; k += 1) {
      const g = Math.exp(-(((k * step) / soft) ** 2) / 2);
      const q = at(i + k);
      x += q[0] * g;
      z += q[1] * g;
      w += g;
    }
    return [x / w, z / w];
  });
}
const closest = (line, p) => line.reduce((best, q, i) => (dist(q, p) < dist(line[best], p) ? i : best), 0);
const span = (line, a, b) => (a <= b ? line.slice(a, b + 1) : line.slice(b, a + 1).reverse());
const raw = legs.map((l) => l.point);
const marks = [];
legs.forEach((l, i) => {
  if (i && l.kind !== legs[i - 1].kind) marks.push(i - 1);
});
/** The street of this class that runs along a stretch of the way. */
const along = (kind, points) => streets.filter((s) => s.kind === kind).sort((a, b) => Math.max(...points.map((p) => toLine(a.points, p))) - Math.max(...points.map((p) => toLine(b.points, p))))[0];
function toLine(line, p) {
  let least = Infinity;
  for (let i = 1; i < line.length; i += 1) {
    const [a, b] = [line[i - 1], line[i]];
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1)));
    least = Math.min(least, Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t));
  }
  return least;
}
const [trunk, side] = [along(0, raw.slice(0, marks[0] + 1)), along(1, raw.slice(marks[0], marks[1] + 1))];
trunk.points = flow(trunk.points, 34);
// The side road begins on the main road's new line.
const meet = trunk.points[closest(trunk.points, raw[marks[0]])];
if (dist(side.points[0], raw[marks[0]]) < dist(side.points.at(-1), raw[marks[0]])) side.points[0] = meet;
else side.points[side.points.length - 1] = meet;
side.points = flow(side.points, 38);
const turnTwo = closest(side.points, raw[marks[1]]);
const own = raw.slice(marks[1] + 1);
const bendAt = own.reduce((best, _, i) => {
  if (!i || i > own.length - 2) return best;
  const way = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);
  const bend = Math.abs(Math.sin((way(own[i], own[i + 1]) - way(own[i - 1], own[i])) / 2));
  return bend > best[0] ? [bend, i] : best;
}, [0, 1])[1];
const first2 = span(trunk.points, closest(trunk.points, raw[0]), closest(trunk.points, raw[marks[0]]));
const second2 = span(side.points, closest(side.points, meet), turnTwo);
const third2 = flow([side.points[turnTwo], ...own.slice(0, bendAt + 1)], 16);
const route = [...first2, ...second2.slice(1), ...third2.slice(1), ...own.slice(bendAt + 1)];
const corners = [first2.length - 1, first2.length + second2.length - 2, first2.length + second2.length + third2.length - 3];
console.log('eased: the way moved', Math.max(...raw.map((p) => toLine(route, p))).toFixed(1), 'm at most');
const length = (a, b) => route.slice(a + 1, b + 1).reduce((sum, p, i) => sum + dist(route[a + i], p), 0);
console.log('route', Math.round(length(0, route.length - 1)), 'm; road changes at', corners.map((i) => Math.round(length(0, i))).join(', '));

// ---- Buildings ----
/** Smallest rectangle round a footprint: [x, z, width, depth, angle], and how much of it the footprint fills. */
function boxOf(points) {
  let best = null;
  for (let i = 1; i < points.length; i += 1) {
    const angle = Math.atan2(points[i][1] - points[i - 1][1], points[i][0] - points[i - 1][0]);
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const u = points.map((p) => p[0] * c + p[1] * s);
    const v = points.map((p) => p[1] * c - p[0] * s);
    const [u0, u1, v0, v1] = [Math.min(...u), Math.max(...u), Math.min(...v), Math.max(...v)];
    const area = (u1 - u0) * (v1 - v0);
    if (best && area >= best.area) continue;
    const [mu, mv] = [(u0 + u1) / 2, (v0 + v1) / 2];
    best = { area, box: [mu * c - mv * s, mu * s + mv * c, u1 - u0, v1 - v0, angle] };
  }
  let sum = 0;
  for (let i = 1; i < points.length; i += 1) sum += points[i - 1][0] * points[i][1] - points[i][0] * points[i - 1][1];
  return { ...best, fill: Math.abs(sum) / 2 / (best.area || 1) };
}
/** Map and footprints disagree by a metre or two in places: nothing may stand on the way to the lodge. */
function clear([x, z, w, d, angle]) {
  let least = Infinity;
  let away = [0, 0];
  for (let i = 1; i < route.length; i += 1) {
    const [a, b] = [route[i - 1], route[i]];
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
    const [ox, oz] = [x - a[0] - dx * t, z - a[1] - dz * t];
    const far = Math.hypot(ox, oz);
    if (far < least) [least, away] = [far, [ox / far, oz / far]];
  }
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const reach = (Math.abs(away[0] * c + away[1] * s) * w + Math.abs(away[1] * c - away[0] * s) * d) / 2;
  const short = Math.max(0, reach + 7.5 - least);
  return [x + away[0] * short, z + away[1] * short, w, d, angle];
}
const houses = [];
for (const way of data.elements) {
  if (!way.tags?.building || !way.geometry) continue;
  const points = way.geometry.map(place);
  if (!inside(points[0], -20)) continue;
  const { box, area } = boxOf(points);
  // The house on the lodge's own ground is modelled from its photograph (scripts/drive/world.py).
  if (area > 14 && Math.hypot(box[0], box[1]) > 45) houses.push(clear(box));
}
const mapped = houses.length;

const fine = [];
for (let i = 1; i < route.length; i += 1)
  for (let k = 0, n = Math.ceil(dist(route[i - 1], route[i]) / 12); k < n; k += 1)
    fine.push([route[i - 1][0] + ((route[i][0] - route[i - 1][0]) * k) / n, route[i - 1][1] + ((route[i][1] - route[i - 1][1]) * k) / n]);
const toRoute = (x, z) => Math.min(...fine.map((p) => Math.hypot(p[0] - x, p[1] - z)));

// Nothing may stand on a road, or on another house.
const CELL = 40;
const key = (x, z) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
const segments = new Map();
for (const { kind, points } of streets)
  for (let i = 1; i < points.length; i += 1) {
    const [a, b] = [points[i - 1], points[i]];
    const steps = Math.ceil(dist(a, b) / 20);
    const seen = new Set();
    for (let s = 0; s <= steps; s += 1) {
      const [x, z] = [a[0] + ((b[0] - a[0]) * s) / steps, a[1] + ((b[1] - a[1]) * s) / steps];
      for (let dx = -1; dx <= 1; dx += 1) for (let dz = -1; dz <= 1; dz += 1) seen.add(key(x + dx * CELL, z + dz * CELL));
    }
    for (const k of seen) segments.set(k, [...(segments.get(k) ?? []), [a, b, HALF[kind]]]);
  }
function roadGap([x, z]) {
  let gap = 99;
  for (const [a, b, half] of segments.get(key(x, z)) ?? []) {
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
    gap = Math.min(gap, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) - half);
  }
  return gap;
}
const taken = new Map();
const take = (x, z, r) => taken.set(key(x, z), [...(taken.get(key(x, z)) ?? []), [x, z, r]]);
const free = (x, z, r) => {
  for (let dx = -1; dx <= 1; dx += 1)
    for (let dz = -1; dz <= 1; dz += 1)
      for (const [tx, tz, tr] of taken.get(key(x + dx * CELL, z + dz * CELL)) ?? []) if (Math.hypot(x - tx, z - tz) < r + tr) return false;
  return true;
};
for (const [x, z, w, d] of houses) take(x, z, Math.hypot(w, d) / 2);
// The lodge's own ground stays clear: its gate stands there.
take(2, -8, 25);
take(4, 34, 17);
take(14, 48, 18);

for (const { kind, points } of streets) {
  if (kind !== 2) continue;
  for (let i = 1; i < points.length; i += 1) {
    const [a, b] = [points[i - 1], points[i]];
    const long = dist(a, b);
    const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const normal = [-Math.sin(angle), Math.cos(angle)];
    for (let s = between(8, 18); s < long - 6; s += between(21, 30))
      for (const side of [-1, 1]) {
        if (random() > (toRoute(...a) < NEAR ? 0.8 : 0.62)) continue;
        const [w, d] = [between(11, 17), between(9, 12.5)];
        const off = HALF[2] + d / 2 + between(4, 10);
        const p = [a[0] + ((b[0] - a[0]) * s) / long + normal[0] * side * off, a[1] + ((b[1] - a[1]) * s) / long + normal[1] * side * off];
        const r = Math.hypot(w, d) / 2;
        const room = r * 0.86;
        if (!inside(p, -10) || roadGap(p) < room || !free(...p, r)) continue;
        take(...p, r);
        houses.push([...p, w, d, angle + between(-0.06, 0.06)]);
      }
  }
}

// ---- Trees: beside the roads, between the houses and in the open ground, in loose groups ----
const trees = [];
const plant = (x, z, size) => {
  if (!inside([x, z]) || roadGap([x, z]) < 1.2 + size * 0.12 || !free(x, z, size * 0.3)) return;
  take(x, z, size * 0.22);
  trees.push([x, z, size]);
};
for (let i = 0; i < 42000; i += 1) {
  const [x, z] = [between(AREA.west, AREA.east), between(AREA.north, AREA.south)];
  if (i % 3 === 0 && Math.hypot(x, z) > 900) continue;
  for (let n = Math.floor(between(1, 5)); n > 0; n -= 1) plant(x + between(-18, 18), z + between(-18, 18), between(4, 12));
}
// Closer together along the way itself, where the camera is low.
for (const [x, z] of fine)
  for (let n = 0; n < 7; n += 1) {
    const [a, r] = [between(0, Math.PI * 2), between(10, 85)];
    plant(x + Math.cos(a) * r, z + Math.sin(a) * r, between(3.5, 9.5));
  }

const round = (v, k = 100) => Math.round(v * k) / k;
const flat = (list) => list.flatMap((p) => p.map((v) => round(v, 10)));
// The lodge's walls stand along the last street, 6.4 m back from its middle; the walk-in gate is at `at`, and
// the cars' gate 5.7 m to its left (scripts/drive/lodge.py). The drive leaves the street there and turns in.
const [p0, p1] = [route.at(-4), route.at(-2)];
const far = dist(p0, p1);
const east = [(p0[0] - p1[0]) / far, (p0[1] - p1[1]) / far];
const north = east[1] > 0 ? [east[1], -east[0]] : [-east[1], east[0]];
if (north[1] > 0) north.forEach((v, i) => (north[i] = -v));
const at0 = [p1[0] + (p0[0] - p1[0]) * 0.25 + north[0] * 6.4, p1[1] + (p0[1] - p1[1]) * 0.25 + north[1] * 6.4];
const spot = (u, v) => [at0[0] + east[0] * u + north[0] * v, at0[1] + east[1] * u + north[1] * v];
// It pulls out a little before it turns, as a long car must, and runs straight in between the piers.
const driven = [...route.slice(0, -3), spot(4, -6.6), spot(-5.7, -7.4), spot(-5.7, 16)];
writeFileSync(root('src/lib/drive/route.json'), `${JSON.stringify({ route: flat(driven), corners, gate: at0.map((v) => round(v)), east: east.map((v) => round(v, 10000)) })}\n`);
const world = {
  route: flat(route),
  corners,
  lodge: { at: at0, east },
  streets: streets.map(({ kind, points }) => ({ kind, points: points.map((p) => p.map((v) => round(v))) })),
  houses: houses.map((h, i) => [...h.map((v) => round(v, 1000)), i < mapped ? 1 : 0]),
  trees: trees.map((t) => t.map((v) => round(v))),
};
mkdirSync(root('media-src/drive'), { recursive: true });
writeFileSync(root('media-src/drive/world.json'), JSON.stringify(world));
console.log(`${streets.length} streets, ${mapped} mapped buildings, ${houses.length - mapped} plain houses, ${trees.length} trees`);
