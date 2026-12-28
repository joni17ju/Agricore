/**
 * Updates the Module 2 Plant Clinic levels on the live database from
 * content/plant-clinic/module-2.json (4 plants per level, lesson-only
 * symptoms and diseases, no "Likely cause", cause feedback lines).
 *
 * Run from backend/ in a clean copy of origin/main:
 *   node scripts/update-plant-clinic-content.js                          dry run (default): what would change
 *   node scripts/update-plant-clinic-content.js --apply                  backs up Module 2 missions, then writes
 *   node scripts/update-plant-clinic-content.js --restore <backup>       dry run of a restore
 *   node scripts/update-plant-clinic-content.js --restore <backup> --apply
 *
 * Safety: only the live AgriCore database (cluster0.yr9hbuy.mongodb.net,
 * agricore_db) is accepted; anything else stops before reading. Prints the
 * host and database name only, never the connection string. Attempts,
 * progress and XP are never changed (each level keeps its mission). The
 * backup goes to backups/ (git-ignored). A second run prints "nothing to change".
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { Lesson, Mission, Module } from '../models/index.js';
import { applyContentUpdate, contentErrors, hostOf, isLiveTarget, LIVE_DB, planContentUpdate, restoreContentBackup } from './lib/plantClinicContentUpdate.js';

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
      const planned = await planContentUpdate(models, content);
      for (const l of planned.lines) console.log(l);
      if (!planned.changes) console.log('Nothing to change: every level already matches the content file.');
      else if (!apply) console.log('Dry run: nothing was changed. Run with --apply to write it.');
      else {
        const { file, done } = await applyContentUpdate(models, planned, { backupDir: path.resolve('backups') });
        console.log(`Backed up ${planned.missions.length} Module 2 missions to ${path.relative(process.cwd(), file)}`);
        for (const d of done) console.log(`${d.position == null ? 'Extra level' : `Level ${d.position}`}: ${d.result}`);
        console.log(`Restore: node scripts/update-plant-clinic-content.js --restore ${path.relative(process.cwd(), file).replace(/\\/g, '/')} --apply`);
      }
    }
  }
} finally {
  await mongoose.disconnect();
}
