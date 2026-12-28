/**
 * Checks the Bug Lab content (Module 3): photos and thumbnails, hotspots,
 * features, keys, species cards and field defence, and that a tap on each part finds it. See scripts/lib/pestLabCheck.js.
 *
 *   npm run check:pest-lab            (from backend/)
 *   node scripts/check-pest-lab.js --content content/pest-id/module-3.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { PHOTO_DIR } from './lib/entomologyPhotos.js';
import { checkPestLab } from './lib/pestLabCheck.js';
import { publicPest } from '../utils/pestId.js';
import { spotAt } from '../../frontend/src/components/missions/pest/lensSpots.js';

const i = process.argv.indexOf('--content');
const file = path.resolve(i > -1 ? process.argv[i + 1] : 'content/pest-id/module-3.json');
const content = JSON.parse(fs.readFileSync(file, 'utf8'));
const { errors, notes, summary } = checkPestLab({ content, photoDir: PHOTO_DIR });
// The photo starts clean, so every part must be findable: a tap on its middle finds that part and no other, on the narrowest phone photo.
content.levels.forEach((level, n) => {
  for (const s of publicPest(level).specimens) for (const h of s.hotspots) {
    if (spotAt(s.hotspots, { x: h.x, y: h.y, pxW: 220, pxH: 280 })?.id !== h.id) errors.push(`Level ${n + 1} ${s.id}: a tap on ${h.id} finds another part`);
  }
});
for (const s of summary) console.log(s);
for (const n of notes) console.log(`note  ${n}`);
for (const e of errors) console.log(`ERROR ${e}`);
console.log(errors.length ? `\n${errors.length} problem(s) found.` : '\nThe Bug Lab content is complete: every photo, hotspot, key and match checks out.');
process.exit(errors.length ? 1 : 0);
