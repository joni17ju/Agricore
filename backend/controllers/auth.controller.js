import bcrypt from 'bcryptjs';
import { Section, User } from '../models/index.js';
import { issueToken } from '../middleware/auth.js';
import { httpError, toObjectId } from '../utils/http.js';
import { SCHOOL_ID_FORMAT, buildIdentifierQuery, isValidStudentId, normalizeSchoolId } from '../utils/identifiers.js';
import { PLACEHOLDER_HASH, SALT_ROUNDS } from '../constants/auth.js';
import { assertGoodPassword, passwordContext } from '../utils/passwordCheck.js';
import { validatePassword } from '../utils/passwordPolicy.js';
import { TOO_MANY_ATTEMPTS, accountKeyOf, loginGuard } from '../utils/loginGuard.js';
import { notifyAccountRequest } from '../utils/notify.js';
import { verifySectionJoin } from '../utils/sectionPassword.js';

const isBlankValue = (value) => value === undefined || value === null || String(value).trim() === '';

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

  // Failed sign-ins are counted per account and per address (utils/loginGuard.js); while paused, nothing is checked.
  const accountKey = accountKeyOf(signIn);
  const wait = loginGuard.blockedFor(accountKey, req.ip);
  if (wait > 0) {
    res.set('Retry-After', String(wait));
    const error = httpError(429, TOO_MANY_ATTEMPTS);
    error.code = 'too_many_attempts';
    throw error;
  }

  const query = buildIdentifierQuery(signIn);
  const user = query ? await User.findOne(query) : null;
  // One message for an unknown identifier and a wrong password alike, so this
  // cannot be used to discover which emails or IDs exist.
  const invalid = httpError(401, 'Incorrect email/school ID or password.');
  if (!user) {
    loginGuard.failed(accountKey, req.ip);
    throw invalid;
  }

  if (user.passwordHash === PLACEHOLDER_HASH) {
    throw httpError(403, 'This account has no password yet. Run scripts/set-passwords.js to set one.');
  }
  if (!(await bcrypt.compare(String(password), user.passwordHash))) {
    loginGuard.failed(accountKey, req.ip);
    throw invalid;
  }
  loginGuard.succeeded(accountKey);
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
 * Students only. Instructor accounts are set up by the school (from the seed or
 * scripts/create-instructor.js), never through this route, so an attempt to
 * register as one is refused rather than quietly downgraded to a student.
 *
 * The student must also send `sectionPassword`, the section's join password
 * from their instructor. A wrong or missing one creates nothing.
 *
 * A new student lands as `pending` and cannot sign in until an instructor
 * approves them, so no token is issued here.
 */
export async function register(req, res) {
  const { firstName, lastName, email, password, role = 'student', schoolId = null, sectionId = null, sectionPassword, acceptedTerms, termsVersion } = req.body ?? {};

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
  assertGoodPassword(password, { firstName, lastName, email, schoolId });
  /*
   * Only students self-register. The role is still read from the body so a
   * request asking for anything else gets a clear refusal instead of silently
   * being granted a student account it did not ask for.
   */
  if (role !== 'student') {
    throw httpError(403, 'Only student accounts can be created here. Instructor accounts are set up by the school.');
  }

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
