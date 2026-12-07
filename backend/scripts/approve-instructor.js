/**
 * Instructor requests made on the register page. Teachers now confirm their
 * email with a 6-digit code (docs/instructor-verification.md); this script is
 * the school's fallback. It needs database access (backend/.env).
 *
 *   node scripts/approve-instructor.js                                 list waiting requests
 *   node scripts/approve-instructor.js --email maria@dorsu.edu.ph      dry run: what would happen
 *   node scripts/approve-instructor.js --email maria@dorsu.edu.ph --apply
 *        approves: makes the first section (open, with the section password the
 *        teacher chose) and turns the account on
 *   node scripts/approve-instructor.js --email maria@dorsu.edu.ph --reject --apply
 *        removes the request (the person can ask again)
 *
 * Check who the person is before approving. Passwords and hashes are never printed.
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import { User } from '../models/index.js';
import { approveTeacherRequest, listTeacherRequests, rejectTeacherRequest } from '../utils/teacherRequest.js';

const arg = (name) => {
  const at = process.argv.indexOf(`--${name}`);
  return at > -1 ? process.argv[at + 1] : undefined;
};
const apply = process.argv.includes('--apply');
const reject = process.argv.includes('--reject');
const email = arg('email')?.trim().toLowerCase();

if (!process.env.MONGODB_URI) {
  console.log('MONGODB_URI is not set (backend/.env); nothing was changed.');
  process.exit(1);
}

await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 20000 });
const host = new URL(process.env.MONGODB_URI.replace(/^mongodb(\+srv)?:\/\//, 'http://')).hostname;
console.log(`Database: ${/mongodb\.net$/.test(host) ? 'MongoDB Atlas cluster' : 'not Atlas (local or other)'}, "${mongoose.connection.name}"`);

try {
  if (!email) {
    const waiting = await listTeacherRequests();
    if (waiting.length === 0) console.log('No instructor requests are waiting.');
    for (const r of waiting) {
      console.log(`- ${r.firstName} ${r.lastName} <${r.email}>, first section "${r.teacherRequest?.sectionName ?? 'none'}", asked ${new Date(r.createdAt).toISOString().slice(0, 10)}`);
    }
  } else {
    const user = await User.findOne({ email, role: 'instructor', status: 'pending' }).select('firstName lastName teacherRequest.sectionName').lean();
    if (!user) throw new Error('No waiting instructor request with that email.');
    const who = `${user.firstName} ${user.lastName}`;
    if (!apply) {
      console.log(reject
        ? `Would remove the request from ${who}.`
        : `Would approve ${who} and make the section "${user.teacherRequest?.sectionName}".`);
      console.log('Dry run: nothing was changed. Add --apply to do it.');
    } else if (reject) {
      await rejectTeacherRequest(user._id);
      console.log(`Removed the request from ${who}.`);
    } else {
      const made = await approveTeacherRequest(user._id);
      console.log(`Approved ${who}. The section "${made.sectionName}" (${made.sectionId}) is open with the section password they chose.`);
    }
  }
} catch (error) {
  console.log(`Nothing changed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
