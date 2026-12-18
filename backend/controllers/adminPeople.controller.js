import { Lesson, MissionAttempt, Progress, Section, Term, User } from '../models/index.js';
import { findOr404, httpError, toObjectId } from '../utils/http.js';
import { actorOf, logActivity } from '../utils/contentHistory.js';
import { ADMIN_ONLY, PERMISSION_GROUPS, PRESETS, cleanPermissions, permissionsOf, presetOf } from '../utils/permissions.js';
import { isEmailConfigured } from '../mail/send.js';
import { sendResetCode } from './passwordReset.controller.js';
import { notifyAccountApproved } from '../utils/notify.js';
import { queueApprovalEmail } from '../utils/approvalEmail.js';
import { batchNamesOf, sectionLabelById } from '../utils/sectionLabel.js';

/**
 * Manage (admin only): instructor permissions, reset access by email, and the
 * Manage students roster with its actions. Every change is logged.
 */

const fullName = (u) => `${u.firstName} ${u.lastName}`.trim();
const labelOf = (key) => PERMISSION_GROUPS.flatMap((g) => g.items).find((item) => item.key === key)?.label ?? key;

/* ---------- Instructor permissions ---------- */

/** GET /api/admin/permissions: the groups, presets and locked admin items for the panel. */
export function permissionCatalog(req, res) {
  res.json({
    groups: PERMISSION_GROUPS,
    presets: Object.entries(PRESETS).map(([key, preset]) => ({ key, label: preset.label, keys: preset.keys })),
    adminOnly: ADMIN_ONLY,
  });
}

/** PUT /api/admin/instructors/:id/permissions { permissions: [keys] } */
export async function setInstructorPermissions(req, res) {
  if (!Array.isArray(req.body?.permissions)) throw httpError(400, 'Send the list of permissions.');
  const target = await findOr404(User, req.params.id, 'Account');
  if (target.role !== 'instructor') throw httpError(400, 'Only an instructor has a permission list. Administrators can do everything.');
  const next = cleanPermissions(req.body.permissions);
  const before = permissionsOf(target);
  const added = next.filter((key) => !before.includes(key));
  const removed = before.filter((key) => !next.includes(key));
  if (!Array.isArray(target.permissions) || added.length || removed.length) {
    await User.updateOne({ _id: target._id }, { $set: { permissions: next } });
  }
  if (added.length || removed.length) {
    const parts = [added.length ? `gave ${added.map(labelOf).join(', ')}` : '', removed.length ? `took away ${removed.map(labelOf).join(', ')}` : ''].filter(Boolean);
    await logActivity({
      entityType: 'user', entityId: target._id, entityTitle: fullName(target), action: 'set-permissions', actor: actorOf(req.user),
      summary: `Changed the access of ${fullName(target)}: ${parts.join('; ')}.`, changedFields: ['permissions'], details: { added, removed },
    });
  }
  res.json({ _id: target._id, permissions: next, preset: presetOf(next) });
}

/** Emails a reset code to the account; no password is made or shown. */
export async function emailResetCode(req, target) {
  if (!isEmailConfigured()) throw httpError(503, 'Email is not set up on this server, so no reset email can be sent.');
  const sent = await sendResetCode(target);
  if (!sent) throw httpError(429, 'This account was sent several reset emails already. Try again later.');
  await logActivity({ entityType: 'user', entityId: target._id, entityTitle: fullName(target), action: 'reset-access', actor: actorOf(req.user), summary: `Sent a password reset email to ${fullName(target)}.` });
  return { sent: true, email: target.email };
}

/* ---------- Manage students ---------- */

const PAGE_SIZES = [10, 25, 50];
const STUDENT_STATUSES = ['active', 'inactive', 'pending'];
const notRemoved = { removedAt: null };
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function studentFilter(query) {
  const filter = { role: 'student', ...notRemoved };
  const status = String(query.status ?? '');
  if (STUDENT_STATUSES.includes(status)) filter.status = status;
  const sectionIds = [];
  if (query.sectionId) sectionIds.push(String(query.sectionId));
  if (query.termId) {
    const termId = toObjectId(query.termId, 'school year id');
    // Sections made before school years existed have no termId: they belong to the first year.
    const first = await Term.findOne().sort({ startedAt: 1 }).select('_id').lean();
    const years = first && String(first._id) === String(termId) ? [termId, null] : [termId];
    const inYear = await Section.find({ termId: { $in: years } }).select('_id').lean();
    const ids = inYear.map((s) => String(s._id));
    if (sectionIds.length) filter.sectionId = ids.includes(sectionIds[0]) ? toObjectId(sectionIds[0], 'section id') : null;
    else filter.sectionId = { $in: inYear.map((s) => s._id) };
  } else if (sectionIds.length) filter.sectionId = toObjectId(sectionIds[0], 'section id');
  const search = String(query.search ?? '').trim().slice(0, 80);
  if (search) {
    const pattern = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ firstName: pattern }, { lastName: pattern }, { email: pattern }, { schoolId: pattern }];
  }
  return filter;
}

