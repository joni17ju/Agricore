/**
 * Checks the lesson figures ("Figures and photos"):
 *
 *   npm run check:lesson-figures             (from backend/)
 *   npm run check:lesson-figures -- --no-db  (files, credits, seed and code only)
 *
 * - every figure with a shipped url (/images/lessons/…), in the seed data and
 *   in the database, has its file, under 300 KB, at least 1000 px wide, with
 *   an entry in credits.json under an allowed licence (CC0, public domain,
 *   CC BY, CC BY-SA);
 * - the seed data holds the installed url and credit of each listed figure;
 * - students never get a placeholder: the API drops empty figures for them,
 *   the lesson page shows only figures with a url, and no placeholder
 *   component is left in the app.
 * Exit code 1 if anything is wrong.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { LESSON_FIGURES, checkFigures, readFigureCredits } from './lib/lessonFigures.js';
import PHOTO_FIGURES from './lib/diagrams/photos.js';
import { forViewer } from '../utils/lessonMedia.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND = path.resolve(HERE, '../../frontend/src');
const credits = readFigureCredits();
const problems = [];

// Seed data.
const seed = (await import(pathToFileURL(path.join(FRONTEND, 'data/lessons.js')).href)).default;
const seedItems = seed.flatMap((l) => (l.mediaAssets ?? []).map((a) => ({ where: `seed ${a.assetId}`, ...a })));
problems.push(...checkFigures({ credits, items: seedItems }));
for (const w of LESSON_FIGURES) {
  const a = seedItems.find((x) => x.assetId === w.assetId);
  if (!a) problems.push(`seed: ${w.assetId} is missing`);
  else for (const k of ['url', 'credit', 'creditUrl']) if (a[k] !== w[k]) problems.push(`seed ${w.assetId}: ${k} is ${JSON.stringify(a[k])}, expected ${JSON.stringify(w[k])}`);
}
// "file#part": one photo inside a drawn figure (scripts/lib/diagrams/photos.js).
for (const c of credits) {
  const [file, part] = c.file.split('#');
  if (part ? !PHOTO_FIGURES[file] : !LESSON_FIGURES.some((w) => w.file === c.file)) problems.push(`credits.json: ${c.file} is not used by any listed figure`);
}

// No placeholder reaches students.
const student = forViewer({ mediaAssets: [{ assetId: 'a', url: null }, { assetId: 'b', url: '' }, { assetId: 'c', url: '/images/lessons/x.jpg' }] }, { role: 'student' });
if (student.mediaAssets.length !== 1) problems.push('API: a student would receive figures without a picture');
const { visibleFigures } = await import(pathToFileURL(path.join(FRONTEND, 'utils/lessonFigures.js')).href);
if (visibleFigures([{ url: null }, { url: ' ' }, { url: '/images/x.jpg' }]).length !== 1) problems.push('lesson page: visibleFigures keeps figures without a picture');
const read = (p) => fs.readFileSync(path.join(FRONTEND, p), 'utf8');
if (!/visibleFigures\(items\)/.test(read('components/common/lesson/LessonFigures.jsx'))) problems.push('LessonFigures.jsx does not filter with visibleFigures');
if (!/<LessonFigures items=\{mediaAssets\}/.test(read('components/common/lesson/LessonDocument.jsx'))) problems.push('LessonDocument.jsx does not render figures through LessonFigures');
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
for (const f of walk(FRONTEND).filter((f) => /\.(jsx?|css)$/.test(f))) {
  if (/media-placeholder/.test(fs.readFileSync(f, 'utf8'))) problems.push(`${path.relative(FRONTEND, f)}: still has a media placeholder`);
}

// Database.
let dbCount = null;
if (!process.argv.includes('--no-db')) {
  const { default: mongoose } = await import('mongoose');
  const { Lesson } = await import('../models/index.js');
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 15000 });
  try {
    const items = (await Lesson.find().select('mediaAssets').lean()).flatMap((l) => (l.mediaAssets ?? []).map((a) => ({ where: `database ${a.assetId}`, ...a })));
    dbCount = { total: items.length, filled: items.filter((a) => a.url).length };
    problems.push(...checkFigures({ credits, items }));
  } finally {
    await mongoose.disconnect();
  }
} else console.log('Database not checked (--no-db).');

const licences = credits.reduce((m, c) => ({ ...m, [c.licence]: (m[c.licence] ?? 0) + 1 }), {});
console.log(`${LESSON_FIGURES.length} shipped figures, ${credits.length} credits. Licences: ${Object.entries(licences).map(([k, v]) => `${k} ${v}`).join(', ')}`);
if (dbCount) console.log(`Database: ${dbCount.total} figures, ${dbCount.filled} with a picture or video (students see only those).`);
for (const p of problems) console.log(`  PROBLEM ${p}`);
console.log(problems.length ? `\n${problems.length} problem(s).` : '\nAll lesson figures are in order.');
process.exit(problems.length ? 1 : 0);
