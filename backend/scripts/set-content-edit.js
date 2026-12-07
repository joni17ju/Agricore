/**
 * Lets an instructor edit the shared course content (modules, lessons,
 * missions, themes), or stops them.
 *
 *   npm run set-content-edit -- maria@dorsu.edu.ph true
 *   npm run set-content-edit -- maria@dorsu.edu.ph false
 *
 * Needs database access (backend/.env). New teachers start with the
 * INSTRUCTOR_DEFAULT_CONTENT_EDIT setting (default false). Prints no secrets.
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import { setContentEdit } from './lib/contentEdit.js';

const [email, raw] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const value = raw === 'true' ? true : raw === 'false' ? false : null;
if (!email || value === null) {
  console.log('Usage: npm run set-content-edit -- <email> true|false');
  process.exit(1);
}
if (!process.env.MONGODB_URI) {
  console.log('MONGODB_URI is not set (backend/.env); nothing was changed.');
  process.exit(1);
}

await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 20000 });
try {
  const result = await setContentEdit(email, value);
  if (!result.found) {
    console.log('No instructor has that email. Nothing was changed.');
    process.exitCode = 1;
  } else {
    console.log(`${result.name} ${value ? 'can' : 'cannot'} edit course content${result.changed ? ' now' : ' (no change needed)'}.`);
    console.log('They see the change after they sign in again or reload the page.');
  }
} finally {
  await mongoose.disconnect();
}
