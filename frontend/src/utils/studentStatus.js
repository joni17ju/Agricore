/**
 * The ONE rule for a student's status on every instructor page (Class Dashboard, roster,
 * performance). Pure and without imports: backend/utils/studentStatus.js and
 * frontend/src/utils/studentStatus.js are the same file, byte for byte (a test checks it).
 *
 *   FINISHED     100% of the lessons done. Never flagged.
 *   NOT STARTED  no attempt yet, and the account is less than 7 days old. Counted on its own.
 *   NEEDS HELP   not finished, and: average score below the pass mark (70), or no activity
 *                for 7 days or more, or no attempt yet with an account 7 days old or more.
 *   ON TRACK     everything else.
 */

export const PASS_MARK = 70;
export const INACTIVE_DAYS = 7;

export const STATUS = Object.freeze({
  NEEDS_HELP: 'needs-help',
  NOT_STARTED: 'not-started',
  ON_TRACK: 'on-track',
  FINISHED: 'finished',
});

export const STATUS_LABELS = Object.freeze({
  'needs-help': 'Needs help',
  'not-started': 'Not started',
  'on-track': 'On track',
  finished: 'Finished',
});

/** Order for "who first": needs help, not started, on track, finished. */
export const STATUS_ORDER = Object.freeze({ 'needs-help': 0, 'not-started': 1, 'on-track': 2, finished: 3 });

/** Buckets of the score distribution chart (student average scores). */
export const SCORE_BUCKETS = Object.freeze([
  { key: '0-59', label: '0 to 59', min: 0, max: 59 },
  { key: '60-69', label: '60 to 69', min: 60, max: 69 },
  { key: '70-79', label: '70 to 79', min: 70, max: 79 },
  { key: '80-89', label: '80 to 89', min: 80, max: 89 },
  { key: '90-100', label: '90 to 100', min: 90, max: 100 },
]);

export const plural = (n, one, many) => (n === 1 ? one : many);

/** The bucket key of a score (0 to 100), or null when there is no score. */
export function scoreBucketOf(score) {
  if (typeof score !== 'number' || Number.isNaN(score)) return null;
  const rounded = Math.round(score);
  return (SCORE_BUCKETS.find((bucket) => rounded >= bucket.min && rounded <= bucket.max) ?? SCORE_BUCKETS[0]).key;
}

/** Whole calendar days (local time) from `from` to `now`, or null without a date. */
export function calendarDaysSince(from, now = new Date()) {
  if (!from) return null;
  const start = new Date(from);
  const end = new Date(now);
  start.setHours(0, 0, 0, 0);
  end.setHours(0, 0, 0, 0);
  return Math.round((end - start) / 86400000);
}

/**
 * @param {{ totalLessons: number, progressPercent: number, attemptsCount: number,
 *           daysInactive: number|null, averageBestScore: number|null }} metrics
 * @param {{ accountCreatedAt?: string|Date|null, firstModuleNumber?: number, now?: Date }} [context]
 * @returns {{ status: string, reason: string, reasonCode: string, inactive: boolean }}
 */
export function studentStatusOf(metrics, { accountCreatedAt = null, firstModuleNumber = 1, now = new Date() } = {}) {
  if (metrics.totalLessons > 0 && metrics.progressPercent >= 100) {
    return { status: STATUS.FINISHED, reason: 'Finished every lesson', reasonCode: 'finished', inactive: false };
  }
  if (metrics.attemptsCount === 0) {
    const age = calendarDaysSince(accountCreatedAt, now);
    if (age !== null && age >= INACTIVE_DAYS) {
      return { status: STATUS.NEEDS_HELP, reason: `Has not started Module ${firstModuleNumber}`, reasonCode: 'never-started', inactive: true };
    }
    return { status: STATUS.NOT_STARTED, reason: `Has not started Module ${firstModuleNumber}`, reasonCode: 'not-started', inactive: false };
  }
  if (metrics.daysInactive !== null && metrics.daysInactive >= INACTIVE_DAYS) {
    return { status: STATUS.NEEDS_HELP, reason: `No activity for ${metrics.daysInactive} ${plural(metrics.daysInactive, 'day', 'days')}`, reasonCode: 'inactive', inactive: true };
  }
  if (metrics.averageBestScore !== null && metrics.averageBestScore < PASS_MARK) {
    return { status: STATUS.NEEDS_HELP, reason: `Average score ${metrics.averageBestScore}%`, reasonCode: 'low-score', inactive: false };
  }
  return { status: STATUS.ON_TRACK, reason: 'Doing well', reasonCode: 'on-track', inactive: false };
}
