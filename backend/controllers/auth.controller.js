import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { sectionLabelById } from '../utils/sectionLabel.js';
import { Section, User } from '../models/index.js';
import { issueToken } from '../middleware/auth.js';
import { httpError, toObjectId } from '../utils/http.js';
import { SCHOOL_ID_FORMAT, buildIdentifierQuery, isValidStudentId, normalizeSchoolId } from '../utils/identifiers.js';
import { PLACEHOLDER_HASH, SALT_ROUNDS } from '../constants/auth.js';
import { assertGoodPassword, passwordContext } from '../utils/passwordCheck.js';
import { validatePassword } from '../utils/passwordPolicy.js';
import { accountKeyOf, demoSkipEnabled, loginGuard, tooManyAttemptsMessage } from '../utils/loginGuard.js';
import { notifyAccountReady, notifyAccountRequest } from '../utils/notify.js';
import { actorOf, logActivity } from '../utils/contentHistory.js';
import { queueApprovalEmail } from '../utils/approvalEmail.js';
import { sectionYearFilter } from '../utils/terms.js';
import { resolveSectionJoin } from '../utils/sectionPassword.js';
import { TOO_MANY_TEACHER_REQUESTS, teacherRequestGuard } from '../utils/teacherRequest.js';
import { awaitingEmailCode, canDeliverCodes, codeSendLimitReached, defaultContentEdit, maskEmail, sendVerificationCode } from '../utils/instructorVerification.js';
import { unverifiedLoginError } from './emailVerification.controller.js';
import { RESEND_COOLDOWN_SECONDS } from '../utils/emailCode.js';
import { isDisposableEmail, isEmailAddress, normaliseEmail } from '../utils/emailRules.js';

import { registrationOpen } from '../utils/systemSettings.js';

const INSTRUCTOR_WAITING = 'Your email is verified. Your account is waiting for approval.';

const isBlankValue = (value) => value === undefined || value === null || String(value).trim() === '';

/** The account types the register form offers. Stored as the role, unchanged. */
const ACCOUNT_TYPES = ['student', 'instructor'];

const codedError = (status, message, code) => {
  const error = httpError(status, message);
  error.code = code;
  return error;
};

const publicUser = (user) => {
  const { passwordHash, emailVerification, ...rest } = user.toObject ? user.toObject() : user;
  return rest;
};

/**
 * POST /api/auth/login  { email, password }
 *
 * The same message is returned whether the email is unknown or the password is
 * wrong, so the endpoint cannot be used to enumerate which accounts exist.
 */
/** The roles on the login screen. A request without one (older callers) is not checked. */
const LOGIN_ROLES = ['student', 'instructor'];

/** POST /api/auth/login: students and instructors. An admin account is refused here, like a wrong password. */
export const login = (req, res) => signIn(req, res, { admin: false });

/**
 * POST /api/auth/admin-login  { email, password }
 * The hidden administrator page. It accepts admin accounts only; any other
 * account gets the same 401 as a wrong password.
 */
export const adminLogin = (req, res) => signIn(req, res, { admin: true });

