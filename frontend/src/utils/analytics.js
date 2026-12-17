/**
 * Instructor analytics derived from attempts and progress.
 * All functions are pure and take already-loaded records.
 */
import { MASTERY_BANDS, PERFORMANCE_RULES, PERFORMANCE_STATUS } from '../constants/rules.js';
import { countCompletedLessons } from './curriculum.js';
import {
  calculateLevel,
  calculateStreak,
  calculateTotalXP,
  daysSince,
  getBestAttemptsByMission,
  getLastActiveAt,
} from './gamification.js';

export function average(values) {
  const valid = values.filter((value) => typeof value === 'number' && !Number.isNaN(value));
  if (valid.length === 0) return null;
  return valid.reduce((sum, value) => sum + value, 0) / valid.length;
}

const roundOrNull = (value) => (value === null ? null : Math.round(value));

export function getMasteryBand(score) {
  if (score === null) return null;
  return MASTERY_BANDS.find((band) => score >= band.min);
}

/**
 * Per-student metrics used by the dashboards, roster and performance pages.
 *
 * @param {object} input
 * @param {object[]} input.attempts  the student's attempts
 * @param {object[]} input.curriculum  buildStudentCurriculum result for the student
 * @param {Map<string, object>} input.missionsById
 * @param {Date} input.now
 */
export function computeStudentMetrics({ attempts, curriculum, missionsById, now = new Date() }) {
  const totalXP = calculateTotalXP(attempts);
  const totalLessons = curriculum.reduce((sum, entry) => sum + entry.totalLessons, 0);
  const completedLessons = countCompletedLessons(curriculum);
  const bestAttempts = [...getBestAttemptsByMission(attempts).values()];

  let weightedSum = 0;
  let weightTotal = 0;
  const lessonScores = new Map();
  for (const attempt of bestAttempts) {
    const mission = missionsById.get(attempt.missionId);
    if (!mission) continue;
    weightedSum += attempt.score * mission.maxXP;
    weightTotal += mission.maxXP;
    const scores = lessonScores.get(mission.lessonId) ?? [];
    scores.push(attempt.score);
    lessonScores.set(mission.lessonId, scores);
  }

  let bestLesson = null;
  for (const [lessonId, scores] of lessonScores) {
    const score = Math.round(average(scores));
    if (!bestLesson || score > bestLesson.score) bestLesson = { lessonId, score };
  }

  const lastActiveAt = getLastActiveAt(attempts);

  return {
    totalXP,
    ...calculateLevel(totalXP),
    streak: calculateStreak(attempts, now),
    completedLessons,
    totalLessons,
    progressPercent: totalLessons ? Math.round((completedLessons / totalLessons) * 100) : 0,
    averageBestScore: roundOrNull(average(bestAttempts.map((a) => a.score))),
    overallWeightedScore: weightTotal ? Math.round(weightedSum / weightTotal) : null,
    timeSpentSeconds: attempts.reduce((sum, attempt) => sum + attempt.timeSpentSeconds, 0),
    attemptsCount: attempts.length,
    lessonsAttempted: lessonScores.size,
    bestLesson,
    lastActiveAt,
    daysInactive: daysSince(lastActiveAt, now),
  };
}

/**
 * Only what students can really see: modules that are not archived and have at least one
 * published lesson, and only those published lessons. A placeholder module ("testing") is left out too.
 */
