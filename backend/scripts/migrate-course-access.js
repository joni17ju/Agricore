/** Converts legacy administrator fields without deleting accounts or touching unrelated data. */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import {
  applyCourseAccessMigration,
  assertCourseAccessMigrationSafe,
  planCourseAccessMigration,
  planCourseAccessRestore,
  restoreCourseAccessMigration,
  writeCourseAccessBackup,
} from './lib/courseAccessMigration.js';

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
};
const apply = process.argv.includes('--apply');
const restoreFile = arg('restore');
const dryRun = process.argv.includes('--dry-run');
if (process.argv.includes('--restore') && !restoreFile) {
  console.error('Usage: node scripts/migrate-course-access.js --restore <backup.json> [--apply]');
  process.exit(1);
}
if (apply && dryRun) {
  console.error('Choose either --apply or --dry-run.');
  process.exit(1);
}
if (!process.env.MONGODB_URI) {
  console.error('MONGODB_URI is not set. Nothing was changed.');
  process.exit(1);
}

await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 20000 });
const users = mongoose.connection.db.collection('users');

try {
  if (restoreFile) {
    const backupPath = path.resolve(restoreFile);
    const backup = JSON.parse(fs.readFileSync(backupPath, 'utf8'));
    backup.changes = (backup.changes ?? []).map((change) => ({
      ...change,
      _id: /^[a-f\d]{24}$/i.test(String(change._id)) ? new mongoose.Types.ObjectId(String(change._id)) : change._id,
    }));
    const snapshot = await users.find({}, { projection: { _id: 1, role: 1, status: 1, canEditCourseContent: 1, isAdmin: 1 } }).toArray();
    const plan = planCourseAccessRestore(snapshot, backup);
    console.log(`Restore plan: ${backup.changes?.length ?? 0} affected account record(s).`);
    if (plan.activeCourseAccess < 1) {
      console.error('Refusing restore because it would leave zero active instructors with Course access.');
      process.exitCode = 1;
    } else if (!apply) {
      console.log('Dry run: nothing was changed. Add --apply to restore the backed-up fields.');
    } else {
      const restored = await restoreCourseAccessMigration(users, backup);
      console.log(`Restored ${restored} account record(s). Unrelated fields were not changed.`);
    }
  } else {
    const snapshot = await users.find({}, {
      projection: { _id: 1, role: 1, status: 1, canEditCourseContent: 1, isAdmin: 1 },
    }).toArray();
    const plan = planCourseAccessMigration(snapshot);
    const missingAccess = snapshot.filter((user) => user.role === 'instructor' && !Object.hasOwn(user, 'canEditCourseContent')).length;
    const deniedAccess = snapshot.filter((user) => user.role === 'instructor' && user.canEditCourseContent === false).length;
    console.log(`Accounts scanned: ${snapshot.length}. Records to update: ${plan.changes.length}.`);
    console.log(`Legacy administrators to convert or normalize: ${plan.promoted}. Obsolete administrator flags to remove: ${plan.removedFlags}.`);
    console.log(`Ordinary instructors left unchanged: ${missingAccess} with no permission value, ${deniedAccess} explicitly without Course access.`);
    console.log(`Active instructors with explicit Course access after migration: ${plan.activeCourseAccess}.`);
    for (const item of plan.changes) console.log(`- account …${item.label}: ${item.reason}; ${Object.keys(item.set).join(', ') || 'remove obsolete flag'}`);

    if (plan.changes.length === 0) {
      console.log('Nothing to change.');
    } else if (!apply) {
      console.log('Dry run: nothing was changed. Add --apply to write the migration.');
    } else {
      let safetyError = null;
      try {
        assertCourseAccessMigrationSafe(plan);
      } catch (error) {
        safetyError = error;
      }
      if (safetyError) {
        console.error(safetyError.message);
        process.exitCode = 1;
      } else {
        const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
        const backupPath = writeCourseAccessBackup(plan, path.join(backendDir, 'backups'));
        console.log(`Backup created: ${path.relative(backendDir, backupPath)}`);
        const changed = await applyCourseAccessMigration(users, plan);
        console.log(`Updated ${changed} account record(s). Run again to confirm: it should say "Nothing to change."`);
      }
    }
  }
} finally {
  await mongoose.disconnect();
}
