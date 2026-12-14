// Draws the site's bands and papers from the gate's own ornament (src/lib/gate/ornament.ts).
//
//   public/media/ornament/points.svg   one gilded point on its rail, repeated along a section's top edge
//   public/media/ornament/scroll.svg   the scrollwork on its side between rules, a knot between each
//   public/media/ornament/crest.svg    the scrollwork upright, once
//   public/media/ornament/paper.svg    the same, scattered and nearly invisible, for deep wine grounds
//
// Each repeats on both sides of its centre, so a band is always symmetrical about the middle of the screen.
// Usage: node scripts/build-ornament.mjs   (Node 22.18+ reads the .ts file as it is)
import { mkdirSync, writeFileSync } from 'node:fs';
import { FOUR, KNOT, POINT, SCROLL } from '../src/lib/gate/ornament.ts';

const GOLD = '#b99a66';
const out = new URL('../public/media/ornament/', import.meta.url);
mkdirSync(out, { recursive: true });
const write = (name, w, h, body, box = `0 0 ${w} ${h}`) => {
  writeFileSync(new URL(`${name}.svg`, out), `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${box}">${body}</svg>\n`);
};

const scroll = `${FOUR.map((t) => `<path${t ? ` transform="${t}"` : ''} d="${SCROLL}"/>`).join('')}<path d="${KNOT}"/>`;

write('points', 28, 28, `<g fill="${GOLD}"><path d="M0 24h28v1H0zM0 27.500h28v.5H0z"/><g transform="translate(14 24)"><path d="${POINT.collar}"/><path d="${POINT.blade}"/></g></g>`);

write(
  'scroll',
  64,
  58,
  `<g fill="${GOLD}"><path d="M0 0h64v1H0zM0 4h64v.5H0zM0 57h64v1H0zM0 53.500h64v.5H0z"/><g transform="translate(32 29) rotate(90)">${scroll}</g><path transform="translate(0 29)" d="${KNOT}"/><path transform="translate(64 29)" d="${KNOT}"/></g>`,
);

write('crest', 44, 56, `<g fill="${GOLD}">${scroll}</g>`, '-22 -28 44 56');

write('paper', 150, 150, `<g fill="#f5efe6" fill-opacity=".032"><g transform="translate(37.500 37.500)">${scroll}</g><g transform="translate(112.500 112.500)">${scroll}</g></g>`);
