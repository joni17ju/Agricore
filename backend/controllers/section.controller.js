import bcrypt from 'bcryptjs';
import { Section, User } from '../models/index.js';
import { findOr404, httpError, toObjectId } from '../utils/http.js';
import { sectionIdsOf, unassignedSectionIds } from '../utils/instructorSections.js';
import { assertGoodSectionPassword, needsSectionPassword, sectionPasswordFields } from '../utils/sectionPassword.js';
import { assertSectionNameFree, cleanSectionName, createSectionFor } from '../utils/sectionSetup.js';
import { sectionYearFilter } from '../utils/terms.js';
import { Term } from '../models/index.js';
import { batchNamesOf, sectionLabelById, withBatchName } from '../utils/sectionLabel.js';
import { canEditCourseContent } from '../middleware/auth.js';
import { actorOf, logActivity } from '../utils/contentHistory.js';

/** Each section with its school year's name and whether that year is the current one. */
async function withSchoolYear(sections) {
  const terms = await Term.find().select('name isCurrent startedAt').sort({ startedAt: 1 }).lean();
  const first = terms[0];
  return sections.map((s) => {
    const plain = typeof s.toJSON === 'function' ? s.toJSON() : s;
    const term = terms.find((t) => String(t._id) === String(plain.termId ?? first?._id ?? ''));
    return { ...plain, schoolYear: term ? { _id: term._id, name: term.name, isCurrent: term.isCurrent } : null };
  });
}


/** GET /api/sections */
export async function listSections(req, res) {
  const sections = await Section.find().sort({ sectionName: 1 });
  res.json(await withSchoolYear(sections));
}

/**
 * GET /api/sections/options — public.
 *
 * The registration form has to offer real sections to someone who is not
 * signed in yet, so it cannot use GET /sections. Only sections that are open
 * (they have a section password) are listed, with just what the dropdown
 * shows: the id, the name and the instructor's name. No emails, no timestamps.
 */
export async function listSectionOptions(req, res) {
  // The sections of the current school year: open ones can be joined; the others show as "not open yet".
  const sections = await Section.find(await sectionYearFilter()).select('sectionName instructorId joinPasswordSetAt termId requireSectionPassword closedAt').sort({ sectionName: 1 }).lean();
  const unassigned = new Set((await unassignedSectionIds({ currentYearOnly: true })).map(String));
  const ids = sections.map((s) => s._id);
  const instructors = await User.find({
    role: 'instructor',
    status: 'active',
    emailVerified: { $ne: false },
    $or: [{ _id: { $in: sections.map((s) => s.instructorId).filter(Boolean) } }, { assignedSectionIds: { $in: ids } }],
  }).select('firstName lastName assignedSectionIds').lean();
  const nameFor = (section) => {
    const teacher = instructors.find((u) => String(u._id) === String(section.instructorId))
      ?? instructors.find((u) => (u.assignedSectionIds ?? []).some((id) => String(id) === String(section._id)));
    return teacher ? `Prof. ${teacher.firstName} ${teacher.lastName}` : null;
  };
  const years = await batchNamesOf(sections);
  res.json(sections.map((section, i) => ({
    _id: section._id,
    sectionName: section.sectionName,
    // The batch (school year) the section belongs to: the registration list shows it.
    schoolYear: years[i],
    instructorName: nameFor(section),
    // Open only with a password and, when it names an instructor, one who is active with a confirmed email.
    isOpen: !section.closedAt && (needsSectionPassword(section) ? Boolean(section.joinPasswordSetAt) : true) && (!section.instructorId || instructors.some((u) => String(u._id) === String(section.instructorId))),
    // False when the instructor turned the section password off: the form hides the box.
    requiresPassword: needsSectionPassword(section),
    // No instructor looks after it: a new instructor may claim it.
    claimable: unassigned.has(String(section._id)),
  })));
}

/** GET /api/sections/:id */
export async function getSection(req, res) {
  const [section] = await withSchoolYear([await findOr404(Section, req.params.id, 'Section')]);
  res.json(section);
}

/**
 * POST /api/sections { sectionName, joinPassword, instructorId? }
 *
 * The section password is required here, on the server. The new section is
 * the creator's unless another active instructor is named.
 */
