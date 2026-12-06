import bcrypt from 'bcryptjs';
import { Section, User } from '../models/index.js';
import { findOr404, httpError, toObjectId } from '../utils/http.js';
import { sectionIdsOf } from '../utils/instructorSections.js';
import { assertGoodSectionPassword, sectionPasswordFields } from '../utils/sectionPassword.js';
import { assertSectionNameFree, cleanSectionName, createSectionFor } from '../utils/sectionSetup.js';


/** GET /api/sections */
export async function listSections(req, res) {
  const sections = await Section.find().sort({ sectionName: 1 });
  res.json(sections);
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
  const sections = await Section.find({ joinPasswordSetAt: { $ne: null } }).select('sectionName instructorId').sort({ sectionName: 1 }).lean();
  const ids = sections.map((s) => s._id);
  const instructors = await User.find({
    role: 'instructor',
    status: 'active',
    $or: [{ _id: { $in: sections.map((s) => s.instructorId).filter(Boolean) } }, { assignedSectionIds: { $in: ids } }],
  }).select('firstName lastName assignedSectionIds').lean();
  const nameFor = (section) => {
    const teacher = instructors.find((u) => String(u._id) === String(section.instructorId))
      ?? instructors.find((u) => (u.assignedSectionIds ?? []).some((id) => String(id) === String(section._id)));
    return teacher ? `Prof. ${teacher.firstName} ${teacher.lastName}` : null;
  };
  res.json(sections.map((section) => ({ _id: section._id, sectionName: section.sectionName, instructorName: nameFor(section) })));
}

/** GET /api/sections/:id */
export async function getSection(req, res) {
  res.json(await findOr404(Section, req.params.id, 'Section'));
}

/**
 * POST /api/sections { sectionName, joinPassword, instructorId? }
 *
 * The section password is required here, on the server. The new section is
 * the creator's unless another active instructor is named.
 */
export async function createSection(req, res) {
  const { sectionName, joinPassword, instructorId = null } = req.body ?? {};
  let owner = req.user._id;
  if (instructorId) {
    const chosen = await User.findOne({ _id: toObjectId(instructorId, 'instructor id'), role: 'instructor', status: 'active' }).select('_id');
    if (!chosen) throw httpError(400, 'Only active instructors can be assigned to a section.');
    owner = chosen._id;
  }
  const section = await createSectionFor({ sectionName, joinPassword, instructorId: owner, createdBy: req.user._id });
  res.status(201).json(section);
}

/** PATCH /api/sections/:id — rename or reassign. The section password has its own route. */
export async function updateSection(req, res) {
  const section = await findOr404(Section, req.params.id, 'Section');
  const { sectionName, instructorId } = req.body ?? {};
  if (sectionName !== undefined) {
    const name = cleanSectionName(sectionName);
    await assertSectionNameFree(name, section._id);
    section.sectionName = name;
  }
  if (instructorId !== undefined) section.instructorId = instructorId;
  await section.save();
  res.json(section);
}

/** DELETE /api/sections/:id — refuses while students are still enrolled. */
export async function deleteSection(req, res) {
  const section = await findOr404(Section, req.params.id, 'Section');
  const enrolled = await User.countDocuments({ role: 'student', sectionId: section._id });
  if (enrolled > 0) {
    throw httpError(409, `Move the ${enrolled} enrolled student(s) to another section first.`);
  }
  // Clear the reciprocal link before removing the section.
  await User.updateMany({ assignedSectionIds: section._id }, { $pull: { assignedSectionIds: section._id } });
  await section.deleteOne();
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
  res.json(sections.map((s) => ({
    _id: s._id,
    sectionName: s.sectionName,
    isOpen: Boolean(s.joinPasswordSetAt),
    joinPasswordSetAt: s.joinPasswordSetAt ?? null,
    studentCount: count(s._id, 'active') + count(s._id, 'inactive'),
    activeStudentCount: count(s._id, 'active'),
    pendingCount: count(s._id, 'pending'),
  })));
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
