/**
 * Checks the Bug Lab content (Module 3): photos and thumbnails, hotspots,
 * features, keys, species cards and field defence. See scripts/lib/pestLabCheck.js.
 *
 *   npm run check:pest-lab            (from backend/)
 *   node scripts/check-pest-lab.js --content content/pest-id/module-3.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { PHOTO_DIR } from './lib/entomologyPhotos.js';
import { checkPestLab } from './lib/pestLabCheck.js';

const i = process.argv.indexOf('--content');
const file = path.resolve(i > -1 ? process.argv[i + 1] : 'content/pest-id/module-3.json');
const content = JSON.parse(fs.readFileSync(file, 'utf8'));
const { errors, notes, summary } = checkPestLab({ content, photoDir: PHOTO_DIR });
for (const s of summary) console.log(s);
for (const n of notes) console.log(`note  ${n}`);
for (const e of errors) console.log(`ERROR ${e}`);
console.log(errors.length ? `\n${errors.length} problem(s) found.` : '\nThe Bug Lab content is complete: every photo, hotspot, key and match checks out.');
process.exit(errors.length ? 1 : 0);
