/**
 * Academic sections and instructor assignment.
 * The section ↔ instructor link is stored on both sides
 * (`sections.instructorId` and `users.assignedSectionIds`) and kept in sync here.
 *
 * Instructor-only screens, so reading the full user list is permitted —
 * GET /users is open to instructors.
 */
import { ROLES, USER_STATUS } from '../constants/roles.js';
import { isBlank } from '../utils/validation.js';
import { api } from './apiClient.js';
import { ServiceError } from './serviceError.js';
import { invalidateUser, requireSection, requireUser } from './serviceContext.js';

/**
 * Point a section at an instructor, keeping users.assignedSectionIds in step.
 * Both sides are written here because the API stores the link on both.
 */
async function setSectionInstructor(section, instructorId) {
  // Instructor records change below; drop any cached copy (the cache is short-lived anyway).
  invalidateUser();
  if (section.instructorId) {
    const previous = await api.get(`/users/${section.instructorId}`).catch(() => null);
    if (previous) {
      await api.patch(`/users/${previous._id}`, {
        assignedSectionIds: (previous.assignedSectionIds ?? []).filter((id) => String(id) !== String(section._id)),
      });
    }
  }
  if (instructorId) {
    const instructor = await requireUser(instructorId, ROLES.INSTRUCTOR);
    if (instructor.status !== USER_STATUS.ACTIVE) {
      throw new ServiceError('Only active instructors can be assigned to a section.');
    }
    const assigned = (instructor.assignedSectionIds ?? []).map(String);
    if (!assigned.includes(String(section._id))) {
      await api.patch(`/users/${instructor._id}`, { assignedSectionIds: [...assigned, section._id] });
    }
  }
  invalidateUser();
  return api.patch(`/sections/${section._id}`, { instructorId: instructorId || null });
}

async function assertUniqueName(sectionName, ignoreId) {
  const name = sectionName.trim().toLowerCase();
  const sections = await api.get('/sections');
  if (sections.some((s) => String(s._id) !== String(ignoreId) && s.sectionName.toLowerCase() === name)) {
    throw new ServiceError('A section with this name already exists.', 409);
  }
}

export async function listSections() {
  const sections = await api.get('/sections');
  return [...sections].sort((a, b) => a.sectionName.localeCompare(b.sectionName));
}

/**
 * Sections a new student may join, as `{ _id, sectionName, instructorName }`.
 *
 * Its own public endpoint because registration has to offer real sections to
 * someone with no account yet, and `GET /sections` requires a session. Only
 * open sections (with a section password) are listed.
 */
export function listSectionOptions() {
  return api.get('/sections/options');
}

/** Sections with their instructor and enrolled student counts. */
export async function listSectionsWithDetails() {
  const [sections, students, instructors] = await Promise.all([
    api.get('/sections'),
    api.get('/users', { role: ROLES.STUDENT }),
    api.get('/users', { role: ROLES.INSTRUCTOR }),
  ]);
  const instructorsById = new Map(instructors.map((u) => [String(u._id), u]));

  return [...sections]
    .sort((a, b) => a.sectionName.localeCompare(b.sectionName))
    .map((section) => {
      const enrolled = students.filter((u) => String(u.sectionId) === String(section._id));
      return {
        section,
        instructor: section.instructorId ? instructorsById.get(String(section.instructorId)) ?? null : null,
        studentCount: enrolled.length,
        activeStudentCount: enrolled.filter((u) => u.status === USER_STATUS.ACTIVE).length,
      };
    });
}

export function getSection(sectionId) {
  return requireSection(sectionId);
}

/**
 * Create a section. The section password is required (the server checks it
 * too); the section belongs to `instructorId`, or to the creator when none is
 * given, linked on both sides by the server.
 */
export async function createSection({ sectionName, instructorId, joinPassword, confirmJoinPassword }) {
  if (isBlank(sectionName)) throw new ServiceError('Section name is required.');
  checkSectionPassword(joinPassword, confirmJoinPassword, sectionName);
  await assertUniqueName(sectionName);
  invalidateUser();
  return api.post('/sections', { sectionName: sectionName.trim(), joinPassword, ...(instructorId ? { instructorId } : {}) });
}

/** The signed-in instructor's own sections: counts and open or closed. */
export function listMySections() {
  return api.get('/sections/mine');
}

/** Sections with no instructor, which an instructor can claim. */
export function listUnassignedSections() {
  return api.get('/sections/unassigned');
}

/** Claims a section with no instructor and sets its new section password. */
export function claimSection(sectionId, { joinPassword, confirmJoinPassword, sectionName }) {
  checkSectionPassword(joinPassword, confirmJoinPassword, sectionName);
  invalidateUser();
  return api.post(`/sections/${sectionId}/claim`, { joinPassword, confirmJoinPassword });
}

/** Set or change a section password. Asks for the instructor's own account password too. */
export function setSectionPassword(sectionId, { currentPassword, joinPassword, confirmJoinPassword, sectionName }) {
  if (isBlank(currentPassword)) throw new ServiceError('Type your own account password to confirm.');
  checkSectionPassword(joinPassword, confirmJoinPassword, sectionName);
  return api.put(`/sections/${sectionId}/password`, { currentPassword, joinPassword });
}

/** Same rules as the server (utils/sectionPassword.js), so most mistakes show before sending. */
export function sectionPasswordProblems(password, sectionName = '') {
  const value = typeof password === 'string' ? password : '';
  if (value.trim() === '') return ['Type a section password.'];
  const problems = [];
  if (value.length < SECTION_PASSWORD_MIN) problems.push(`Use at least ${SECTION_PASSWORD_MIN} characters.`);
  if (value.length > SECTION_PASSWORD_MAX) problems.push(`Use at most ${SECTION_PASSWORD_MAX} characters.`);
  const name = String(sectionName ?? '').trim();
  if (name && value.trim().toLowerCase() === name.toLowerCase()) problems.push('Do not use the section name as the password.');
  return problems;
}

export const SECTION_PASSWORD_MIN = 6;
export const SECTION_PASSWORD_MAX = 64;
export const SECTION_PASSWORD_HINT = 'Students will type this to join your section. Share it only with your class.';

function checkSectionPassword(password, confirm, sectionName) {
  const problems = sectionPasswordProblems(password, sectionName);
  if (problems.length) throw new ServiceError(`Section password: ${problems.join(' ')}`);
  if (password !== confirm) throw new ServiceError('The two section passwords do not match.');
}

/** The text an instructor sends to the class. */
export function joinInstructions(sectionName, registerUrl) {
  return `Join ${sectionName} on AgriCore: go to ${registerUrl}, choose ${sectionName}, then type the section password I gave you.`;
}

export async function updateSection(sectionId, { sectionName }) {
  if (isBlank(sectionName)) throw new ServiceError('Section name is required.');
  await requireSection(sectionId);
  await assertUniqueName(sectionName, sectionId);
  return api.patch(`/sections/${sectionId}`, { sectionName: sectionName.trim() });
}

/** Assign an instructor to a section, or pass null to unassign. */
export async function assignInstructor(sectionId, instructorId) {
  const section = await requireSection(sectionId);
  return setSectionInstructor(section, instructorId);
}

export async function deleteSection(sectionId) {
  const section = await requireSection(sectionId);
  // Unlink the instructor first; the server refuses to delete a section that
  // still has students enrolled.
  await setSectionInstructor(section, null);
  return api.del(`/sections/${sectionId}`);
}
