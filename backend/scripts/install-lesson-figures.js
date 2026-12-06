/**
 * Fill the empty lesson figures that have a shipped photo or diagram. The
 * list is scripts/lib/lessonFigures.js; the files and credits are in
 * frontend/public/images/lessons.
 *
 *   node scripts/install-lesson-figures.js                          dry run (default): shows what would change
 *   node scripts/install-lesson-figures.js --apply                  backs up every lesson's mediaAssets, then writes
 *   node scripts/install-lesson-figures.js --restore <backup>       dry run of a restore
 *   node scripts/install-lesson-figures.js --restore <backup> --apply
 *                                                                   puts back url, credit and creditUrl from a backup
 *
 * Safety
 * - Only url, credit and creditUrl of the matched figures are written. Lesson
 *   text, other figure fields, missions, progress and scores are never touched,
 *   and nothing is deleted.
 * - A figure is matched by module, assetId, placeholderKey and title; a
 *   mismatch is reported and left alone. A figure an instructor already
 *   filled with another picture is kept.
 * - Running it again changes nothing ("Everything is already installed.").
 * - --apply first writes the mediaAssets of every lesson as they are now to
 *   backups/lesson-figures-before-<timestamp>.json (git-ignored).
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { Lesson, Module } from '../models/index.js';
import { FIGURE_DIR, LESSON_FIGURES, applyFigureInstall, applyFigureRestore, planFigureInstall, planFigureRestore } from './lib/lessonFigures.js';

const BACKEND = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : null;
};
const apply = process.argv.includes('--apply');
const restoreFile = arg('restore');
if (process.argv.includes('--restore') && !restoreFile) {
  console.log('Give the backup file: --restore backups/lesson-figures-before-<timestamp>.json');
  process.exit(1);
}

const missingFiles = LESSON_FIGURES.filter((w) => !fs.existsSync(path.join(FIGURE_DIR, ...w.file.split('/'))) || !w.credit);
if (!restoreFile && missingFiles.length) {
  console.log(`Figure files or credits missing: ${missingFiles.map((w) => w.file).join(', ')}. Nothing was changed.`);
  process.exit(1);
}

const show = (v) => (v == null || v === '' ? 'none' : JSON.stringify(v.length > 60 ? `${v.slice(0, 60)}…` : v));

await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 15000 });
try {
  const numbers = Object.fromEntries((await Module.find().select('moduleNumber').lean()).map((m) => [String(m._id), m.moduleNumber]));
  const lessons = (await Lesson.find().select('moduleId lessonNumber title mediaAssets').lean()).map((l) => ({ ...l, moduleNumber: numbers[String(l.moduleId)] }));

  if (restoreFile) {
    const backup = JSON.parse(fs.readFileSync(path.resolve(restoreFile), 'utf8'));
    const plan = planFigureRestore(lessons, backup);
    for (const row of plan.filter((r) => r.action !== 'already')) {
      if (row.action === 'gone') console.log(`${row.assetId}: no longer exists, skipped`);
      else console.log(`${row.assetId}: restore ${[...Object.entries(row.set).map(([k, v]) => `${k} → ${show(v)}`), ...Object.keys(row.unset).map((k) => `${k} removed`)].join(', ')}`);
    }
    if (!plan.some((r) => r.action === 'restore')) console.log('Nothing to restore: every figure is as in the backup.');
    else if (!apply) console.log('Dry run: nothing was changed. Add --apply to restore.');
    else for (const d of await applyFigureRestore(Lesson, plan)) console.log(`${d.assetId}: ${d.modified ? 'restored' : d.matched ? 'unchanged' : 'NOT FOUND'}`);
  } else {
    const plan = planFigureInstall(lessons);
    for (const row of plan) {
      const where = `Module ${row.moduleNumber} topic ${row.lessonNumber} ${row.assetId}`;
      if (row.action === 'missing') console.log(`${where}: not found, skipped`);
      else if (row.action === 'title-mismatch') console.log(`${where}: title is "${row.found}", expected "${row.expected}"; left alone`);
      else if (row.action === 'keep-filled') console.log(`${where}: already has another picture; kept`);
      else if (row.action === 'already') console.log(`${where}: already installed`);
      else console.log(`${where}: ${Object.entries(row.set).map(([k, v]) => `${k}: ${show(row.from[k])} → ${show(v)}`).join('; ')}`);
    }
    if (!plan.some((r) => r.action === 'update')) console.log('Everything is already installed.');
    else if (!apply) console.log('Dry run: nothing was changed. Run with --apply to write it.');
    else {
      const dir = path.join(BACKEND, 'backups');
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, `lesson-figures-before-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
      const saved = lessons.filter((l) => (l.mediaAssets ?? []).length).map(({ _id, moduleNumber, lessonNumber, title, mediaAssets }) => ({ _id, moduleNumber, lessonNumber, title, mediaAssets }));
      fs.writeFileSync(file, JSON.stringify({ lessons: saved }, null, 2));
      console.log(`Backed up the mediaAssets of ${saved.length} lessons to ${path.relative(BACKEND, file)}`);
      for (const d of await applyFigureInstall(Lesson, plan)) console.log(`${d.assetId}: ${d.modified ? 'updated' : d.matched ? 'unchanged' : 'NOT FOUND'}`);
    }
  }
} finally {
  await mongoose.disconnect();
}