export async function createSection(req, res) {
  const { sectionName, joinPassword, instructorId = null } = req.body ?? {};
  // Only an admin creates sections now. Without a named instructor the section waits to be claimed.
  let owner = req.user.role === 'admin' ? null : req.user._id;
  if (instructorId) {
    const chosen = await User.findOne({ _id: toObjectId(instructorId, 'instructor id'), role: 'instructor', status: 'active' }).select('_id');
    if (!chosen) throw httpError(400, 'Only active instructors can be assigned to a section.');
    owner = chosen._id;
  }
  const section = await createSectionFor({ sectionName, joinPassword, instructorId: owner, createdBy: req.user._id });
  res.status(201).json(section);
}

/** Message for any attempt to change a section's instructor (Change instructor was removed). */
export const SECTION_INSTRUCTOR_LOCKED = "A section's instructor cannot be changed. It is set when an instructor creates or claims the section.";

/** PATCH /api/sections/:id: rename only. The section password has its own route. */
export async function updateSection(req, res) {
  const section = await findOr404(Section, req.params.id, 'Section');
  const { sectionName, instructorId, status } = req.body ?? {};
  const before = { label: await sectionLabelById(section._id, { inline: true }), name: section.get('sectionName'), closed: Boolean(section.closedAt) };
  if (sectionName !== undefined) {
    const name = cleanSectionName(sectionName);
    await assertSectionNameFree(name, section._id, section.termId ?? undefined);
    section.sectionName = name;
  }
  if (status !== undefined) {
    if (!['open', 'closed'].includes(status)) throw httpError(400, 'Status must be open or closed.');
    if (status === 'closed' && !section.closedAt) { section.closedAt = new Date(); section.closedBy = req.user._id; }
    if (status === 'open' && section.closedAt) { section.closedAt = undefined; section.closedBy = undefined; }
  }
  /*
   * "Change instructor" was removed. A section's instructor is set when an
   * instructor creates or claims it and never changes through this route, even
   * sent by hand. Repeating the current value is fine (an older client may
   * still send it). Scripts that fix data use the model directly.
   */
  if (instructorId !== undefined && String(instructorId ?? '') !== String(section.instructorId ?? '')) {
    const error = httpError(403, SECTION_INSTRUCTOR_LOCKED);
    error.code = 'section_instructor_locked';
    throw error;
  }
  await section.save();
  const parts = [];
  const renamed = before.name !== section.get('sectionName');
  const label = await sectionLabelById(section._id, { inline: true });
  if (renamed) parts.push(`renamed ${before.label} to ${label}`);
  if (before.closed !== Boolean(section.closedAt)) parts.push(section.closedAt ? 'closed it to new students' : 'opened it again');
  if (parts.length) {
    await logActivity({ entityType: 'section', entityId: section._id, entityTitle: label, action: 'edit-section', actor: actorOf(req.user), summary: `Section ${label}: ${parts.join(', ')}.`, changedFields: [...(renamed ? ['sectionName'] : []), ...(before.closed !== Boolean(section.closedAt) ? ['closedAt'] : [])] });
  }
  res.json(section);
}

/** DELETE /api/sections/:id — refuses while students are still enrolled. */
export async function deleteSection(req, res) {
  const section = await findOr404(Section, req.params.id, 'Section');
  // Removed students (hidden, records kept) do not count.
  const enrolled = await User.countDocuments({ role: 'student', sectionId: section._id, removedAt: null });
  if (enrolled > 0) {
    throw httpError(409, `Move the ${enrolled} enrolled student(s) to another section first.`);
  }
  // Clear the reciprocal link before removing the section.
  await User.updateMany({ assignedSectionIds: section._id }, { $pull: { assignedSectionIds: section._id } });
  const label = await sectionLabelById(section._id, { inline: true });
  await section.deleteOne();
  await logActivity({ entityType: 'section', entityId: section._id, entityTitle: label, action: 'delete-section', actor: actorOf(req.user), summary: `Deleted the empty section ${label}.` });
  res.json({ deleted: true });
}

