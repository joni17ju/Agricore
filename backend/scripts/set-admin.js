/**
 * Makes an instructor the course administrator, or removes it.
 *
 *   npm run set-admin -- maria@dorsu.edu.ph true
 *   npm run set-admin -- maria@dorsu.edu.ph false
 *
 * The admin can edit course content, see the history and activity log,
 * change game settings for any section, and start a new term. Needs database
 * access (backend/.env). Prints no secrets.
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import { User } from '../models/index.js';

const [email, raw] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const value = raw === 'true' ? true : raw === 'false' ? false : null;
if (!email || value === null) {
  console.log('Usage: npm run set-admin -- <email> true|false');
  process.exit(1);
}
if (!process.env.MONGODB_URI) {
  console.log('MONGODB_URI is not set (backend/.env); nothing was changed.');
  process.exit(1);
}
await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 20000 });
try {
  const user = await User.findOne({ email: String(email).trim().toLowerCase(), role: 'instructor' }).select('firstName lastName isAdmin').lean();
  if (!user) {
    console.log('No instructor has that email. Nothing was changed.');
    process.exitCode = 1;
  } else if ((user.isAdmin === true) === value) {
    console.log(`${user.firstName} ${user.lastName} ${value ? 'is already' : 'is not'} the admin. Nothing to change.`);
  } else {
    await User.updateOne({ _id: user._id }, { $set: { isAdmin: value } });
    console.log(`${user.firstName} ${user.lastName} ${value ? 'is now' : 'is no longer'} the admin. They see the change after signing in again or reloading.`);
  }
} finally {
  await mongoose.disconnect();
}
