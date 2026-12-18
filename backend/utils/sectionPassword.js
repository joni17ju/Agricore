import bcrypt from 'bcryptjs';
import { SALT_ROUNDS } from '../constants/auth.js';
import { Section, User } from '../models/index.js';
import { httpError } from './http.js';
import { sectionYearFilter } from './terms.js';

/**
 * Section passwords (join passwords), like a class join code.
 *
 * A student types the password their instructor gave them to ask to join a
 * section. It is checked here, on the server only, against a bcrypt hash; the
 * plain password is never stored, logged or sent back.
 */

export const SECTION_PASSWORD_MIN = 6;
export const SECTION_PASSWORD_MAX = 64;

/** One answer for every wrong case, so nobody learns if a section exists or is open. */
export const WRONG_SECTION_PASSWORD = 'That section password is not correct.';
export const MISSING_SECTION_PASSWORD = 'Enter the section password your instructor gave you.';
export const TOO_MANY_SECTION_TRIES = 'Too many tries. Please wait and try again.';
export const SECTION_PASSWORD_HINT = 'Students will type this to join your section. Share it only with your class.';

/**
 * The rules, in easy words. Case sensitive; no rules about mixing letters
 * and numbers. Returns a list of problems (empty when the password is fine).
 */
export function sectionPasswordProblems(password, sectionName = '') {
  const value = typeof password === 'string' ? password : '';
  const problems = [];
  if (value.trim() === '') return ['Type a section password.'];
  if (value.length < SECTION_PASSWORD_MIN) problems.push(`Use at least ${SECTION_PASSWORD_MIN} characters.`);
  if (value.length > SECTION_PASSWORD_MAX) problems.push(`Use at most ${SECTION_PASSWORD_MAX} characters.`);
  const name = String(sectionName ?? '').trim();
  if (name && value.trim().toLowerCase() === name.toLowerCase()) problems.push('Do not use the section name as the password.');
  return problems;
}

/** A 400 listing every problem, or nothing when the password is fine. */
export function assertGoodSectionPassword(password, sectionName) {
  const problems = sectionPasswordProblems(password, sectionName);
  if (problems.length === 0) return;
  const error = httpError(400, `Section password: ${problems.join(' ')}`);
  error.code = 'bad_section_password';
  error.problems = problems;
  throw error;
}

/** The fields to store for a new or changed section password. */
export async function sectionPasswordFields(password, updatedBy) {
  return {
    joinPasswordHash: await bcrypt.hash(String(password), SALT_ROUNDS),
    joinPasswordSetAt: new Date(),
    joinPasswordUpdatedBy: updatedBy ?? null,
    joinPasswordIsTemporary: false,
  };
}

/**
 * Wrong tries, kept in process memory (the API runs as one instance; a restart
 * clears it, which is harmless). Only WRONG passwords count:
 *   - at most 5 wrong tries for one section from one address in 15 minutes,
 *   - at most 10 wrong tries from one address in 15 minutes, for any sections.
 * Over either limit the answer is 429 until the oldest try is 15 minutes old.
 */
export const SECTION_JOIN_LIMITS = Object.freeze({ perSection: 5, perAddress: 10, windowMs: 15 * 60 * 1000 });

export function createSectionJoinGuard(limits = SECTION_JOIN_LIMITS) {
  const entries = new Map();
  const recent = (key, t) => (entries.get(key) ?? []).filter((at) => t - at < limits.windowMs);
  const keys = (sectionKey, address) => [[`s:${sectionKey}|${address}`, limits.perSection], [`i:${address}`, limits.perAddress]];
  const guard = {
    now: () => Date.now(),
    /** Seconds to wait before another try is checked, or 0. */
    blockedFor(sectionKey, address) {
      const t = guard.now();
      let wait = 0;
      for (const [key, max] of keys(sectionKey, address)) {
        const fails = recent(key, t);
        if (fails.length >= max) wait = Math.max(wait, fails[fails.length - max] + limits.windowMs - t);
      }
      return wait > 0 ? Math.ceil(wait / 1000) : 0;
    },
    failed(sectionKey, address) {
      const t = guard.now();
      for (const [key] of keys(sectionKey, address)) entries.set(key, [...recent(key, t), t]);
    },
    reset() {
      entries.clear();
    },
  };
  const sweep = setInterval(() => {
    const t = guard.now();
    for (const key of [...entries.keys()]) if (recent(key, t).length === 0) entries.delete(key);
  }, limits.windowMs);
  sweep.unref?.();
  return guard;
}

