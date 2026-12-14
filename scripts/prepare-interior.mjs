// Builds the interior walkthrough's web frames from the rendered frames.
//
//   public/media/seq/interior/d/####.webp   desktop: 1280x720, every 2nd source frame
//   public/media/seq/interior/m/####.webp   upright phones: 560x420 (a 4:3 crop that pans per beat, at
//                                            the size a phone draws it), every 3rd
//   public/media/stills/interior-*-{640,1280}.webp   posters and the reduced-motion room cards
//   media-src/stills/interior-*.jpg          the same stills, so prepare-web-media.sh can rebuild them
//   src/lib/interior.json                    where each beat sits on the scroll and in the film
//
// The beats come from src/lib/interiorBeats.json. A hold ships no frames of its own: the camera
// is still, and the rendered frames differ only by noise, which would shimmer under the scroll.
//
// Usage: node scripts/prepare-interior.mjs [frames-dir] [--timing]
//   --timing rewrites only interior.json, after a change to the vh values.
//   frames-dir holds 0000.jpg … 1100.jpg. Default: media-src/interior-frames, unpacked from
//   blender/renders/interior-v3-frames.tar when it is missing.
// Then: node scripts/count-frames.mjs
// Needs ffmpeg with libwebp.
import { execFile, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const plan = JSON.parse(readFileSync(join(root, 'src/lib/interiorBeats.json'), 'utf8'));
const tar = join(root, 'blender/renders/interior-v3-frames.tar');
// --timing: only rewrite interior.json (after changing vh values), leaving the frames alone.
const timingOnly = process.argv.includes('--timing');
const given = process.argv.slice(2).find((a) => !a.startsWith('--'));
const src = given ?? join(root, 'media-src/interior-frames');

const name = (f) => `${String(f).padStart(4, '0')}.jpg`;
if (!timingOnly) {
  if (!existsSync(join(src, name(0)))) {
    if (given || !existsSync(tar)) throw new Error(`No frames in ${src}`);
    mkdirSync(src, { recursive: true });
    execFileSync('tar', ['xf', tar, '-C', src, '--strip-components', '1']);
  }
  for (const f of [0, plan.frames - 1]) if (!existsSync(join(src, name(f)))) throw new Error(`Missing ${name(f)} in ${src}`);
}

// The camera finish that survives compression: a soft highlight glow, the rooms opened up to daylight (the client
// asked for a brighter site, 2026-12-14) and a touch more colour. Grain is left to the page (it doubles the file size).
const GRADE =
  "format=gbrp,split[a][b];[b]gblur=sigma=9,curves=all='0/0 0.7/0 1/1'[g];" +
  '[a][g]blend=all_mode=screen:all_opacity=0.2,' +
  "curves=all='0/0 0.12/0.17 0.35/0.5 0.6/0.755 0.85/0.94 1/1',eq=saturation=0.94,colorbalance=rm=-0.02:bm=0.03:rh=-0.01:bh=0.03";

/** Which source frames a set keeps, where each beat starts and ends in that list, and the phone pan. */
function layout(step) {
  const kept = []; // { frame, mx }
  const span = {}; // beat id → [first index, last index]
  let afterHold = false;
  let mx = plan.beats[0].mx ?? 0.5;
  for (const beat of plan.beats) {
    if (beat.hold) {
      span[beat.id] = [kept.length - 1, kept.length - 1];
      afterHold = true;
      continue;
    }
    const frames = [];
    for (let f = beat.from; f < beat.to; f += step) frames.push(f);
    frames.push(beat.to);
    // The first frame repeats the picture already on screen (the previous beat's last frame, or
    // the far end of a hold), so it is dropped.
    if (kept.length && (afterHold || kept[kept.length - 1].frame === frames[0])) frames.shift();
    const first = kept.length - (kept.length ? 1 : 0);
    const mx0 = mx;
    const mx1 = beat.mx ?? mx;
    frames.forEach((frame, i) => kept.push({ frame, mx: mx0 + ((mx1 - mx0) * (i + 1)) / frames.length }));
    span[beat.id] = [Math.max(0, first), kept.length - 1];
    mx = mx1;
    afterHold = false;
  }
  return { kept, span };
}

const total = plan.beats.reduce((sum, b) => sum + b.vh, 0) + plan.exitVh;
const round = (v) => Math.round(v * 1e5) / 1e5;

/** Scroll share (0–1 of the chapter) at which each beat starts and ends. */
const scroll = {};
{
  let at = 0;
  for (const beat of plan.beats) {
    scroll[beat.id] = [round(at / total), round((at + beat.vh) / total)];
    at += beat.vh;
  }
}

/** Scroll → film knots for one set: straight runs while the camera moves, flat while it holds. */
function knots({ kept, span }) {
  const last = kept.length - 1;
  const out = [[0, 0]];
  for (const beat of plan.beats) out.push([scroll[beat.id][1], round(span[beat.id][1] / last)]);
  out.push([1, 1]);
  return out;
}

/** Where a source frame falls on the scroll (for the doorway blooms). */
function scrollAt(frame) {
  const beat = plan.beats.find((b) => !b.hold && frame >= b.from && frame <= b.to);
  if (!beat) throw new Error(`Frame ${frame} is not inside a moving beat`);
  const [s0, s1] = scroll[beat.id];
  return round(s0 + ((frame - beat.from) / (beat.to - beat.from)) * (s1 - s0));
}

const jobs = [];
const ff = (args) =>
  new Promise((resolve, reject) =>
    execFile('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], (err, _out, stderr) =>
      err ? reject(new Error(stderr || err.message)) : resolve(),
    ),
  );
const webp = (input, filter, quality, output) =>
  jobs.push(() =>
    ff(['-i', input, '-filter_complex', `[0]${GRADE}${filter}`, '-frames:v', '1', '-c:v', 'libwebp', '-quality', String(quality), '-compression_level', '4', output]),
  );

const sets = {};
for (const [set, step] of Object.entries(plan.step)) {
  const plan1 = layout(step);
  sets[set] = { count: plan1.kept.length, knots: knots(plan1) };
  if (timingOnly) continue;
  const out = join(root, 'public/media/seq/interior', set);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  plan1.kept.forEach(({ frame, mx }, i) => {
    const file = join(out, `${String(i + 1).padStart(4, '0')}.webp`);
    if (set === 'd') webp(join(src, name(frame)), '', 76, file);
    else webp(join(src, name(frame)), `,crop=960:720:${Math.round(320 * mx)}:0,scale=560:420:flags=lanczos`, 62, file);
  });
}

const stills = join(root, 'public/media/stills');
const stillSrc = join(root, 'media-src/stills');
mkdirSync(stills, { recursive: true });
mkdirSync(stillSrc, { recursive: true });
for (const [id, frame] of Object.entries(timingOnly ? {} : plan.stills)) {
  const input = join(src, name(frame));
  jobs.push(() => ff(['-i', input, '-filter_complex', `[0]${GRADE}`, '-frames:v', '1', '-q:v', '2', join(stillSrc, `${id}.jpg`)]));
  for (const w of [1280, 640]) webp(input, `,scale=${w}:-2:flags=lanczos`, 78, join(stills, `${id}-${w}.webp`));
}

// Run the encodes a few at a time.
let next = 0;
let done = 0;
const worker = async () => {
  while (next < jobs.length) {
    await jobs[next++]();
    done += 1;
    if (done % 100 === 0) console.log(`${done} / ${jobs.length}`);
  }
};
await Promise.all(Array.from({ length: Math.max(2, Math.min(8, cpus().length)) }, worker));

// When each room is on screen: `enter` as the camera turns to its door, `rest` when the film first
// holds there, `leave` when its last hold ends.
const rooms = {};
plan.beats.forEach((beat, i) => {
  if (!beat.room) return;
  const room = (rooms[beat.room] ??= { enter: scroll[plan.beats[Math.max(0, i - 1)].id][0], rest: scroll[beat.id][0], leave: 0 });
  room.leave = scroll[beat.id][1];
});
const data = {
  note: 'Written by scripts/prepare-interior.mjs from interiorBeats.json. Do not edit by hand.',
  vh: total,
  sets,
  beats: scroll,
  blooms: plan.blooms.map(scrollAt),
  rooms,
};
writeFileSync(join(root, 'src/lib/interior.json'), `${JSON.stringify(data, null, 2)}\n`);
console.log(`interior: d ${sets.d.count} frames, m ${sets.m.count} frames, ${total}vh`);
