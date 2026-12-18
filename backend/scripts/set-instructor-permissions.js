/**
 * Gives every instructor without a permission list the standard set
 * ("Standard instructor": everything an instructor could do before), so the
 * Manage access panel shows a real list. Admins and students are never touched.
 *
 *   node scripts/set-instructor-permissions.js                      dry run: what would change
 *   node scripts/set-instructor-permissions.js --apply              backs up, then writes
 *   node scripts/set-instructor-permissions.js --restore <backup>   dry run of putting a backup back
 *   node scripts/set-instructor-permissions.js --restore <backup> --apply
 *
 * Safe to run again: a second run says "Nothing to change." The backup goes to
 * backups/instructor-permissions-before-<timestamp>.json (git-ignored).
 * Works only on the live AgriCore database (or a local one). Prints no secrets.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { User } from '../models/index.js';
import { databaseAllowed, planInstructorPermissions, restorePermissionWrites } from './lib/instructorPermissionsPlan.js';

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
if (!databaseAllowed(process.env.MONGODB_URI, mongoose.connection.name)) {
  console.log('This is not the AgriCore database (or a local one). Stopped; nothing was changed.');
  await mongoose.disconnect();
  process.exit(1);
}
console.log(`Database: "${mongoose.connection.name}"`);

try {
  if (restoreFile) {
    const backup = JSON.parse(fs.readFileSync(path.resolve(restoreFile), 'utf8'));
    const writes = restorePermissionWrites(backup);
    console.log(`The backup has ${writes.length} instructor account(s) to put back.`);
    if (!apply) console.log('Dry run: nothing was changed. Add --apply to restore.');
    else {
      for (const w of writes) await User.updateOne({ _id: w._id, role: 'instructor' }, w.update);
      console.log(`Restored ${writes.length} account(s).`);
    }
  } else {
    const users = await User.find({ role: 'instructor' }).select('role email status permissions').lean();
    const changes = planInstructorPermissions(users);
    console.log(`Instructors: ${users.length}. To get the standard set: ${changes.length}.`);
    for (const c of changes) console.log(`- ${c.email} (${c.status})`);
    if (changes.length === 0) console.log('Nothing to change.');
    else if (!apply) console.log('Dry run: nothing was changed. Run with --apply to write it.');
    else {
      const dir = path.resolve('backups');
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, `instructor-permissions-before-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
      fs.writeFileSync(file, JSON.stringify({ createdAt: new Date(), changes }, null, 2));
      console.log(`Backup: ${path.relative(process.cwd(), file)}`);
      // Only accounts that still have no list, so a change made meanwhile is kept.
      for (const c of changes) await User.updateOne({ _id: c._id, role: 'instructor', permissions: { $exists: false } }, { $set: c.set });
      console.log(`Changed ${changes.length} account(s). Run again to confirm: it should say "Nothing to change."`);
      console.log(`To undo: node scripts/set-instructor-permissions.js --restore ${path.relative(process.cwd(), file)} --apply`);
    }
  }
} finally {
  await mongoose.disconnect();
}