const PLACEHOLDER_TITLE = /^\s*(test|testing|sample|placeholder)\b/i;
export function publishedCourse(course) {
  const lessons = course.lessons.filter((lesson) => lesson.isPublished !== false && lesson.isArchived !== true);
  const withLessons = new Set(lessons.map((lesson) => String(lesson.moduleId)));
  const modules = course.modules.filter((module) => module.isArchived !== true && withLessons.has(String(module._id)) && !PLACEHOLDER_TITLE.test(module.title ?? ''));
  const keep = new Set(modules.map((module) => String(module._id)));
  const keptLessons = lessons.filter((lesson) => keep.has(String(lesson.moduleId)));
  const keptLessonIds = new Set(keptLessons.map((lesson) => String(lesson._id)));
  const missions = course.missions.filter((mission) => keptLessonIds.has(String(mission.lessonId)));
  return {
    ...course,
    modules,
    lessons: keptLessons,
    missions,
    modulesById: new Map(modules.map((m) => [m._id, m])),
    lessonsById: new Map(keptLessons.map((l) => [l._id, l])),
    missionsById: new Map(missions.map((m) => [m._id, m])),
  };
}

const plural = (n, one, many) => (n === 1 ? one : many);

/**
 * The ONE rule for the status of a student. Every instructor page reads this result.
 *
 * @param {object} metrics  from computeStudentMetrics
 * @param {{ accountCreatedAt?: string|Date|null, firstModuleNumber?: number, now?: Date }} [context]
 * @returns {{ status: string, reason: string, reasonCode: string, inactive: boolean }}
 */
export function studentStatusOf(metrics, { accountCreatedAt = null, firstModuleNumber = 1, now = new Date() } = {}) {
  const { inactiveDays, passMark } = PERFORMANCE_RULES;
  if (metrics.totalLessons > 0 && metrics.progressPercent >= 100) {
    return { status: PERFORMANCE_STATUS.FINISHED, reason: 'Finished every lesson', reasonCode: 'finished', inactive: false };
  }
  if (metrics.attemptsCount === 0) {
    const age = accountCreatedAt ? daysSince(accountCreatedAt, now) : null;
    const reason = `Has not started Module ${firstModuleNumber}`;
    return age !== null && age >= inactiveDays
      ? { status: PERFORMANCE_STATUS.NEEDS_HELP, reason, reasonCode: 'never-started', inactive: true }
      : { status: PERFORMANCE_STATUS.NOT_STARTED, reason, reasonCode: 'not-started', inactive: false };
  }
  if (metrics.daysInactive !== null && metrics.daysInactive >= inactiveDays) {
    return { status: PERFORMANCE_STATUS.NEEDS_HELP, reason: `No activity for ${metrics.daysInactive} ${plural(metrics.daysInactive, 'day', 'days')}`, reasonCode: 'inactive', inactive: true };
  }
  if (metrics.averageBestScore !== null && metrics.averageBestScore < passMark) {
    return { status: PERFORMANCE_STATUS.NEEDS_HELP, reason: `Average score ${metrics.averageBestScore}%`, reasonCode: 'low-score', inactive: false };
  }
  return { status: PERFORMANCE_STATUS.ON_TRACK, reason: 'Doing well', reasonCode: 'on-track', inactive: false };
}

/** Status only (kept for older callers). */
export const determinePerformanceStatus = (metrics, context) => studentStatusOf(metrics, context).status;

/** Order for "who first": needs help (worst first), then not started, on track, finished. */
const STATUS_ORDER = { [PERFORMANCE_STATUS.NEEDS_HELP]: 0, [PERFORMANCE_STATUS.NOT_STARTED]: 1, [PERFORMANCE_STATUS.ON_TRACK]: 2, [PERFORMANCE_STATUS.FINISHED]: 3 };
export function comparePriority(a, b) {
  return STATUS_ORDER[a.status] - STATUS_ORDER[b.status]
    || (b.metrics.daysInactive ?? 0) - (a.metrics.daysInactive ?? 0)
    || (a.metrics.averageBestScore ?? 101) - (b.metrics.averageBestScore ?? 101)
    || a.student.lastName.localeCompare(b.student.lastName);
}

/**
 * Average best score per lesson across a group of students (topic mastery heatmap).
 *
 * @param {object} input
 * @param {object[]} input.lessons
 * @param {object[]} input.missions
 * @param {object[]} input.attempts  attempts of the students in the group
 */
