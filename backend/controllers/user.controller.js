import { Section, Term, User } from '../models/index.js';
import { findOr404, httpError, toObjectId } from '../utils/http.js';
import { normalizeSchoolId } from '../utils/identifiers.js';
import { isHiddenRequest, requestScope } from '../utils/instructorSections.js';
import { notifyAccountApproved } from '../utils/notify.js';
import { queueApprovalEmail } from '../utils/approvalEmail.js';
import { canEditCourseContent } from '../middleware/auth.js';
import { changeInstructorCourseAccess, setInstructorStatusWithAccessGuard } from '../utils/courseAccess.js';
import { SECTION_INSTRUCTOR_LOCKED } from './section.controller.js';

/** Never send the password hash to a client. */
const PUBLIC_FIELDS = '-passwordHash';

/**
 * GET /api/users?role=&sectionId=&status=&search=
 *
 * A pending account request for another instructor's section is left out:
 * an instructor sees only requests for their own sections (and unassigned ones).
 */
export async function listUsers(req, res) {
  const { role, sectionId, status, search } = req.query;
  const filter = {};
  if (role) filter.role = role;
  if (status) filter.status = status;
  if (sectionId) filter.sectionId = toObjectId(sectionId, 'sectionId');
  if (search?.trim()) {
    const term = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ firstName: term }, { lastName: term }, { email: term }, { schoolId: term }];
  }
  const users = await User.find(filter).select(PUBLIC_FIELDS).sort({ lastName: 1, firstName: 1 });
  const scope = await requestScope(req.user);
  const visible = [];
  for (const user of users) if (!(await isHiddenRequest(req.user, user, scope))) visible.push(user);
  res.json(visible);
}

/** Full instructor permission roster for a Course access manager only. */
export async function listInstructorCourseAccess(req, res) {
  const instructors = await User.find({ role: 'instructor' })
    .select('firstName lastName email status canEditCourseContent')
    .sort({ lastName: 1, firstName: 1 })
    .lean();
  res.json(instructors.map((user) => ({
    _id: user._id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    status: user.status,
    canEditCourseContent: user.canEditCourseContent === true,
  })));
}

/** 404 for a pending request this instructor may not handle (it is not theirs to know about). */
async function assertRequestVisible(actor, target) {
  if (actor.role === 'instructor' && (await isHiddenRequest(actor, target))) throw httpError(404, 'User not found.');
}

/**
 * GET /api/users/:id
 *
 * A student may read only their own account. Classmates' names and XP reach
 * a student only through the leaderboard, which carries display fields and
 * nothing else; emails and school IDs are never readable by another student.
 * Instructors manage accounts, so they may read any.
 */
export async function getUser(req, res) {
  const id = toObjectId(req.params.id, 'user id');
  if (req.user.role === 'student' && String(id) !== String(req.user._id)) {
    throw httpError(403, 'You can only access your own account.');
  }
  const user = await User.findById(id).select(PUBLIC_FIELDS);
  if (!user) throw httpError(404, 'User not found.');
  await assertRequestVisible(req.user, user);
  res.json(user);
}

/**
 * Fields a client may change; role and status have their own guarded paths.
 *
 * `earnedBadges` is deliberately absent. Badges used to be evaluated in the
 * browser and written back through this route, which meant a crafted request
 * could award itself any badge. They are now decided server side inside the
 * mission-attempt controller, from stored attempts, and this route will not
 * write them at all.
 *
 * `schoolId` is absent too: it is set once, at registration, and never
 * changed afterwards (see
 * schoolIdChangeRefusal).
 */
const EDITABLE = ['firstName', 'lastName', 'email', 'sectionId', 'assignedSectionIds', 'avatarUrl', 'status', 'role'];

/**
 * What a student may change on their own account. Section, status and role
 * are the instructor's to set: a student moving themselves to another section
 * would also move themselves onto that section's leaderboard.
 */
const STUDENT_SELF_EDITABLE = ['firstName', 'lastName', 'email', 'avatarUrl'];

/** Message for any attempt to change an existing account's school ID. */
export const SCHOOL_ID_LOCKED = 'The school ID cannot be changed.';

/**
 * A school ID identifies the student (it is also a sign-in name), so once the
 * account exists nobody may change it: not an instructor, not the student.
 * A request that repeats the current value is fine (an older form may still
 * send it); a different value is refused rather than silently dropped, so the
 * caller learns it did not happen. Blank and missing both mean "no ID".
 */
