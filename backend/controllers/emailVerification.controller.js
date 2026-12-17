import { User } from '../models/index.js';
import { issueToken } from '../middleware/auth.js';
import { httpError } from '../utils/http.js';
import { RESEND_COOLDOWN_SECONDS, codeMatches, isExpired, isWellFormedCode, MAX_VERIFY_ATTEMPTS, nextSendCount } from '../utils/emailCode.js';
import { awaitingEmailCode, canDeliverCodes, maskEmail, sendAllowance, sendVerificationCode } from '../utils/instructorVerification.js';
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
export const EXPIRED_SENT = 'That code has expired. We sent you a new one.';
export const EXPIRED_WAIT = 'That code has expired. Tap Resend code to get a new one.';
export const CODE_SENT = 'If this email is waiting for a code, we sent a new one.';
export const WAITING = 'Your email is confirmed. Your account is waiting for approval by the program head.';
export const WELCOME = 'Welcome to AgriCore! Your email is confirmed and your instructor account is ready.';

const coded = (status, message, code, details) => {
  const error = httpError(status, message);
  error.code = code;
  if (details) error.details = details;
  return error;
};

const wrongCode = () => coded(400, WRONG_CODE, 'code_wrong');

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
export const resetResendShadow = () => shadow.clear();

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
  const user = await findWaitingTeacher(normalise(email));
  if (!user) throw wrongCode();

  const state = user.emailVerification;
  // Out of tries, or no code outstanding: the code stopped working.
  if (!state?.codeHash || (state.attemptCount ?? 0) >= MAX_VERIFY_ATTEMPTS) throw wrongCode();

  if (isExpired(state.expiresAt)) {
    const allowance = sendAllowance(state);
    if (allowance.ok && canDeliverCodes()) {
      await sendVerificationCode(user);
      throw coded(400, EXPIRED_SENT, 'code_expired', { cooldownSeconds: RESEND_COOLDOWN_SECONDS });
    }
    await User.updateOne({ _id: user._id }, { $set: { 'emailVerification.codeHash': null } });
    throw coded(400, EXPIRED_WAIT, 'code_expired', { cooldownSeconds: allowance.retryAfter });
  }

  if (!codeMatches(String(code).trim(), state.codeHash)) {
    const tries = (state.attemptCount ?? 0) + 1;
    // The fifth wrong try also clears the code, so it can never be guessed.
    await User.updateOne(
      { _id: user._id },
      { $set: { 'emailVerification.attemptCount': tries, ...(tries >= MAX_VERIFY_ATTEMPTS ? { 'emailVerification.codeHash': null } : {}) } },
    );
    throw wrongCode();
  }

  // With approval on, the email check is only the first step: the program head approves next.
  if ((await getSystemSettings()).requireInstructorApproval) {
    await User.updateOne(
      { _id: user._id },
      { $set: { emailVerified: true, 'emailVerification.codeHash': null, 'emailVerification.expiresAt': null, 'emailVerification.attemptCount': 0, 'emailVerification.verifiedAt': new Date() } },
    );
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
    shadow.set(email, { ...nextSendCount(state, 'sendCount'), lastSentAt: new Date() });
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
    'Please confirm your email to finish creating your account.',
    'email_unverified',
    { email: maskEmail(user.email), cooldownSeconds: 0 },
  );
}
