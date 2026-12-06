/**
 * Section passwords made from short farm words, easy to read out to a class:
 * two different words and a 3 digit number, such as "seed-rice-482".
 *
 * Built only with crypto.getRandomValues (never Math.random). 40 words, two
 * of them in order, and 900 numbers give 1,404,000 passwords. That is plenty
 * for a class join code, which is also protected by the wrong-try limit on
 * the server. A generated password is never logged, stored or put in a URL:
 * it only fills the form's two password fields.
 */
export const FARM_WORDS = Object.freeze([
  'seed', 'rice', 'corn', 'farm', 'field', 'soil', 'rain', 'root',
  'leaf', 'crop', 'mango', 'banana', 'cacao', 'coffee', 'goat', 'plow',
  'hoe', 'barn', 'sprout', 'grain', 'husk', 'palay', 'bean', 'okra',
  'squash', 'tomato', 'onion', 'garlic', 'ginger', 'bamboo', 'coconut', 'pepper',
  'cassava', 'taro', 'melon', 'papaya', 'river', 'sun', 'hill', 'pond',
]);

/** The section password rules (the same as sectionPasswordProblems and the server): 6 to 64 characters, not the section name. */
export const passesSectionRules = (password, sectionName = '') => password.length >= 6 && password.length <= 64 && password.trim().toLowerCase() !== String(sectionName ?? '').trim().toLowerCase();

/** A whole number from 0 to n - 1, without bias. */
export function randomBelow(n, random = (array) => globalThis.crypto.getRandomValues(array)) {
  const limit = Math.floor(0x100000000 / n) * n;
  const box = new Uint32Array(1);
  for (;;) {
    random(box);
    if (box[0] < limit) return box[0] % n;
  }
}

/**
 * A new section password that passes the section password rules and is not
 * the section name. `random` is only for tests.
 */
export function generateSectionPassword(sectionName = '', random) {
  for (;;) {
    const first = FARM_WORDS[randomBelow(FARM_WORDS.length, random)];
    let second = first;
    while (second === first) second = FARM_WORDS[randomBelow(FARM_WORDS.length, random)];
    const password = `${first}-${second}-${100 + randomBelow(900, random)}`;
    if (passesSectionRules(password, sectionName)) return password;
  }
}
