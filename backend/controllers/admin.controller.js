import { randomInt } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { ActivityLog, InstructorAccessCode, Lesson, MissionAttempt, Module, Progress, Section, SystemSetting, User } from '../models/index.js';
import { SALT_ROUNDS } from '../constants/auth.js';
import { findOr404, httpError, toObjectId } from '../utils/http.js';
import { actorOf, logActivity } from '../utils/contentHistory.js';
import { getSystemSettings } from '../utils/systemSettings.js';
import { rotateInstructorAccessCode } from '../utils/instructorAccessCode.js';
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

const activityRow = (a) => ({ _id: a._id, at: a.at, actorName: a.actorName, actorRole: a.actorRole, entityType: a.entityType, entityTitle: a.entityTitle, action: a.action, summary: a.summary });

/** GET /api/admin/activity?limit=&type= */
export async function activity(req, res) {
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
  const filter = req.query.type ? { entityType: String(req.query.type) } : {};
  const rows = await ActivityLog.find(filter).sort({ at: -1 }).limit(limit).lean();
  res.json(rows.map(activityRow));
}

/* ---------- Instructors and admins ---------- */

const accountRow = (u, sectionCount = 0) => ({
  _id: u._id,
  firstName: u.firstName,
  lastName: u.lastName,
  email: u.email,
  role: u.role,
  status: u.status,
  emailVerified: u.emailVerified !== false,
  sectionCount,
  createdAt: u.createdAt ?? null,
});

