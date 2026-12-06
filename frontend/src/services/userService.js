/**
 * User accounts, roles and enrollment.
 * Used by instructors: the full account list, and their own section rosters.
 *
 * GET /users is open to instructors only, which is exactly who uses
 * these screens. Avatar upload is the one function a student calls, and it
 * touches only their own record through PATCH /users/:id.
 */
import { ROLES, USER_STATUS } from '../constants/roles.js';
import { MAX_MOCK_UPLOAD_BYTES } from '../constants/rules.js';
import { isBlank, isValidEmail, normalizeEmail } from '../utils/validation.js';
import { api } from './apiClient.js';
import { ServiceError } from './serviceError.js';
import { requireInstructorSection, requireUser, invalidateUser } from './serviceContext.js';

/** schoolId is not here: it is set when the account is created, and the server refuses any change. */
const EDITABLE_FIELDS = ['firstName', 'lastName', 'email'];

const byName = (a, b) => a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName);

function matchesSearch(user, search) {
  if (isBlank(search)) return true;
  const term = search.trim().toLowerCase();
  return [user.firstName, user.lastName, `${user.firstName} ${user.lastName}`, user.email, user.schoolId]
    .filter(Boolean)
    .some((value) => String(value).toLowerCase().includes(term));
}

function validateEmail(email) {
  if (!isValidEmail(email)) throw new ServiceError('Enter a valid email address.');
  return normalizeEmail(email);
}

export async function listUsers(filters = {}) {
  const users = await api.get('/users', {
    role: filters.role,
    status: filters.status,
    sectionId: filters.sectionId,
    search: filters.search,
  });
  return [...users].sort(byName);
}

export function getUser(userId) {
  return requireUser(userId);
}

export async function updateUser(userId, changes) {
  const updates = Object.fromEntries(Object.entries(changes).filter(([key]) => EDITABLE_FIELDS.includes(key)));
  if ('firstName' in updates && isBlank(updates.firstName)) throw new ServiceError('First name is required.');
  if ('lastName' in updates && isBlank(updates.lastName)) throw new ServiceError('Last name is required.');
  if ('email' in updates) updates.email = validateEmail(updates.email);
  return api.patch(`/users/${userId}`, updates).finally(() => invalidateUser(userId));
}

/**
 * Mock profile picture upload: the image is stored on the user as a data URL.
 * A real backend would store the file and persist its URL instead.
 */
export async function uploadAvatar(userId, file) {
  if (!file) throw new ServiceError('Choose an image to upload.');
  if (!file.type.startsWith('image/')) throw new ServiceError('Choose an image file (PNG, JPG or WebP).');
  if (file.size > MAX_MOCK_UPLOAD_BYTES) {
    const limitMb = (MAX_MOCK_UPLOAD_BYTES / 1024 / 1024).toFixed(1);
    throw new ServiceError(`Images must be ${limitMb} MB or smaller.`, 413);
  }
  const avatarUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new ServiceError('The file could not be read.'));
    reader.readAsDataURL(file);
  });
  return api.patch(`/users/${userId}`, { avatarUrl }).finally(() => invalidateUser(userId));
}

export function removeAvatar(userId) {
  return api.patch(`/users/${userId}`, { avatarUrl: null }).finally(() => invalidateUser(userId));
}

export async function setUserStatus(userId, status) {
  if (!Object.values(USER_STATUS).includes(status)) throw new ServiceError('Choose a valid status.');
  return api.patch(`/users/${userId}`, { status }).finally(() => invalidateUser(userId));
}

export async function enrollStudent(studentId, sectionId) {
  await requireUser(studentId, ROLES.STUDENT);
  return api.patch(`/users/${studentId}`, { sectionId }).finally(() => invalidateUser(studentId));
}

/**
 * Permanently removes an account.
 *
 * The server enforces who may do this: instructors only, students only, and
 * never their own account.
 */
