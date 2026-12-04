import crypto from 'node:crypto';
import { httpError } from './http.js';
import { passwordMessage, validatePassword } from './passwordPolicy.js';

/** The person a password belongs to, for the "not your own name or school ID" rule. */
export const passwordContext = (user) => ({
  firstName: user?.firstName ?? '',
  lastName: user?.lastName ?? '',
  email: user?.email ?? '',
  username: user?.username ?? '',
  schoolId: user?.schoolId ?? '',
});

/**
 * Refuses a password that does not meet the rules: a 400 whose message lists
 * every problem in plain words, with the same list as `problems`. The
 * password itself is never logged or sent back.
 */
export function assertGoodPassword(password, context) {
  const result = validatePassword(typeof password === 'string' ? password : '', context);
  if (result.ok) return;
  const error = httpError(400, passwordMessage(result));
  error.code = 'weak_password';
  error.problems = result.problems.map((p) => p.message);
  throw error;
}

const WORDS = ['Mango', 'River', 'Seedling', 'Banana', 'Sunrise', 'Rainfall', 'Coconut', 'Harvest', 'Meadow', 'Orchid', 'Papaya', 'Bamboo', 'Garden', 'Pepper', 'Tomato', 'Lotus'];

/** A temporary password that meets the rules, e.g. "Mango-4827-River" (for an account an instructor adds). */
export function temporaryPassword(context) {
  for (;;) {
    const a = WORDS[crypto.randomInt(WORDS.length)];
    let b = WORDS[crypto.randomInt(WORDS.length)];
    while (b === a) b = WORDS[crypto.randomInt(WORDS.length)];
    const candidate = `${a}-${String(crypto.randomInt(1000, 10000))}-${b}`;
    if (validatePassword(candidate, context).ok) return candidate;
  }
}
