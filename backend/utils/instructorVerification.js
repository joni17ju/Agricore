import { User } from '../models/index.js';
import { isEmailConfigured, sendEmail } from '../mail/send.js';
import { verificationEmail } from '../mail/verificationCodeEmail.js';
import { EXPIRY_MINUTES, cooldownLeft, generateCode, hashCode, minutesFromNow, nextSendCount, sendLimitReached, windowLeft } from './emailCode.js';

/**
 * The instructor email check (rules in utils/emailCode.js):
 * a teacher registers, gets a 6-digit code by email, types it, and the
 * account turns on right away. No head approval.
 *
 *   - the code is stored only as a SHA-256 hash and expires in 15 minutes;
 *   - 5 wrong tries and it stops working;
 *   - a new code at most every 60 seconds, and at most 3 in 15 minutes;
 *   - the code is never logged or sent back in an answer, except that with
 *     NODE_ENV=development (never set on the live server) it is printed in
 *     the server log, for testing without email.
 */

/** Printing the code is allowed only on a developer's machine. */
export const devCodeLogging = (env = process.env) => String(env.NODE_ENV ?? '').trim().toLowerCase() === 'development';

/** True when a code can reach the teacher (email, or the log in development). */
export const canDeliverCodes = () => isEmailConfigured() || devCodeLogging();

/** "juan@school.edu" becomes "j***@school.edu", so a screen never shows the full address. */
export function maskEmail(email) {
  const [local = '', domain = ''] = String(email ?? '').split('@');
  if (!domain) return '';
  return `${local.slice(0, 1)}***@${domain}`;
}

/**
 * INSTRUCTOR_EMAIL_DOMAINS: a comma list (empty means no rule). A teacher may
 * register only with an email at one of these domains (or a subdomain).
 */
export function instructorDomainsFrom(env = process.env) {
  return String(env.INSTRUCTOR_EMAIL_DOMAINS ?? '')
    .split(',')
    .map((d) => d.trim().toLowerCase().replace(/^@/, ''))
    .filter(Boolean);
}

export function emailDomainAllowed(email, domains = instructorDomainsFrom()) {
  if (!domains.length) return true;
  const domain = String(email ?? '').split('@')[1]?.toLowerCase() ?? '';
  return domains.some((d) => domain === d || domain.endsWith(`.${d}`));
}

/** INSTRUCTOR_DEFAULT_CONTENT_EDIT: true only when set to exactly "true" (default false). */
export const defaultContentEdit = (env = process.env) => String(env.INSTRUCTOR_DEFAULT_CONTENT_EDIT ?? '').trim().toLowerCase() === 'true';

/** Is this account a teacher who still has to type their email code? */
export const awaitingEmailCode = (user) => user?.role === 'instructor' && (user.emailVerified === false || (user.status === 'pending' && user.emailVerified !== true));

/**
 * May another code be sent now? Returns { ok, retryAfter } where retryAfter
 * is the seconds to wait (cooldown or the 3 in 15 minutes limit).
 */
export function sendAllowance(state) {
  const cooldown = cooldownLeft(state?.lastSentAt);
  if (cooldown > 0) return { ok: false, retryAfter: cooldown };
  if (sendLimitReached(state, 'sendCount')) return { ok: false, retryAfter: windowLeft(state) };
  return { ok: true, retryAfter: 0 };
}

/**
 * Makes a new code for this teacher, saves its hash, and sends it. The caller
 * has already checked sendAllowance. The record is saved before sending, so a
 * code that reaches the inbox always has a record behind it.
 */
export async function sendVerificationCode(user) {
  const code = generateCode();
  const previous = user.emailVerification ?? {};
  const counts = nextSendCount(previous, 'sendCount');
  const now = new Date();
  const next = {
    codeHash: hashCode(code),
    expiresAt: minutesFromNow(EXPIRY_MINUTES),
    attemptCount: 0,
    sendCount: counts.sendCount,
    windowStartedAt: counts.windowStartedAt,
    lastSentAt: now,
    verifiedAt: null,
    // Only registration sets this; older waiting accounts are never timed out.
    registeredAt: previous.registeredAt ?? null,
  };
  await User.updateOne({ _id: user._id }, { $set: { emailVerification: next } });
  user.emailVerification = next;

  if (isEmailConfigured()) {
    const mail = verificationEmail({ firstName: user.firstName, code });
    await sendEmail({ to: user.email, toName: `${user.firstName} ${user.lastName}`, ...mail });
  } else if (devCodeLogging()) {
    // Development only (NODE_ENV=development, never on the live server).
    console.log(`[email-check] development code for ${maskEmail(user.email)}: ${code}`);
  }
}
