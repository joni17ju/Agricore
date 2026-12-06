/**
 * Adds section passwords (join passwords) to the sections in the database.
 *
 *   node scripts/install-section-passwords.js                 dry run (default): what would change
 *   node scripts/install-section-passwords.js --apply         back up, then add the new fields
 *   node scripts/install-section-passwords.js --restore backups/section-passwords-before-<time>.json [--apply]
 *   ... --restore <file> --include-users [--apply]            also put back user role, section and status
 *
 * What it does
 * - Every existing section gets joinPasswordHash, joinPasswordSetAt and
 *   joinPasswordUpdatedBy, all empty (no password). Such a section is "closed
 *   to new students" until its instructor sets a password. Sections that
 *   already have the fields are left exactly as they are, so a second run
 *   reports "already installed".
 * - Nothing else changes: no user, no student progress, no attempt, no XP.
 *   Students already enrolled or waiting keep their access unchanged.
 *
 * Safety
 * - --apply first writes a backup to backend/backups/ (git-ignored): all
 *   sections, users (only _id, role, sectionId, assignedSectionIds, status) and
 *   the account-request notifications.
 * - --restore puts the sections back as they were in the backup. Users are put
 *   back only with --include-users, because that would also undo any approval
 *   made since the backup. Missing account-request notifications are added
 *   back; none is deleted.
 * - The database address and every password hash are never printed.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';

const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const apply = process.argv.includes('--apply');
const includeUsers = process.argv.includes('--include-users');
const restoreAt = process.argv.indexOf('--restore');
const restoreFile = restoreAt > -1 ? process.argv[restoreAt + 1] : null;
const NEW_FIELDS = ['joinPasswordHash', 'joinPasswordSetAt', 'joinPasswordUpdatedBy'];

if (!process.env.MONGODB_URI) {
  console.log('MONGODB_URI is not set (backend/.env); nothing was changed.');
  process.exit(1);
}
await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 20000 });
const host = new URL(process.env.MONGODB_URI.replace(/^mongodb(\+srv)?:\/\//, 'http://')).hostname;
console.log(`Database: ${/mongodb\.net$/.test(host) ? 'MongoDB Atlas cluster' : 'not Atlas (local or other)'}, "${mongoose.connection.name}"`);
console.log(apply ? 'Mode: APPLY' : 'Mode: dry run (add --apply to write)');

const db = mongoose.connection.db;
const sectionsCol = db.collection('sections');
const usersCol = db.collection('users');
const notificationsCol = db.collection('notifications');

const revive = (value) => {
  if (Array.isArray(value)) return value.map(revive);
  if (value && typeof value === 'object') {
    if (Object.keys(value).length === 1 && typeof value.$oid === 'string') return new mongoose.Types.ObjectId(value.$oid);
    if (Object.keys(value).length === 1 && typeof value.$date === 'string') return new Date(value.$date);
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, revive(v)]));
  }
  return value;
};
// Keeps ObjectIds and Dates readable back from JSON.
const pack = (value) => {
  if (value instanceof mongoose.Types.ObjectId) return { $oid: String(value) };
  if (value instanceof Date) return { $date: value.toISOString() };
  if (Array.isArray(value)) return value.map(pack);
  if (value && typeof value === 'object' && value._bsontype === 'ObjectId') return { $oid: String(value) };
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, pack(v)]));
  return value;
};

try {
  if (restoreFile) {
    const saved = revive(JSON.parse(fs.readFileSync(path.resolve(restoreFile), 'utf8')));
    for (const section of saved.sections) {
      const now = await sectionsCol.findOne({ _id: section._id }, { projection: { sectionName: 1 } });
      if (!now) {
        console.log(`Section ${section.sectionName}: no longer exists, skipped.`);
        continue;
      }
      const set = {};
      const unset = {};
      for (const field of NEW_FIELDS) {
        if (field in section) set[field] = section[field];
        else unset[field] = '';
      }
      console.log(`${apply ? 'Restoring' : 'Would restore'} section "${section.sectionName}" to its section password state in the backup.`);
      if (apply) await sectionsCol.updateOne({ _id: section._id }, { ...(Object.keys(set).length ? { $set: set } : {}), ...(Object.keys(unset).length ? { $unset: unset } : {}) });
    }
    if (includeUsers) {
      let changed = 0;
      for (const user of saved.users) {
        const { _id, ...fields } = user;
        const result = apply ? await usersCol.updateOne({ _id }, { $set: fields }) : { modifiedCount: 0 };
        changed += result.modifiedCount;
      }
      console.log(apply ? `Users put back: ${changed} changed.` : `Would put back role, section and status of ${saved.users.length} user(s).`);
    } else {
      console.log('Users left as they are (add --include-users to put them back too).');
    }
    let added = 0;
    for (const note of saved.notifications) {
      if (await notificationsCol.findOne({ _id: note._id }, { projection: { _id: 1 } })) continue;
      if (apply) await notificationsCol.insertOne(note);
      added += 1;
    }
    console.log(`${apply ? 'Added back' : 'Would add back'} ${added} missing account-request notification(s).`);
    if (!apply) console.log('Dry run: nothing was changed.');
  } else {
    const sections = await sectionsCol.find({}).sort({ sectionName: 1 }).toArray();
    const todo = sections.filter((s) => NEW_FIELDS.some((f) => !(f in s)));
    for (const s of sections) {
      const students = await usersCol.countDocuments({ role: 'student', sectionId: s._id });
      const state = todo.includes(s)
        ? 'will get the new fields, no password yet (closed to new students until its instructor sets one)'
        : `already installed (${s.joinPasswordSetAt ? 'open' : 'closed: no password yet'})`;
      console.log(`Section "${s.sectionName}" (${students} student(s)): ${state}.`);
    }
    if (todo.length === 0) {
      console.log('Already installed: every section has the section password fields. Nothing to change.');
    } else if (!apply) {
      console.log(`Dry run: ${todo.length} section(s) would change. Nothing was changed.`);
    } else {
      const backup = {
        createdAt: new Date(),
        sections,
        users: await usersCol.find({}, { projection: { role: 1, sectionId: 1, assignedSectionIds: 1, status: 1 } }).toArray(),
        notifications: await notificationsCol.find({ type: 'account-request' }).toArray(),
      };
      const dir = path.join(backendDir, 'backups');
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, `section-passwords-before-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
      fs.writeFileSync(file, JSON.stringify(pack(backup), null, 1));
      console.log(`Backed up ${sections.length} section(s), ${backup.users.length} user(s) and ${backup.notifications.length} account-request notification(s) to backups/${path.basename(file)}`);
      for (const s of todo) {
        const set = Object.fromEntries(NEW_FIELDS.filter((f) => !(f in s)).map((f) => [f, null]));
        await sectionsCol.updateOne({ _id: s._id }, { $set: set });
        console.log(`Section "${s.sectionName}": added the section password fields (closed until a password is set).`);
      }
    }
  }
} finally {
  await mongoose.disconnect();
}
