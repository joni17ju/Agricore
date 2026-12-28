/**
 * Removes instructor sign ups that never typed their email code, 7 days after
 * they registered. The server does the same every hour; this script is for
 * doing it by hand with a backup.
 *
 *   node scripts/cleanup-unverified-instructors.js                      dry run: what would be removed
 *   node scripts/cleanup-unverified-instructors.js --apply              backs up, then removes
 *   node scripts/cleanup-unverified-instructors.js --restore <backup>   dry run of putting a backup back
 *   node scripts/cleanup-unverified-instructors.js --restore <backup> --apply
 *
 * A second run says "nothing to change". The backup goes to
 * backups/unverified-instructors-<timestamp>.json (git-ignored). It holds
 * password hashes, so keep it private. Runs only on the AgriCore database.
 * Prints no emails in full, passwords, hashes or codes.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { maskEmail } from '../utils/instructorVerification.js';
import { applyRestore, applyUnverifiedCleanup, planRestore, planUnverifiedCleanup } from './lib/unverifiedCleanupPlan.js';

const HOST = 'cluster0.yr9hbuy.mongodb.net';
const DATABASE = 'agricore_db';
const at = process.argv.indexOf('--restore');
const restoreFile = at > -1 ? process.argv[at + 1] : undefined;
const apply = process.argv.includes('--apply');
const { EJSON } = mongoose.mongo.BSON;

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.log('MONGODB_URI is not set (backend/.env); nothing was changed.');
  process.exit(1);
}
if (new URL(uri.replace(/^mongodb(\+srv)?:\/\//, 'http://')).hostname !== HOST) {
  console.log(`This is not the AgriCore database host (${HOST}); nothing was changed.`);
  process.exit(1);
}

await mongoose.connect(uri, { serverSelectionTimeoutMS: 20000, autoIndex: false });
try {
  if (mongoose.connection.name !== DATABASE) {
    console.log(`The database is not ${DATABASE}; nothing was changed.`);
    process.exitCode = 1;
  } else if (restoreFile) {
    const back = await planRestore(EJSON.parse(fs.readFileSync(path.resolve(restoreFile), 'utf8')));
    console.log(`To put back: ${back.users.length} account(s), ${back.sections.length} section(s).`);
    if (!back.users.length && !back.sections.length) console.log('Nothing to change.');
    else if (!apply) console.log('Dry run: nothing was changed. Add --apply to restore.');
    else {
      await applyRestore(back);
      console.log('Restored.');
    }
  } else {
    const plan = await planUnverifiedCleanup();
    console.log(`Never verified for 7 days: ${plan.users.length} account(s), ${plan.sections.length} unopened section(s).`);
    for (const u of plan.users) console.log(`- ${maskEmail(u.email)}, registered ${u.emailVerification.registeredAt.toISOString().slice(0, 10)}`);
    if (!plan.users.length) console.log('Nothing to change.');
    else if (!apply) console.log('Dry run: nothing was changed. Run with --apply to remove them.');
    else {
      fs.mkdirSync(path.resolve('backups'), { recursive: true });
      const file = path.join('backups', `unverified-instructors-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
      fs.writeFileSync(file, EJSON.stringify(plan, { relaxed: false }, 2));
      console.log(`Backup: ${file}`);
      const done = await applyUnverifiedCleanup(plan);
      console.log(`Removed ${done.users} account(s) and ${done.sections} section(s). Run again to confirm: it should say "Nothing to change."`);
    }
  }
} finally {
  await mongoose.disconnect();
}