function schoolIdChangeRefusal(body, user) {
  if (!body || !Object.hasOwn(body, 'schoolId')) return null;
  const requested = normalizeSchoolId(body.schoolId) || null;
  const current = normalizeSchoolId(user.schoolId) || null;
  return requested === current ? null : SCHOOL_ID_LOCKED;
}

/**
 * Who may change whose account.
 *
 * Anyone may edit their own record — that is how avatar upload and profile
 * edits work. Changing someone *else* is a management action, and since the
 * administrator role was removed those belong to instructors, with three
 * limits that protect instructor accounts:
 *
 *   - only an instructor with Course access may change another instructor's status,
 *   - an instructor cannot deactivate or delete their own account,
 *   - students may only ever change their own.
 *
 * Returned as a message rather than a boolean so the refusal says which rule
 * was hit instead of a flat "forbidden".
 */
function managementRefusal(actor, target, { isDestructive = false, updates = {} } = {}) {
  const isSelf = String(actor._id) === String(target._id);

  if (isSelf) {
    if (isDestructive) return 'You cannot delete or deactivate your own account.';
    return null;
  }

  if (actor.role !== 'instructor') return 'You can only change your own account.';
  if (target.role === 'instructor') {
    if (!canEditCourseContent(actor)) return 'Only an instructor with Course access can manage instructor status.';
    if (Object.keys(updates).some((key) => key !== 'status') || !['active', 'inactive'].includes(updates.status)) {
      return 'Course access instructors may only change another instructor account status here.';
    }
    return null;
  }
  if (target.role !== 'student') return 'Instructors can only manage student accounts.';
  return null;
}

/** Fields that deactivate an account, which is destructive for the actor. */
function isDeactivating(updates, target) {
  return 'status' in updates && updates.status !== 'active' && target.status === 'active';
}

/** PATCH /api/users/:id — the instructor management screens, and avatar upload. */
export async function updateUser(req, res) {
  const user = await findOr404(User, req.params.id, 'User');
  await assertRequestVisible(req.user, user);
  const updates = Object.fromEntries(Object.entries(req.body ?? {}).filter(([key]) => EDITABLE.includes(key)));

  const refusal = managementRefusal(req.user, user, { isDestructive: isDeactivating(updates, user), updates });
  if (refusal) throw httpError(403, refusal);

  /*
   * A pending student asked to join one section with its password. Approving
   * them must not move them: the section of a request cannot be changed.
   */
  if (user.status === 'pending' && 'sectionId' in updates && String(updates.sectionId ?? '') !== String(user.sectionId ?? '')) {
    throw httpError(403, 'A request stays in the section the student chose. Reject it if it is in the wrong section.');
  }

  const schoolIdRefusal = schoolIdChangeRefusal(req.body, user);
  if (schoolIdRefusal) throw httpError(403, schoolIdRefusal);

  /*
   * Instructors manage students only by status (approve, deactivate,
   * reactivate). The roster Edit was removed, so a name, email, section or
   * avatar change for a student is refused here too, even sent by hand.
   * Fields sent with their current value are ignored, as before.
   */
  if (req.user.role === 'instructor' && String(req.user._id) !== String(user._id)) {
    const changed = Object.keys(updates).filter((key) => key !== 'status' && String(updates[key] ?? '') !== String(user[key] ?? ''));
    if (changed.length > 0) {
      const error = httpError(403, STUDENT_EDIT_REMOVED);
      error.code = 'student_edit_removed';
      throw error;
    }
  }

  /*
   * The other half of a section's instructor link. "Change instructor" was
   * removed, so nobody may rewrite it here either (not even on their own
   * account): it is set only when a section is created or claimed.
   */
  if ('assignedSectionIds' in updates) {
    const list = (value) => (Array.isArray(value) ? value.map(String).sort().join(',') : '');
    if (list(updates.assignedSectionIds) !== list(user.assignedSectionIds)) {
      const error = httpError(403, SECTION_INSTRUCTOR_LOCKED);
      error.code = 'section_instructor_locked';
      throw error;
    }
    delete updates.assignedSectionIds;
  }

  if (req.user.role === 'student') {
    const blocked = Object.keys(updates).filter(
      (key) => !STUDENT_SELF_EDITABLE.includes(key) && String(updates[key]) !== String(user[key]),
    );
    if (blocked.length > 0) throw httpError(403, `Ask your instructor to change: ${blocked.join(', ')}.`);
  }

  /*
   * Role is in EDITABLE for the instructor screens, but nobody may mint an
   * instructor through this route — instructor accounts come from the seed or
   * the database. Promoting a student here would hand out every management
   * permission in the app.
   */
  if ('role' in updates && updates.role !== user.role) {
    throw httpError(403, 'Account roles cannot be changed here.');
  }
  if ('email' in updates) {
    const email = String(updates.email).trim().toLowerCase();
    const clash = await User.findOne({ email, _id: { $ne: user._id } });
    if (clash) throw httpError(409, 'That email address is already in use.');
    updates.email = email;
  }
  // Captured before the write so "has just been approved" is a real transition.
  const wasPending = user.status === 'pending';
  let savedUser;
  if (user.role === 'instructor' && String(req.user._id) !== String(user._id)) {
    savedUser = await setInstructorStatusWithAccessGuard({ actorId: req.user._id, targetId: user._id, status: updates.status });
  } else {
    Object.assign(user, updates);
    await user.save();
    savedUser = user;
  }

  if (wasPending && user.status === 'active') {
    await notifyAccountApproved(user);
    // In the background, after the approval is saved; it never fails the request.
    queueApprovalEmail(user._id, { approverId: req.user._id });
  }

  if (user.role === 'instructor' && String(req.user._id) !== String(user._id)) {
    res.json(savedUser);
    return;
  }
  res.json(await User.findById(user._id).select(PUBLIC_FIELDS));
}