export function computeLessonMastery({ lessons, missions, attempts }) {
  const lessonByMission = new Map(
    missions.map((mission) => [mission._id, mission.lessonId]),
  );

  // Best score per student per mission, grouped by lesson.
  const bestByStudentMission = new Map();
  const firstAttempt = new Map();
  for (const attempt of attempts) {
    if (!lessonByMission.has(attempt.missionId)) continue;
    const key = `${attempt.studentId}|${attempt.missionId}`;
    const current = bestByStudentMission.get(key);
    if (!current || attempt.score > current.score) bestByStudentMission.set(key, attempt);
    const first = firstAttempt.get(key);
    if (!first || attempt.attemptedAt < first.attemptedAt) firstAttempt.set(key, attempt);
  }

  return lessons.map((lesson) => {
    const best = [...bestByStudentMission.values()].filter((a) => lessonByMission.get(a.missionId) === lesson._id);
    const firsts = [...firstAttempt.values()].filter((a) => lessonByMission.get(a.missionId) === lesson._id);
    const averageScore = roundOrNull(average(best.map((a) => a.score)));
    return {
      lessonId: lesson._id,
      moduleId: lesson.moduleId,
      lessonNumber: lesson.lessonNumber,
      title: lesson.title,
      averageScore,
      firstAttemptPassRate: firsts.length
        ? Math.round((firsts.filter((a) => a.isPassed).length / firsts.length) * 100)
        : null,
      studentsAttempted: new Set(best.map((a) => a.studentId)).size,
      band: getMasteryBand(averageScore),
      // Per level, numbers only (no questions and no answers): where students struggled inside the lesson.
      levels: missions
        .filter((mission) => mission.lessonId === lesson._id)
        .sort((x, y) => (x.levelNumber ?? 0) - (y.levelNumber ?? 0))
        .map((mission) => {
          const bests = best.filter((a) => a.missionId === mission._id);
          const firstTries = firsts.filter((a) => a.missionId === mission._id);
          return {
            missionId: mission._id,
            levelNumber: mission.levelNumber,
            students: bests.length,
            averageScore: roundOrNull(average(bests.map((a) => a.score))),
            firstTryPassRate: firstTries.length ? Math.round((firstTries.filter((a) => a.isPassed).length / firstTries.length) * 100) : null,
          };
        }),
    };
  });
}

/**
 * "Lessons to reteach": lessons below the pass mark, or 10 points below the class average.
 * When there are none, `watchList` holds the 3 lowest lessons.
 */
export function findLessonsToReteach(lessonMastery) {
  const scored = lessonMastery.filter((entry) => entry.averageScore !== null);
  const classAverage = average(scored.map((entry) => entry.averageScore));
  const lowFirst = (a, b) => a.averageScore - b.averageScore || (a.firstAttemptPassRate ?? 0) - (b.firstAttemptPassRate ?? 0);
  const reteach = scored
    .filter((entry) => entry.averageScore < PERFORMANCE_RULES.passMark || (classAverage !== null && entry.averageScore <= classAverage - PERFORMANCE_RULES.reteachGap))
    .sort(lowFirst)
    .slice(0, 5);
  return { reteach, watchList: reteach.length ? [] : [...scored].sort(lowFirst).slice(0, 3) };
}

/** Share of students (0–100) who have cleared each module. */
export function computeModuleCompletionRates(curricula) {
  if (curricula.length === 0) return [];
  return curricula[0].map((moduleEntry, index) => ({
    moduleId: moduleEntry.module._id,
    moduleNumber: moduleEntry.module.moduleNumber,
    title: moduleEntry.module.title,
    completionRate: Math.round((curricula.filter((c) => c[index].isCleared).length / curricula.length) * 100),
    clearedCount: curricula.filter((c) => c[index].isCleared).length,
    studentCount: curricula.length,
  }));
}
