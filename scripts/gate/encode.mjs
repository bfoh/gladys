/**
 * Turns the masters made by render.mjs into the files the page loads (public/media/gate).
 *
 *   node scripts/gate/encode.mjs [masters-dir]
 *
 *   {hour}-{1820,910}.webp          the whole gate, standing open, with a clear background
 *   {hour}/{1820,910}/{00..}.webp   the part that changes as the leaf swings, one picture every STEP degrees
 *   {hour}-{part}-{1400,800}.webp   the close-ups, on the section's own ground
 *
 * Sharp comes with Next.
 */
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLOSE, OPEN, PATCH, SIZE, STEP } from '../../src/lib/gate/view.ts';

const here = dirname(fileURLToPath(import.meta.url));
const masters = process.argv[2] ?? join(here, '../../media-src/gate');
const out = join(here, '../../public/media/gate');
const sharp = createRequire(import.meta.url)('sharp');
const GROUND = { day: [251, 246, 236], night: [50, 19, 28] };

const read = async (name) => {
  const { data, info } = await sharp(join(masters, `${name}.png`)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
};
const picture = ({ data, w, h }) => sharp(data, { raw: { width: w, height: h, channels: 4 } });
const ease = (t) => { const c = Math.min(1, Math.max(0, t)); return c * c * (3 - 2 * c); };
/** 0 on the picture's edge, 1 from `by` pixels inside it. */
const inside = (x, y, w, h, by) => ease(Math.min(x + 0.5, y + 0.5, w - x - 0.5, h - y - 0.5) / by);

function each({ w, h }, fn) {
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) fn(x, y, (y * w + x) * 4);
}

rmSync(out, { recursive: true, force: true });
let total = 0;
const save = async (image, file, options) => {
  mkdirSync(dirname(join(out, file)), { recursive: true });
  const info = await image.webp({ effort: 6, smartSubsample: true, ...options }).toFile(join(out, file));
  total += info.size;
  return info.size;
};

for (const hour of ['day', 'night']) {
  if (!existsSync(join(masters, `${hour}.png`))) continue;
  const whole = await read(hour);
  const [px, py, pw, ph] = PATCH;
  // Shadow and lamplight reach the edge of the view: let them fade out before it. At night the lit ground
  // around the plinth goes almost altogether, or it reads as two stains at the corners.
  each(whole, (x, y, i) => {
    const alpha = whole.data[i + 3];
    const solid = ease((alpha - 200) / 50);
    const beside = Math.max(px - x, x - px - pw, y - py - ph, 0);
    const ground = hour === 'night' ? 1 - 0.9 * ease(beside / 60) * ease((y / whole.h - 0.45) / 0.15) : 1;
    whole.data[i + 3] = Math.round(alpha * (solid + (1 - solid) * ground * inside(x, y, whole.w, whole.h, 70)));
  });
  const sizes = [];
  sizes.push(await save(picture(whole), `${hour}-${SIZE[0]}.webp`, { quality: 84, alphaQuality: 90 }));
  sizes.push(await save(picture(whole).resize(SIZE[0] / 2), `${hour}-${SIZE[0] / 2}.webp`, { quality: 84, alphaQuality: 90 }));

  let swing = [0, 0];
  for (let i = 0; i * STEP <= OPEN; i += 1) {
    const name = `${hour}-leaf-${String(i).padStart(2, '0')}`;
    if (!existsSync(join(masters, `${name}.png`))) continue;
    const leaf = await read(name);
    // Melt its border into the whole picture, so the two meet without a line.
    each(leaf, (x, y, o) => {
      const t = inside(x, y, leaf.w, leaf.h, 14);
      if (t >= 1) return;
      const b = ((y + py) * whole.w + x + px) * 4;
      const a1 = leaf.data[o + 3] * t;
      const a0 = whole.data[b + 3] * (1 - t);
      const a = a0 + a1;
      for (let c = 0; c < 3; c += 1) leaf.data[o + c] = a ? Math.round((leaf.data[o + c] * a1 + whole.data[b + c] * a0) / a) : 0;
      leaf.data[o + 3] = Math.round(a);
    });
    const file = (w) => `${hour}/${w}/${String(i).padStart(2, '0')}.webp`;
    swing[0] += await save(picture(leaf), file(SIZE[0]), { quality: 76, alphaQuality: 80 });
    swing[1] += await save(picture(leaf).resize(leaf.w / 2), file(SIZE[0] / 2), { quality: 78, alphaQuality: 80 });
  }

  const close = [];
  for (const part of Object.keys(CLOSE)) {
    if (!existsSync(join(masters, `${hour}-${part}.png`))) continue;
    const shot = await read(`${hour}-${part}`);
    each(shot, (x, y, i) => {
      const a = shot.data[i + 3] / 255;
      for (let c = 0; c < 3; c += 1) shot.data[i + c] = Math.round(shot.data[i + c] * a + GROUND[hour][c] * (1 - a));
      shot.data[i + 3] = Math.round(255 * inside(x, y, shot.w, shot.h, 60));
    });
    for (const w of [1400, 800]) close.push(await save(picture(shot).resize(w), `${hour}-${part}-${w}.webp`, { quality: 80, alphaQuality: 80 }));
  }
  const kb = (list) => list.map((n) => `${Math.round(n / 1024)}`).join(' ');
  console.log(`${hour}: whole ${kb(sizes)} KB, swing ${kb(swing)} KB, close-ups ${kb(close)} KB`);
}
console.log(`total ${(total / 1048576).toFixed(1)} MB`);
