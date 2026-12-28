import mongoose from 'mongoose';
import { Section, User } from '../models/index.js';
import { httpError } from './http.js';
import { assertSectionNameFree, cleanSectionName } from './sectionSetup.js';

/**
 * Teacher (instructor) requests from the register page.
 *
 * The register page no longer asks for a first section. Accounts made before
 * may still hold one (a name and a bcrypt hash of its section password):
 * approveTeacherRequest makes or claims that section when such an account is
 * turned on. scripts/approve-instructor.js also uses it.
 */

export const TOO_MANY_TEACHER_REQUESTS = 'Too many tries. Please wait a few minutes and try again.';

/**
 * Requests from one address, kept in process memory (a restart clears it,
 * which is harmless): at most 3 an hour, so the form cannot be used to fill
 * the database or to reserve many emails.
 */
export const TEACHER_REQUEST_LIMITS = Object.freeze({ perAddress: 3, windowMs: 60 * 60 * 1000 });

export function createTeacherRequestGuard(limits = TEACHER_REQUEST_LIMITS) {
  const entries = new Map();
  const guard = {
    now: () => Date.now(),
    recent(address) {
      const t = guard.now();
      return (entries.get(address) ?? []).filter((at) => t - at < limits.windowMs);
    },
    /** Seconds to wait before another request is taken, or 0. */
    blockedFor(address) {
      const list = guard.recent(address);
      if (list.length < limits.perAddress) return 0;
      return Math.ceil((list[list.length - limits.perAddress] + limits.windowMs - guard.now()) / 1000);
    },
    made(address) {
      entries.set(address, [...guard.recent(address), guard.now()]);
    },
    reset() {
      entries.clear();
    },
  };
  return guard;
}

export const teacherRequestGuard = createTeacherRequestGuard();

/** Waiting teacher requests, for the school's script. Never includes the hash. */
export function listTeacherRequests() {
  return User.find({ role: 'instructor', status: 'pending' })
    .select('firstName lastName email teacherRequest.sectionName teacherRequest.requestedAt teacherRequest.claimSectionId createdAt')
    .sort({ createdAt: 1 })
    .lean();
}

/**
 * Turns a teacher request on: makes the first section (open, with the section
 * password the teacher chose), links it on both sides, and makes the account
 * active. Nothing is left half done. Only called by scripts/approve-instructor.js.
 */
export async function approveTeacherRequest(userId) {
  const user = await User.findOne({ _id: userId, role: 'instructor', status: 'pending' }).select('+teacherRequest.joinPasswordHash').lean();
  if (!user) throw httpError(404, 'No waiting instructor request with that id.');
  const request = user.teacherRequest ?? {};
  if (!request.sectionName || !request.joinPasswordHash) throw httpError(400, 'This request has no first section. Use scripts/create-instructor.js instead.');
  const name = cleanSectionName(request.sectionName);
  const claimId = request.claimSectionId ?? null;
  if (!claimId) await assertSectionNameFree(name);

  const write = async (session) => {
    const options = session ? { session } : {};
    if (claimId) {
      // The section already exists with no instructor: it becomes theirs, with the password they chose.
      const claimed = await Section.findOneAndUpdate(
        { _id: claimId, instructorId: null },
        { $set: { instructorId: user._id, joinPasswordHash: request.joinPasswordHash, joinPasswordSetAt: request.requestedAt ?? new Date(), joinPasswordUpdatedBy: user._id, joinPasswordIsTemporary: false } },
        { ...options, returnDocument: 'after' },
      );
      if (!claimed) throw httpError(409, `${name} already has an instructor now. Reject this request, or ask the teacher to choose another section name.`);
      const linked = await User.updateOne(
        { _id: user._id, status: 'pending' },
        { $set: { status: 'active', emailVerified: true }, $addToSet: { assignedSectionIds: claimed._id }, $unset: { teacherRequest: 1 } },
        options,
      );
      if (linked.modifiedCount !== 1) throw httpError(409, 'The request changed while it was being approved. Nothing was changed.');
      return { instructorId: user._id, sectionId: claimed._id, sectionName: claimed.sectionName, claimed: true };
    }
    const [section] = await Section.create([{
      sectionName: name,
      instructorId: user._id,
      joinPasswordHash: request.joinPasswordHash,
      joinPasswordSetAt: request.requestedAt ?? new Date(),
      joinPasswordUpdatedBy: user._id,
    }], options);
    const done = await User.updateOne(
      { _id: user._id, status: 'pending' },
      { $set: { status: 'active', emailVerified: true }, $addToSet: { assignedSectionIds: section._id }, $unset: { teacherRequest: 1 } },
      options,
    );
    if (done.modifiedCount !== 1) throw httpError(409, 'The request changed while it was being approved. Nothing was changed.');
    return { instructorId: user._id, sectionId: section._id, sectionName: name };
  };

  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await write(session);
    });
    return result;
  } catch (error) {
    if (!/Transaction numbers are only allowed|replica set|retryable writes|IllegalOperation/i.test(String(error?.message))) throw error;
  } finally {
    await session.endSession();
  }
  // No transactions (a single test server): write in turn, undo the section on failure.
  try {
    return await write(null);
  } catch (error) {
    if (claimId) await Section.updateOne({ _id: claimId, instructorId: user._id }, { $set: { instructorId: null } });
    else await Section.deleteOne({ instructorId: user._id, sectionName: name });
    throw error;
  }
}

/** Removes a waiting teacher request (the person can ask again). */
export async function rejectTeacherRequest(userId) {
  const result = await User.deleteOne({ _id: userId, role: 'instructor', status: 'pending' });
  if (result.deletedCount !== 1) throw httpError(404, 'No waiting instructor request with that id.');
}
