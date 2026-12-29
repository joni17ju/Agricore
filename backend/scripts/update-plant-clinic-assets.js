/**
 * Puts the new Plant Clinic photos on the live Module 2 levels: the shelf
 * plants, the journal photos and the Stem and roots photos (with their
 * credits), from content/plant-clinic/module-2.json. Also takes away the use
 * limit of Stem & Roots. Clients, answers, points and results do not change.
 *
 * Run from backend/ in a clean copy of origin/main:
 *   node scripts/update-plant-clinic-assets.js                          dry run (default): what would change
 *   node scripts/update-plant-clinic-assets.js --apply                  backs up Module 2 missions, then writes
 *   node scripts/update-plant-clinic-assets.js --restore <backup>       dry run of a restore
 *   node scripts/update-plant-clinic-assets.js --restore <backup> --apply
 *
 * Safety: only the live AgriCore database is accepted; anything else stops
 * before reading. Prints the host and database name only. The backup goes to
 * backups/ (git-ignored). A second run prints "Nothing to change".
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { Lesson, Mission, Module } from '../models/index.js';
import { applyAssetUpdate, planAssetUpdate } from './lib/plantClinicAssets.js';
import { contentErrors, hostOf, isLiveTarget, LIVE_DB, restoreContentBackup } from './lib/plantClinicContentUpdate.js';
import { planClinicInstall } from './lib/plantClinicInstall.js';

const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : null;
};
const apply = process.argv.includes('--apply');
const restoreFile = arg('restore');
const content = JSON.parse(fs.readFileSync(path.resolve('content/plant-clinic/module-2.json'), 'utf8'));

const errors = contentErrors(content);
if (errors.length) {
  for (const e of errors) console.log(`error ${e}`);
  console.log('The content file has errors; nothing was changed.');
  process.exit(1);
}
const uri = process.env.MONGODB_URI;
const host = hostOf(uri);
if (host !== LIVE_DB.host) {
  console.log(`Stopped: the database host is "${host || 'unknown'}", not ${LIVE_DB.host}. Nothing was read or changed.`);
  process.exit(1);
}
await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
try {
  const dbName = mongoose.connection.db.databaseName;
  if (!isLiveTarget(host, dbName)) {
    console.log(`Stopped: the database is "${dbName}", not ${LIVE_DB.name}. Nothing was changed.`);
    process.exitCode = 1;
  } else {
    console.log(`Database: ${host} / ${dbName}`);
    const models = { Lesson, Mission, Module };
    if (restoreFile) {
      const backup = JSON.parse(fs.readFileSync(path.resolve(restoreFile), 'utf8'));
      const { lines, changed } = await restoreContentBackup(models, backup, { apply });
      for (const l of lines) console.log(l);
      if (changed && !apply) console.log('Dry run: nothing was changed. Add --apply to restore.');
    } else {
      const module = await Module.findOne({ moduleNumber: 2 }).lean();
      if (!module) throw new Error('Module 2 not found.');
      const lessons = await Lesson.find({ moduleId: module._id }).lean();
      const missions = await Mission.find({ lessonId: { $in: lessons.map((l) => l._id) } }).lean();
      const { rows } = planClinicInstall({ module, lessons, missions, levels: content.levels, lessonNumbers: content.lessonNumbers });
      const plan = planAssetUpdate({ missions, levels: content.levels, rows });
      for (const r of plan) console.log(`Level ${r.level}: ${r.problem ?? (r.changes.length ? `${r.changes.length} changes (${r.changes.join('; ')})` : 'is up to date')}`);
      if (plan.some((r) => r.problem)) {
        console.log('Stopped: the levels are not the ones of the content file. Run scripts/update-plant-clinic-content.js instead (it writes the levels with the new photos). Nothing was changed.');
        process.exitCode = 1;
      } else if (!plan.some((r) => r.changes.length)) console.log('Nothing to change: every level already has the new photos.');
      else if (!apply) console.log('Dry run: nothing was changed. Run with --apply to write it.');
      else {
        fs.mkdirSync('backups', { recursive: true });
        const file = `backups/module2-before-clinic-assets-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
        fs.writeFileSync(file, JSON.stringify({ module, lessons: lessons.map((l) => ({ _id: l._id, title: l.title, lessonNumber: l.lessonNumber })), missions }, null, 2));
        console.log(`Backed up ${missions.length} Module 2 missions to ${file}`);
        for (const d of await applyAssetUpdate(Mission, plan)) console.log(`Level ${d.level}: ${d.written ? 'updated' : 'changed by someone else just now, left alone; run the script again'}`);
        console.log(`Restore: node scripts/update-plant-clinic-assets.js --restore ${file} --apply`);
      }
    }
  }
} finally {
  await mongoose.disconnect();
}
