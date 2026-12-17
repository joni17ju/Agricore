/**
 * Makes an administrator (program head) account. This is the ONLY way to make
 * one from nothing: no public page can. Needs database access (backend/.env).
 *
 *   node scripts/create-admin.js --first Maria --last Santos --email maria@dorsu.edu.ph
 *       dry run (default): checks only, makes nothing
 *   ... same with --apply            makes the account
 *
 * The temporary password comes from --password, or the ADMIN_TEMP_PASSWORD
 * environment variable, or you are asked for it. It is never printed.
 * The admin must choose a new password at the first sign in.
 * Running it again for the same email prints "Nothing to change."
 */
import 'dotenv/config';
import readline from 'node:readline';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { User } from '../models/index.js';
import { SALT_ROUNDS } from '../constants/auth.js';
import { assertGoodPassword } from '../utils/passwordCheck.js';
import { describeDatabase } from './lib/rolesMigration.js';

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
};
const apply = process.argv.includes('--apply');
const first = arg('first');
const last = arg('last');
const email = String(arg('email') ?? '').trim().toLowerCase();

if (!first || !last || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.log('Usage: node scripts/create-admin.js --first <first name> --last <last name> --email <email> [--password <temporary password>] [--apply]');
  process.exit(1);
}
if (!process.env.MONGODB_URI) {
  console.error('MONGODB_URI is not set. Nothing was changed.');
  process.exit(1);
}

/** Asks for the password without showing it. */
function ask(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    const write = rl._writeToOutput;
    rl._writeToOutput = (text) => { if (text.includes(question)) write.call(rl, text); };
    rl.question(question, (answer) => { rl.close(); process.stdout.write('\n'); resolve(answer); });
  });
}

await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 20000 });
const { host, name } = describeDatabase(process.env.MONGODB_URI, mongoose.connection.name);
console.log(`Database: ${host} / ${name}`);
console.log(apply ? 'Mode: APPLY' : 'Mode: dry run (add --apply to make the account)');

try {
  const existing = await User.findOne({ email }).select('role');
  if (existing?.role === 'admin') {
    console.log('Nothing to change. That administrator already exists.');
  } else if (existing) {
    throw new Error(`That email already belongs to ${/^[aeiou]/.test(existing.role) ? 'an' : 'a'} ${existing.role} account. Use "node scripts/migrate-roles.js --admin-email <email>" to promote an instructor, or choose another email.`);
  } else if (!apply) {
    console.log(`Would create the administrator ${first} ${last} with a temporary password (changed at the first sign in).`);
    console.log('Dry run: nothing was changed.');
  } else {
    const password = arg('password') ?? process.env.ADMIN_TEMP_PASSWORD ?? (process.stdin.isTTY ? await ask('Temporary password: ') : '');
    if (!password) throw new Error('No temporary password given. Use --password, ADMIN_TEMP_PASSWORD, or run it in a terminal.');
    assertGoodPassword(password, { firstName: first, lastName: last, email });
    await User.create({
      role: 'admin',
      firstName: first.trim(),
      lastName: last.trim(),
      email,
      passwordHash: await bcrypt.hash(password, SALT_ROUNDS),
      status: 'active',
      emailVerified: true,
      mustChangePassword: true,
    });
    console.log(`Created the administrator ${first} ${last}. They must change the password at the first sign in.`);
  }
} catch (error) {
  console.error(`Not created: ${error.message}${error.problems ? ` ${error.problems.join(' ')}` : ''}`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
