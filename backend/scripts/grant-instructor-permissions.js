/**
 * Gives one instructor account one or more permissions (the boxes of Manage
 * instructors, Manage access). Everything the account already has stays.
 *
 *   node scripts/grant-instructor-permissions.js --email <address> --keys <key,key>            dry run
 *   node scripts/grant-instructor-permissions.js --email <address> --keys <key,key> --apply    backs up to backups/, then writes
 *   node scripts/grant-instructor-permissions.js --restore <backup> [--apply]
 *
 * Unknown keys are refused. The email is printed masked. A second run says "Nothing to change."
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { User } from '../models/index.js';
import { PERMISSION_KEYS } from '../utils/permissions.js';
import { databaseAllowed } from './lib/instructorPermissionsPlan.js';
import { labelsOf, planGrant, planUndo, readKeys, shortEmail } from './lib/grantPermissionsPlan.js';

const arg = (name) => {
  const at = process.argv.indexOf(`--${name}`);
  const value = at > -1 ? process.argv[at + 1] : undefined;
  return value && !value.startsWith('--') ? value : undefined;
};
/** PowerShell splits an unquoted a,b into two words, so every word after --keys counts. */
const keyWords = () => {
  const at = process.argv.indexOf('--keys');
  const rest = at > -1 ? process.argv.slice(at + 1) : [];
  const end = rest.findIndex((word) => word.startsWith('--'));
  return (end > -1 ? rest.slice(0, end) : rest).join(',');
};
const stop = (message) => {
  console.log(message);
  process.exit(1);
};
const apply = process.argv.includes('--apply');
const restoring = process.argv.includes('--restore');
const email = arg('email')?.trim().toLowerCase();
const { keys, unknown } = readKeys(keyWords());

// Everything that can be refused is refused before the database is opened.
if (restoring && !(arg('restore') && fs.existsSync(path.resolve(arg('restore'))))) stop('The backup file was not found. Nothing was changed.');
if (!restoring) {
  if (!email || !/^[^@\s]+@[^@\s]+$/.test(email)) stop('Add --email <address of the instructor>. Nothing was changed.');
  if (unknown.length) stop(`Unknown permission key(s): ${unknown.join(', ')}. Nothing was changed.\nKnown keys: ${PERMISSION_KEYS.join(', ')}`);
  if (!keys.length) stop('Add --keys <key,key>. Nothing was changed.');
}
if (!process.env.MONGODB_URI) stop('MONGODB_URI is not set (backend/.env); nothing was changed.');

async function grant() {
  const user = await User.findOne({ email }).select('role email status permissions').lean();
  if (!user || user.role !== 'instructor') {
    console.log(`No instructor account for ${shortEmail(email)}. Nothing was changed.`);
    process.exitCode = 1;
    return;
  }
  const plan = planGrant(user, keys);
  console.log(`Instructor: ${shortEmail(user.email)} (${user.status})`);
  console.log(`Already on: ${labelsOf(keys.filter((key) => !plan.added.includes(key))) || 'none of them'}`);
  console.log(`To give: ${labelsOf(plan.added) || 'none'}`);
  if (!plan.added.length) { console.log('Nothing to change.'); return; }
  if (!apply) { console.log('Dry run: nothing was changed. Run with --apply to write it.'); return; }
  const dir = path.resolve('backups');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `grant-instructor-permissions-before-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  fs.writeFileSync(file, JSON.stringify({ createdAt: new Date(), changes: [{ _id: String(user._id), email: shortEmail(user.email), ...plan }] }, null, 2));
  console.log(`Backup: ${path.relative(process.cwd(), file)}`);
  await User.updateOne({ _id: user._id, role: 'instructor' }, { $set: { permissions: plan.after } });
  console.log('Done. Run again to confirm: it should say "Nothing to change."');
  console.log(`To undo: node scripts/grant-instructor-permissions.js --restore ${path.relative(process.cwd(), file)} --apply`);
}

async function restore() {
  const rows = JSON.parse(fs.readFileSync(path.resolve(arg('restore')), 'utf8')).changes ?? [];
  let count = 0;
  for (const row of rows) {
    const user = await User.findOne({ _id: row._id, role: 'instructor' }).select('email permissions').lean();
    const undo = user && planUndo(user, row);
    if (!undo) continue;
    count += 1;
    console.log(`- ${shortEmail(user.email)}: ${undo.changedSince ? `the list was changed since; only these are taken out: ${labelsOf(row.added)}` : 'back to the list from before'}`);
    if (apply) await User.updateOne({ _id: user._id, role: 'instructor' }, undo.permissions === null ? { $unset: { permissions: 1 } } : { $set: { permissions: undo.permissions } });
  }
  if (!count) console.log('Nothing to change.');
  else console.log(apply ? `Restored ${count} account(s).` : 'Dry run: nothing was changed. Add --apply to restore.');
}

try {
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 20000 });
  if (!databaseAllowed(process.env.MONGODB_URI, mongoose.connection.name)) {
    console.log('This is not the AgriCore database (or a local one). Stopped; nothing was changed.');
    process.exitCode = 1;
  } else {
    console.log(`Database: "${mongoose.connection.name}"`);
    await (restoring ? restore() : grant());
  }
} catch (error) {
  // The message of a failed connection can hold the address, so only its name is printed.
  console.log(`Stopped: ${error.name}. Check the internet connection and MONGODB_URI.`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
