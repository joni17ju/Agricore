/**
 * Gamification and analytics rules.
 *
 * The proposal does not define these numbers, so they live here in one place and
 * can be tuned (or moved to the backend) without touching any calculation code.
 */

/** Minimum score (0–100) for a mission attempt to count as passed. */
export const PASSING_SCORE = 70;

/** XP needed per level. Level 1 starts at 0 XP. */
export const XP_PER_LEVEL = 500;

/** Environmental score needed for an "A+" grade in the Module 5 strategy game. */
export const ENVIRONMENTAL_GRADES = Object.freeze([
  { min: 90, grade: 'A+' },
  { min: 80, grade: 'A' },
  { min: 70, grade: 'B' },
  { min: 60, grade: 'C' },
  { min: 0, grade: 'D' },
]);

/**
 * The one rule for "needs help" (see docs/instructor-dashboard.md).
 * A student needs help when the average score is below the pass mark, or there was no
 * activity for 7 days. A student who finished everything is never flagged.
 */
export const PERFORMANCE_RULES = Object.freeze({
  /** No activity for this many days, or an account this old that never started, needs help. */
  inactiveDays: 7,
  /** Average best score below this needs help (the pass mark). */
  passMark: PASSING_SCORE,
  /** A lesson "to reteach" scores below the pass mark or this many points below the class average. */
  reteachGap: 10,
  /** Fewer students than this: the lesson row gets a "Few students" tag. */
  fewStudents: 5,
});

export const PERFORMANCE_STATUS = Object.freeze({
  NEEDS_HELP: 'needs-help',
  NOT_STARTED: 'not-started',
  ON_TRACK: 'on-track',
  FINISHED: 'finished',
});

export const PERFORMANCE_STATUS_LABELS = Object.freeze({
  [PERFORMANCE_STATUS.NEEDS_HELP]: 'Needs help',
  [PERFORMANCE_STATUS.NOT_STARTED]: 'Not started',
  [PERFORMANCE_STATUS.ON_TRACK]: 'On track',
  [PERFORMANCE_STATUS.FINISHED]: 'Finished',
});

/** The rule in easy words, for the info tooltip. */
export const NEEDS_HELP_RULE_TEXT = 'A student needs help when the average score is below 70 (the pass mark), or there was no activity for 7 days. A student who finished everything is never flagged. A student who has not started yet is counted on their own, unless the account is 7 days old or more.';

/** Lesson mastery bands for the instructor topic mastery heatmap. */
export const MASTERY_BANDS = Object.freeze([
  { min: 85, key: 'mastered', label: 'Mastered' },
  { min: 70, key: 'proficient', label: 'Proficient' },
  { min: 55, key: 'developing', label: 'Developing' },
  { min: 0, key: 'struggling', label: 'Struggling' },
]);

/** Lesson progress statuses stored in the `progress` collection. */
export const PROGRESS_STATUS = Object.freeze({
  IN_PROGRESS: 'in-progress',
  COMPLETED: 'completed',
});

/** Computed (never stored) lesson availability states. */
export const LESSON_STATE = Object.freeze({
  LOCKED: 'locked',
  AVAILABLE: 'available',
  IN_PROGRESS: 'in-progress',
  COMPLETED: 'completed',
});

/**
 * Mock data only: the last day covered by the seeded activity data. When the mock
 * database is first created, all seeded dates are shifted so this day becomes
 * "yesterday", keeping streaks and weekly charts meaningful on any demo date.
 */
export const MOCK_SEED_ANCHOR_DAY = '2026-09-14';

/** Simulated network latency for mock services (ms). */
export const MOCK_LATENCY_MS = 180;

/** Largest image accepted by the mock media upload (bytes). */
export const MAX_MOCK_UPLOAD_BYTES = 1.5 * 1024 * 1024;
