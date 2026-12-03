/**
 * Downloads the Module 3 (Pest Identification) photos listed in
 * frontend/public/images/entomology/module-3/photos-manifest.json, re-checks
 * each licence on its Wikimedia Commons page, converts them to WebP (and
 * 480 px thumbnails) and writes credits.json. Safe to re-run any time: photos
 * already in place are kept (use --force to redo them).
 *
 *   node scripts/fetch-entomology-photos.js            (from backend/)
 *   node scripts/fetch-entomology-photos.js --force
 *   npm run fetch:entomology-photos                    (from frontend/)
 *
 * It needs the image tool "sharp", installed OUTSIDE the app so the app's
 * dependencies do not change:  npm install --prefix ../tools sharp
 * and then:  SHARP_DIR=../tools node scripts/fetch-entomology-photos.js
 * The originals are kept in a temporary folder, never in the repository.
 */
import fs from 'node:fs';
import path from 'node:path';
import { PHOTO_DIR, fetchPhotos } from './lib/entomologyPhotos.js';

const manifest = JSON.parse(fs.readFileSync(path.join(PHOTO_DIR, 'photos-manifest.json'), 'utf8'));
console.log(`${manifest.photos.length} photos in the manifest.`);
const r = await fetchPhotos({ manifest, force: process.argv.includes('--force') });
console.log(`\nSaved ${r.done.length}, already there ${r.skipped.length}, failed ${r.failed.length}.`);
for (const f of r.failed) console.log(`  ${f.slug}: ${f.reason}`);
process.exit(r.failed.length ? 1 : 0);
