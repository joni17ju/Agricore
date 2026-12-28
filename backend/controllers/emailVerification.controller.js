import { User } from '../models/index.js';
import { issueToken } from '../middleware/auth.js';
import { httpError } from '../utils/http.js';
import { RESEND_COOLDOWN_SECONDS, codeMatches, isExpired, isWellFormedCode, MAX_VERIFY_ATTEMPTS } from '../utils/emailCode.js';
import { awaitingEmailCode, canDeliverCodes, maskEmail, nextCodeSend, sendAllowance, sendVerificationCode } from '../utils/instructorVerification.js';
import { actorOf, logActivity } from '../utils/contentHistory.js';
import { notifyInstructorRequest } from '../utils/notify.js';
import { approveTeacherRequest } from '../utils/teacherRequest.js';
import { getSystemSettings } from '../utils/systemSettings.js';

/**
 * POST /api/auth/verify-email          { email, code }
 * POST /api/auth/resend-verification   { email }
 *
 * The instructor email check. An unknown email gets exactly the answers a
 * real one with a wrong code gets, so these cannot be used to find accounts.
 */

export const WRONG_CODE = 'That code is not correct.';
export const wrongWithTries = (left) => `${WRONG_CODE} You have ${left} ${left === 1 ? 'try' : 'tries'} left.`;
export const EXPIRED = 'This code has expired. Send a new code.';
export const LOCKED = 'Too many wrong tries. Send a new code.';
export const CODE_SENT = 'If this email is waiting for a code, we sent a new one.';
export const WAITING = 'Your email is verified. Waiting for the program head to approve your account. We will email you when it is done.';
export const WELCOME = 'Welcome to AgriCore! Your email is confirmed and your instructor account is ready.';

const coded = (status, message, code, details) => {
  const error = httpError(status, message);
  error.code = code;
  if (details) error.details = details;
  return error;
};

const wrongCode = () => coded(400, WRONG_CODE, 'code_wrong');
/** After the nth wrong try: how many are left, or that the code stopped working. */
const wrongTry = (tries) => (tries >= MAX_VERIFY_ATTEMPTS
  ? coded(400, LOCKED, 'code_locked')
  : coded(400, wrongWithTries(MAX_VERIFY_ATTEMPTS - tries), 'code_wrong'));
const expired = () => coded(400, EXPIRED, 'code_expired');

const normalise = (email) => String(email ?? '').trim().toLowerCase();

const publicUser = (user) => {
  const { passwordHash, emailVerification, ...rest } = user.toObject ? user.toObject() : user;
  return rest;
};

const findWaitingTeacher = async (email) => {
  if (!email) return null;
  const user = await User.findOne({ email, role: 'instructor' }).select('+emailVerification');
  return awaitingEmailCode(user) ? user : null;
};

function waitMessage(seconds) {
  if (seconds <= 90) return `Please wait ${seconds} seconds before asking for a new code.`;
  const minutes = Math.ceil(seconds / 60);
  return `You asked for a new code too many times. Please try again in ${minutes} minutes.`;
}

/**
 * Send limits for emails with no waiting teacher, kept in memory, so the
 * resend answers (and their waits) are the same as for a real account.
 */
const shadow = new Map();
const SHADOW_MAX = 20000;
/** Wrong tries for emails with no waiting teacher, so their answers count down like a real one. */
const shadowTries = new Map();
export const resetResendShadow = () => {
  shadow.clear();
  shadowTries.clear();
};

function unknownTry(email) {
  const tries = Math.min((shadowTries.get(email) ?? 0) + 1, MAX_VERIFY_ATTEMPTS);
  shadowTries.delete(email);
  shadowTries.set(email, tries);
  if (shadowTries.size > SHADOW_MAX) shadowTries.delete(shadowTries.keys().next().value);
  return wrongTry(tries);
}

/**
 * Turns the account on: makes the first section from the teacher's request
 * (utils/teacherRequest.js), marks the email as checked and spends the code.
 */
