#!/usr/bin/env node
// Makes the model town for the drive to the lodge ("Find us") from OpenStreetMap data.
//   node scripts/drive/town.mjs [saved-overpass.json]
// Writes public/media/drive/town.json: streets, buildings and the route, in metres from the lodge's pin
// (x east, z south). The streets, the mapped buildings and the route are real. Where the map has streets but
// no houses, plain houses are set along them, and trees between: the page's credit says so, keep it there.
// Map data © OpenStreetMap contributors (ODbL).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = (p) => fileURLToPath(new URL(`../../${p}`, import.meta.url));
const { coordinates } = JSON.parse(readFileSync(root('property-config.json'), 'utf8'));
const { latitude, longitude } = coordinates;
const LAT = 110_574;
const LON = 111_320 * Math.cos((latitude * Math.PI) / 180);

/** What the model covers, metres from the pin. */
const AREA = { west: -2300, east: 1400, north: -950, south: 900 };
/** Where the drive begins: this far down the main road before the turning. */
const RUN_UP = 620;

let data;
if (process.argv[2]) data = JSON.parse(readFileSync(process.argv[2], 'utf8'));
else {
  const box = [latitude - 1200 / LAT, longitude - 2700 / LON, latitude + 1200 / LAT, longitude + 1800 / LON].join(',');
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
const HALF = [12, 9, 5.5, 3.5];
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
      if (run.length > 1) streets.push({ kind, points: simplify(run, 0.7) });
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
const route = legs.map((l) => l.point);
const corners = [];
legs.forEach((l, i) => {
  if (i && l.kind !== legs[i - 1].kind) corners.push(i - 1);
});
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
/** Roads are drawn wider than they are: what stands on the way to the lodge steps back to leave it in view. */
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
  // More on the near side of the road, where a roof would hide it.
  const short = Math.max(0, reach + (away[1] > 0 ? 26 : 17) - least);
  return [x + away[0] * short, z + away[1] * short, w, d, angle];
}
const houses = [];
for (const way of data.elements) {
  if (!way.tags?.building || !way.geometry) continue;
  const points = way.geometry.map(place);
  if (!inside(points[0], -20)) continue;
  const { box, area } = boxOf(points);
  // The house on the lodge's own ground is modelled from its photograph (src/lib/drive/lodge.ts).
  if (area > 14 && Math.hypot(box[0], box[1]) > 45) houses.push(clear(box));
}
const mapped = houses.length;

const toRoute = (x, z) => Math.min(...route.map((p) => Math.hypot(p[0] - x, p[1] - z)));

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
take(0, 0, 34);
take(8, 22, 26);
take(5, -27, 24);

for (const { kind, points } of streets) {
  if (kind !== 2) continue;
  for (let i = 1; i < points.length; i += 1) {
    const [a, b] = [points[i - 1], points[i]];
    const long = dist(a, b);
    const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const normal = [-Math.sin(angle), Math.cos(angle)];
    for (let s = between(8, 18); s < long - 6; s += between(21, 30))
      for (const side of [-1, 1]) {
        if (random() > 0.72) continue;
        const [w, d] = [between(11, 17), between(9, 12.5)];
        const off = HALF[2] + d / 2 + between(3.5, 8);
        const p = [a[0] + ((b[0] - a[0]) * s) / long + normal[0] * side * off, a[1] + ((b[1] - a[1]) * s) / long + normal[1] * side * off];
        const r = Math.hypot(w, d) / 2;
        // Room for the car, which is drawn larger than life, to pass.
        const room = r * 0.86 + (toRoute(...p) < 60 ? 5 : 0);
        if (!inside(p, -10) || roadGap(p) < room || !free(...p, r)) continue;
        take(...p, r);
        houses.push([...p, w, d, angle + between(-0.06, 0.06)]);
      }
  }
}

// ---- Trees: beside the roads and in the open ground, in loose groups ----
const trees = [];
const plant = (x, z, size) => {
  if (!inside([x, z]) || roadGap([x, z]) < size * 0.5 + 1 || !free(x, z, size * 0.45)) return;
  take(x, z, size * 0.4);
  trees.push([x, z, size]);
};
for (let i = 0; i < 4200 && trees.length < 1800; i += 1) {
  const [x, z] = [between(AREA.west, AREA.east), between(AREA.north, AREA.south)];
  if (random() > (toRoute(x, z) < 240 ? 1 : 0.32)) continue;
  for (let n = Math.floor(between(1, 4)); n > 0; n -= 1) plant(x + between(-16, 16), z + between(-16, 16), between(4.5, 10));
}

// ---- Out: whole numbers, so the file stays small. Streets in half metres, houses and trees in fifths. ----
const half = (v) => Math.round(v * 2);
const fifth = (v) => Math.round(v * 5);
const town = {
  credit: 'Map data © OpenStreetMap contributors, ODbL',
  route: route.flatMap((p) => p.map((v) => Math.round(v * 10))),
  corners,
  streets: streets.map(({ kind, points }) => {
    const out = [kind];
    let [x, z] = [0, 0];
    for (const p of points) {
      const [nx, nz] = p.map(half);
      out.push(nx - x, nz - z);
      [x, z] = [nx, nz];
    }
    return out;
  }),
  houses: houses.flatMap(([x, z, w, d, a]) => [fifth(x), fifth(z), fifth(w), fifth(d), Math.round((((a % Math.PI) + Math.PI) % Math.PI) * 100)]),
  trees: trees.flatMap((t) => t.map(fifth)),
};
mkdirSync(root('public/media/drive'), { recursive: true });
const json = JSON.stringify(town);
writeFileSync(root('public/media/drive/town.json'), json);
console.log(`${streets.length} streets, ${mapped} mapped buildings, ${houses.length - mapped} plain houses, ${trees.length} trees · ${(json.length / 1024).toFixed(0)} KB`);
