import 'dotenv/config';
import mongoose from 'mongoose';
import { setCourseAccessByEmail } from '../utils/courseAccess.js';

const [email, raw] = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
const value = raw === 'true' ? true : raw === 'false' ? false : null;
if (!email || value === null) {
  console.log('Usage: npm run set-access -- <email> true|false');
  process.exit(1);
}
if (!process.env.MONGODB_URI) {
  console.log('MONGODB_URI is not set; nothing was changed.');
  process.exit(1);
}

await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 20000 });
try {
  const result = await setCourseAccessByEmail(email, value);
  if (!result.found) {
    console.log('No instructor has that email. Nothing was changed.');
    process.exitCode = 1;
  } else {
    console.log(`${result.name} ${value ? 'has' : 'does not have'} Course access${result.changed ? ' now' : ' (no change needed)'}.`);
  }
} finally {
  await mongoose.disconnect();
}