/**
 * GET /api/sections/mine — the signed-in instructor's own sections, for the
 * "My sections" area: name, student counts, open or closed. Never the password.
 */
export async function listMySections(req, res) {
  const ids = await sectionIdsOf(req.user);
  const sections = await Section.find({ _id: { $in: ids } }).sort({ sectionName: 1 }).lean();
  const counts = await User.aggregate([
    { $match: { role: 'student', sectionId: { $in: sections.map((s) => s._id) } } },
    { $group: { _id: { sectionId: '$sectionId', status: '$status' }, n: { $sum: 1 } } },
  ]);
  const count = (id, status) => counts.filter((c) => String(c._id.sectionId) === String(id) && (!status || c._id.status === status)).reduce((sum, c) => sum + c.n, 0);
  res.json(await withSchoolYear(sections.map((s) => ({
    _id: s._id,
    sectionName: s.sectionName,
    termId: s.termId ?? null,
    isOpen: Boolean(s.joinPasswordSetAt),
    isTemporary: Boolean(s.joinPasswordSetAt && s.joinPasswordIsTemporary),
    joinPasswordSetAt: s.joinPasswordSetAt ?? null,
    studentCount: count(s._id, 'active') + count(s._id, 'inactive'),
    activeStudentCount: count(s._id, 'active'),
    pendingCount: count(s._id, 'pending'),
    autoApproveStudents: s.autoApproveStudents === true,
    requireSectionPassword: needsSectionPassword(s),
  }))));
}

/** The section a caller may change a setting of: their own, or any with course access. Else 404. */
async function settingsSection(req) {
  const id = toObjectId(req.params.id, 'section id');
  const mine = await sectionIdsOf(req.user);
  if (!mine.includes(String(id)) && !canEditCourseContent(req.user)) throw httpError(404, 'Section not found.');
  const section = await Section.findById(id);
  if (!section) throw httpError(404, 'Section not found.');
  return section;
}

/**
 * PUT /api/sections/:id/require-password { requireSectionPassword: boolean }
 *
 * Turns "Require a section password" on or off. The stored password is kept,
 * so turning it on again needs no new one. Logged (who and when, never a password).
 */
export async function setRequirePassword(req, res) {
  const value = req.body?.requireSectionPassword;
  if (typeof value !== 'boolean') throw httpError(400, 'Send requireSectionPassword as true or false.');
  const section = await settingsSection(req);
  if (needsSectionPassword(section) !== value) {
    await Section.updateOne({ _id: section._id }, { $set: { requireSectionPassword: value, requirePasswordUpdatedAt: new Date(), requirePasswordUpdatedBy: req.user._id } });
    await logActivity({
      entityType: 'section',
      entityId: section._id,
      entityTitle: section.sectionName,
      action: value ? 'require-password-on' : 'require-password-off',
      actor: actorOf(req.user),
      summary: `${value ? 'Turned on' : 'Turned off'} "Require a section password" for ${await sectionLabelById(section._id, { inline: true })}.`,
      changedFields: ['requireSectionPassword'],
    });
  }
  res.json({ _id: section._id, requireSectionPassword: value });
}

/**
 * PUT /api/sections/:id/auto-approve { autoApproveStudents: boolean }
 *
 * Turns "Approve students automatically" on or off. Only the section's own
 * instructor or an instructor with course access may. Older pending requests
 * are not touched. Logged in the activity log (who and when, never a password).
 */
export async function setAutoApprove(req, res) {
  const id = toObjectId(req.params.id, 'section id');
  const value = req.body?.autoApproveStudents;
  if (typeof value !== 'boolean') throw httpError(400, 'Send autoApproveStudents as true or false.');
  const mine = await sectionIdsOf(req.user);
  // 404, not 403: another instructor's section is none of this caller's business.
  if (!mine.includes(String(id)) && !canEditCourseContent(req.user)) throw httpError(404, 'Section not found.');
  const section = await Section.findById(id);
  if (!section) throw httpError(404, 'Section not found.');
  if ((section.autoApproveStudents === true) !== value) {
    await Section.updateOne({ _id: id }, { $set: { autoApproveStudents: value, autoApproveUpdatedAt: new Date(), autoApproveUpdatedBy: req.user._id } });
    await logActivity({
      entityType: 'section',
      entityId: id,
      entityTitle: section.sectionName,
      action: value ? 'auto-approve-on' : 'auto-approve-off',
      actor: actorOf(req.user),
      summary: `${value ? 'Turned on' : 'Turned off'} "Approve students automatically" for ${await sectionLabelById(id, { inline: true })}.`,
      changedFields: ['autoApproveStudents'],
    });
  }
  res.json({ _id: id, autoApproveStudents: value });
}

