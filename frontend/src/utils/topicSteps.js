import { LESSON_STATE } from '../constants/rules.js';

export const FOUR_A_STEPS = Object.freeze([
  { key: 'activity', label: 'Activity' },
  { key: 'analysis', label: 'Analysis' },
  { key: 'abstraction', label: 'Abstraction' },
  { key: 'application', label: 'Application' },
]);

/**
 * The 4 A's steps a topic card shows. A finished topic shows all four (4/4): a topic can be
 * finished by reading it, or before step tracking existed, with no steps stored, and a card
 * must never say "finished" with 0/4. Otherwise the real steps. Stored data is not changed.
 */
export function topicSteps(entry) {
  if (entry.state === LESSON_STATE.COMPLETED) return { count: 4, done: new Set(FOUR_A_STEPS.map((s) => s.key)) };
  const stages = entry.fourA?.stages ?? [];
  const done = new Set(stages.filter((key) => FOUR_A_STEPS.some((s) => s.key === key)));
  return { count: stages.length ? done.size : Math.min(4, entry.fourA?.steps ?? 0), done };
}