/** GET /api/admin/instructors: every instructor and admin account. */
export async function listInstructors(req, res) {
  const people = await User.find({ role: { $in: ['instructor', 'admin'] } }).select('-passwordHash').sort({ lastName: 1, firstName: 1 }).lean();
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

/** POST /api/admin/instructors/:id/approve: an instructor still waiting for the email code. */
export async function approveInstructor(req, res) {
  const target = await findOr404(User, req.params.id, 'Account');
  if (target.role !== 'instructor') throw httpError(404, 'Account not found.');
  if (target.status === 'pending' || target.emailVerified === false) {
    target.status = 'active';
    target.emailVerified = true;
    await target.save();
    await logActivity({ entityType: 'user', entityId: target._id, entityTitle: fullName(target), action: 'approve-instructor', actor: actorOf(req.user), summary: `Approved instructor ${fullName(target)}.`, changedFields: ['status'] });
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
  res.json({ deleted: true });
}

const TEMP_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
const temporaryPassword = () => `${Array.from({ length: 10 }, () => TEMP_ALPHABET[randomInt(TEMP_ALPHABET.length)]).join('')}-${randomInt(10, 99)}a`;

/** POST /api/admin/instructors/:id/reset-access: a one time temporary password, shown once to the admin. */
export async function resetAccess(req, res) {
  const target = await findOr404(User, req.params.id, 'Account');
  if (target.role !== 'instructor') throw httpError(404, 'Account not found.');
  const password = temporaryPassword();
  target.passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  target.mustChangePassword = true;
  target.passwordReset = null;
  await target.save();
  await logActivity({ entityType: 'user', entityId: target._id, entityTitle: fullName(target), action: 'reset-access', actor: actorOf(req.user), summary: `Reset the access of ${fullName(target)} with a temporary password.` });
  res.json({ temporaryPassword: password });
}

/* ---------- Instructor access code ---------- */

export async function accessCodeStatus(req, res) {
  const record = await InstructorAccessCode.findById('active').select('createdBy updatedAt rotatedAt').lean();
  res.json(record
    ? { configured: true, createdBy: record.createdBy, updatedAt: record.updatedAt, rotatedAt: record.rotatedAt }
    : { configured: false, createdBy: null, updatedAt: null, rotatedAt: null });
}

export async function rotateAccessCode(req, res) {
  const result = await rotateInstructorAccessCode({ _id: req.user._id, name: fullName(req.user), role: req.user.role });
  if (!result?.code) throw httpError(500, 'The instructor access code could not be created.');
  res.status(201).json({ code: result.code, createdBy: result.record.createdBy, updatedAt: result.record.updatedAt, rotatedAt: result.record.rotatedAt });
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
    isOpen: Boolean(s.joinPasswordSetAt),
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

const SETTING_KEYS = ['registrationOpen', 'autoApproveStudents', 'requireSectionPassword'];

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

/* ---------- Reports ---------- */

async function sectionReport() {
  const sections = await Section.find().sort({ sectionName: 1 }).lean();
  const years = await batchNamesOf(sections);
  const lessonTotal = await Lesson.countDocuments({ ...notArchived, isPublished: { $ne: false } });
  const students = await User.find({ role: 'student', status: 'active' }).select('sectionId').lean();
  const ids = students.map((s) => s._id);
  const [done, xp] = await Promise.all([
    Progress.aggregate([{ $match: { studentId: { $in: ids }, status: 'completed' } }, { $group: { _id: '$studentId', n: { $sum: 1 } } }]),
    MissionAttempt.aggregate([{ $match: { studentId: { $in: ids } } }, { $group: { _id: '$studentId', xp: { $sum: '$xpEarned' } } }]),
  ]);
  const doneBy = new Map(done.map((d) => [String(d._id), d.n]));
  const xpBy = new Map(xp.map((d) => [String(d._id), d.xp]));
  return sections.map((s, i) => {
    const mine = students.filter((u) => String(u.sectionId) === String(s._id));
    const lessonsDone = mine.reduce((sum, u) => sum + (doneBy.get(String(u._id)) ?? 0), 0);
    const totalXP = mine.reduce((sum, u) => sum + (xpBy.get(String(u._id)) ?? 0), 0);
    return {
      _id: s._id,
      sectionName: s.sectionName,
      schoolYear: years[i] ?? '',
      students: mine.length,
      lessonsCompleted: lessonsDone,
      averageCompletionPercent: mine.length && lessonTotal ? Math.round((lessonsDone / (mine.length * lessonTotal)) * 100) : 0,
      totalXP,
    };
  });
}

async function moduleReport() {
  const [modules, lessons] = await Promise.all([
    Module.find(notArchived).sort({ order: 1 }).select('title order').lean(),
    Lesson.find({ ...notArchived, isPublished: { $ne: false } }).select('moduleId').lean(),
  ]);
  const students = await User.countDocuments({ role: 'student', status: 'active' });
  const done = await Progress.aggregate([{ $match: { status: 'completed', studentId: { $in: await studentIdList() } } }, { $group: { _id: '$lessonId', n: { $sum: 1 } } }]);
  const doneBy = new Map(done.map((d) => [String(d._id), d.n]));
  const lessonsOf = (id) => lessons.filter((l) => String(l.moduleId) === String(id));
  const allLessons = await Lesson.find({ ...notArchived, isPublished: { $ne: false } }).select('_id moduleId').lean();
  return modules.map((m) => {
    const ls = allLessons.filter((l) => String(l.moduleId) === String(m._id));
    const completions = ls.reduce((sum, l) => sum + (doneBy.get(String(l._id)) ?? 0), 0);
    return { _id: m._id, title: m.title, lessons: lessonsOf(m._id).length, completions, completionPercent: students && ls.length ? Math.round((completions / (students * ls.length)) * 100) : 0 };
  });
}

async function leaderboardReport(limit = 20) {
  const top = await MissionAttempt.aggregate([
    { $match: { studentId: { $in: await studentIdList() } } },
    { $group: { _id: '$studentId', xp: { $sum: '$xpEarned' } } },
    { $sort: { xp: -1 } },
    { $limit: limit * 3 },
  ]);
  const users = await User.find({ _id: { $in: top.map((t) => t._id) }, role: 'student', status: 'active' }).select('firstName lastName sectionId').lean();
  const sections = await Section.find({ _id: { $in: users.map((u) => u.sectionId).filter(Boolean) } }).select('sectionName termId').lean();
  const years = await batchNamesOf(sections);
  const rows = [];
  for (const t of top) {
    const u = users.find((x) => String(x._id) === String(t._id));
    if (!u) continue;
    rows.push({ rank: rows.length + 1, name: fullName(u), sectionName: sections.find((s) => String(s._id) === String(u.sectionId))?.sectionName ?? '', schoolYear: years[sections.findIndex((s) => String(s._id) === String(u.sectionId))] ?? null, totalXP: t.xp });
    if (rows.length >= limit) break;
  }
  return rows;
}

/** GET /api/admin/reports */
export async function reports(req, res) {
  const [sections, modules, leaderboard] = await Promise.all([sectionReport(), moduleReport(), leaderboardReport()]);
  res.json({ sections, modules, leaderboard });
}

/** Spreadsheet programs run a leading = + - @ as a formula, so a text cell starting with one gets a quote. */
const csvCell = (value) => {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};
const toCsv = (columns, rows) => [columns.map((c) => c[1]).map(csvCell).join(','), ...rows.map((r) => columns.map((c) => csvCell(r[c[0]])).join(','))].join('\r\n');

/** GET /api/admin/reports/export?type=sections|modules|leaderboard */
export async function exportReport(req, res) {
  const type = String(req.query.type ?? 'sections');
  const defs = {
    sections: [sectionReport, [['sectionName', 'Section'], ['schoolYear', 'School year'], ['students', 'Students'], ['lessonsCompleted', 'Lessons completed'], ['averageCompletionPercent', 'Average completion %'], ['totalXP', 'Total XP']]],
    modules: [moduleReport, [['title', 'Module'], ['lessons', 'Lessons'], ['completions', 'Lesson completions'], ['completionPercent', 'Completion %']]],
    leaderboard: [leaderboardReport, [['rank', 'Rank'], ['name', 'Student'], ['sectionName', 'Section'], ['totalXP', 'Total XP']]],
  };
  if (!defs[type]) throw httpError(400, 'Choose sections, modules or leaderboard.');
  const [load, columns] = defs[type];
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="agricore-${type}.csv"`);
  res.send(`\uFEFF${toCsv(columns, await load())}`);
}

