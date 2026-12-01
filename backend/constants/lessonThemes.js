/*
 * Lesson theme keys. The themes themselves (colours, fonts, heading styles)
 * live in frontend/src/constants/lessonThemes.js; the server only needs the
 * list of valid keys. test/lessonThemes.test.js checks the two lists match.
 */
export const DEFAULT_LESSON_THEME = 'classic';

export const LESSON_THEME_KEYS = Object.freeze([
  'classic',
  'meadow',
  'field-notes',
  'harvest',
  'soil',
  'rice-paddy',
  'morning-dew',
  'sunrise',
  'greenhouse',
  'blueprint',
  'night-lab',
  'high-contrast',
]);

/** Any unknown, missing or non-string value becomes Classic. */
export function normalizeLessonTheme(value) {
  return typeof value === 'string' && LESSON_THEME_KEYS.includes(value) ? value : DEFAULT_LESSON_THEME;
}
