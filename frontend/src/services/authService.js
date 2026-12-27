/**
 * Authentication against the real API.
 *
 * Same exported functions and return shapes as the mock version, so pages and
 * components are untouched: login resolves with the user record,
 * register resolves with { user, requiresApproval }, getCurrentUser resolves
 * with the user or null.
 *
 * The session is now a JWT held by apiClient rather than a user id in
 * localStorage; the old `agricore.session` key is cleared on sign-out so a
 * stale prototype session cannot linger.
 */
import { ROLES, USER_STATUS } from '../constants/roles.js';
import { isBlank, isValidEmail, isValidStudentId, normalizeEmail, SCHOOL_ID_FORMAT } from '../utils/validation.js';
import { passwordMessage, validatePassword } from '../utils/passwordPolicy.js';

/** The same password rules as the server (utils/passwordPolicy.js): every problem at once, as the server sends them. */
function checkNewPassword(password, context) {
  const result = validatePassword(typeof password === 'string' ? password : '', context);
  if (!result.ok) throw new ServiceError(passwordMessage(result), 400, 'weak_password', result.problems.map((p) => p.message));
}
import { api, setToken, getToken } from './apiClient.js';
import { ServiceError } from './serviceError.js';

const LEGACY_SESSION_KEY = 'agricore.session';

function clearLegacySession() {
  try {
    window.localStorage.removeItem(LEGACY_SESSION_KEY);
  } catch {
    // Storage unavailable — nothing to clear.
  }
}

/** Keeps the prototype's per-status messages, which are friendlier than the API's. */
function assertCanSignIn(user) {
  if (user.status === USER_STATUS.PENDING) {
    throw new ServiceError('Your account is waiting for approval by your instructor.', 403);
  }
  if (user.status === USER_STATUS.INACTIVE) {
    throw new ServiceError('This account has been deactivated. Please contact your instructor.', 403);
  }
}

async function signIn(identifier, password, role, { admin = false } = {}) {
  let result;
  try {
    // The server decides whether this is an email or a school ID.
    // The chosen role is checked on the server; a mismatch looks like a wrong password.
    result = await api.post(admin ? '/auth/admin-login' : '/auth/login', { identifier: String(identifier).trim(), password, ...(role ? { role } : {}) });
  } catch (error) {
    // The API answers 401 the same way for an unknown email, a wrong password
    // and a role that does not match.
    if (error.status === 401) throw new ServiceError('Invalid email or password.', 401);
    throw error;
  }

  assertCanSignIn(result.user);
  setToken(result.token);
  clearLegacySession();
  return result.user;
}

/**
 * Sign in with either an email address or a school ID number.
 *
 * `identifier` is the field name; `email` is still accepted so any older caller
 * keeps working. Anything containing "@" is validated as an email, everything
 * else is passed through as an ID for the server to look up.
 *
 * @param {{ identifier?: string, email?: string, password: string, role?: 'student' | 'instructor' }} credentials
 */
export async function login({ identifier, email, password, role }, { admin = false } = {}) {
  const signInAs = String(identifier ?? email ?? '').trim();
  if (isBlank(signInAs)) throw new ServiceError('Enter your email address or school ID number.');
  if (signInAs.includes('@') && !isValidEmail(signInAs)) {
    throw new ServiceError('Enter a valid email address.');
  }
  if (isBlank(password)) throw new ServiceError('Enter your password.');
  return signIn(signInAs, password, role, { admin });
}

/**
 * Register a student or an instructor. A student waits for the instructor of
 * the section they join (with its section password). An instructor gets a
 * 6-digit code by email (`verificationRequired`); typing it (verifyEmail)
 * turns the account on and opens their first section.
 */
export async function register({ role, firstName, lastName, email, password, confirmPassword, sectionId, sectionPassword, schoolId, sectionName, newSectionPassword, confirmSectionPassword, acceptedTerms, termsVersion }) {
  if (acceptedTerms !== true) {
    throw new ServiceError('Please agree to the Terms and Conditions and the Privacy Notice to create an account.');
  }
  if (![ROLES.STUDENT, ROLES.INSTRUCTOR].includes(role)) throw new ServiceError('Choose an account type.');
  if (isBlank(firstName) || isBlank(lastName)) throw new ServiceError('Enter your first and last name.');
  if (!isValidEmail(email)) throw new ServiceError('Enter a valid email address.');
  const isStudent = role === ROLES.STUDENT;
  checkNewPassword(password, { firstName, lastName, email, schoolId: isStudent ? schoolId : '' });
  if (password !== confirmPassword) throw new ServiceError('Passwords do not match.');
  if (isStudent && isBlank(sectionId)) throw new ServiceError('Select your section.');
  if (!isStudent && isBlank(sectionName)) throw new ServiceError('Type a section name.');
  if (isStudent) {
    if (isBlank(schoolId)) throw new ServiceError('Enter your school ID number.');
    if (!isValidStudentId(schoolId)) {
      throw new ServiceError(`School ID number must be in the format ${SCHOOL_ID_FORMAT}.`);
    }
  }

  const result = await api.post('/auth/register', {
    role,
    firstName: String(firstName).trim(),
    lastName: String(lastName).trim(),
    email: normalizeEmail(email),
    password,
    schoolId: isStudent && !isBlank(schoolId) ? String(schoolId).trim() : null,
    sectionId: isStudent ? sectionId : null,
    // Checked on the server only; never stored or kept in the browser.
    // A student types the password of the section they join; an instructor
    // chooses the password of their first section (twice).
    sectionPassword: isStudent ? sectionPassword ?? '' : newSectionPassword ?? '',
    ...(isStudent ? {} : { sectionName: String(sectionName).trim(), confirmSectionPassword: confirmSectionPassword ?? '' }),
    acceptedTerms: true,
    termsVersion,
  });

  if (result.token) {
    setToken(result.token);
    clearLegacySession();
  }
  return {
    user: result.user ?? null,
    requiresApproval: Boolean(result.requiresApproval),
    // The section approves students automatically: the account can log in now (no token yet).
    accountReady: Boolean(result.accountReady),
    verificationRequired: Boolean(result.verificationRequired),
    // The full address stays in the browser (the code screen sends it back); the screen shows the masked one.
    email: normalizeEmail(email),
    maskedEmail: result.email ?? '',
    cooldownSeconds: result.cooldownSeconds ?? 60,
  };
}

