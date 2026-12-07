/**
 * Moves instructor accounts to the email code check (no more head approval).
 *
 *   node scripts/install-instructor-verification.js                      dry run: what would change
 *   node scripts/install-instructor-verification.js --apply              backs up, then writes
 *   node scripts/install-instructor-verification.js --restore <backup>   dry run of putting a backup back
 *   node scripts/install-instructor-verification.js --restore <backup> --apply
 *
 * Active instructors: emailVerified true, canEditCourseContent true (unless
 * already set). Pending instructors: emailVerified false, everything else kept;
 * they see the code screen at their next login. Students are never touched.
 * Safe to run again: a second run says "nothing to change". The backup goes to
 * backups/instructor-verification-before-<timestamp>.json (git-ignored).
 * Prints no passwords, hashes or codes.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { User } from '../models/index.js';
import { planInstructorVerification, restoreWrites } from './lib/instructorVerificationPlan.js';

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
    const writes = restoreWrites(backup);
    console.log(`The backup has ${writes.length} instructor account(s) to put back.`);
    if (!apply) console.log('Dry run: nothing was changed. Add --apply to restore.');
    else {
      for (const w of writes) await User.updateOne({ _id: w._id, role: 'instructor' }, w.update);
      console.log(`Restored ${writes.length} account(s).`);
    }
  } else {
    const users = await User.find({ role: 'instructor' }).select('role email status emailVerified canEditCourseContent').lean();
    const changes = planInstructorVerification(users);
    const active = changes.filter((c) => c.status === 'active').length;
    const pending = changes.filter((c) => c.status === 'pending').length;
    console.log(`Instructors: ${users.length}. To change: ${changes.length} (${active} active marked verified, ${pending} pending moved to the email code).`);
    for (const c of changes) console.log(`- ${c.email} (${c.status}): ${Object.entries(c.set).map(([k, v]) => `${k}=${v}`).join(', ')}`);
    if (changes.length === 0) console.log('Nothing to change.');
    else if (!apply) console.log('Dry run: nothing was changed. Run with --apply to write it.');
    else {
      const dir = path.resolve('backups');
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, `instructor-verification-before-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
      fs.writeFileSync(file, JSON.stringify({ createdAt: new Date(), changes }, null, 2));
      console.log(`Backup: ${path.relative(process.cwd(), file)}`);
      for (const c of changes) await User.updateOne({ _id: c._id, role: 'instructor', status: c.status }, { $set: c.set });
      console.log(`Changed ${changes.length} account(s). Run again to confirm: it should say "Nothing to change."`);
    }
  }
} finally {
  await mongoose.disconnect();
}
