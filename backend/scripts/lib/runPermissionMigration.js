/**
 * Shared runner for the instructor permission scripts: dry run by default,
 * --apply (backup first), --restore <backup> [--apply], and a second run says
 * "Nothing to change." Only the AgriCore database or a local one.
 * A plan is: (users) => [{ _id, email, status, before, set }].
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { User } from '../../models/index.js';
import { databaseAllowed } from './instructorPermissionsPlan.js';

export async function runPermissionMigration({ plan, backupPrefix, scriptName, describe }) {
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
      const rows = backup.changes ?? [];
      console.log(`The backup has ${rows.length} instructor account(s) to put back.`);
      if (!apply) console.log('Dry run: nothing was changed. Add --apply to restore.');
      else {
        for (const c of rows) await User.updateOne({ _id: c._id, role: 'instructor' }, c.before === null ? { $unset: { permissions: 1 } } : { $set: { permissions: c.before } });
        console.log(`Restored ${rows.length} account(s).`);
      }
      return;
    }
    const users = await User.find({ role: 'instructor' }).select('role email status permissions').lean();
    const changes = plan(users);
    console.log(`Instructors: ${users.length}. ${describe}: ${changes.length}.`);
    for (const c of changes) console.log(`- ${c.email} (${c.status})`);
    if (changes.length === 0) console.log('Nothing to change.');
    else if (!apply) console.log('Dry run: nothing was changed. Run with --apply to write it.');
    else {
      const dir = path.resolve('backups');
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, `${backupPrefix}-before-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
      fs.writeFileSync(file, JSON.stringify({ createdAt: new Date(), changes }, null, 2));
      console.log(`Backup: ${path.relative(process.cwd(), file)}`);
      for (const c of changes) await User.updateOne({ _id: c._id, role: 'instructor' }, { $set: c.set });
      console.log(`Changed ${changes.length} account(s). Run again to confirm: it should say "Nothing to change."`);
      console.log(`To undo: node scripts/${scriptName} --restore ${path.relative(process.cwd(), file)} --apply`);
    }
  } finally {
    await mongoose.disconnect();
  }
}
