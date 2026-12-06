/**
 * Set the cover photo of each course module (and the new one-line card
 * description of Modules 2 and 3). The list is scripts/lib/moduleCovers.js.
 *
 *   node scripts/install-module-covers.js                          dry run (default): shows what would change
 *   node scripts/install-module-covers.js --apply                  backs up the module documents, then writes
 *   node scripts/install-module-covers.js --restore <backup>       dry run of a restore
 *   node scripts/install-module-covers.js --restore <backup> --apply
 *                                                                  puts back coverImage and description from a backup
 *
 * Safety
 * - Only the fields coverImage and description of the `modules` collection
 *   are written; lessons, missions, attempts, progress and every other
 *   module field are never touched, and nothing is deleted.
 * - A module is matched by number and title; a mismatch is reported and left
 *   alone. A cover an instructor uploaded is kept.
 * - The cover files must exist in frontend/public/images/modules first.
 * - Running it again changes nothing ("Everything is already installed.").
 * - --apply first writes every module document as it is now to
 *   backups/modules-before-covers-<timestamp>.json (git-ignored).
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { Module } from '../models/index.js';
import { COVER_DIR, MODULE_COVERS, applyCoverInstall, planCoverInstall, planCoverRestore } from './lib/moduleCovers.js';

const BACKEND = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : null;
};
const apply = process.argv.includes('--apply');
const restoreFile = arg('restore');
if (process.argv.includes('--restore') && !restoreFile) {
  console.log('Give the backup file: --restore backups/modules-before-covers-<timestamp>.json');
  process.exit(1);
}

const missingFiles = MODULE_COVERS.filter((w) => !fs.existsSync(path.join(COVER_DIR, path.basename(w.coverImage))));
if (!restoreFile && missingFiles.length) {
  console.log(`Cover files missing: ${missingFiles.map((w) => w.coverImage).join(', ')}. Nothing was changed.`);
  process.exit(1);
}

const show = (v) => (v == null ? 'none' : JSON.stringify(v.length > 70 ? `${v.slice(0, 70)}…` : v));

await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 15000 });
try {
  const modules = await Module.find().sort({ moduleNumber: 1 }).lean();

  if (restoreFile) {
    const backup = JSON.parse(fs.readFileSync(path.resolve(restoreFile), 'utf8'));
    const plan = planCoverRestore(modules, backup);
    for (const row of plan) {
      if (row.action === 'gone') console.log(`Module ${row.moduleNumber}: no longer exists, skipped`);
      else if (row.action === 'already') console.log(`Module ${row.moduleNumber}: already as in the backup`);
      else console.log(`Module ${row.moduleNumber}: restore ${[...Object.entries(row.set).map(([k, v]) => `${k} → ${show(v)}`), ...Object.keys(row.unset).map((k) => `${k} removed`)].join(', ')}`);
    }
    if (!plan.some((r) => r.action === 'restore')) console.log('Nothing to restore.');
    else if (!apply) console.log('Dry run: nothing was changed. Add --apply to restore.');
    else {
      for (const row of plan.filter((r) => r.action === 'restore')) {
        const update = {};
        if (Object.keys(row.set).length) update.$set = row.set;
        if (Object.keys(row.unset).length) update.$unset = row.unset;
        await Module.updateOne({ _id: row._id }, update);
        console.log(`Module ${row.moduleNumber}: restored`);
      }
    }
  } else {
    const plan = planCoverInstall(modules);
    for (const row of plan) {
      if (row.action === 'missing') console.log(`Module ${row.moduleNumber}: not found, skipped`);
      else if (row.action === 'title-mismatch') console.log(`Module ${row.moduleNumber}: title is "${row.title}", expected "${row.expected}"; left alone`);
      else if (row.action === 'already') console.log(`Module ${row.moduleNumber} "${row.title}": already installed${row.notes.length ? ` (${row.notes.join('; ')})` : ''}`);
      else {
        const parts = Object.entries(row.set).map(([k, v]) => `${k}: ${show(row.from[k])} → ${show(v)}`);
        console.log(`Module ${row.moduleNumber} "${row.title}": ${parts.join('; ')}${row.notes.length ? ` (${row.notes.join('; ')})` : ''}`);
      }
    }
    const others = modules.filter((m) => !MODULE_COVERS.some((w) => w.moduleNumber === m.moduleNumber));
    for (const m of others) console.log(`Module ${m.moduleNumber} "${m.title}": not in the list, not touched`);

    if (!plan.some((r) => r.action === 'update')) console.log('Everything is already installed.');
    else if (!apply) console.log('Dry run: nothing was changed. Run with --apply to write it.');
    else {
      const dir = path.join(BACKEND, 'backups');
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, `modules-before-covers-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
      fs.writeFileSync(file, JSON.stringify({ modules }, null, 2));
      console.log(`Backed up ${modules.length} module documents to ${path.relative(BACKEND, file)}`);
      for (const d of await applyCoverInstall(Module, plan)) console.log(`Module ${d.moduleNumber}: ${d.modified ? 'updated' : d.matched ? 'unchanged' : 'NOT FOUND'}`);
    }
  }
} finally {
  await mongoose.disconnect();
}