/** Lessons done out of all published lessons, and the average mission score, per student. */
async function studentStats(ids) {
  const [lessonCount, done, scores] = await Promise.all([
    Lesson.countDocuments({ isPublished: true, archivedAt: null }),
    Progress.aggregate([{ $match: { studentId: { $in: ids }, status: 'completed' } }, { $group: { _id: '$studentId', n: { $sum: 1 } } }]),
    MissionAttempt.aggregate([{ $match: { studentId: { $in: ids } } }, { $group: { _id: '$studentId', avg: { $avg: '$score' }, n: { $sum: 1 } } }]),
  ]);
  const doneBy = new Map(done.map((d) => [String(d._id), d.n]));
  const scoreBy = new Map(scores.map((s) => [String(s._id), s]));
  return (id) => {
    const finished = doneBy.get(String(id)) ?? 0;
    const score = scoreBy.get(String(id));
    return {
      lessonsDone: finished,
      lessonCount,
      progressPercent: lessonCount ? Math.min(100, Math.round((finished / lessonCount) * 100)) : 0,
      averageScore: score ? Math.round(score.avg) : null,
    };
  };
}

/** GET /api/admin/students?search=&sectionId=&status=&termId=&page=&pageSize= */
export async function listStudents(req, res) {
  const filter = await studentFilter(req.query);
  const pageSize = PAGE_SIZES.includes(Number(req.query.pageSize)) ? Number(req.query.pageSize) : 25;
  const total = await User.countDocuments(filter);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, Math.floor(Number(req.query.page) || 1)), pages);
  const students = await User.find(filter).select('firstName lastName email schoolId status sectionId avatarUrl createdAt').sort({ lastName: 1, firstName: 1, _id: 1 })
    .skip((page - 1) * pageSize).limit(pageSize).lean();
  const sectionIds = [...new Set(students.map((s) => String(s.sectionId ?? '')).filter(Boolean))];
  const sections = await Section.find({ _id: { $in: sectionIds } }).select('sectionName termId').lean();
  const years = await batchNamesOf(sections);
  const sectionOf = new Map(sections.map((s, i) => [String(s._id), { _id: s._id, sectionName: s.sectionName, schoolYear: years[i] ?? null }]));
  const stats = await studentStats(students.map((s) => s._id));
  res.json({
    total, page, pageSize, pages,
    rows: students.map((s) => ({
      _id: s._id, firstName: s.firstName, lastName: s.lastName, email: s.email, schoolId: s.schoolId ?? null, status: s.status, avatarUrl: s.avatarUrl ?? null,
      section: sectionOf.get(String(s.sectionId ?? '')) ?? null,
      ...stats(s._id),
    })),
  });
}

async function findStudent(id) {
  const student = await User.findOne({ _id: toObjectId(id, 'student id'), role: 'student', ...notRemoved });
  if (!student) throw httpError(404, 'Student not found.');
  return student;
}

const logStudent = (req, student, action, summary, details) => logActivity({
  entityType: 'user', entityId: student._id, entityTitle: fullName(student), action, actor: actorOf(req.user), summary, changedFields: [action === 'move-section' ? 'sectionId' : 'status'], ...(details ? { details } : {}),
});

async function approveOne(req, student) {
  if (student.status !== 'pending') return false;
  const done = await User.updateOne({ _id: student._id, status: 'pending' }, { $set: { status: 'active', enrolledAt: new Date() } });
  if (done.modifiedCount !== 1) return false;
  await notifyAccountApproved(student);
  queueApprovalEmail(student._id, { approverId: req.user._id });
  await logStudent(req, student, 'approve-student', `Approved the student ${fullName(student)}.`);
  return true;
}

async function rejectOne(req, student) {
  if (student.status !== 'pending') return false;
  // Same as an instructor's reject: the request is removed, so the person can sign up again.
  const done = await User.deleteOne({ _id: student._id, status: 'pending' });
  if (done.deletedCount !== 1) return false;
  await logStudent(req, student, 'reject-student', `Rejected the request of ${fullName(student)}.`);
  return true;
}

