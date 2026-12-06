/**
 * The password rules of AgriCore: simple and friendly, the same everywhere a
 * password is set (registration, password reset, change password, and the
 * school's create-instructor script).
 *
 * IDENTICAL COPIES live in backend/utils/passwordPolicy.js and
 * frontend/src/utils/passwordPolicy.js (a test compares them), so a form never
 * says OK for a password the server would refuse. No DOM, no Node APIs.
 *
 * The rules:
 *   - 8 to 64 characters (spaces are fine, so passphrases work); never more
 *     than 72 bytes, the most bcrypt can use, so nothing is cut off silently;
 *   - at least one letter and at least one number;
 *   - not obviously weak: one character repeated, a simple sequence
 *     (12345678, abcdefgh, qwertyui, abcd1234), a password from a short list
 *     of very common ones, or "agricore" / "dorsu" on their own;
 *   - not the person's own name, email name, username or school ID.
 * No uppercase or symbol requirement, and no forced changes.
 */
import { WEAK_PASSWORDS } from './weakPasswords.js';

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 64;
/** bcrypt uses at most 72 bytes of a password. */
export const PASSWORD_MAX_BYTES = 72;

export const PASSWORD_HINT = 'Use at least 8 characters with letters and numbers.';

export const PASSWORD_MESSAGES = Object.freeze({
  short: 'Use at least 8 characters.',
  long: 'Use at most 64 characters.',
  bytes: 'That password is too long. Use fewer special symbols.',
  letter: 'Add at least one letter.',
  number: 'Add at least one number.',
  repeated: 'Do not repeat the same character over and over.',
  sequence: 'Avoid simple runs like 1234 or abcd.',
  common: 'That password is too common. Try another one.',
  personal: 'Do not use your name, email or school ID in your password.',
});

const WEAK = new Set(WEAK_PASSWORDS);
const SEQUENCES = ['abcdefghijklmnopqrstuvwxyz', '01234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm', '1qaz2wsx3edc', 'qazwsxedc'];
const OWN_WORDS = ['agricore', 'dorsu'];

/** Lowercase, without spaces: how passwords are compared with lists and names. */
const squash = (value) => String(value ?? '').toLowerCase().replace(/\s+/g, '');

/** UTF-8 length, counted without TextEncoder so it runs anywhere. */
function byteLength(text) {
  let n = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0);
    n += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  return n;
}

/** A straight run of a keyboard or alphabet sequence, forwards or backwards (at least 3 characters). */
function isRun(part) {
  if (part.length < 3) return false;
  return SEQUENCES.some((seq) => seq.includes(part) || [...seq].reverse().join('').includes(part));
}

/** Made of one or two straight runs (12345678, qwertyui, abcd1234, zyx98765). */
function isSequence(text) {
  if (isRun(text)) return true;
  for (let cut = 3; cut <= text.length - 3; cut += 1) {
    if (isRun(text.slice(0, cut)) && isRun(text.slice(cut))) return true;
  }
  return false;
}

/** The person's own words: names, email name, username and school ID (only parts of 4 or more characters are looked for inside the password). */
function personalWords({ firstName, lastName, email, username, schoolId } = {}) {
  const emailName = squash(String(email ?? '').split('@')[0]);
  const school = squash(schoolId);
  const words = [squash(firstName), squash(lastName), squash(`${firstName ?? ''}${lastName ?? ''}`), emailName, squash(username), school, school.replace(/[^a-z0-9]/g, '')];
  // Email names like "juan.delacruz" also count piece by piece.
  for (const piece of String(email ?? '').split('@')[0].split(/[._\-+]/)) words.push(squash(piece));
  return [...new Set(words.filter((w) => w.length >= 3))];
}

function usesPersonal(text, context) {
  const plain = text.replace(/[^\p{L}\p{N}]/gu, '');
  const lettersOnly = text.replace(/[^\p{L}]/gu, '');
  return personalWords(context).some((word) => {
    const bare = word.replace(/[^\p{L}\p{N}]/gu, '');
    if (!bare) return false;
    if (text === word || plain === bare || lettersOnly === bare) return true;
    if (bare.length >= 4) return plain.includes(bare);
    // A short name (Ana, Ben) counts only as a whole word: "ana2026" yes, "banana2026" no.
    return new RegExp(`(^|[^\\p{L}])${bare}([^\\p{L}]|$)`, 'u').test(text);
  });
}

/**
 * Checks a password. `context` is { firstName, lastName, email, username,
 * schoolId } when known. Returns:
 *   ok        whether every rule is met
 *   problems  [{ code, message }] in plain words, all of them at once
 *   checks    { length, letter, number, notCommon, notPersonal } for the checklist
 *   strength  'weak' | 'okay' | 'strong' (for the meter; 'weak' whenever not ok)
 */
export function validatePassword(password, context = {}) {
  const raw = typeof password === 'string' ? password : '';
  const chars = [...raw].length;
  const text = squash(raw);
  const problems = [];
  const add = (code) => problems.push({ code, message: PASSWORD_MESSAGES[code] });

  const length = chars >= PASSWORD_MIN && chars <= PASSWORD_MAX && byteLength(raw) <= PASSWORD_MAX_BYTES;
  if (chars < PASSWORD_MIN) add('short');
  else if (chars > PASSWORD_MAX) add('long');
  else if (byteLength(raw) > PASSWORD_MAX_BYTES) add('bytes');

  const letter = /\p{L}/u.test(raw);
  const number = /\p{Nd}/u.test(raw);
  if (!letter) add('letter');
  if (!number) add('number');

  let notCommon = true;
  if (text.length > 0) {
    if (new Set(text).size === 1) {
      notCommon = false;
      add('repeated');
    } else if (isSequence(text)) {
      notCommon = false;
      add('sequence');
    } else if (WEAK.has(text) || OWN_WORDS.includes(text)) {
      notCommon = false;
      add('common');
    }
  }

  const notPersonal = text.length === 0 || !usesPersonal(text, context);
  if (!notPersonal) add('personal');

  const ok = problems.length === 0;
  let strength = 'weak';
  if (ok) {
    const kinds = [/\p{Ll}/u, /\p{Lu}/u, /\p{Nd}/u, /[^\p{L}\p{Nd}]/u].filter((re) => re.test(raw)).length;
    strength = chars >= 14 || (chars >= 10 && kinds >= 3) ? 'strong' : 'okay';
  }
  return { ok, problems, checks: { length, letter, number, notCommon, notPersonal }, strength };
}

/** The problems as one short sentence list, for a single message line. */
export const passwordMessage = (result) => result.problems.map((p) => p.message).join(' ');
