/*
 * The game settings an instructor may change for one section. Numbers only:
 * no scenario text, answers or answer keys. KEEP IN STEP with
 * backend/constants/gameSettings.js (backend/test/gameSettings.test.js checks
 * that the two copies match).
 *
 * `games` lists the game types that honour a setting ('all' = every game).
 * A setting with no override keeps the level's own value, so a section with
 * no settings plays exactly as before.
 */
export const GAME_SETTINGS = Object.freeze({
  passMark: Object.freeze({
    type: 'number',
    label: 'Pass mark',
    unit: '%',
    min: 50,
    max: 90,
    step: 5,
    default: 70,
    games: 'all',
    help: 'The score a student needs to pass this level and open the next one.',
  }),
  timePerSpecimenSeconds: Object.freeze({
    type: 'number',
    label: 'Time per specimen',
    unit: 'seconds',
    min: 45,
    max: 180,
    step: 15,
    default: 90,
    games: Object.freeze(['pest-identification']),
    help: 'Seconds on the Bug Lab clock for each specimen. More time makes the speed bonus easier to earn.',
  }),
  maxTries: Object.freeze({
    type: 'number',
    label: 'Tries per photo',
    unit: 'tries',
    min: 1,
    max: 5,
    step: 1,
    default: 3,
    games: Object.freeze(['photo-labelling', 'drag-and-drop']),
    help: 'How many times a student can check the labels of one photo before the answers are shown.',
  }),
  published: Object.freeze({
    type: 'boolean',
    label: 'Show this level',
    default: true,
    games: 'all',
    help: 'When off, students in this section do not see this level and it does not count. Their past results stay.',
  }),
});

export const GAME_SETTING_KEYS = Object.freeze(Object.keys(GAME_SETTINGS));

/** The settings a game type honours, in display order. */
export const settingsForGame = (gameType) => GAME_SETTING_KEYS.filter((key) => {
  const games = GAME_SETTINGS[key].games;
  return games === 'all' || games.includes(gameType);
});

export const CHANGES_NOTE = 'Changes apply to new games only. Games already started and past results do not change.';
