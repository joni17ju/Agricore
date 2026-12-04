import { validatePassword } from './passwordPolicy.js';

const WORDS = ['Mango', 'River', 'Seedling', 'Banana', 'Sunrise', 'Rainfall', 'Coconut', 'Harvest', 'Meadow', 'Orchid', 'Papaya', 'Bamboo', 'Garden', 'Pepper', 'Tomato', 'Lotus'];

/** A random whole number below `n`, from the browser's secure random source. */
function randomBelow(n) {
  const buf = new Uint32Array(1);
  window.crypto.getRandomValues(buf);
  return buf[0] % n;
}

/**
 * A starting password for a student an instructor adds, easy to read out and
 * type ("Mango-4827-River"), that always meets the password rules.
 */
export function suggestPassword(context = {}) {
  for (;;) {
    const a = WORDS[randomBelow(WORDS.length)];
    let b = WORDS[randomBelow(WORDS.length)];
    while (b === a) b = WORDS[randomBelow(WORDS.length)];
    const candidate = `${a}-${1000 + randomBelow(9000)}-${b}`;
    if (validatePassword(candidate, context).ok) return candidate;
  }
}