export const sectionJoinGuard = createSectionJoinGuard();

// Compared against when there is no real hash, so a missing or closed section
// takes as long to answer as a wrong password (a hash of a random string).
const DUMMY_HASH = bcrypt.hashSync(`no-section-${Math.random()}`, SALT_ROUNDS);

/**
 * A section is open only when it has a password AND, if it names an
 * instructor, that instructor is active with a confirmed email. A section
 * with no instructor keeps the old rule (open when it has a password).
 */
export async function instructorReady(section) {
  if (!section?.instructorId) return true;
  const teacher = await User.findById(section.instructorId).select('status emailVerified').lean();
  return Boolean(teacher && teacher.status === 'active' && teacher.emailVerified !== false);
}

/** True unless the section's instructor turned the section password off. */
export const needsSectionPassword = (section) => section?.requireSectionPassword !== false;

export const SECTION_NOT_OPEN = 'That section is not open for new students.';

/**
 * The section a student asked to join. A section that needs its password goes
 * through verifySectionJoin exactly as before. A section with the password
 * turned off needs no password (one sent is ignored) but must still be of the
 * current batch and have an instructor who is ready.
 */
export async function resolveSectionJoin({ sectionId, password, address }) {
  const settings = await Section.findById(sectionId).select('requireSectionPassword closedAt').lean();
  // Closed by the administrator: nobody joins, whatever the password.
  if (settings?.closedAt) {
    const error = httpError(400, SECTION_NOT_OPEN);
    error.code = 'section_not_open';
    throw error;
  }
  if (!settings || needsSectionPassword(settings)) return verifySectionJoin({ sectionId, password, address });
  const section = await Section.findOne({ _id: sectionId, ...(await sectionYearFilter()) });
  if (!section || !(await instructorReady(section))) {
    const error = httpError(400, SECTION_NOT_OPEN);
    error.code = 'section_not_open';
    throw error;
  }
  return section;
}

/**
 * Checks a student's section password. Resolves with the section when it is
 * right; otherwise throws 400 (missing or wrong, one message for every wrong
 * case) or 429 (too many wrong tries). `sectionId` must already be a valid id.
 */
export async function verifySectionJoin({ sectionId, password, address }) {
  const sectionKey = String(sectionId);
  const wait = sectionJoinGuard.blockedFor(sectionKey, address);
  if (wait > 0) {
    const error = httpError(429, TOO_MANY_SECTION_TRIES);
    error.code = 'too_many_section_tries';
    error.retryAfter = wait;
    throw error;
  }
  if (typeof password !== 'string' || password === '') {
    const error = httpError(400, MISSING_SECTION_PASSWORD);
    error.code = 'section_password_required';
    throw error;
  }
  const section = await Section.findById(sectionId).select('+joinPasswordHash');
  const hash = section?.joinPasswordHash || DUMMY_HASH;
  // bcrypt compare takes the same time whatever the input; the dummy hash keeps
  // a missing or closed section from answering faster than a wrong password.
  const right = (await bcrypt.compare(password.slice(0, 200), hash)) && Boolean(section?.joinPasswordHash) && (await instructorReady(section));
  if (!right) {
    sectionJoinGuard.failed(sectionKey, address);
    const error = httpError(400, WRONG_SECTION_PASSWORD);
    error.code = 'section_password_wrong';
    throw error;
  }
  return section;
}
