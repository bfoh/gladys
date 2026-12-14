// Cuts each room's two pictures for the price list out of the interior renderings.
//
//   public/media/rooms/<id>-{288,576}.webp   the room, upright, for the arch
//   public/media/rooms/<id>-detail.webp      something close by, for the small picture over its corner
//
// Crops are w:h:x:y in the 1280x720 rendering. A room with no picture gets none: the list shows it shut.
// Usage: node scripts/prepare-rooms.mjs   (needs ffmpeg with libwebp)
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const still = (id) => `${root}media-src/stills/interior-${id}.jpg`;
const ROOMS = {
  standard: { wide: [still('standard'), '576:720:352:0'], detail: [`${root}public/media/seq/interior/d/0218.webp`, '420:525:300:160'] },
  executive: { wide: [still('executive'), '576:720:290:0'], detail: [still('executive'), '300:375:930:345'] },
  'family-twin': { wide: [still('family-twin'), '576:720:640:0'], detail: [still('family-twin'), '300:375:440:130'] },
};

const out = `${root}public/media/rooms`;
mkdirSync(out, { recursive: true });
const cut = ([input, crop], width, file) =>
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', input, '-vf', `crop=${crop},scale=${width}:-2:flags=lanczos`, '-frames:v', '1', '-c:v', 'libwebp', '-quality', '82', `${out}/${file}.webp`]);
for (const [id, { wide, detail }] of Object.entries(ROOMS)) {
  cut(wide, 576, `${id}-576`);
  cut(wide, 288, `${id}-288`);
  cut(detail, 360, `${id}-detail`);
}