async function activate(user) {
  if (user.teacherRequest?.sectionName && user.status === 'pending') {
    await approveTeacherRequest(user._id);
  } else if (user.status === 'pending') {
    await User.updateOne({ _id: user._id, status: 'pending' }, { $set: { status: 'active' } });
  }
  await User.updateOne(
    { _id: user._id },
    { $set: { emailVerified: true, 'emailVerification.codeHash': null, 'emailVerification.expiresAt': null, 'emailVerification.attemptCount': 0, 'emailVerification.verifiedAt': new Date() } },
  );
  return User.findById(user._id).select('-passwordHash');
}

export async function verifyEmail(req, res) {
  const { email, code } = req.body ?? {};
  if (!isWellFormedCode(code)) throw wrongCode();
  const address = normalise(email);
  const user = await findWaitingTeacher(address);
  if (!user) throw unknownTry(address);

  const state = user.emailVerification;
  // Out of tries: the code stopped working until a new one is sent.
  if ((state?.attemptCount ?? 0) >= MAX_VERIFY_ATTEMPTS) throw coded(400, LOCKED, 'code_locked');
  if (!state?.codeHash || isExpired(state.expiresAt)) throw expired();

  if (!codeMatches(String(code).trim(), state.codeHash)) {
    // Counted in one step, so guesses sent together cannot get extra tries.
    const counted = await User.findOneAndUpdate(
      { _id: user._id },
      { $inc: { 'emailVerification.attemptCount': 1 } },
      { new: true },
    ).select('+emailVerification');
    const tries = counted?.emailVerification?.attemptCount ?? MAX_VERIFY_ATTEMPTS;
    // The fifth wrong try also clears the code, so it can never be guessed.
    if (tries >= MAX_VERIFY_ATTEMPTS) await User.updateOne({ _id: user._id }, { $set: { 'emailVerification.codeHash': null } });
    throw wrongTry(tries);
  }

  const name = `${user.firstName} ${user.lastName}`;
  await logActivity({ entityType: 'user', entityId: user._id, entityTitle: name, action: 'verify-instructor', actor: actorOf(user), summary: `${name} verified their email.` });

  // With approval on, the email check is only the first step: the program head approves next.
  if ((await getSystemSettings()).requireInstructorApproval) {
    await User.updateOne(
      { _id: user._id },
      { $set: { emailVerified: true, 'emailVerification.codeHash': null, 'emailVerification.expiresAt': null, 'emailVerification.attemptCount': 0, 'emailVerification.verifiedAt': new Date() } },
    );
    await notifyInstructorRequest(user);
    return res.json({ awaitingApproval: true, message: WAITING, token: null });
  }
  const active = await activate(user);
  res.json({ token: issueToken(active), user: publicUser(active), welcome: WELCOME });
}

export async function resendVerification(req, res) {
  const email = normalise(req.body?.email);
  if (!email) throw httpError(400, 'Enter your email address.');
  const user = await findWaitingTeacher(email);

  if (!user) {
    // The same limits as a real account, so the answers match.
    const state = shadow.get(email);
    const allowance = sendAllowance(state);
    if (!allowance.ok) {
      res.set('Retry-After', String(allowance.retryAfter));
      throw coded(429, waitMessage(allowance.retryAfter), 'resend_wait', { retryAfter: allowance.retryAfter });
    }
    shadow.delete(email);
    shadow.set(email, { ...nextCodeSend(state), lastSentAt: new Date() });
    shadowTries.delete(email);
    if (shadow.size > SHADOW_MAX) shadow.delete(shadow.keys().next().value);
    return res.json({ message: CODE_SENT, cooldownSeconds: RESEND_COOLDOWN_SECONDS });
  }

  const allowance = sendAllowance(user.emailVerification);
  if (!allowance.ok) {
    res.set('Retry-After', String(allowance.retryAfter));
    throw coded(429, waitMessage(allowance.retryAfter), 'resend_wait', { retryAfter: allowance.retryAfter });
  }
  if (!canDeliverCodes()) throw httpError(503, 'Email sending is not set up on this server yet. Please try again later.');
  await sendVerificationCode(user);
  res.json({ message: CODE_SENT, cooldownSeconds: RESEND_COOLDOWN_SECONDS });
}

/** For the login answer of a teacher who has not typed their code yet. */
export function unverifiedLoginError(user) {
  return coded(
    403,
    'Please verify your email first.',
    'email_unverified',
    { email: maskEmail(user.email), cooldownSeconds: 0 },
  );
}
