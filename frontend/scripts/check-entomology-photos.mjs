/**
 * Checks the Module 3 (Pest Identification) photos:
 *
 *   npm run check:entomology-photos        (from frontend/)
 *
 * - every photo in credits.json exists, is at least 1600 px on the long side,
 *   is under 350 KB, has its 480 px thumbnail, and a credit (author, page)
 *   with an allowed licence (CC0, public domain, CC BY, CC BY-SA);
 * - every specimen of the game (backend/content/pest-id/module-3.json) has
 *   a photo with a credit, or a labelled illustration: the game never points
 *   at a missing file.
 * Exit code 1 if anything is wrong.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BACKEND = path.resolve(HERE, '../../backend');
const { checkPhotos, PHOTO_DIR } = await import(pathToFileURL(path.join(BACKEND, 'scripts/lib/entomologyPhotos.js')).href);
const content = JSON.parse(fs.readFileSync(path.join(BACKEND, 'content/pest-id/module-3.json'), 'utf8'));
const specimens = content.levels.flatMap((l) => l.specimens);
const problems = checkPhotos({ outDir: PHOTO_DIR, specimens });
const credits = JSON.parse(fs.readFileSync(path.join(PHOTO_DIR, 'credits.json'), 'utf8')).photos ?? [];
const licences = credits.reduce((m, c) => ({ ...m, [c.licence]: (m[c.licence] ?? 0) + 1 }), {});
const sources = credits.reduce((m, c) => ({ ...m, [c.source]: (m[c.source] ?? 0) + 1 }), {});
console.log(`${credits.length} photos, ${specimens.length} specimens in ${content.levels.length} levels.`);
console.log(`Licences: ${Object.entries(licences).map(([k, v]) => `${k} ${v}`).join(', ')}`);
console.log(`Sources: ${Object.entries(sources).map(([k, v]) => `${k} ${v}`).join(', ')}`);
const illustrated = specimens.filter((s) => !s.photo?.file);
if (illustrated.length) console.log(`Illustrations (no photo yet): ${illustrated.map((s) => s.id).join(', ')}`);
for (const p of problems) console.log(`  PROBLEM ${p}`);
console.log(problems.length ? `\n${problems.length} problem(s).` : '\nAll photos are in order.');
process.exit(problems.length ? 1 : 0);
