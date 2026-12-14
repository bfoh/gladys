// Writes src/lib/sequences.json: how many frames each clip has in each set, and a version (v) taken from the files
// themselves. It goes into each picture's address, so that a browser holding an older film never mixes the two.
// Run after scripts/prepare-web-media.sh:  node scripts/count-frames.mjs
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const seq = join(root, 'public/media/seq');
const out = {};
for (const id of readdirSync(seq).sort()) {
  out[id] = {};
  const hash = createHash('sha256');
  for (const set of ['d', 'm']) {
    const dir = join(seq, id, set);
    if (!existsSync(dir)) continue;
    const files = readdirSync(dir).filter((f) => f.endsWith('.webp')).sort();
    out[id][set] = files.length;
    for (const file of files) hash.update(readFileSync(join(dir, file)));
  }
  out[id].v = hash.digest('hex').slice(0, 8);
}
writeFileSync(join(root, 'src/lib/sequences.json'), `${JSON.stringify(out, null, 2)}\n`);
console.log(out);