async function signIn(req, res, { admin }) {
  const { identifier, email, password, role } = req.body ?? {};
  // `email` is still accepted so older callers keep working.
  const signIn = identifier ?? email;
  if (!String(signIn ?? '').trim() || !password) {
    throw httpError(400, 'Email or school ID and password are required.');
  }

  /*
   * Failed sign-ins are counted per account and address, with a higher
   * ceiling per address (utils/loginGuard.js); while paused, nothing is
   * checked. With DEMO_SKIP_LOGIN_LIMIT=true, seed/demo accounts (isSeedData)
   * skip the guard for user testing; every other account, and every unknown
   * email, is treated exactly the same as without the flag.
   */
  const accountKey = accountKeyOf(signIn);
  const query = buildIdentifierQuery(signIn);
  const skipGuard = demoSkipEnabled() && query ? Boolean((await User.findOne(query).select('isSeedData').lean())?.isSeedData) : false;
  const wait = skipGuard ? 0 : loginGuard.blockedFor(accountKey, req.ip);
  if (wait > 0) {
    res.set('Retry-After', String(wait));
    const error = httpError(429, tooManyAttemptsMessage(wait));
    error.code = 'too_many_attempts';
    throw error;
  }

  const user = query ? await User.findOne(query) : null;
  // One message for an unknown identifier and a wrong password alike, so this
  // cannot be used to discover which emails or IDs exist.
  const invalid = httpError(401, 'Invalid email or password.');
  if (!user) {
    if (!skipGuard) loginGuard.failed(accountKey, req.ip);
    throw invalid;
  }

  if (user.passwordHash === PLACEHOLDER_HASH) {
    throw httpError(403, 'This account has no password yet. Run scripts/set-passwords.js to set one.');
  }
  /*
   * The role chosen on the login screen must match the account. A mismatch is
   * handled exactly like a wrong password: the hash is still compared (same
   * timing), it counts as a failed attempt, and the answer is the same 401.
   * So the login cannot be used to find out which role an account has.
   * Accounts with another role (admin) are not limited by the choice.
   */
  const passwordOk = await bcrypt.compare(String(password), user.passwordHash);
  // The admin page takes admins only; the main page never takes an admin.
  const roleOk = admin
    ? user.role === 'admin'
    : user.role !== 'admin' && (!LOGIN_ROLES.includes(role) || !LOGIN_ROLES.includes(user.role) || user.role === role);
  if (!passwordOk || !roleOk) {
    if (!skipGuard) loginGuard.failed(accountKey, req.ip);
    throw invalid;
  }
  loginGuard.succeeded(accountKey, req.ip);
  /*
   * The password is known to be right here, the only moment it is in memory:
   * remember whether it would fail today's rules, only to show a friendly
   * "make your password stronger" tip in the settings. Nobody is forced to
   * change it.
   */
  const weak = !validatePassword(String(password), passwordContext(user)).ok;
  if (Boolean(user.passwordIsWeak) !== weak) {
    user.passwordIsWeak = weak;
    await User.updateOne({ _id: user._id }, { $set: { passwordIsWeak: weak } });
  }
  /*
   * Correct credentials but not usable yet. A teacher who has not typed their
   * email code is sent to the code screen (only now, after the right
   * password, so a wrong password reveals nothing). Pending students and
   * deactivated accounts get their own wording.
   */
  if (awaitingEmailCode(user)) throw unverifiedLoginError(user);
  if (user.role === 'instructor' && user.status === 'pending') {
    const waiting = httpError(403, INSTRUCTOR_WAITING);
    waiting.code = 'pending_approval';
    throw waiting;
  }
  if (user.status === 'pending') {
    const section = user.sectionId ? await sectionLabelById(user.sectionId, { inline: true, fallback: '' }) : '';
    const error = httpError(403, section
      ? `Waiting for approval from your instructor in ${section}.`
      : 'Your account is waiting for approval by your instructor.');
    error.code = 'pending_approval';
    throw error;
  }
  if (user.status !== 'active') {
    throw httpError(403, 'This account has been deactivated. Please contact your instructor.');
  }

  res.json({ token: issueToken(user), user: publicUser(user) });
}

/**
 * POST /api/auth/register  { firstName, lastName, email, password, schoolId, sectionId }
 *
 * `role` (the account type) is required: "student" or "instructor".
 * An instructor sign-up waits for the 6-digit code sent to their email (see
 * registerTeacher below).
 *
 * The student must also send `sectionPassword`, the section's join password
 * from their instructor. A wrong or missing one creates nothing.
 *
 * A new student lands as `pending` and cannot sign in until an instructor
 * approves them, so no token is issued here.
 */
