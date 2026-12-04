import bcrypt from 'bcryptjs';
import { User } from '../models/index.js';
import { findOr404, httpError, toObjectId } from '../utils/http.js';
import { SCHOOL_ID_FORMAT, isValidStudentId, normalizeSchoolId } from '../utils/identifiers.js';
import { notifyAccountApproved } from '../utils/notify.js';
import { assertGoodPassword, temporaryPassword } from '../utils/passwordCheck.js';

/** Never send the password hash to a client. */
const PUBLIC_FIELDS = '-passwordHash';


/** GET /api/users?role=&sectionId=&status=&search= */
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
  res.json(await User.find(filter).select(PUBLIC_FIELDS).sort({ lastName: 1, firstName: 1 }));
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
 * `schoolId` is absent too: it is set once, at registration or when an
 * instructor adds the student, and never changed afterwards (see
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
 * limits that stop the role being used against itself:
 *
 *   - an instructor cannot change another instructor's account,
 *   - an instructor cannot deactivate or delete their own account,
 *   - students may only ever change their own.
 *
 * Returned as a message rather than a boolean so the refusal says which rule
 * was hit instead of a flat "forbidden".
 */
function managementRefusal(actor, target, { isDestructive = false } = {}) {
  const isSelf = String(actor._id) === String(target._id);

  if (isSelf) {
    if (isDestructive) return 'You cannot delete or deactivate your own account.';
    return null;
  }

  if (actor.role !== 'instructor') return 'You can only change your own account.';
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
  const updates = Object.fromEntries(Object.entries(req.body ?? {}).filter(([key]) => EDITABLE.includes(key)));

  const refusal = managementRefusal(req.user, user, { isDestructive: isDeactivating(updates, user) });
  if (refusal) throw httpError(403, refusal);

  const schoolIdRefusal = schoolIdChangeRefusal(req.body, user);
  if (schoolIdRefusal) throw httpError(403, schoolIdRefusal);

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

  Object.assign(user, updates);
  await user.save();

  if (wasPending && user.status === 'active') await notifyAccountApproved(user);

  res.json(await User.findById(user._id).select(PUBLIC_FIELDS));
}

/** DELETE /api/users/:id — instructors removing a student account. */
export async function deleteUser(req, res) {
  const user = await findOr404(User, req.params.id, 'User');

  const refusal = managementRefusal(req.user, user, { isDestructive: true });
  if (refusal) throw httpError(403, refusal);

  await user.deleteOne();
  res.json({ deleted: true });
}

/**
 * POST /api/users — an instructor adds a student directly.
 *
 * Students added this way skip the approval queue, because an instructor
 * creating the account *is* the approval. They get the shared starting
 * password so they can sign in; a real deployment would email an invite or
 * force a reset instead.
 *
 * Only students can be created here. Instructor accounts come from the seed or
 * the database, so this route cannot be used to grant management permissions.
 */
export async function createUser(req, res) {
  const { role = 'student', firstName, lastName, email, schoolId = null, sectionId = null, status = 'active', password = null } = req.body ?? {};
  if (role !== 'student') throw httpError(403, 'Only student accounts can be created here.');
  if (!firstName?.trim() || !lastName?.trim()) throw httpError(400, 'First and last name are required.');
  if (!email?.trim()) throw httpError(400, 'Email is required.');

  const normalised = String(email).trim().toLowerCase();
  if (await User.findOne({ email: normalised })) throw httpError(409, 'That email address is already in use.');

  // Optional here (an instructor may not have it yet), but when given it gets
  // the same format and uniqueness checks as registration: it cannot be
  // corrected later.
  const normalisedSchoolId = normalizeSchoolId(schoolId) || null;
  if (normalisedSchoolId) {
    if (!isValidStudentId(normalisedSchoolId)) throw httpError(400, `School ID number must be in the format ${SCHOOL_ID_FORMAT}.`);
    if (await User.findOne({ schoolId: normalisedSchoolId })) throw httpError(409, 'That school ID number is already registered.');
  }

  /*
   * The starting password: the one the instructor typed (it must meet the
   * same rules as any other), or else a random one that does, returned once
   * so the instructor can pass it on. There is no shared default any more.
   */
  const context = { firstName, lastName, email: normalised, schoolId: normalisedSchoolId };
  const typed = typeof password === 'string' && password !== '';
  if (typed) assertGoodPassword(password, context);
  const startingPassword = typed ? password : temporaryPassword(context);

  const user = await User.create({
    role,
    firstName: firstName.trim(),
    lastName: lastName.trim(),
    email: normalised,
    passwordHash: await bcrypt.hash(startingPassword, 10),
    schoolId: normalisedSchoolId,
    sectionId: role === 'student' ? sectionId : null,
    assignedSectionIds: [],
    status,
    earnedBadges: [],
  });
  const created = (await User.findById(user._id).select(PUBLIC_FIELDS)).toObject();
  // Shown once to the instructor who added the student (only when the server chose it).
  res.status(201).json(typed ? created : { ...created, temporaryPassword: startingPassword });
}
