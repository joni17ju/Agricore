import { User } from '../models/index.js';
import { canEditCourseContent } from '../middleware/auth.js';
import { httpError } from './http.js';
import { withCourseAccessLock } from './courseAccessLock.js';

const activeAccessFilter = { role: 'instructor', status: 'active', canEditCourseContent: true };
const allAccessFilter = { role: 'instructor', canEditCourseContent: true };

const publicAccount = (user) => ({
  _id: user._id,
  firstName: user.firstName,
  lastName: user.lastName,
  role: user.role,
  status: user.status,
  canEditCourseContent: user.canEditCourseContent === true,
});

function requireAccessActor(user) {
  if (!canEditCourseContent(user)) {
    const error = httpError(403, 'Course access is required to manage instructor permissions.');
    error.code = 'course_access_required';
    throw error;
  }
}

export function assertCourseAccessDeactivationAllowed(target, activeHolders) {
  if (target.status === 'active' && target.canEditCourseContent === true && activeHolders <= 1) {
    const error = httpError(409, 'The last active instructor with Course access cannot be deactivated.');
    error.code = 'last_course_access_instructor';
    throw error;
  }
}

export async function changeInstructorCourseAccess({ actorId, targetId, value }) {
  if (typeof value !== 'boolean') throw httpError(400, 'Course access must be true or false.');
  return withCourseAccessLock(async (session) => {
    const actor = await User.findById(actorId).select('role status canEditCourseContent').session(session).lean();
    if (!actor || actor.status !== 'active') throw httpError(403, 'An active instructor account is required.');
    requireAccessActor(actor);

    const target = await User.findById(targetId).session(session);
    if (!target) throw httpError(404, 'Instructor account not found.');
    if (target.role !== 'instructor') {
      const error = httpError(400, 'Course access can only be granted to an instructor account.');
      error.code = 'instructor_required';
      throw error;
    }

    const hadAccess = target.canEditCourseContent === true;
    if (hadAccess === value) return publicAccount(target);
    if (!value && target.status === 'active') {
      const holders = await User.countDocuments(activeAccessFilter).session(session);
      if (holders <= 1) {
        const error = httpError(409, 'Course access cannot be revoked from the last instructor with Course access.');
        error.code = 'last_course_access_instructor';
        throw error;
      }
    }

    target.canEditCourseContent = value;
    await target.save({ session });
    return publicAccount(target);
  });
}

export async function setInstructorStatusWithAccessGuard({ actorId, targetId, status }) {
  if (!['active', 'inactive'].includes(status)) throw httpError(400, 'Instructor status must be active or inactive.');
  return withCourseAccessLock(async (session) => {
    const actor = await User.findById(actorId).select('role status canEditCourseContent').session(session).lean();
    if (!actor || actor.status !== 'active') throw httpError(403, 'An active instructor account is required.');
    requireAccessActor(actor);
    const target = await User.findById(targetId).session(session);
    if (!target || target.role !== 'instructor') throw httpError(404, 'Instructor account not found.');
    if (String(actorId) === String(targetId) && status !== target.status) {
      throw httpError(403, 'You cannot deactivate your own instructor account.');
    }
    if (target.status === 'active' && status === 'inactive' && target.canEditCourseContent === true) {
      const activeHolders = await User.countDocuments(activeAccessFilter).session(session);
      assertCourseAccessDeactivationAllowed(target, activeHolders);
    }
    target.status = status;
    await target.save({ session });
    return publicAccount(target);
  });
}

/** Database maintenance uses the same lock and last-holder rule as the API. */
export async function setCourseAccessByEmail(email, value) {
  return withCourseAccessLock(async (session) => {
    const target = await User.findOne({ email: String(email ?? '').trim().toLowerCase(), role: 'instructor' }).session(session);
    if (!target) return { found: false };
    const before = target.canEditCourseContent === true;
    if (before === value) return { found: true, changed: false, value, name: `${target.firstName} ${target.lastName}` };
    if (!value) {
      const holders = await User.countDocuments(allAccessFilter).session(session);
      if (holders <= 1) {
        const error = httpError(409, 'Course access cannot be revoked from the last instructor with Course access.');
        error.code = 'last_course_access_instructor';
        throw error;
      }
    }
    target.canEditCourseContent = value;
    await target.save({ session });
    return { found: true, changed: true, value, name: `${target.firstName} ${target.lastName}` };
  });
}
