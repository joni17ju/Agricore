/**
 * Starts the version history: version 1 of every module and lesson, made from
 * its CURRENT content ("Original version at the time history was added"),
 * plus one activity log entry each, shown as "System". No module or lesson is
 * changed.
 *
 *   node scripts/install-history.js                      dry run
 *   node scripts/install-history.js --apply              backup, then write
 *   node scripts/install-history.js --restore <backup>   dry run of removing what --apply added
 *   node scripts/install-history.js --restore <backup> --apply
 *
 * Safe to run again: a second run says "Nothing to change." The backup in
 * backups/ (git-ignored) lists the ids of what was added, so --restore can
 * remove exactly those (the only time an original may be removed: undoing
 * this install).
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { ActivityLog, Lesson, LessonVersion, Module, ModuleVersion } from '../models/index.js';
import { applyHistory, planHistory } from './lib/historyInstall.js';

const arg = (name) => {
  const at = process.argv.indexOf(`--${name}`);
  return at > -1 ? process.argv[at + 1] : undefined;
};
const apply = process.argv.includes('--apply');
const restoreFile = arg('restore');

if (!process.env.MONGODB_URI) {
  console.log('MONGODB_URI is not set (backend/.env); nothing was changed.');
  process.exit(1);
}
await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 20000 });
const host = new URL(process.env.MONGODB_URI.replace(/^mongodb(\+srv)?:\/\//, 'http://')).hostname;
console.log(`Database: ${/mongodb\.net$/.test(host) ? 'MongoDB Atlas cluster' : 'not Atlas (local or other)'}, "${mongoose.connection.name}"`);

try {
  if (restoreFile) {
    const backup = JSON.parse(fs.readFileSync(path.resolve(restoreFile), 'utf8'));
    const since = new Date(backup.createdAt);
    const lessonIds = (backup.lessons ?? []).map((id) => new mongoose.Types.ObjectId(id));
    const moduleIds = (backup.modules ?? []).map((id) => new mongoose.Types.ObjectId(id));
    const lv = { lessonId: { $in: lessonIds }, changeType: 'baseline', editedAt: { $gte: since } };
    const mv = { moduleId: { $in: moduleIds }, changeType: 'baseline', editedAt: { $gte: since } };
    const logs = { action: 'baseline', entityId: { $in: [...lessonIds, ...moduleIds] }, at: { $gte: since } };
    console.log(`Would remove ${await LessonVersion.countDocuments(lv)} lesson and ${await ModuleVersion.countDocuments(mv)} module baseline versions, ${await ActivityLog.countDocuments(logs)} log entries.`);
    if (!apply) console.log('Dry run: nothing was changed. Add --apply to restore.');
    else {
      await LessonVersion.collection.deleteMany(lv);
      await ModuleVersion.collection.deleteMany(mv);
      await ActivityLog.deleteMany(logs);
      console.log('Restored: the history added by this install was removed.');
    }
  } else {
    const plan = await planHistory({ Module, Lesson });
    console.log(`Modules: ${plan.totals.modules}, lessons: ${plan.totals.lessons}. Need version 1: ${plan.modules.length} modules, ${plan.lessons.length} lessons.`);
    if (!plan.modules.length && !plan.lessons.length) console.log('Nothing to change.');
    else if (!apply) console.log('Dry run: nothing was changed. Run with --apply to write it.');
    else {
      const dir = path.resolve('backups');
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, `history-before-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
      fs.writeFileSync(file, JSON.stringify({ createdAt: new Date(), modules: plan.modules.map((m) => String(m._id)), lessons: plan.lessons.map((l) => String(l._id)) }, null, 2));
      console.log(`Backup: ${path.relative(process.cwd(), file)}`);
      const made = await applyHistory({ Module, Lesson }, plan);
      console.log(`Added version 1 for ${made} item(s). Run again to confirm: it should say "Nothing to change."`);
    }
  }
} finally {
  await mongoose.disconnect();
}
