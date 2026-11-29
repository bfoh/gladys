// Writes src/lib/sequences.json: how many frames each clip has in each set.
// Run after scripts/prepare-web-media.sh:  node scripts/count-frames.mjs
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const seq = join(root, 'public/media/seq');
const out = {};
for (const id of readdirSync(seq).sort()) {
  out[id] = {};
  for (const set of ['d', 'm']) {
    const dir = join(seq, id, set);
    if (existsSync(dir)) out[id][set] = readdirSync(dir).filter((f) => f.endsWith('.webp')).length;
  }
}
writeFileSync(join(root, 'src/lib/sequences.json'), `${JSON.stringify(out, null, 2)}\n`);
console.log(out);
