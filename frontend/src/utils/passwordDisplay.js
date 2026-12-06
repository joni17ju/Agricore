/**
 * How a new password is shown under its field: one hint, one strength word
 * and at most ONE short message (the first problem, never a list).
 *
 * Wording only: the rules themselves are utils/passwordPolicy.js (identical
 * on the server), unchanged. The problem codes it returns are mapped to easy
 * words here, in this order of priority.
 */
import { PASSWORD_MESSAGES, validatePassword } from './passwordPolicy.js';

export const PASSWORD_HINT_TEXT = 'Use 8 or more characters with letters and numbers.';

const HARD_TO_GUESS = 'Choose a harder password to guess.';
/** Problem code → the one line shown, in priority order (the first problem found wins). */
export const PASSWORD_PROBLEM_TEXT = Object.freeze([
  ['short', 'Use at least 8 characters.'],
  ['long', 'Use at most 64 characters.'],
  ['bytes', 'That password is too long. Use fewer special symbols.'],
  ['letter', 'Add a letter.'],
  ['number', 'Add a number.'],
  ['personal', "Don't use your name or school ID."],
  ['repeated', HARD_TO_GUESS],
  ['sequence', HARD_TO_GUESS],
  ['common', HARD_TO_GUESS],
]);

export const STRENGTH_WORDS = Object.freeze({ weak: 'Weak', okay: 'Okay', strong: 'Strong' });

/** The single line for a list of problem codes (empty when there is none). */
export function firstProblemText(codes) {
  const set = new Set(codes);
  return PASSWORD_PROBLEM_TEXT.find(([code]) => set.has(code))?.[1] ?? '';
}

/**
 * The display state of a password: whether anything is typed, the strength
 * ('weak' whenever a rule fails, otherwise the policy's 'okay' or 'strong'),
 * its word and the one message (empty when the password is fine).
 */
export function passwordStatus(password, context = {}) {
  const value = password ?? '';
  const result = validatePassword(value, context);
  const strength = result.ok ? result.strength : 'weak';
  return {
    typed: value.length > 0,
    ok: result.ok,
    strength,
    word: STRENGTH_WORDS[strength],
    message: firstProblemText(result.problems.map((p) => p.code)),
  };
}

/**
 * A server refusal in the same one line: the server sends the policy's
 * messages (all of them, joined); this shows only the first by the same
 * priority, in the same words as above. Any other message is shown as it is.
 */
export function serverPasswordText(serverError) {
  const text = String(serverError ?? '').trim();
  if (!text) return '';
  const codes = Object.entries(PASSWORD_MESSAGES).filter(([, message]) => text.includes(message)).map(([code]) => code);
  return firstProblemText(codes) || text;
}