/**
 * PUT /api/sections/:id/password { currentPassword, joinPassword }
 *
 * Sets or changes a section password. Only the section's own instructor may,
 * and only after typing their own account password again. Students who are
 * already enrolled or waiting are not touched.
 */
export async function setSectionPassword(req, res) {
  const id = toObjectId(req.params.id, 'section id');
  const { currentPassword, joinPassword } = req.body ?? {};
  const mine = await sectionIdsOf(req.user);
  // 404, not 403: another instructor's section is none of this caller's business.
  if (!mine.includes(String(id))) throw httpError(404, 'Section not found.');
  const section = await Section.findById(id);
  if (!section) throw httpError(404, 'Section not found.');
  if (!currentPassword) throw httpError(400, 'Type your own account password to confirm.');
  const me = await User.findById(req.user._id).select('passwordHash');
  if (!me || !(await bcrypt.compare(String(currentPassword), me.passwordHash))) {
    throw httpError(401, 'Your account password is not correct.');
  }
  assertGoodSectionPassword(joinPassword, section.sectionName);
  await Section.updateOne({ _id: section._id }, { $set: await sectionPasswordFields(joinPassword, req.user._id) });
  res.json({ updated: true, isOpen: true, joinPasswordSetAt: (await Section.findById(section._id).lean()).joinPasswordSetAt });
}

/**
 * GET /api/sections/unassigned (instructors)
 *
 * Sections no instructor looks after, so an instructor can claim one (for
 * example BSA 1-A to 1-C made by scripts/install-sections.js). Names only.
 */
export async function listUnassignedSections(req, res) {
  const ids = await unassignedSectionIds({ currentYearOnly: true });
  const sections = await withBatchName(await Section.find({ _id: { $in: ids } }).select('sectionName joinPasswordSetAt termId').sort({ sectionName: 1 }).lean());
  res.json(sections.map((s) => ({ _id: s._id, sectionName: s.sectionName, schoolYear: s.schoolYear, isOpen: Boolean(s.joinPasswordSetAt) })));
}

/**
 * POST /api/sections/:id/claim { joinPassword, confirmJoinPassword }
 *
 * An instructor takes a section nobody looks after, and sets its new section
 * password in the same step (a temporary password is replaced). Only an
 * unassigned section can be claimed, and only once: the write checks that it
 * still has no instructor. After that only its owner can change the password.
 */
export async function claimSection(req, res) {
  const id = toObjectId(req.params.id, 'section id');
  const { joinPassword, confirmJoinPassword } = req.body ?? {};
  const free = (await unassignedSectionIds({ currentYearOnly: true })).map(String);
  const section = await Section.findById(id).lean();
  if (!section || !free.includes(String(id))) throw httpError(409, 'This section already has an instructor, so it cannot be claimed.');
  assertGoodSectionPassword(joinPassword, section.sectionName);
  if (confirmJoinPassword !== undefined && String(confirmJoinPassword) !== String(joinPassword)) {
    throw Object.assign(httpError(400, 'The two section passwords do not match.'), { code: 'section_password_mismatch' });
  }
  const done = await Section.updateOne(
    { _id: id, instructorId: null },
    { $set: { instructorId: req.user._id, ...(await sectionPasswordFields(joinPassword, req.user._id)) } },
  );
  if (done.modifiedCount !== 1) throw httpError(409, 'This section already has an instructor, so it cannot be claimed.');
  await User.updateOne({ _id: req.user._id }, { $addToSet: { assignedSectionIds: id } });
  res.json({ claimed: true, _id: id, sectionName: section.sectionName, schoolYear: (await batchNamesOf([section]))[0], isOpen: true });
}
