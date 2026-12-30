import { ActivityLog, Lesson, MissionAttempt, Module, Section, SystemSetting, User } from '../models/index.js';
import { findOr404, httpError, toObjectId } from '../utils/http.js';
import { actorOf, logActivity } from '../utils/contentHistory.js';
import { getSystemSettings } from '../utils/systemSettings.js';
import { approveTeacherRequest } from '../utils/teacherRequest.js';
import { isEmailConfigured, sendEmail } from '../mail/send.js';
import { instructorDecisionEmail } from '../mail/instructorDecisionEmail.js';
import { permissionsOf, presetOf } from '../utils/permissions.js';
import { emailResetCode } from './adminPeople.controller.js';
import { buildAdminDashboard } from '../utils/adminDashboard.js';
import { batchNamesOf, sectionLabelById } from '../utils/sectionLabel.js';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const fullName = (u) => `${u.firstName} ${u.lastName}`.trim();
const notArchived = { archivedAt: null };

/** Ids of the student accounts. Records kept from an account that is no longer a student must never be counted. */
const studentIdList = async () => (await User.find({ role: 'student' }).select('_id').lean()).map((u) => u._id);

/** GET /api/admin/overview: school wide counts and the latest changes. */
export async function overview(req, res) {
  const since = new Date(Date.now() - WEEK_MS);
  const studentIds = await studentIdList();
  const [students, instructors, admins, sections, modules, lessons, active, recent] = await Promise.all([
    User.countDocuments({ role: 'student', status: 'active' }),
    User.countDocuments({ role: 'instructor', status: 'active' }),
    User.countDocuments({ role: 'admin', status: 'active' }),
    Section.countDocuments({}),
    Module.countDocuments(notArchived),
    Lesson.countDocuments(notArchived),
    MissionAttempt.distinct('studentId', { studentId: { $in: studentIds }, attemptedAt: { $gte: since } }),
    ActivityLog.find().sort({ at: -1 }).limit(8).lean(),
  ]);
  res.json({
    counts: { students, instructors, admins, sections, modules, lessons, activeThisWeek: active.length },
    recent: recent.map(activityRow),
  });
}

/** GET /api/admin/dashboard?batch=<id|all>: the numbers on the Overview page (read only). */
export async function dashboard(req, res) {
  res.json(await buildAdminDashboard({ batch: String(req.query.batch ?? 'all') }));
}

const activityRow = (a) => ({ _id: a._id, at: a.at, actorName: a.actorName, actorRole: a.actorRole, entityType: a.entityType, entityTitle: a.entityTitle, action: a.action, summary: a.summary });

/** What the mission content editor writes; each one can be picked in the filter. */
const MISSION_CONTENT_ACTIONS = ['missionPublish', 'missionRestore', 'missionReset', 'missionXp'];

/** GET /api/admin/activity?limit=&type= */
export async function activity(req, res) {
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
  // "all" (and the old "everything") mean no filter.
  const type = String(req.query.type ?? '').trim();
  const every = !type || ['all', 'everything'].includes(type.toLowerCase());
  const filter = every ? {} : MISSION_CONTENT_ACTIONS.includes(type) ? { entityType: 'mission', action: type } : { entityType: type };
  const rows = await ActivityLog.find(filter).sort({ at: -1 }).limit(limit).lean();
  res.json(rows.map(activityRow));
}

/* ---------- Instructors and admins ---------- */

export const accountRow = (u, sectionCount = 0) => ({
  _id: u._id,
  firstName: u.firstName,
  lastName: u.lastName,
  email: u.email,
  role: u.role,
  status: u.status,
  emailVerified: u.emailVerified !== false,
  // Made by the admin and the owner has not set a password yet: an invite can be sent again.
  awaitingPassword: u.role === 'instructor' && u.mustChangePassword === true,
  sectionCount,
  createdAt: u.createdAt ?? null,
  avatarUrl: u.avatarUrl ?? null,
  permissions: permissionsOf(u),
  preset: u.role === 'admin' ? 'admin' : presetOf(permissionsOf(u)),
});

/** GET /api/admin/instructors: every instructor and admin account. */
export async function listInstructors(req, res) {
  // A sign up whose email code was never typed is not a request yet: it is left out.
  const people = await User.find({ role: { $in: ['instructor', 'admin'] }, $nor: [{ role: 'instructor', status: 'pending', emailVerified: false }] }).select('-passwordHash').sort({ lastName: 1, firstName: 1 }).lean();
  const counts = await Section.aggregate([{ $match: { instructorId: { $ne: null } } }, { $group: { _id: '$instructorId', n: { $sum: 1 } } }]);
  const byId = new Map(counts.map((c) => [String(c._id), c.n]));
  res.json(people.map((u) => accountRow(u, byId.get(String(u._id)) ?? 0)));
}

async function activeAdminCount() {
  return User.countDocuments({ role: 'admin', status: 'active' });
}

export const LAST_ADMIN_MESSAGE = 'The last active administrator cannot be demoted, deactivated or removed.';