export async function register(req, res) {
  const { firstName, lastName, email, password, role, schoolId = null, sectionId = null, sectionPassword, acceptedTerms, termsVersion } = req.body ?? {};

  /*
   * The register form now requires agreeing to the Terms of Use and Privacy
   * Notice. A request that says it did not agree is refused; one that does
   * not mention it at all comes from the form as it was before the notice
   * existed and is accepted as before, with nothing recorded.
   */
  if (!(await registrationOpen())) {
    throw codedError(403, 'New accounts are closed for now. Please ask your program head.', 'registration_closed');
  }

  if (acceptedTerms === false) {
    throw httpError(400, 'Please agree to the Terms and Conditions and the Privacy Notice to create an account.');
  }

  const teacherSignUp = role === 'instructor';
  if (!String(firstName ?? '').trim() || !String(lastName ?? '').trim()) {
    throw httpError(400, teacherSignUp ? 'Please enter your full name.' : 'First and last name are required.');
  }
  if (!String(email ?? '').trim()) {
    throw teacherSignUp
      ? codedError(400, 'Please enter a valid email, for example name@gmail.com.', 'bad_email')
      : httpError(400, 'Email is required.');
  }
  /*
   * The account type is required: the form asks for it first. A missing or
   * unknown one gets a clear 400, never a default.
   */
  if (isBlankValue(role)) throw codedError(400, 'Choose an account type.', 'account_type_required');
  if (!ACCOUNT_TYPES.includes(role)) throw codedError(400, 'Choose Student or Instructor as the account type.', 'bad_account_type');
  assertGoodPassword(password, { firstName, lastName, email, schoolId: role === 'student' ? schoolId : null });

  if (role === 'instructor') return registerTeacher(req, res);

  // Students are identified by a school ID in the YYYY-NNNN format.
  const normalisedSchoolId = normalizeSchoolId(schoolId);
  if (!normalisedSchoolId) throw httpError(400, 'School ID number is required.');
  if (!isValidStudentId(normalisedSchoolId)) {
    throw httpError(400, `School ID number must be in the format ${SCHOOL_ID_FORMAT}.`);
  }

  /*
   * The section and its password, checked before anything is looked up or
   * written. toObjectId turns a junk id into a 400. verifySectionJoin gives
   * one answer for a wrong password, a closed section and a section that does
   * not exist, and counts wrong tries (429 after too many).
   */
  if (isBlankValue(sectionId)) throw httpError(400, 'Select your section.');
  let section;
  try {
    section = await resolveSectionJoin({ sectionId: toObjectId(sectionId, 'section id'), password: sectionPassword, address: req.ip });
  } catch (error) {
    if (error.retryAfter) res.set('Retry-After', String(error.retryAfter));
    throw error;
  }

  const normalisedEmail = String(email).trim().toLowerCase();
  if (await User.findOne({ email: normalisedEmail })) throw httpError(409, 'That email address is already registered.');
  if (await User.findOne({ schoolId: normalisedSchoolId })) {
    throw httpError(409, 'That school ID number is already registered.');
  }

  // Auto approval only for a section of the current batch; any other section waits as before.
  const autoApprove = section.autoApproveStudents === true
    && Boolean(await Section.exists({ _id: section._id, ...(await sectionYearFilter()) }));

  const user = await User.create({
    role: 'student',
    firstName: firstName.trim(),
    lastName: lastName.trim(),
    email: normalisedEmail,
    passwordHash: await bcrypt.hash(String(password), SALT_ROUNDS),
    schoolId: normalisedSchoolId,
    sectionId: section._id,
    assignedSectionIds: [],
    // Waits for an instructor, unless the section approves students automatically.
    ...(autoApprove
      ? { status: 'active', enrolledAt: new Date(), autoApprovedAt: new Date() }
      : { status: 'pending' }),
    earnedBadges: [],
    ...(acceptedTerms === true
      ? {
          termsAcceptance: {
            accepted: true,
            acceptedAt: new Date(),
            version: String(termsVersion ?? '').trim().slice(0, 40) || null,
          },
        }
      : {}),
  });

  if (user.status === 'active') {
    /*
     * Auto approved: the welcome notice and email instead of a request. Both
     * are best effort (notify.js catches; the email runs in the background
     * and only logs a failure), so they never fail the registration.
     */
    await notifyAccountReady(user);
    queueApprovalEmail(user._id, { auto: true });
    // No token: logging in stays a separate step.
    return res.status(201).json({ requiresApproval: false, accountReady: true, token: null, user: publicUser(user) });
  }

  // Best-effort inside notify.js, so a notification failure cannot fail the
  // registration itself.
  await notifyAccountRequest(user, section);

  // No token: the account cannot be used until an instructor approves it.
  res.status(201).json({
    requiresApproval: true,
    token: null,
    user: publicUser(user),
  });
}

/** One answer for every taken address, so it never shows the role or status of the account. */
export const EMAIL_TAKEN = 'An account with this email already exists. Try logging in or use Forgot password.';

const emailTaken = () => codedError(409, EMAIL_TAKEN, 'email_taken');

/** Only an instructor who never typed the code may be replaced by a new sign up. */
const isUnverifiedTeacher = (user) => Boolean(user) && user.role === 'instructor' && user.status === 'pending' && user.emailVerified === false;

const signUps = new Map();
/** Sign ups for one email run one after the other, so two at once cannot make two accounts. */
async function oneAtATime(key, work) {
  const run = (signUps.get(key) ?? Promise.resolve()).catch(() => {}).then(work);
  signUps.set(key, run);
  try {
    return await run;
  } finally {
    if (signUps.get(key) === run) signUps.delete(key);
  }
}

/**
 * The instructor part of POST /api/auth/register.
 *
 * Makes an instructor account that waits for its email check ("pending",
 * emailVerified false), then sends a 6-digit code to the email. No section is
 * asked for, and any section field sent by an old page is ignored. No token is
 * issued: the account cannot use any protected route until the code is typed
 * (POST /api/auth/verify-email). Any email domain is allowed, except well
 * known throwaway services. An email that belongs to an account still waiting
 * for its code is replaced; any other account with that email (any role) gets
 * the same "already exists" answer. At most 3 sign ups an hour per address.
 */