export async function deleteUser(userId) {
  // The server removes the account; its attempts and progress go with it.
  return api.del(`/users/${userId}`).finally(() => invalidateUser(userId));
}

// ───────── Account requests ─────────

/**
 * Account requests, per section: students who typed their section's password
 * and wait for an instructor of that section. The server returns only this
 * instructor's sections (and unassigned requests, which every instructor sees).
 *
 * @returns {Promise<{ sections: { _id: string, sectionName: string, pendingCount: number }[],
 *   unassigned: { pendingCount: number }, requests: object[] }>}
 */
export function listAccountRequests() {
  return api.get('/account-requests');
}

/** The pending requests as a flat list (dashboard and the nav badge). */
export async function listPendingStudents() {
  return (await listAccountRequests()).requests;
}

/** Approve one request. The section stays the one the student chose; the server notifies them. */
export function approveStudent(studentId) {
  return api.post(`/account-requests/${studentId}/approve`).finally(() => invalidateUser(studentId));
}

/** Approve every request for one of this instructor's own sections. */
export function approveAllInSection(sectionId) {
  return api.post('/account-requests/approve-all', { sectionId });
}

/**
 * Reject a request: the pending record is removed, so the person can sign up
 * again (with the right section) after fixing whatever was wrong.
 */
export function rejectStudent(studentId) {
  return api.del(`/account-requests/${studentId}`).finally(() => invalidateUser(studentId));
}

// ───────── Instructor roster (Proposal Fig 26) ─────────

/**
 * Students in the instructor's sections.
 * @param {string} instructorId
 * @param {{ sectionId?: string, search?: string, status?: string }} filters
 */
export async function listRoster(instructorId, filters = {}) {
  const instructor = await requireUser(instructorId, ROLES.INSTRUCTOR);
  if (filters.sectionId) await requireInstructorSection(instructorId, filters.sectionId);
  const sectionIds = (filters.sectionId ? [filters.sectionId] : instructor.assignedSectionIds ?? []).map(String);
  if (sectionIds.length === 0) return [];

  // One request per section keeps the filtering server-side.
  const perSection = await Promise.all(
    sectionIds.map((sectionId) => api.get('/users', { role: ROLES.STUDENT, sectionId, status: filters.status })),
  );
  return perSection
    .flat()
    .filter((student) => matchesSearch(student, filters.search))
    .sort(byName);
}

/** Instructor edits a student in one of their sections. */
export async function updateRosterStudent(instructorId, studentId, changes) {
  const student = await requireUser(studentId, ROLES.STUDENT);
  await requireInstructorSection(instructorId, student.sectionId);

  const updates = {};
  for (const field of EDITABLE_FIELDS) {
    if (field in changes) updates[field] = changes[field];
  }
  if ('firstName' in updates && isBlank(updates.firstName)) throw new ServiceError('First name is required.');
  if ('lastName' in updates && isBlank(updates.lastName)) throw new ServiceError('Last name is required.');
  if ('email' in updates) updates.email = validateEmail(updates.email);
  if (changes.sectionId && String(changes.sectionId) !== String(student.sectionId)) {
    await requireInstructorSection(instructorId, changes.sectionId);
    updates.sectionId = changes.sectionId;
  }
  if (changes.status) {
    if (!Object.values(USER_STATUS).includes(changes.status)) throw new ServiceError('Choose a valid status.');
    updates.status = changes.status;
  }
  return api.patch(`/users/${studentId}`, updates).finally(() => invalidateUser(studentId));
}

/** Instructor removes a student from the course (the account is deactivated, not deleted). */
export async function removeRosterStudent(instructorId, studentId) {
  const student = await requireUser(studentId, ROLES.STUDENT);
  await requireInstructorSection(instructorId, student.sectionId);
  return api.patch(`/users/${studentId}`, { status: USER_STATUS.INACTIVE }).finally(() => invalidateUser(studentId));
}
