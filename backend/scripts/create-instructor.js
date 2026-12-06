/**
 * Sets up a new instructor account together with their first section. This is
 * how the school adds an instructor: there is no public sign-up for
 * instructors, and this script needs database access (backend/.env).
 *
 *   INSTRUCTOR_PASSWORD=... SECTION_PASSWORD=... \
 *   node scripts/create-instructor.js --first Maria --last Santos \
 *     --email maria.santos@dorsu.edu.ph --section "BSA 1-D"            dry run (default): checks only
 *   ... same with --apply                                              creates both
 *
 * - The two passwords are read from environment variables, never from the
 *   command line, so they do not end up in the shell history. They are never
 *   printed.
 * - The instructor's password follows the normal password rules; the section
 *   password follows the section password rules (6 to 64 characters, not the
 *   section name).
 * - Both are created together (utils/sectionSetup.js): if the section cannot be
 *   made, the instructor is not left behind.
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import { User } from '../models/index.js';
import { assertGoodPassword } from '../utils/passwordCheck.js';
import { assertGoodSectionPassword } from '../utils/sectionPassword.js';
import { assertSectionNameFree, cleanSectionName, createInstructorWithSection } from '../utils/sectionSetup.js';

const arg = (name) => {
  const at = process.argv.indexOf(`--${name}`);
  return at > -1 ? process.argv[at + 1] : undefined;
};
const apply = process.argv.includes('--apply');
const input = {
  firstName: arg('first'),
  lastName: arg('last'),
  email: arg('email'),
  sectionName: arg('section'),
  password: process.env.INSTRUCTOR_PASSWORD,
  sectionPassword: process.env.SECTION_PASSWORD,
};

const missing = ['firstName', 'lastName', 'email', 'sectionName', 'password', 'sectionPassword'].filter((k) => !input[k]);
if (missing.length) {
  console.log(`Missing: ${missing.join(', ')}. See the top of this file for how to run it.`);
  process.exit(1);
}
if (!process.env.MONGODB_URI) {
  console.log('MONGODB_URI is not set (backend/.env); nothing was changed.');
  process.exit(1);
}

await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 20000 });
const host = new URL(process.env.MONGODB_URI.replace(/^mongodb(\+srv)?:\/\//, 'http://')).hostname;
console.log(`Database: ${/mongodb\.net$/.test(host) ? 'MongoDB Atlas cluster' : 'not Atlas (local or other)'}, "${mongoose.connection.name}"`);
console.log(apply ? 'Mode: APPLY' : 'Mode: dry run (add --apply to create)');

try {
  if (!apply) {
    assertGoodPassword(input.password, input);
    const name = cleanSectionName(input.sectionName);
    assertGoodSectionPassword(input.sectionPassword, name);
    if (await User.findOne({ email: String(input.email).trim().toLowerCase() }).select('_id')) throw new Error('That email address is already registered.');
    await assertSectionNameFree(name);
    console.log(`Would create instructor ${input.firstName} ${input.lastName} with the section "${name}" (open, with its section password).`);
    console.log('Dry run: nothing was changed.');
  } else {
    const made = await createInstructorWithSection(input);
    console.log(`Created instructor ${input.firstName} ${input.lastName} (${made.instructorId}) and the section "${input.sectionName.trim()}" (${made.sectionId}).`);
  }
} catch (error) {
  console.log(`Not created: ${error.message}${error.problems ? ` ${error.problems.join(' ')}` : ''}`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