async function moveOne(req, student, section) {
  if (String(student.sectionId ?? '') === String(section._id)) return false;
  const from = student.sectionId;
  // Only the section changes: lessons, missions, XP and badges stay with the student.
  await User.updateOne({ _id: student._id }, { $set: { sectionId: section._id } });
  const [fromLabel, toLabel] = await Promise.all([from ? sectionLabelById(from, { inline: true }) : 'no section', sectionLabelById(section._id, { inline: true })]);
  await logStudent(req, student, 'move-section', `Moved ${fullName(student)} from ${fromLabel} to ${toLabel}.`, { from: from ? String(from) : null, to: String(section._id) });
  return true;
}

async function targetSection(raw) {
  if (!raw) throw httpError(400, 'Choose the section to move to.');
  const section = await Section.findById(toObjectId(raw, 'section id')).select('_id sectionName');
  if (!section) throw httpError(404, 'Section not found.');
  return section;
}

/** POST /api/admin/students/:id/approve */
export async function approveStudent(req, res) {
  const student = await findStudent(req.params.id);
  if (student.status !== 'pending') throw httpError(409, 'Only a waiting request can be approved.');
  await approveOne(req, student);
  res.json({ _id: student._id, status: 'active' });
}

/** POST /api/admin/students/:id/reject */
export async function rejectStudent(req, res) {
  const student = await findStudent(req.params.id);
  if (student.status !== 'pending') throw httpError(409, 'Only a waiting request can be rejected. Deactivate an active student instead.');
  await rejectOne(req, student);
  res.json({ _id: student._id, rejected: true });
}

/** PATCH /api/admin/students/:id/status { status: 'active' | 'inactive' } */
export async function setStudentStatus(req, res) {
  const status = req.body?.status;
  if (!['active', 'inactive'].includes(status)) throw httpError(400, 'Status must be active or inactive.');
  const student = await findStudent(req.params.id);
  if (student.status === 'pending') throw httpError(409, 'Approve or reject this request first.');
  if (student.status !== status) {
    await User.updateOne({ _id: student._id }, { $set: { status } });
    await logStudent(req, student, status === 'active' ? 'activate' : 'deactivate', `${status === 'active' ? 'Activated' : 'Deactivated'} the student ${fullName(student)}.`);
  }
  res.json({ _id: student._id, status });
}

/** POST /api/admin/students/:id/move { sectionId } */
export async function moveStudent(req, res) {
  const student = await findStudent(req.params.id);
  const section = await targetSection(req.body?.sectionId);
  await moveOne(req, student, section);
  res.json({ _id: student._id, sectionId: section._id });
}

/** POST /api/admin/students/:id/reset-access: emails a reset code. */
export async function resetStudentAccess(req, res) {
  const student = await findStudent(req.params.id);
  res.json(await emailResetCode(req, student));
}

/**
 * POST /api/admin/students/:id/remove { confirm: '<the student's email>' }
 * A soft delete: the account is turned off and hidden, its records are kept.
 */
export async function removeStudent(req, res) {
  const student = await findStudent(req.params.id);
  if (String(req.body?.confirm ?? '').trim().toLowerCase() !== student.email) throw httpError(400, 'Type the student’s email to confirm.');
  await User.updateOne({ _id: student._id }, { $set: { removedAt: new Date(), status: 'inactive' } });
  await logStudent(req, student, 'remove-student', `Removed the student ${fullName(student)} (records kept).`);
  res.json({ _id: student._id, removed: true });
}

/** POST /api/admin/students/bulk { action: 'approve' | 'reject' | 'move', ids: [], sectionId } */
export async function bulkStudents(req, res) {
  const action = req.body?.action;
  if (!['approve', 'reject', 'move'].includes(action)) throw httpError(400, 'Choose approve, reject or move.');
  const ids = Array.isArray(req.body?.ids) ? [...new Set(req.body.ids.map(String))].slice(0, 200) : [];
  if (!ids.length) throw httpError(400, 'Choose at least one student.');
  const section = action === 'move' ? await targetSection(req.body?.sectionId) : null;
  const students = await User.find({ _id: { $in: ids.map((id) => toObjectId(id, 'student id')) }, role: 'student', ...notRemoved });
  let changed = 0;
  for (const student of students) {
    const done = action === 'approve' ? await approveOne(req, student) : action === 'reject' ? await rejectOne(req, student) : await moveOne(req, student, section);
    if (done) changed += 1;
  }
  res.json({ action, changed, skipped: ids.length - changed });
}
