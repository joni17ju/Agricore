/**
 * The order the three decision cards are SHOWN in, per attempt.
 *
 * In the Module 1 data the best choice is often the first card, so the cards
 * are dealt in a seeded random order (the attempt's seed from the server, so
 * a refresh of the same attempt deals the same way). This changes the display
 * only: each card keeps its decision id, and the answer sent is
 * { choices: { [scenarioId]: decisionId } }, which the server scores by id
 * (utils/scoring.js scoreDecisionMaking), never by position.
 */

/** mulberry32: a small seeded generator. */
function generator(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A stable 32-bit number from a string (FNV-1a), so each scenario shuffles differently. */
function hashString(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** The choices in display order (a new array; the data is not changed). */
export function displayOrder(choices, seed, scenarioKey = '') {
  const list = Array.isArray(choices) ? choices.slice() : [];
  const rand = generator(((Number(seed) || 1) ^ hashString(String(scenarioKey))) >>> 0);
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/** The decision id of the card shown at a position (what is sent to the server). */
export const decisionIdAt = (ordered, position) => ordered[position]?.id ?? null;
