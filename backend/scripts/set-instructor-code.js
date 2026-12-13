/** Idempotently sets the first instructor access code. Rotation uses the API. */
import 'dotenv/config';
import mongoose from 'mongoose';
import { InstructorAccessCode } from '../models/index.js';
import { setInitialInstructorAccessCode } from '../utils/instructorAccessCode.js';

const apply = process.argv.slice(2).includes('--apply');
if (process.argv.slice(2).some((arg) => arg !== '--apply')) {
  console.log('Usage: npm run set-instructor-code [-- --apply]');
  process.exit(1);
}
if (!process.env.MONGODB_URI) {
  console.error('MONGODB_URI is not set. Nothing was changed.');
  process.exit(1);
}

await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 20000 });
try {
  const exists = await InstructorAccessCode.exists({ _id: 'active' });
  if (exists) {
    console.log('An instructor access code already exists. It was not changed.');
  } else if (!apply) {
    console.log('Dry run: an instructor access code would be created. No code was generated and nothing was changed.');
  } else {
    const result = await setInitialInstructorAccessCode();
    if (result.created) {
      console.log('Instructor access code created. Save this code now. It will not be shown again:');
      console.log(result.code);
    } else {
      console.log('An instructor access code already exists. It was not changed.');
    }
  }
} finally {
  await mongoose.disconnect();
}
