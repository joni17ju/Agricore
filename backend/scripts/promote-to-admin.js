/**
 * Turns an existing STUDENT account into the administrator account.
 *
 *   node scripts/promote-to-admin.js --email <email> --first <first> --last <last>            dry run (audit and plan)
 *   node scripts/promote-to-admin.js --email <email> --first <first> --last <last> --apply    does it (backup first)
 *   node scripts/promote-to-admin.js --restore <backup.json> --apply                          puts the account back as it was
 *
 * - The password, the email and every progress, attempt and notification record stay as they are.
 *   The records are not deleted. They stop showing anywhere because every student list, count and
 *   report only reads accounts whose role is student.
 * - The account is set to admin, active, with no section (so it is on no class list).
 * - A second run prints "Nothing to change."
 * - The backup (backend/backups/, never committed) holds the user document and the ids of the linked records.
 *   It contains the password hash, so keep it private.
 */
import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { BACKUP_DIR, describeDatabase, maskEmail } from './lib/rolesMigration.js';

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
};
const apply = process.argv.includes('--apply');
const fingerprint = (hash) => crypto.createHash('sha256').update(String(hash ?? '')).digest('hex').slice(0, 12);

if (!process.env.MONGODB_URI) {
  console.error('MONGODB_URI is not set. Nothing was changed.');
  process.exit(1);
}
await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 20000 });
const { host, name } = describeDatabase(process.env.MONGODB_URI, mongoose.connection.name);
console.log(`Database: ${host} / ${name}`);
console.log(apply ? 'Mode: APPLY' : 'Mode: dry run (add --apply to write)');
const db = mongoose.connection.db;
const users = db.collection('users');

const counts = async (id) => ({
  progress: await db.collection('progress').countDocuments({ studentId: id }),
  attempts: await db.collection('missionAttempts').countDocuments({ studentId: id }),
  sessions: await db.collection('missionSessions').countDocuments({ studentId: id }),
  notifications: await db.collection('notifications').countDocuments({ userId: id }),
});

try {
  if (process.argv.includes('--restore')) {
    const file = arg('restore');
    if (!file) throw new Error('Usage: node scripts/promote-to-admin.js --restore <backup.json> --apply');
    const backup = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'));
    const id = new mongoose.Types.ObjectId(backup.userId);
    const set = {};
    const unset = {};
    for (const [key, before] of Object.entries(backup.before)) {
      if (before === null && backup.absent?.includes(key)) unset[key] = '';
      else set[key] = key === 'sectionId' && before ? new mongoose.Types.ObjectId(before) : (key === 'assignedSectionIds' ? (before ?? []).map((s) => new mongoose.Types.ObjectId(s)) : before);
    }
    console.log(`Restore plan: account ${maskEmail(backup.email)} goes back to ${backup.before.role}.`);
    if (!apply) console.log('Dry run: nothing was changed. Add --apply to restore.');
    else {
      const update = { $set: set };
      if (Object.keys(unset).length) update.$unset = unset;
      const done = await users.updateOne({ _id: id }, update);
      console.log(`Restored ${done.modifiedCount} account(s).`);
    }
  } else {
    const email = String(arg('email') ?? '').trim().toLowerCase();
    const first = String(arg('first') ?? '').trim();
    const last = String(arg('last') ?? '').trim();
    if (!email || !first || !last) throw new Error('Usage: node scripts/promote-to-admin.js --email <email> --first <first> --last <last> [--apply]');
    const found = await users.find({ email }).toArray();
    if (found.length === 0) throw new Error('No account has that email. Nothing was changed.');
    if (found.length > 1) throw new Error('More than one account has that email. Nothing was changed.');
    const user = found[0];
    const linked = await counts(user._id);
    console.log(`Account ${maskEmail(email)}: role ${user.role}, status ${user.status}, section ${user.sectionId ? 'yes' : 'none'}, email confirmed ${user.emailVerified === false ? 'no' : 'yes'}.`);
    console.log(`Linked records (counts only): progress ${linked.progress}, attempts ${linked.attempts}, sessions ${linked.sessions}, notifications ${linked.notifications}.`);
    console.log(`Password fingerprint: ${fingerprint(user.passwordHash)} (the hash itself is never printed)`);
    if (user.role === 'instructor') throw new Error('That account is an instructor. Use scripts/migrate-roles.js for it.');
    const target = { role: 'admin', firstName: first, lastName: last, status: 'active', sectionId: null, assignedSectionIds: [] };
    if (user.emailVerified === false) target.emailVerified = true;
    const differs = Object.entries(target).some(([k, v]) => JSON.stringify(user[k] ?? null) !== JSON.stringify(v) && !(Array.isArray(v) && v.length === 0 && (user[k] ?? []).length === 0));
    if (!differs) {
      console.log('Nothing to change.');
    } else if (!apply) {
      console.log(`Plan: ${user.role} -> admin, name "${first} ${last}", active, no section. Password, email and records stay.`);
      console.log('Dry run: nothing was changed. Add --apply to write.');
    } else {
      fs.mkdirSync(BACKUP_DIR, { recursive: true });
      const file = path.join(BACKUP_DIR, `promote-admin-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
      const before = {};
      const absent = [];
      for (const key of Object.keys(target)) {
        if (key in user) before[key] = user[key] instanceof mongoose.Types.ObjectId ? String(user[key]) : (Array.isArray(user[key]) ? user[key].map(String) : user[key]);
        else { before[key] = null; absent.push(key); }
      }
      const linkedIds = {};
      for (const [coll, field] of [['progress', 'studentId'], ['missionAttempts', 'studentId'], ['missionSessions', 'studentId'], ['notifications', 'userId']]) {
        linkedIds[coll] = (await db.collection(coll).find({ [field]: user._id }, { projection: { _id: 1 } }).toArray()).map((d) => String(d._id));
      }
      fs.writeFileSync(file, JSON.stringify({ createdAt: new Date().toISOString(), userId: String(user._id), email, before, absent, fullDocument: user, linkedIds }, null, 2));
      console.log(`Backup written: ${path.basename(file)}`);
      const done = await users.updateOne({ _id: user._id, role: user.role }, { $set: target });
      console.log(`Changed ${done.modifiedCount} account(s). Password fingerprint after: ${fingerprint((await users.findOne({ _id: user._id })).passwordHash)}`);
    }
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