/** PATCH /api/users/:id/course-access { canEditCourseContent: boolean } */
export async function updateCourseAccess(req, res) {
  const id = toObjectId(req.params.id, 'user id');
  const result = await changeInstructorCourseAccess({
    actorId: req.user._id,
    targetId: id,
    value: req.body?.canEditCourseContent,
  });
  res.json(result);
}

/** DELETE /api/users/:id — instructors removing a student account. */
export async function deleteUser(req, res) {
  const user = await findOr404(User, req.params.id, 'User');
  await assertRequestVisible(req.user, user);

  const refusal = managementRefusal(req.user, user, { isDestructive: true });
  if (refusal) throw httpError(403, refusal);

  await user.deleteOne();
  res.json({ deleted: true });
}

/** Message for an instructor trying to change a student's details (the roster Edit was removed). */
export const STUDENT_EDIT_REMOVED = "Instructors cannot change a student's name, email or section. You can still deactivate, reactivate or remove the student.";

/** Message for the removed "Add student" route. */
export const ADD_STUDENT_REMOVED = 'Adding students here was removed. Students now sign up on the register page with their section password, and you approve them under Account Requests.';

/**
 * POST /api/users — removed.
 *
 * Instructors used to add students directly with a starting password. Students
 * now join a section themselves with its section password and are approved per
 * section, so this route answers 410 Gone with a clear message. There is no
 * admin role, so no other version of this route remains.
 */
export function createUser() {
  const error = httpError(410, ADD_STUDENT_REMOVED);
  error.code = 'add_student_removed';
  throw error;
}

/**
 * GET /api/users/me/batch: the signed-in student's own batch, for one quiet
 * line on their dashboard and profile: school year, section, the section's
 * instructor (name only) and when they were enrolled. Nobody else's data.
 */
export async function getMyBatch(req, res) {
  const me = await User.findById(req.user._id).select('sectionId enrolledAt createdAt status').lean();
  const section = me?.sectionId ? await Section.findById(me.sectionId).select('sectionName instructorId termId').lean() : null;
  const terms = await Term.find().select('name startedAt isCurrent').sort({ startedAt: 1 }).lean();
  const term = section ? terms.find((t) => String(t._id) === String(section.termId ?? terms[0]?._id ?? '')) : terms.find((t) => t.isCurrent);
  let teacher = null;
  if (section) {
    teacher = (section.instructorId ? await User.findOne({ _id: section.instructorId, role: 'instructor' }).select('firstName lastName').lean() : null)
      ?? await User.findOne({ role: 'instructor', status: 'active', assignedSectionIds: section._id }).select('firstName lastName').lean();
  }
  res.json({
    schoolYear: term?.name ?? null,
    sectionName: section?.sectionName ?? null,
    instructorName: teacher ? `${teacher.firstName} ${teacher.lastName}` : null,
    enrolledAt: me?.status === 'active' ? (me.enrolledAt ?? null) : null,
  });
}
