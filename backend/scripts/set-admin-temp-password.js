/**
 * Sets a temporary password on ONE administrator account; the next sign in must change it.
 *
 *   ADMIN_TEMP_PASSWORD=... node scripts/set-admin-temp-password.js --email <email>           dry run
 *   ADMIN_TEMP_PASSWORD=... node scripts/set-admin-temp-password.js --email <email> --apply   does it (backup first)
 *   node scripts/set-admin-temp-password.js --restore <backup.json> --apply                   puts the old password back
 *
 * - The password comes only from the ADMIN_TEMP_PASSWORD variable. It is never printed or saved.
 * - Only an account whose role is admin is touched. No other account changes.
 * - A second run with the same password prints "Nothing to change." (until the person changes it).
 * - The backup (backend/backups/, never committed) holds the old hash. Keep it private.
 */
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { SALT_ROUNDS } from '../constants/auth.js';
import { BACKUP_DIR, describeDatabase, maskEmail } from './lib/rolesMigration.js';

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
};
const apply = process.argv.includes('--apply');
const fingerprint = (hash) => crypto.createHash('sha256').update(String(hash ?? '')).digest('hex').slice(0, 12);
const FIELDS = ['passwordHash', 'mustChangePassword', 'passwordIsWeak', 'passwordReset'];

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
    const file = arg('restore');
    if (!file) throw new Error('Usage: node scripts/set-admin-temp-password.js --restore <backup.json> --apply');
    const backup = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'));
    const set = {};
    const unset = {};
    for (const key of FIELDS) (key in backup.before ? set : unset)[key] = key in backup.before ? backup.before[key] : '';
    console.log(`Restore plan: the old password of ${maskEmail(backup.email)} comes back.`);
    if (!apply) console.log('Dry run: nothing was changed. Add --apply to restore.');
    else {
      const update = { $set: set };
      if (Object.keys(unset).length) update.$unset = unset;
      console.log(`Restored ${(await users.updateOne({ _id: new mongoose.Types.ObjectId(backup.userId), role: 'admin' }, update)).modifiedCount} account(s).`);
    }
  } else {
    const email = String(arg('email') ?? '').trim().toLowerCase();
    const password = process.env.ADMIN_TEMP_PASSWORD;
    if (!email) throw new Error('Usage: ADMIN_TEMP_PASSWORD=... node scripts/set-admin-temp-password.js --email <email> [--apply]');
    if (!password || password.length < 8) throw new Error('ADMIN_TEMP_PASSWORD must be set and at least 8 characters. Nothing was changed.');
    const found = await users.find({ email }).toArray();
    if (found.length !== 1) throw new Error(found.length ? 'More than one account has that email. Nothing was changed.' : 'No account has that email. Nothing was changed.');
    const user = found[0];
    if (user.role !== 'admin') throw new Error('That account is not an administrator. Nothing was changed.');
    console.log(`Account ${maskEmail(email)}: role admin, status ${user.status}, forced change ${user.mustChangePassword === true ? 'on' : 'off'}. Password fingerprint: ${fingerprint(user.passwordHash)}`);
    const same = await bcrypt.compare(password, String(user.passwordHash));
    if (same && user.mustChangePassword === true) {
      console.log('Nothing to change.');
    } else if (!apply) {
      console.log('Plan: set the temporary password and turn the forced change on. Dry run: nothing was changed.');
    } else {
      fs.mkdirSync(BACKUP_DIR, { recursive: true });
      const file = path.join(BACKUP_DIR, `admin-password-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
      const before = {};
      for (const key of FIELDS) if (key in user) before[key] = user[key];
      fs.writeFileSync(file, JSON.stringify({ createdAt: new Date().toISOString(), userId: String(user._id), email, before }, null, 2));
      console.log(`Backup written: ${path.basename(file)}`);
      const hash = same ? user.passwordHash : await bcrypt.hash(password, SALT_ROUNDS);
      const done = await users.updateOne({ _id: user._id, role: 'admin' }, { $set: { passwordHash: hash, mustChangePassword: true }, $unset: { passwordIsWeak: '', passwordReset: '' } });
      console.log(`Changed ${done.modifiedCount} account(s). Password fingerprint after: ${fingerprint(hash)}`);
    }
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
