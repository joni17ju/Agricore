/**
 * Checks the module cover photos:
 *
 *   npm run check:module-covers             (from backend/)
 *   npm run check:module-covers -- --no-db  (files and credits only)
 *
 * - every module has its cover file in frontend/public/images/modules, under
 *   300 KB and at least 1200 px wide, with its 640 px copy;
 * - every cover has an entry in credits.json with an allowed licence
 *   (CC0, public domain, CC BY, CC BY-SA) and its author and source;
 * - the seed data (frontend/src/data/modules.js) and the database store the
 *   same path for each module (a cover an instructor uploaded is accepted).
 * Exit code 1 if anything is wrong.
 */
import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { MODULE_COVERS, checkCovers, readCredits } from './lib/moduleCovers.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const credits = readCredits();
const problems = checkCovers({ credits });

const seed = (await import(pathToFileURL(path.resolve(HERE, '../../frontend/src/data/modules.js')).href)).default;
for (const w of MODULE_COVERS) {
  const m = seed.find((x) => x.moduleNumber === w.moduleNumber);
  if (m?.coverImage !== w.coverImage) problems.push(`Module ${w.moduleNumber}: the seed data has coverImage ${JSON.stringify(m?.coverImage)}, expected ${w.coverImage}`);
  if (w.description !== undefined && m?.description !== w.description) problems.push(`Module ${w.moduleNumber}: the seed data has another description`);
}

if (!process.argv.includes('--no-db')) {
  const { default: mongoose } = await import('mongoose');
  const { Module } = await import('../models/index.js');
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 15000 });
  try {
    const stored = Object.fromEntries((await Module.find().select('moduleNumber coverImage').lean()).map((m) => [m.moduleNumber, m.coverImage ?? null]));
    problems.push(...checkCovers({ credits, stored }).filter((p) => !problems.includes(p)));
  } finally {
    await mongoose.disconnect();
  }
} else console.log('Database not checked (--no-db).');

const licences = credits.reduce((m, c) => ({ ...m, [c.licence]: (m[c.licence] ?? 0) + 1 }), {});
console.log(`${MODULE_COVERS.length} modules, ${credits.length} credits. Licences: ${Object.entries(licences).map(([k, v]) => `${k} ${v}`).join(', ')}`);
for (const p of problems) console.log(`  PROBLEM ${p}`);
console.log(problems.length ? `\n${problems.length} problem(s).` : '\nAll module covers are in order.');
process.exit(problems.length ? 1 : 0);
