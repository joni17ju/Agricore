/**
 * Moves the accounts to the three role model (student, instructor, admin).
 *
 *   node scripts/migrate-roles.js                            dry run: shows what would change
 *   node scripts/migrate-roles.js --admin-email <email>      dry run for making that instructor the administrator
 *   node scripts/migrate-roles.js --admin-email <email> --apply     does it (a backup is written first)
 *   node scripts/migrate-roles.js --restore <backup.json> --apply   puts the old roles back
 *
 * - Nothing is deleted. The old Course access flag stays in the database (unused).
 * - Without --admin-email no admin is made. Make one later with this script or scripts/create-admin.js.
 * - A second run prints "Nothing to change."
 * - Backups go to backend/backups/ (never committed). They hold ids and old roles only.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { ROLES_PROJECTION, applyRolesMigration, describeDatabase, planRolesMigration, restoreRolesBackup, writeRolesBackup } from './lib/rolesMigration.js';

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
};
const apply = process.argv.includes('--apply');
const adminEmail = arg('admin-email');
const restoreFile = arg('restore');

if (!process.env.MONGODB_URI) {
  console.error('MONGODB_URI is not set. Nothing was changed.');
  process.exit(1);
}
await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 20000 });
const { host, name } = describeDatabase(process.env.MONGODB_URI, mongoose.connection.name);
console.log(`Database: ${host} / ${name}`);
console.log(apply ? 'Mode: APPLY' : 'Mode: dry run (add --apply to write)');
const users = mongoose.connection.db.collection('users');

try {
  if (process.argv.includes('--restore')) {
    if (!restoreFile) throw new Error('Usage: node scripts/migrate-roles.js --restore <backup.json> [--apply]');
    const backup = JSON.parse(fs.readFileSync(path.resolve(restoreFile), 'utf8'));
    console.log(`Restore plan: ${backup.changes?.length ?? 0} account(s) go back to their old role.`);
    if (!apply) console.log('Dry run: nothing was changed. Add --apply to restore.');
    else console.log(`Restored ${await restoreRolesBackup(users, backup, mongoose.Types.ObjectId)} account(s).`);
  } else {
    const snapshot = await users.find({}, { projection: ROLES_PROJECTION }).toArray();
    const plan = planRolesMigration(snapshot, adminEmail);
    console.log(`Accounts scanned: ${snapshot.length}. Active administrators now: ${plan.admins}.`);
    console.log(`Active instructors who had Course access: ${plan.courseAccessInstructors} (shared course editing is now for the administrator only).`);
    for (const problem of plan.problems) console.log(`Problem: ${problem}`);
    for (const change of plan.changes) console.log(`- ${change.label}: ${change.before.role} -> admin`);
    if (plan.problems.length) process.exitCode = 1;
    if (plan.changes.length === 0) {
      console.log('Nothing to change.');
      if (!adminEmail && plan.admins === 0) {
        console.log('No administrator exists yet. When you have the program head email, run:');
        console.log('  node scripts/migrate-roles.js --admin-email <program-head-email> --apply');
        console.log('or make a new account with: node scripts/create-admin.js --first <first> --last <last> --email <email> --apply');
      }
    } else if (!apply) {
      console.log('Dry run: nothing was changed. Add --apply to write.');
    } else {
      const file = writeRolesBackup(plan.changes);
      console.log(`Backup written: ${path.basename(file)}`);
      console.log(`Changed ${await applyRolesMigration(users, plan)} account(s).`);
    }
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
