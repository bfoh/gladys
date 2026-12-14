#!/usr/bin/env node
// Draws the map of the streets around the lodge, in the site's colours, from OpenStreetMap data.
//   node scripts/build-map.mjs [saved-overpass.json]
// Reads the pin from property-config.json and writes public/media/map.svg. The pin is the exact
// centre of the drawing, so the page can place its own marker and labels over it. Labels and their
// positions are printed for FindUs.tsx. Map data © OpenStreetMap contributors (ODbL): keep the credit.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const { coordinates } = JSON.parse(readFileSync(root('property-config.json'), 'utf8'));
if (!coordinates) throw new Error('property-config.json has no coordinates.');
const { latitude, longitude } = coordinates;

/** Metres drawn either side of the pin, and metres per unit of the drawing. */
const HALF = { x: 2000, y: 1000 };
const UNIT = 2;
const LAT = 110_574;
const LON = 111_320 * Math.cos((latitude * Math.PI) / 180);
const box = [latitude - HALF.y / LAT, longitude - HALF.x / LON, latitude + HALF.y / LAT, longitude + HALF.x / LON];

const saved = process.argv[2];
let data;
if (saved) data = JSON.parse(readFileSync(saved, 'utf8'));
else {
  const query = `[out:json][timeout:60];(way["highway"](${box}););out geom tags;`;
  const response = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'static-map-builder/1.0' },
    body: new URLSearchParams({ data: query }),
  });
  if (!response.ok) throw new Error(`Overpass answered ${response.status}`);
  data = await response.json();
}

const W = (2 * HALF.x) / UNIT;
const H = (2 * HALF.y) / UNIT;
const place = (lat, lon) => [W / 2 + ((lon - longitude) * LON) / UNIT, H / 2 - ((lat - latitude) * LAT) / UNIT];

/** Douglas–Peucker: fewer points, same shape. */
function simplify(points, tolerance) {
  if (points.length < 3) return points;
  const [a, b] = [points[0], points[points.length - 1]];
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const length = Math.hypot(dx, dy);
  let far = 0;
  let index = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const [px, py] = points[i];
    const d = length ? Math.abs(dy * px - dx * py + b[0] * a[1] - b[1] * a[0]) / length : Math.hypot(px - a[0], py - a[1]);
    if (d > far) [far, index] = [d, i];
  }
  if (far <= tolerance) return [a, b];
  return [...simplify(points.slice(0, index + 1), tolerance).slice(0, -1), ...simplify(points.slice(index), tolerance)];
}

const n = (v) => String(Math.round(v));
function path(points) {
  let [x, y] = points[0].map(Math.round);
  let d = `M${x} ${y}l`;
  const steps = [];
  for (const p of points.slice(1)) {
    const [nx, ny] = p.map(Math.round);
    if (nx === x && ny === y) continue;
    steps.push(`${n(nx - x)} ${n(ny - y)}`);
    [x, y] = [nx, ny];
  }
  if (!steps.length) return '';
  d += steps.join(' ').replace(/ -/g, '-');
  return d;
}

const layers = { lanes: [], streets: [], roads: [], main: [] };
const layerOf = (kind) =>
  /^(primary|trunk)/.test(kind) ? 'main' : /^(secondary|tertiary)/.test(kind) ? 'roads' : /^(residential|unclassified|living_street)/.test(kind) ? 'streets' : /^(service|track)$/.test(kind) ? 'lanes' : null;
for (const way of data.elements) {
  const { tags = {}, geometry } = way;
  if (!geometry) continue;
  const points = geometry.map((g) => place(g.lat, g.lon));
  if (!points.some(([x, y]) => x > -20 && x < W + 20 && y > -20 && y < H + 20)) continue;
  const layer = tags.highway ? layerOf(tags.highway) : null;
  if (!layer) continue;
  layers[layer].push(path(simplify(points, 0.8)));
}

// The way to the lodge, as worked out by scripts/drive/town.mjs (run that first).
const { route } = JSON.parse(readFileSync(root('public/media/drive/town.json'), 'utf8'));
const way = [];
for (let i = 0; i < route.length; i += 2) way.push([W / 2 + route[i] / 10 / UNIT, H / 2 + route[i + 1] / 10 / UNIT]);
const line = path(simplify(way, 0.8));

const stroke = (layer, colour, width) => `<path d="${layers[layer].join('')}" stroke="${colour}" stroke-width="${width}"/>`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" fill="none" stroke-linecap="round" stroke-linejoin="round"><!-- Map data (c) OpenStreetMap contributors, ODbL. Drawn by scripts/build-map.mjs -->${stroke('lanes', '#dcc9bb', 1)}${stroke('streets', '#c9aea6', 1.8)}${stroke('roads', '#8d5a64', 3.6)}${stroke('main', '#cdb588', 6)}<path d="${line}" stroke="#fcf6eb" stroke-width="5"/><path d="${line}" stroke="#d9750f" stroke-width="3"/></svg>\n`;
writeFileSync(root('public/media/map.svg'), svg);
console.log(Object.entries(layers).map(([k, v]) => `${k} ${v.length}`).join(', '), `· ${(svg.length / 1024).toFixed(0)} KB`);
for (const [name, lat, lon] of [['Mamponteng', 6.7864529, -1.5663592], ['Dumanafo', 6.7882656, -1.5446859]]) {
  const [x, y] = place(lat, lon);
  console.log(name, `left ${((x / W) * 100).toFixed(1)}%, top ${((y / H) * 100).toFixed(1)}%`);
}
