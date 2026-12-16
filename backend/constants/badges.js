/**
 * Badge catalog.
 *
 * Ported from frontend/src/constants/badges.js and kept identical: the server
 * now awards badges, and the frontend still reads this catalogue for names,
 * icons and artwork. If one side changes, change both.
 *
 * Users store only `earnedBadges: [{ code, earnedAt }]`. Rules are evaluated by
 * `utils/badgeRules.js`.
 *
 * `icon` is a key for the frontend icon set (used in lists and tooltips).
 * Each code's emblem artwork lives in components/illustrations/BadgeEmblem.jsx.
 */
export const BADGE_RULE_TYPES = Object.freeze({
  FIRST_PASS: 'first-pass',
  MODULE_CLEARED: 'module-cleared',
  PERFECT_SCORE: 'perfect-score',
  STREAK: 'streak',
  QUICK_SCOUT: 'quick-scout',
  SECTION_TOP: 'section-top',
});

export const BADGES = Object.freeze([
  {
    code: 'FIRST_HARVEST',
    name: 'First Harvest',
    description: 'Pass your first mission with a score of 70% or higher.',
    icon: 'sprout',
    rule: { type: BADGE_RULE_TYPES.FIRST_PASS },
  },
  {
    code: 'CROP_GUARDIAN',
    name: 'Crop Guardian',
    description: 'Complete every topic in Module 1: Introduction to Crop Protection.',
    icon: 'shield',
    rule: { type: BADGE_RULE_TYPES.MODULE_CLEARED, moduleNumber: 1 },
  },
  {
    code: 'DIAGNOSTICIAN',
    name: 'Diagnostician',
    description: 'Complete every topic in Module 2: Plant Pathology.',
    icon: 'microscope',
    rule: { type: BADGE_RULE_TYPES.MODULE_CLEARED, moduleNumber: 2 },
  },
  {
    code: 'PEST_TRACKER',
    name: 'Pest Tracker',
    description: 'Complete every topic in Module 3: Agricultural Entomology.',
    icon: 'bug',
    rule: { type: BADGE_RULE_TYPES.MODULE_CLEARED, moduleNumber: 3 },
  },
  {
    code: 'WEED_SPECIALIST',
    name: 'Weed Specialist',
    description: 'Complete every topic in Module 4: Weed Science.',
    icon: 'leaf',
    rule: { type: BADGE_RULE_TYPES.MODULE_CLEARED, moduleNumber: 4 },
  },
  {
    code: 'IPM_STRATEGIST',
    name: 'IPM Strategist',
    description: 'Complete every topic in Module 5: Integrated Pest Management.',
    icon: 'target',
    rule: { type: BADGE_RULE_TYPES.MODULE_CLEARED, moduleNumber: 5 },
  },
  {
    code: 'SHARP_EYE',
    name: 'Sharp Eye',
    description: 'Score a perfect 100% on any mission.',
    icon: 'eye',
    rule: { type: BADGE_RULE_TYPES.PERFECT_SCORE },
  },
  {
    code: 'STEADY_GROWER',
    name: 'Steady Grower',
    description: 'Play a mission on 5 days in a row.',
    icon: 'flame',
    rule: { type: BADGE_RULE_TYPES.STREAK, days: 5 },
  },
  {
    code: 'QUICK_SCOUT',
    name: 'Quick Scout',
    description: 'Pass a timed mission in Module 3 or 4 with at least half the countdown left.',
    icon: 'timer',
    rule: { type: BADGE_RULE_TYPES.QUICK_SCOUT, remainingRatio: 0.5 },
  },
  {
    code: 'TOP_GROWER',
    name: 'Top Grower',
    description: "Reach the top 3 of your section's XP leaderboard.",
    icon: 'trophy',
    rule: { type: BADGE_RULE_TYPES.SECTION_TOP, rank: 3 },
  },
]);

/**
 * The Lesson Complete badge: earned once per lesson when a student finishes
 * all four 4 A's steps. It is stamped on that lesson's progress row
 * (Progress.fourABadgeAt), not in user.earnedBadges, so it is kept out of
 * BADGES and does not change the badge count or the leaderboard.
 */
export const LESSON_BADGE = Object.freeze({
  code: 'LESSON_COMPLETE',
  name: 'Lesson Complete',
  description: 'You finished all four steps of a lesson: Activity, Analysis, Abstraction and Application.',
  icon: 'check-circle',
  rule: { type: 'lesson-complete' },
});

export const BADGES_BY_CODE = Object.freeze(
  Object.fromEntries([...BADGES, LESSON_BADGE].map((badge) => [badge.code, badge])),
);
