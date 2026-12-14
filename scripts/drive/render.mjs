/**
 * Photographs the drive to the lodge for desktops without usable WebGL, which play these pictures in its place.
 * Phones and everything else draw the same scene live (src/lib/drive).
 *
 *   PLAYWRIGHT=/path/to/playwright ESBUILD=/path/to/esbuild node scripts/drive/render.mjs [from] [to]
 *
 * Writes public/media/seq/drive/d/{0001…}.webp, then run scripts/count-frames.mjs. Needs a Playwright with Chrome
 * and esbuild (neither is a dependency of the site); Sharp comes with Next. No graphics card: about 15 minutes.
 * Run it again after any change to src/lib/drive or the town, or the two versions will differ.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const COUNT = 160;
/** The shape is also PICTURE in src/components/FindUs.tsx. */
const [WIDTH, HEIGHT] = [1600, 1000];

const root = (p) => fileURLToPath(new URL(`../../${p}`, import.meta.url));
const need = createRequire(import.meta.url);
const { chromium } = need(process.env.PLAYWRIGHT ?? 'playwright');
const esbuild = need(process.env.ESBUILD ?? 'esbuild');
const sharp = need('sharp');
const [from, to] = [Number(process.argv[2] ?? 1), Number(process.argv[3] ?? COUNT)];
const out = root('public/media/seq/drive/d');
mkdirSync(out, { recursive: true });

const bundle = await esbuild.build({ entryPoints: [root('scripts/drive/stage.ts')], bundle: true, write: false, format: 'iife', logLevel: 'error' });
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-gpu-watchdog'] });
const page = await browser.newPage();
page.on('pageerror', (error) => console.log(error.message));
const font = readFileSync(root('src/fonts/manrope-latin-wght-normal.woff2')).toString('base64');
await page.setContent(`<style>@font-face{font-family:Manrope;font-weight:200 800;src:url(data:font/woff2;base64,${font})}</style>`);
await page.evaluate(() => document.fonts.load('650 40px Manrope'));
await page.addScriptTag({ content: bundle.outputFiles[0].text });
await page.evaluate(([town, w, h]) => window.stage.start(town, w, h), [JSON.parse(readFileSync(root('public/media/drive/town.json'), 'utf8')), WIDTH, HEIGHT]);

let total = 0;
for (let i = from; i <= to; i += 1) {
  const url = await page.evaluate((p) => window.stage.shoot(p), (i - 1) / (COUNT - 1));
  const { size } = await sharp(Buffer.from(url.split(',')[1], 'base64'))
    .resize(WIDTH, HEIGHT)
    .webp({ quality: 74, effort: 6, smartSubsample: true })
    .toFile(`${out}/${String(i).padStart(4, '0')}.webp`);
  total += size;
  if (i % 10 === 0 || i === to) console.log(i, `${Math.round(total / 1024)} KB so far`);
}
await browser.close();
