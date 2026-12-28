import crypto from 'node:crypto';

/**
 * One-time email codes, shared by the password reset and the instructor
 * email check: generation, hashing, a constant-time check and the limits
 * around them. The code itself is never stored, logged or sent back in an
 * answer; only its hash is kept.
 */

export const CODE_LENGTH = 6;

/** Long enough to fetch the mail from a phone, short enough to limit exposure. */
export const EXPIRY_MINUTES = 15;

/** Wrong guesses allowed before the outstanding code stops working. */
export const MAX_VERIFY_ATTEMPTS = 5;

/** Codes that may be sent to one account within RATE_LIMIT_WINDOW_MINUTES. */
export const MAX_REQUESTS_PER_WINDOW = 3;
export const RATE_LIMIT_WINDOW_MINUTES = 15;

/** Seconds to wait between two codes for the same account (instructor email check). */
export const RESEND_COOLDOWN_SECONDS = 60;

/**
 * A six-digit code from crypto.randomInt, not Math.random (which is
 * predictable). Leading zeros are kept, so every value from 000000 to 999999
 * is equally likely.
 */
export function generateCode() {
  return String(crypto.randomInt(0, 10 ** CODE_LENGTH)).padStart(CODE_LENGTH, '0');
}

/**
 * SHA-256 rather than bcrypt: the code is random, single use and dead in
 * fifteen minutes, and guessing is already bounded by MAX_VERIFY_ATTEMPTS.
 */
export const hashCode = (code) => crypto.createHash('sha256').update(String(code)).digest('hex');

/** Constant-time comparison, so a wrong code cannot be narrowed by timing. */
export function codeMatches(code, storedHash) {
  if (!storedHash) return false;
  const candidate = Buffer.from(hashCode(code), 'utf8');
  const stored = Buffer.from(storedHash, 'utf8');
  if (candidate.length !== stored.length) return false;
  return crypto.timingSafeEqual(candidate, stored);
}

export const minutesFromNow = (minutes) => new Date(Date.now() + minutes * 60 * 1000);

export const isExpired = (date) => !date || new Date(date).getTime() <= Date.now();

/** Only digits, exactly CODE_LENGTH of them. */
const CODE_PATTERN = /^\d{6}$/;

export function isWellFormedCode(value) {
  const code = String(value ?? '').trim();
  return code.length === CODE_LENGTH && CODE_PATTERN.test(code);
}

const windowEndsAt = (startedAt, minutes = RATE_LIMIT_WINDOW_MINUTES) => new Date(startedAt).getTime() + minutes * 60 * 1000;

/**
 * Has this account already been sent its allowance of codes? The window is a
 * fixed block: the first send starts it and the count resets once
 * RATE_LIMIT_WINDOW_MINUTES have passed. `countField` names the counter
 * ("requestCount" for password resets, "sendCount" for the email check).
 */
export function sendLimitReached(state, countField = 'requestCount', { max = MAX_REQUESTS_PER_WINDOW, minutes = RATE_LIMIT_WINDOW_MINUTES } = {}) {
  if (!state?.windowStartedAt) return false;
  if (Date.now() >= windowEndsAt(state.windowStartedAt, minutes)) return false;
  return (state[countField] ?? 0) >= max;
}

/** Starts a new counting window, or continues the current one. */
export function nextSendCount(state, countField = 'requestCount', { minutes = RATE_LIMIT_WINDOW_MINUTES } = {}) {
  if (!state?.windowStartedAt || Date.now() >= windowEndsAt(state.windowStartedAt, minutes)) {
    return { [countField]: 1, windowStartedAt: new Date() };
  }
  return { [countField]: (state[countField] ?? 0) + 1, windowStartedAt: state.windowStartedAt };
}

/** Seconds left before another code may be sent (0 when one may be sent now). */
export function cooldownLeft(lastSentAt, seconds = RESEND_COOLDOWN_SECONDS) {
  if (!lastSentAt) return 0;
  const left = new Date(lastSentAt).getTime() + seconds * 1000 - Date.now();
  return left > 0 ? Math.ceil(left / 1000) : 0;
}

/** Seconds until the current send window ends (0 when it has ended). */
export function windowLeft(state, { minutes = RATE_LIMIT_WINDOW_MINUTES } = {}) {
  if (!state?.windowStartedAt) return 0;
  const left = windowEndsAt(state.windowStartedAt, minutes) - Date.now();
  return left > 0 ? Math.ceil(left / 1000) : 0;
}