async function logAccount(req, target, action, summary, details) {
  await logActivity({ entityType: 'user', entityId: target._id, entityTitle: fullName(target), action, actor: actorOf(req.user), summary, changedFields: ['role'], details });
}

/** PATCH /api/admin/users/:id/role { role: 'admin' | 'instructor' } */
export async function changeRole(req, res) {
  const role = req.body?.role;
  if (!['admin', 'instructor'].includes(role)) throw httpError(400, 'Choose administrator or instructor.');
  const target = await findOr404(User, req.params.id, 'Account');
  if (!['admin', 'instructor'].includes(target.role)) throw httpError(400, 'Only instructor and administrator accounts can change role.');
  if (target.role === role) return res.json(accountRow(target));
  if (role === 'admin' && (target.status !== 'active' || target.emailVerified === false)) {
    throw httpError(400, 'Only an active instructor with a confirmed email can become an administrator.');
  }
  const before = target.role;
  if (before === 'admin') {
    if (target.status === 'active' && (await activeAdminCount()) <= 1) throw Object.assign(httpError(409, LAST_ADMIN_MESSAGE), { code: 'last_admin' });
  }
  // Compare and swap, so two demotions at once cannot remove the last admin.
  const done = await User.updateOne({ _id: target._id, role: before }, { $set: { role } });
  if (done.modifiedCount === 1 && before === 'admin' && (await activeAdminCount()) === 0) {
    await User.updateOne({ _id: target._id }, { $set: { role: 'admin' } });
    throw Object.assign(httpError(409, LAST_ADMIN_MESSAGE), { code: 'last_admin' });
  }
  target.role = role;
  await logAccount(req, target, role === 'admin' ? 'promote' : 'demote', `${role === 'admin' ? 'Made' : 'Changed'} ${fullName(target)} ${role === 'admin' ? 'an administrator' : 'an instructor again'}.`, { from: before, to: role });
  res.json(accountRow(target));
}

/** PATCH /api/admin/instructors/:id/status { status: 'active' | 'inactive' } */
export async function setInstructorStatus(req, res) {
  const status = req.body?.status;
  if (!['active', 'inactive'].includes(status)) throw httpError(400, 'Status must be active or inactive.');
  const target = await findOr404(User, req.params.id, 'Account');
  if (!['admin', 'instructor'].includes(target.role)) throw httpError(404, 'Account not found.');
  if (String(target._id) === String(req.user._id) && status === 'inactive') throw httpError(403, 'You cannot deactivate your own account.');
  if (target.role === 'admin' && status === 'inactive' && target.status === 'active' && (await activeAdminCount()) <= 1) {
    throw Object.assign(httpError(409, LAST_ADMIN_MESSAGE), { code: 'last_admin' });
  }
  if (target.status !== status) {
    target.status = status;
    await target.save();
    await logActivity({ entityType: 'user', entityId: target._id, entityTitle: fullName(target), action: status === 'active' ? 'activate' : 'deactivate', actor: actorOf(req.user), summary: `${status === 'active' ? 'Activated' : 'Deactivated'} ${fullName(target)}.`, changedFields: ['status'] });
  }
  res.json(accountRow(target));
}

/** Tells the instructor what was decided. A failed email never undoes the decision. */
async function emailDecision(person, approved) {
  if (!isEmailConfigured()) return;
  try {
    await sendEmail({ to: person.email, toName: fullName(person), ...instructorDecisionEmail({ firstName: person.firstName, approved }) });
  } catch (error) {
    console.error('[mail] instructor decision email failed', error.status ?? '');
  }
}

/** POST /api/admin/instructors/:id/approve: an instructor waiting for approval. */
export async function approveInstructor(req, res) {
  let target = await findOr404(User, req.params.id, 'Account');
  if (target.role !== 'instructor') throw httpError(404, 'Account not found.');
  if (target.status === 'pending' && target.emailVerified === false) {
    throw httpError(409, 'This person has not entered the email code yet.');
  }
  if (target.status === 'pending' || target.emailVerified === false) {
    if (target.status === 'pending' && target.teacherRequest?.sectionName) {
      // Makes their first section from the request and turns the account on.
      await approveTeacherRequest(target._id);
    }
    target = await User.findById(target._id);
    target.status = 'active';
    target.emailVerified = true;
    await target.save();
    await logActivity({ entityType: 'user', entityId: target._id, entityTitle: fullName(target), action: 'approve-instructor', actor: actorOf(req.user), summary: `Approved instructor ${fullName(target)}.`, changedFields: ['status'] });
    await emailDecision(target, true);
  }
  res.json(accountRow(target));
}