/** Length of the instructor email code. */
export const EMAIL_CODE_LENGTH = 6;

/** Types the email code. On success the teacher is signed in. */
export async function verifyEmail({ email, code }) {
  const clean = String(code ?? '').replace(/\D/g, '');
  if (clean.length !== EMAIL_CODE_LENGTH) throw new ServiceError('Type all 6 digits of the code.');
  const result = await api.post('/auth/verify-email', { email: normalizeEmail(email), code: clean });
  // The program head still has to approve the account: no sign in yet.
  if (result.awaitingApproval) return { awaitingApproval: true, message: result.message };
  setToken(result.token);
  clearLegacySession();
  return { user: result.user, welcome: result.welcome ?? null };
}

/** Asks for a new email code. Resolves with the seconds to wait before the next one. */
export async function resendVerification(email) {
  const result = await api.post('/auth/resend-verification', { email: normalizeEmail(email) });
  return { cooldownSeconds: result.cooldownSeconds ?? 60 };
}

/** Resolves with the signed-in user, or null when there is no valid session. */
export async function getCurrentUser() {
  if (!getToken()) return null;
  try {
    const { user } = await api.get('/auth/me');
    return user;
  } catch (error) {
    // apiClient already discards the token on 401.
    if (error.status === 401 || error.status === 403) return null;
    throw error;
  }
}

/**
 * Forget the session on this device. Synchronous on purpose: the token is gone
 * before the caller's next line runs, so a sign-out can clear state and
 * navigate away in one step.
 */
export function logout() {
  setToken(null);
  clearLegacySession();
  return true;
}

/**
 * Change the signed-in user's password.
 *
 * The server always verifies `currentPassword` against the stored bcrypt hash,
 * so a wrong current password is rejected there, not merely here.
 */
export async function changePassword({ currentPassword, newPassword, confirmPassword, context = {} }) {
  if (isBlank(currentPassword)) throw new ServiceError('Enter your current password.');
  checkNewPassword(newPassword, context);
  if (newPassword !== confirmPassword) throw new ServiceError('New passwords do not match.');
  if (newPassword === currentPassword) throw new ServiceError('Choose a password different from your current one.');

  await api.patch('/auth/change-password', { currentPassword, newPassword });
  return { updated: true };
}

/**
 * Forgotten-password flow, in three steps.
 *
 * Step one deliberately resolves the same way for a registered account and an
 * unregistered one — the server will not say which exist, so neither will
 * this. Anything that looks like "no such account" here would only be this
 * client guessing.
 */

/** Number of digits in the emailed code; the server generates the same length. */
export const RESET_CODE_LENGTH = 6;

/** Step 1: ask for a code. `identifier` is an email address or a school ID. */
export async function requestPasswordReset(identifier, portal) {
  const value = String(identifier ?? '').trim();
  if (isBlank(value)) throw new ServiceError('Enter your email address or school ID.');
  // An identifier with no "@" is treated as a school ID by the server, so the
  // only thing worth checking here is that an email-shaped one is well formed.
  if (value.includes('@') && !isValidEmail(value)) throw new ServiceError('Enter a valid email address.');

  return api.post('/auth/forgot-password', { identifier: value, ...(portal ? { portal } : {}) });
}

/** Step 2: exchange the emailed code for a short-lived reset token. */
export async function verifyResetCode({ identifier, code, portal }) {
  const digits = String(code ?? '').trim();
  if (digits.length !== RESET_CODE_LENGTH || !/^\d+$/.test(digits)) {
    throw new ServiceError(`Enter the ${RESET_CODE_LENGTH}-digit code from your email.`);
  }

  return api.post('/auth/verify-reset-code', { identifier: String(identifier ?? '').trim(), code: digits, ...(portal ? { portal } : {}) });
}

/** Step 3: set the new password using the token from step 2. */
export async function resetPassword({ resetToken, newPassword, confirmPassword, context = {}, portal }) {
  // The server also checks the account's name and school ID, which this page does not know.
  checkNewPassword(newPassword, context);
  if (newPassword !== confirmPassword) throw new ServiceError('New passwords do not match.');

  await api.post('/auth/reset-password', { resetToken, newPassword, ...(portal ? { portal } : {}) });
  return { updated: true };
}

/** The page behind the invite email: the link's token and the password the instructor chose. */
export const acceptInvite = (token, newPassword) => api.post('/auth/invite/accept', { token, newPassword });
