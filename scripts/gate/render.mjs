/**
 * Renders the pictures of the gate used in "Crafted in gold" from the three.js model beside this file.
 *
 *   PLAYWRIGHT=/path/to/playwright ESBUILD=/path/to/esbuild node scripts/gate/render.mjs [out-dir] [only]
 *
 * Needs a Playwright with Chrome and esbuild (neither is a dependency of the site), and no graphics card: it
 * runs on the software renderer, several hours for the whole set. Finished masters are kept in out-dir and skipped
 * next time, so it can be stopped and started. Then run encode.mjs. `only` is a name prefix, to redo one picture.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLOSE, OPEN, PATCH, SIZE, STEP, TALL } from '../../src/lib/gate/view.ts';

const here = dirname(fileURLToPath(import.meta.url));
const out = process.argv[2] ?? join(here, '../../media-src/gate');
const only = process.argv[3] ?? '';
mkdirSync(out, { recursive: true });
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');
const bundle = join(out, 'stage.js');
execFileSync(process.env.ESBUILD ?? 'esbuild', [join(here, 'stage.mjs'), '--bundle', '--format=iife', `--outfile=${bundle}`, '--log-level=error'], { stdio: 'inherit', env: { ...process.env, NODE_PATH: join(here, '../../node_modules') } });

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-gpu-watchdog'] });
const page = await browser.newPage();
page.on('console', (m) => /ERROR|LOST/.test(m.text()) && console.log(m.text().slice(0, 900)));
await page.setContent('<canvas></canvas>');
await page.addScriptTag({ path: bundle });

async function shoot(name, options) {
  const file = join(out, `${name}.png`);
  if (!name.startsWith(only) || (existsSync(file) && !only)) return;
  const from = Date.now();
  const url = await page.evaluate((o) => window.gateStage.render(o), options);
  writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
  console.log(name, `${Math.round((Date.now() - from) / 1000)}s`);
}

const hours = [['night', true], ['day', false]];
for (const [hour, night] of hours) await shoot(`${hour}`, { angle: OPEN, night, width: SIZE[0], samples: 192 });
for (const [hour, night] of hours) {
  for (const [part, { at, zoom, angle }] of Object.entries(CLOSE)) {
    const w = 1 / zoom;
    await shoot(`${hour}-${part}`, { angle, night, crop: [at[0] - w / 2, at[1] - (w * TALL) / 2, w, w * TALL], width: 1400, samples: 136, lens: 0.02 });
  }
}
// The leaf, every two degrees.
const patch = PATCH.map((v, i) => v / SIZE[i % 2]);
for (const [hour, night] of hours) for (let i = 0; i * STEP <= OPEN; i += 1) await shoot(`${hour}-leaf-${String(i).padStart(2, '0')}`, { angle: i * STEP, night, crop: patch, width: PATCH[2], samples: 72 });
await browser.close();
