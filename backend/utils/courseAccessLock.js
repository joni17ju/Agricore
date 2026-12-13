import mongoose from 'mongoose';
import { CourseAccessState } from '../models/index.js';

const STATE_ID = 'course-access';

/** Serializes permission changes across app instances inside a Mongo transaction. */
export async function withCourseAccessLock(work) {
  try {
    await CourseAccessState.updateOne(
      { _id: STATE_ID },
      { $setOnInsert: { revision: 0 } },
      { upsert: true },
    );
  } catch (error) {
    if (error?.code !== 11000) throw error;
  }

  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      await CourseAccessState.updateOne({ _id: STATE_ID }, { $inc: { revision: 1 } }, { session });
      result = await work(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}
