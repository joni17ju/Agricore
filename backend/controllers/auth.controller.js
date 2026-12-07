import bcrypt from 'bcryptjs';
import { Section, User } from '../models/index.js';
import { issueToken } from '../middleware/auth.js';
import { httpError, toObjectId } from '../utils/http.js';
import { SCHOOL_ID_FORMAT, buildIdentifierQuery, isValidStudentId, normalizeSchoolId } from '../utils/identifiers.js';
import { PLACEHOLDER_HASH, SALT_ROUNDS } from '../constants/auth.js';
import { assertGoodPassword, passwordContext } from '../utils/passwordCheck.js';
import { validatePassword } from '../utils/passwordPolicy.js';
import { accountKeyOf, demoSkipEnabled, loginGuard, tooManyAttemptsMessage } from '../utils/loginGuard.js';
import { notifyAccountRequest } from '../utils/notify.js';
import { verifySectionJoin } from '../utils/sectionPassword.js';
import { TEACHER_PENDING_MESSAGE, TOO_MANY_TEACHER_REQUESTS, teacherRequestFields, teacherRequestGuard } from '../utils/teacherRequest.js';

const isBlankValue = (value) => value === undefined || value === null || String(value).trim() === '';

/** The account types the register form offers. Stored as the role, unchanged. */
const ACCOUNT_TYPES = ['student', 'instructor'];

const codedError = (status, message, code) => {
  const error = httpError(status, message);
  error.code = code;
  return error;
};

const publicUser = (user) => {
  const { passwordHash, ...rest } = user.toObject ? user.toObject() : user;
  return rest;
};

/**
 * POST /api/auth/login  { email, password }
 *
 * The same message is returned whether the email is unknown or the password is
 * wrong, so the endpoint cannot be used to enumerate which accounts exist.
 */
export async function login(req, res) {
  const { identifier, email, password } = req.body ?? {};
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
  const invalid = httpError(401, 'Incorrect email/school ID or password.');
  if (!user) {
    if (!skipGuard) loginGuard.failed(accountKey, req.ip);
    throw invalid;
  }

  if (user.passwordHash === PLACEHOLDER_HASH) {
    throw httpError(403, 'This account has no password yet. Run scripts/set-passwords.js to set one.');
  }
  if (!(await bcrypt.compare(String(password), user.passwordHash))) {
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
   * Correct credentials but not usable yet. Pending and deactivated are
   * different situations and get different wording — "waiting for approval"
   * is actionable, "contact your instructor" is not the same message.
   */
  if (user.status === 'pending' && user.role === 'instructor') {
    throw codedError(403, TEACHER_PENDING_MESSAGE, 'pending_approval');
  }
  if (user.status === 'pending') {
    const section = user.sectionId ? await Section.findById(user.sectionId).select('sectionName').lean() : null;
    const error = httpError(403, section
      ? `Waiting for approval from your instructor in ${section.sectionName}.`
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
 * An instructor sign-up is only a request the school approves (see
 * registerTeacher below); it never makes a usable instructor account.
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
  if (acceptedTerms === false) {
    throw httpError(400, 'Please agree to the Terms and Conditions and the Privacy Notice to create an account.');
  }

  if (!firstName?.trim() || !lastName?.trim()) throw httpError(400, 'First and last name are required.');
  if (!email?.trim()) throw httpError(400, 'Email is required.');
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
    section = await verifySectionJoin({ sectionId: toObjectId(sectionId, 'section id'), password: sectionPassword, address: req.ip });
  } catch (error) {
    if (error.retryAfter) res.set('Retry-After', String(error.retryAfter));
    throw error;
  }

  const normalisedEmail = String(email).trim().toLowerCase();
  if (await User.findOne({ email: normalisedEmail })) throw httpError(409, 'That email address is already registered.');
  if (await User.findOne({ schoolId: normalisedSchoolId })) {
    throw httpError(409, 'That school ID number is already registered.');
  }

  const user = await User.create({
    role: 'student',
    firstName: firstName.trim(),
    lastName: lastName.trim(),
    email: normalisedEmail,
    passwordHash: await bcrypt.hash(String(password), SALT_ROUNDS),
    schoolId: normalisedSchoolId,
    sectionId: section._id,
    assignedSectionIds: [],
    // Waits for an instructor. Seeded students are untouched and stay active.
    status: 'pending',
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

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * The instructor part of POST /api/auth/register.
 *
 * Who may become an instructor is unchanged: the school decides. This only
 * makes a "pending" instructor account that cannot sign in, with the name of
 * their first section and a hash of its section password. No route in the app
 * can approve it (see utils/teacherRequest.js); the school uses
 * scripts/approve-instructor.js. Nobody is notified in the app, and no token
 * is issued. At most 3 requests an hour from one address.
 */
async function registerTeacher(req, res) {
  const { firstName, lastName, email, password, sectionName, sectionPassword, confirmSectionPassword, acceptedTerms, termsVersion } = req.body ?? {};
  const normalisedEmail = String(email).trim().toLowerCase();
  if (!EMAIL_PATTERN.test(normalisedEmail)) throw httpError(400, 'Enter a valid email address.');

  const wait = teacherRequestGuard.blockedFor(req.ip);
  if (wait > 0) {
    res.set('Retry-After', String(wait));
    throw codedError(429, TOO_MANY_TEACHER_REQUESTS, 'too_many_teacher_requests');
  }

  const teacherRequest = await teacherRequestFields({ sectionName, sectionPassword, confirmSectionPassword });
  if (await User.findOne({ email: normalisedEmail })) throw httpError(409, 'That email address is already registered.');

  const user = await User.create({
    role: 'instructor',
    firstName: firstName.trim(),
    lastName: lastName.trim(),
    email: normalisedEmail,
    passwordHash: await bcrypt.hash(String(password), SALT_ROUNDS),
    schoolId: null,
    sectionId: null,
    assignedSectionIds: [],
    status: 'pending',
    earnedBadges: [],
    teacherRequest,
    ...(acceptedTerms === true
      ? { termsAcceptance: { accepted: true, acceptedAt: new Date(), version: String(termsVersion ?? '').trim().slice(0, 40) || null } }
      : {}),
  });
  teacherRequestGuard.made(req.ip);

  res.status(201).json({
    requiresApproval: true,
    approvalBy: 'school',
    message: TEACHER_PENDING_MESSAGE,
    token: null,
    user: publicUser(user),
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
  await user.save();
  res.json({ updated: true });
}
