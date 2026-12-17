import { Section, User } from '../models/index.js';
import { sectionYearFilter } from './terms.js';

/**
 * Which sections an instructor looks after.
 *
 * The link is stored on both sides (sections.instructorId and the instructor's
 * assignedSectionIds); either side counts, so a section linked on only one
 * side by an older tool is still the instructor's.
 */
export async function sectionIdsOf(instructor) {
  const owned = await Section.find({ instructorId: instructor._id }).select('_id').lean();
  const ids = new Set([...(instructor.assignedSectionIds ?? []), ...owned.map((s) => s._id)].map(String));
  return [...ids];
}

/**
 * Sections nobody looks after: no instructorId and no active instructor with
 * the section in assignedSectionIds. There is no admin page, so requests for
 * these sections are shown to every instructor in an "Unassigned" group, and
 * none is ever lost.
 */
export async function unassignedSectionIds({ currentYearOnly = false } = {}) {
  const [sections, instructors] = await Promise.all([
    Section.find({ instructorId: null, ...(currentYearOnly ? await sectionYearFilter() : {}) }).select('_id').lean(),
    User.find({ role: 'instructor', status: 'active' }).select('assignedSectionIds').lean(),
  ]);
  const covered = new Set(instructors.flatMap((u) => (u.assignedSectionIds ?? []).map(String)));
  return sections.map((s) => String(s._id)).filter((id) => !covered.has(id));
}

/**
 * Which account requests an instructor may see and act on: those for their own
 * sections, plus "unassigned" ones (a section nobody looks after, or a section
 * that no longer exists), so nothing is stuck pending forever. Another
 * instructor's section is never included.
 */
export async function requestScope(instructor) {
  const [mine, unassigned, existing] = await Promise.all([
    sectionIdsOf(instructor),
    unassignedSectionIds(),
    Section.find().select('_id').lean(),
  ]);
  const own = new Set(mine);
  const loose = new Set(unassigned);
  const exists = new Set(existing.map((s) => String(s._id)));
  const isUnassigned = (sectionId) => !sectionId || !exists.has(String(sectionId)) || loose.has(String(sectionId));
  return {
    own,
    isUnassigned,
    allows: (sectionId) => own.has(String(sectionId)) || isUnassigned(sectionId),
  };
}

/**
 * Whether a user record is a pending request this instructor may not handle: a
 * pending student of another instructor's section, or any waiting instructor
 * request (only the school approves those, with a script).
 */
export async function isHiddenRequest(instructor, user, scope) {
  if (!user || user.status !== 'pending') return false;
  // An admin may read every class (read only; they do not approve students).
  if (instructor?.role === 'admin') return false;
  if (user.role === 'instructor') return String(user._id) !== String(instructor?._id);
  if (user.role !== 'student') return false;
  return !(scope ?? (await requestScope(instructor))).allows(user.sectionId);
}

/** Instructors who look after a section (either side of the link), active only. */
export async function instructorsOfSection(sectionId) {
  if (!sectionId) return [];
  const section = await Section.findById(sectionId).select('instructorId').lean();
  const or = [{ assignedSectionIds: sectionId }];
  if (section?.instructorId) or.push({ _id: section.instructorId });
  return User.find({ role: 'instructor', status: 'active', $or: or }).select('_id firstName lastName').lean();
}