async function registerTeacher(req, res) {
  const email = normaliseEmail(req.body?.email);
  if (!isEmailAddress(email)) throw codedError(400, 'Please enter a valid email, for example name@gmail.com.', 'bad_email');
  if (isDisposableEmail(email)) throw codedError(400, 'Please use a different email address.', 'disposable_email');

  const wait = teacherRequestGuard.blockedFor(req.ip);
  if (wait > 0) {
    res.set('Retry-After', String(wait));
    throw codedError(429, TOO_MANY_TEACHER_REQUESTS, 'too_many_teacher_requests');
  }
  return oneAtATime(email, () => createTeacher(req, res, email));
}

async function createTeacher(req, res, email) {
  const { firstName, lastName, password, acceptedTerms, termsVersion } = req.body;
  const existing = await User.findOne({ email }).select('role status emailVerified');
  if (existing && !isUnverifiedTeacher(existing)) throw emailTaken();
  if (!canDeliverCodes()) {
    throw codedError(503, 'Instructor sign up is not available right now because email is not set up. Please try again later.', 'email_not_configured');
  }
  const passwordHash = await bcrypt.hash(String(password), SALT_ROUNDS);
  let user;
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const current = await User.findOne({ email }).select('role status emailVerified +emailVerification').session(session);
      if (current && !isUnverifiedTeacher(current)) throw emailTaken();
      // The limit on codes stays with the email, so signing up again cannot be used to flood an inbox.
      const sent = current?.emailVerification;
      if (codeSendLimitReached(sent)) throw codedError(429, TOO_MANY_TEACHER_REQUESTS, 'too_many_teacher_requests');
      if (current) await User.deleteOne({ _id: current._id, emailVerified: false, status: 'pending' }, { session });

      const [created] = await User.create([{
        role: 'instructor',
        firstName: String(firstName).trim(),
        lastName: String(lastName).trim(),
        email,
        passwordHash,
        schoolId: null,
        sectionId: null,
        assignedSectionIds: [],
        status: 'pending',
        emailVerified: false,
        canEditCourseContent: defaultContentEdit(),
        emailVerification: { registeredAt: new Date(), sendCount: sent?.sendCount ?? 0, windowStartedAt: sent?.windowStartedAt ?? null },
        earnedBadges: [],
        ...(acceptedTerms === true
          ? { termsAcceptance: { accepted: true, acceptedAt: new Date(), version: String(termsVersion ?? '').trim().slice(0, 40) || null } }
          : {}),
      }], { session });
      user = created;
    });
  } catch (error) {
    // The unique email index is the second guard.
    if (error?.code === 11000) throw emailTaken();
    throw error;
  } finally {
    await session.endSession();
  }
  teacherRequestGuard.made(req.ip);

  try {
    await sendVerificationCode(user);
  } catch (error) {
    // No code went out: remove the account so the teacher can simply try again.
    await User.deleteOne({ _id: user._id, emailVerified: false });
    throw error;
  }

  await logActivity({ entityType: 'user', entityId: user._id, entityTitle: `${user.firstName} ${user.lastName}`, action: 'register-instructor', actor: actorOf(user), summary: `Instructor sign up: ${user.firstName} ${user.lastName}.` });

  res.status(201).json({
    verificationRequired: true,
    email: maskEmail(email),
    cooldownSeconds: RESEND_COOLDOWN_SECONDS,
    token: null,
  });
}

/** GET /api/auth/me — the signed-in user, refreshed from the database. */
export async function me(req, res) {
  res.json({ user: req.user });
}

/**
 * PATCH /api/auth/change-password  { currentPassword, newPassword }
 *
 * The current password is always verified against the stored hash. An earlier
 * version skipped that check for accounts still carrying the seed placeholder
 * hash, which meant anyone holding such an account's token could set a new
 * password without knowing the old one. There is no bypass now: an account
 * whose hash cannot be matched simply cannot change its password here, and is
 * repaired with scripts/set-passwords.js instead.
 */
export async function changePassword(req, res) {
  const { currentPassword, newPassword } = req.body ?? {};
  if (!currentPassword) throw httpError(400, 'Enter your current password.');
  const user = await User.findById(req.user._id);
  if (!user) throw httpError(404, 'Account not found.');
  assertGoodPassword(newPassword, passwordContext(user));
  if (String(newPassword) === String(currentPassword)) {
    throw httpError(400, 'Choose a password different from your current one.');
  }
  if (!(await bcrypt.compare(String(currentPassword), user.passwordHash))) {
    throw httpError(401, 'Current password is incorrect.');
  }

  user.passwordHash = await bcrypt.hash(String(newPassword), SALT_ROUNDS);
  user.passwordIsWeak = false;
  // A temporary password has now been replaced.
  user.mustChangePassword = undefined;
  await user.save();
  res.json({ updated: true });
}
