#!/usr/bin/env node
// Hands the film's camera to Blender: every frame of the drive, worked out by src/lib/drive/shot.ts.
//   node scripts/drive/track.mjs      (needs esbuild: set ESBUILD to its folder if it is not installed here)
// Writes media-src/drive/track.json. Run it again, and the film with it, after any change to shot.ts.
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = (p) => fileURLToPath(new URL(`../../${p}`, import.meta.url));
const { build } = createRequire(import.meta.url)(process.env.ESBUILD ?? 'esbuild');
mkdirSync(root('media-src/drive'), { recursive: true });
const out = root('media-src/drive/shot.build.mjs');
await build({ entryPoints: [root('src/lib/drive/shot.ts')], bundle: true, format: 'esm', outfile: out, logLevel: 'error' });
const { createDrive, BASE, FRAME } = await import(pathToFileURL(out));
const drives = { d: createDrive('d'), m: createDrive('m') };
const drive = drives.d;
const track = { path: { x: drive.path.x, z: drive.path.z, turns: drive.path.turns, junctions: drive.path.junctions, length: drive.path.length }, sight: [], sets: {} };
for (const [set, { width, height, count }] of Object.entries(FRAME))
  track.sets[set] = { width, height, frames: Array.from({ length: count }, (_, i) => drives[set].shot(i / (count - 1), width / height)) };
// The town is planted once, for both films and for good, from the lines of sight of the first wide film: all its trees
// come from one run of chance, so a camera moved later must not touch them. world.py takes away what stands in its way.
for (const [count, aspect] of [[BASE, FRAME.d.width / FRAME.d.height], [FRAME.m.count, FRAME.m.width / FRAME.m.height]])
  track.sight.push(Array.from({ length: count }, (_, i) => drives.m.shot(i / (count - 1), aspect)));
writeFileSync(root('media-src/drive/track.json'), JSON.stringify(track));
console.log(Object.entries(FRAME).map(([k, v]) => `${k}: ${v.count} frames`).join(', '), '· turns at', drive.path.turns.map(Math.round).join(', '), 'of', Math.round(drive.path.length), 'm');
