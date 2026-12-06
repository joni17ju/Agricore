/**
 * The Bug Lab (Module 3) speed bonus. The server is the judge: elapsed time is
 * measured from the session's timerStartedAt to the moment of submit, never
 * taken from the browser. frontend/src/utils/speedBonus.js is a copy for the
 * clock and meter only (a test keeps the two equal).
 *
 * - The time limit is the level's timeLimitSeconds, or 90 seconds a specimen.
 * - speedFactor is 1 up to 40% of the limit, falls in a straight line to 0 at
 *   the limit, and stays 0 after it.
 * - XP for a run is the accuracy XP (maxXP x score / 100) times
 *   (0.8 + 0.2 x speedFactor): a perfect slow run earns 80%, a perfect fast
 *   run 100%. The score and the pass mark use accuracy only, so being slow
 *   can never fail a student.
 */
export const SECONDS_PER_SPECIMEN = 90;
export const FULL_BONUS_SHARE = 0.4;
export const BASE_SHARE = 0.8;
export const BONUS_SHARE = 0.2;

export function timeLimitOf(data) {
  const set = Number(data?.timeLimitSeconds);
  if (Number.isFinite(set) && set > 0) return Math.round(set);
  const specimens = Array.isArray(data?.specimens) ? data.specimens.length : 0;
  return Math.max(1, specimens) * SECONDS_PER_SPECIMEN;
}

export function speedFactor(elapsedSeconds, limitSeconds) {
  const limit = Number(limitSeconds);
  const t = Math.max(0, Number(elapsedSeconds) || 0);
  if (!(limit > 0)) return 0;
  if (t <= FULL_BONUS_SHARE * limit) return 1;
  if (t >= limit) return 0;
  return (limit - t) / ((1 - FULL_BONUS_SHARE) * limit);
}

/** The XP split of one run: accuracy XP, speed bonus XP and their total (before the improvement-only rule). */
export function speedXp({ maxXP, score, factor }) {
  const full = (Number(maxXP) * Number(score)) / 100;
  const totalXP = Math.round(full * (BASE_SHARE + BONUS_SHARE * factor));
  const accuracyXP = Math.round(full * BASE_SHARE);
  return { accuracyXP, speedBonusXP: Math.max(0, totalXP - accuracyXP), totalXP };
}