/** DELETE /api/admin/instructors/:id: reject an instructor that is still pending. Active accounts are deactivated instead. */
export async function rejectInstructor(req, res) {
  const target = await findOr404(User, req.params.id, 'Account');
  if (target.role !== 'instructor') throw httpError(404, 'Account not found.');
  if (target.status !== 'pending') throw httpError(409, 'Only a pending instructor can be rejected. Deactivate an active one instead.');
  await target.deleteOne();
  await logActivity({ entityType: 'user', entityId: target._id, entityTitle: fullName(target), action: 'reject-instructor', actor: actorOf(req.user), summary: `Rejected the instructor request of ${fullName(target)}.` });
  if (target.emailVerified !== false) await emailDecision(target, false);
  res.json({ deleted: true });
}

/**
 * POST /api/admin/instructors/:id/reset-access: emails the instructor a reset
 * code (the same email as "Forgot password"). No password is made or shown.
 */
export async function resetAccess(req, res) {
  const target = await findOr404(User, req.params.id, 'Account');
  if (target.role !== 'instructor') throw httpError(404, 'Account not found.');
  res.json(await emailResetCode(req, target));
}

/* ---------- Sections ---------- */

/** GET /api/admin/sections: every section with its instructor and class size (read only). */
export async function listAllSections(req, res) {
  const sections = await Section.find().sort({ sectionName: 1 }).lean();
  const [counts, instructors, years] = await Promise.all([
    User.aggregate([{ $match: { role: 'student' } }, { $group: { _id: { s: '$sectionId', st: '$status' }, n: { $sum: 1 } } }]),
    User.find({ role: 'instructor' }).select('firstName lastName status').lean(),
    batchNamesOf(sections),
  ]);
  const count = (id, st) => counts.find((c) => String(c._id.s) === String(id) && c._id.st === st)?.n ?? 0;
  const teacher = (id) => instructors.find((u) => String(u._id) === String(id));
  res.json(sections.map((s, i) => ({
    _id: s._id,
    sectionName: s.sectionName,
    schoolYear: years[i] ?? null,
    instructorId: s.instructorId ?? null,
    instructorName: s.instructorId && teacher(s.instructorId) ? fullName(teacher(s.instructorId)) : null,
    studentCount: count(s._id, 'active'),
    pendingCount: count(s._id, 'pending'),
    requireSectionPassword: s.requireSectionPassword !== false,
    autoApproveStudents: s.autoApproveStudents === true,
    isOpen: Boolean(s.joinPasswordSetAt) && !s.closedAt,
    closedAt: s.closedAt ?? null,
  })));
}

/** PUT /api/admin/sections/:id/instructor { instructorId } (null leaves the section free to claim) */
export async function assignInstructor(req, res) {
  const section = await findOr404(Section, req.params.id, 'Section');
  const raw = req.body?.instructorId;
  let next = null;
  if (raw) {
    next = await User.findOne({ _id: toObjectId(raw, 'instructor id'), role: 'instructor', status: 'active' }).select('_id firstName lastName');
    if (!next) throw httpError(400, 'Only an active instructor can look after a section.');
  }
  const previous = section.instructorId;
  if (String(previous ?? '') === String(next?._id ?? '')) return res.json({ _id: section._id, instructorId: previous ?? null });
  await Section.updateOne({ _id: section._id }, { $set: { instructorId: next?._id ?? null } });
  if (previous) await User.updateOne({ _id: previous }, { $pull: { assignedSectionIds: section._id } });
  if (next) await User.updateOne({ _id: next._id }, { $addToSet: { assignedSectionIds: section._id } });
  const label = await sectionLabelById(section._id, { inline: true });
  await logActivity({ entityType: 'section', entityId: section._id, entityTitle: label, action: 'assign-instructor', actor: actorOf(req.user), summary: next ? `Gave ${label} to ${fullName(next)}.` : `Left ${label} without an instructor.`, changedFields: ['instructorId'] });
  res.json({ _id: section._id, instructorId: next?._id ?? null });
}

/* ---------- Settings ---------- */

/** GET /api/admin/settings */
export async function getSettings(req, res) {
  res.json(await getSystemSettings());
}

const SETTING_KEYS = ['registrationOpen', 'autoApproveStudents', 'requireSectionPassword', 'requireInstructorApproval'];

/** PUT /api/admin/settings { registrationOpen?, autoApproveStudents?, requireSectionPassword? } */
export async function saveSettings(req, res) {
  const body = req.body ?? {};
  const changes = {};
  for (const key of SETTING_KEYS) {
    if (key in body) {
      if (typeof body[key] !== 'boolean') throw httpError(400, `Send ${key} as true or false.`);
      changes[key] = body[key];
    }
  }
  const before = await getSystemSettings();
  const changed = Object.keys(changes).filter((k) => before[k] !== changes[k]);
  if (changed.length) {
    await SystemSetting.updateOne({ _id: 'system' }, { $set: { ...changes, updatedBy: req.user._id } }, { upsert: true });
    await logActivity({ entityType: 'settings', entityTitle: 'System settings', action: 'update', actor: actorOf(req.user), summary: `Changed system settings: ${changed.join(', ')}.`, changedFields: changed, details: Object.fromEntries(changed.map((k) => [k, { from: before[k], to: changes[k] }])) });
  }
  res.json(await getSystemSettings());
}
