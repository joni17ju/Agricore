/*
 * The one rule for the button that opens a level or a mission, used on the
 * Missions page, the module page, the level picker, the level intro and the
 * end of a level:
 *   passed (or a cleared mission)   "Play again"
 *   started, not passed             "Continue"
 *   never played                    "Start"
 *   locked                          "Locked"
 * It only names the button. Unlocks, scores and XP are not decided here.
 */
export const PLAY_AGAIN = 'Play again';

export function playLabel({ passed = false, started = false, locked = false } = {}) {
  if (locked) return 'Locked';
  if (passed) return PLAY_AGAIN;
  return started ? 'Continue' : 'Start';
}

/** The label of one level of the curriculum (utils/curriculum.js). */
export const levelLabel = (level) => playLabel({ passed: level.isPassed, started: level.isAttempted, locked: level.state === 'locked' });
