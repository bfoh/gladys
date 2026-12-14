// The drive film's light, and its web frames.
//
//   media-src/drive/master/{d,m}/####.webp  the frames as Blender made them (q90)
//   public/media/seq/drive/{d,m}/####.webp  what the site plays
//
// The film was lit to end at night. The client asked for a brighter site (2026-12-14), so each picture is opened up
// by its own hour (gold and night, from track.json): sunlight, then a golden late afternoon, then a rosy dusk with
// the lamps lit. The hour moves slowly, so neighbours always match.
//
// Usage: node scripts/drive/grade.mjs [--try outdir d:20,400,630 m:10]   then node scripts/count-frames.mjs
// Needs ffmpeg with libwebp, and media-src/drive (not in git).
import { execFile } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { cpus } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const { sets } = JSON.parse(readFileSync(join(root, 'media-src/drive/track.json'), 'utf8'));
const QUALITY = { d: 44, m: 46 };

/** Tone curve at 0.06, 0.2, 0.45 and 0.75, then saturation, then the colour balance: shadows, middles, lights (r, g, b). */
const DAY = [0.1, 0.315, 0.61, 0.885, 1.1, 0, 0, 0.01, 0.02, 0, -0.01, 0.01, 0, -0.01];
const GOLD = [0.14, 0.41, 0.72, 0.93, 1.06, 0.02, 0, 0, 0.04, 0.01, -0.03, 0.02, 0, -0.02];
const DUSK = [0.2, 0.49, 0.74, 0.89, 1.08, 0.12, 0.005, 0, 0.17, 0.02, -0.045, 0.02, 0, -0.07];
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

function filter({ gold, night }) {
  const [a, b, c, d, saturation, ...balance] = mix(mix(DAY, GOLD, gold), DUSK, night).map((v) => +v.toFixed(4));
  const names = ['rs', 'gs', 'bs', 'rm', 'gm', 'bm', 'rh', 'gh', 'bh'];
  return `format=gbrp,curves=all='0/0 0.06/${a} 0.2/${b} 0.45/${c} 0.75/${d} 1/1',eq=saturation=${saturation},colorbalance=${names.map((n, i) => `${n}=${balance[i]}`).join(':')}`;
}

const trial = process.argv.indexOf('--try');
const jobs = [];
for (const set of ['d', 'm']) {
  const from = join(root, 'media-src/drive/master', set);
  const to = trial > 0 ? process.argv[trial + 1] : join(root, 'public/media/seq/drive', set);
  const asked = trial > 0 ? (process.argv.slice(trial + 2).find((a) => a.startsWith(`${set}:`))?.slice(2).split(',').map(Number) ?? []) : null;
  const files = readdirSync(from).filter((f) => f.endsWith('.webp')).sort();
  if (files.length !== sets[set].frames.length) throw new Error(`${set}: ${files.length} pictures for ${sets[set].frames.length} places on the way`);
  mkdirSync(to, { recursive: true });
  files.forEach((file, i) => {
    if (asked && !asked.includes(i + 1)) return;
    const out = join(to, asked ? `${set}${file}` : file);
    jobs.push(['-i', join(from, file), '-vf', filter(sets[set].frames[i]), '-frames:v', '1', '-c:v', 'libwebp', '-quality', String(QUALITY[set]), '-compression_level', '6', out]);
  });
}
let next = 0;
await Promise.all(
  Array.from({ length: Math.max(2, cpus().length - 1) }, async () => {
    while (next < jobs.length) {
      const args = jobs[next++];
      await new Promise((resolve, reject) => execFile('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], (error, _out, text) => (error ? reject(new Error(text || error.message)) : resolve())));
    }
  }),
);
console.log(`${jobs.length} pictures`);
