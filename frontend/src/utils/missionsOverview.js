import { LESSON_STATE } from '../constants/rules.js';
import { PLAY_AGAIN } from './playLabel.js';

/*
 * The Missions page, worked out from the same curriculum data as before (one mission per
 * module, with its levels). Nothing here changes an unlock or a score; it only decides what
 * to show.
 */

export const levelName = (level) => level.mission?.scenarioData?.title || `Level ${level.position}`;
export const playPath = (level) => `/student/missions/${level.mission._id}/play`;
export const missionPath = (group) => `/student/modules/${group.module._id}/mission`;

const hasLevels = (group) => group.mission.totalLevels > 0;
const isCleared = (group) => hasLevels(group) && group.mission.state === LESSON_STATE.COMPLETED;
const isLocked = (group) => group.moduleState === LESSON_STATE.LOCKED || group.mission.state === LESSON_STATE.LOCKED;

/** The level to play next in a mission: the first one open and not passed. */
export function currentLevel(group) {
  if (isLocked(group)) return null;
  return group.mission.levels.find((level) => level.state === LESSON_STATE.AVAILABLE || level.state === LESSON_STATE.IN_PROGRESS) ?? null;
}

/** "Missions cleared 2 of 5 | Levels passed 12 of 25". */
export function missionsSummary(groups) {
  const withLevels = groups.filter(hasLevels);
  return {
    missionsCleared: withLevels.filter(isCleared).length,
    missionsTotal: withLevels.length,
    levelsPassed: withLevels.reduce((n, g) => n + g.mission.passedLevels, 0),
    levelsTotal: withLevels.reduce((n, g) => n + g.mission.totalLevels, 0),
  };
}

/** The Next up card: the next level to play, everything cleared, or nothing open right now. */
export function nextUp(groups) {
  const withLevels = groups.filter(hasLevels);
  if (withLevels.length && withLevels.every(isCleared)) return { kind: 'all-cleared' };
  for (const group of withLevels) {
    const level = currentLevel(group);
    if (level) return { kind: 'play', group, level };
  }
  return { kind: 'none' };
}

/** How a mission card shows: cleared (a short row), locked (gray with the reason) or open. */
export function missionView(group) {
  if (isCleared(group)) return 'cleared';
  if (isLocked(group)) return 'locked';
  return 'open';
}

/** The one main button of a mission card. */
export function missionAction(group) {
  const view = missionView(group);
  if (view === 'locked') return null;
  if (view === 'cleared') return { label: PLAY_AGAIN, icon: 'refresh', to: missionPath(group) };
  const level = currentLevel(group);
  if (!level) return { label: 'See the levels', icon: 'target', to: missionPath(group) };
  const started = group.mission.levels.some((l) => l.isPassed || l.isAttempted);
  return { label: started ? `Continue: Level ${level.position}` : 'Start', icon: 'play', to: playPath(level) };
}

/** Each level node on the path: done (a check), current (a ring), open or locked (a lock). */
export function levelNodes(group) {
  const current = currentLevel(group);
  return group.mission.levels.map((level) => ({
    level,
    name: levelName(level),
    state: level.isPassed ? 'done' : current && level === current ? 'current' : level.state === LESSON_STATE.LOCKED ? 'locked' : 'open',
  }));
}

/** The best score of a mission: the average of the best score on each level played. */
export function bestScore(group) {
  const scores = group.mission.levels.map((l) => l.bestScore).filter((s) => s !== null && s !== undefined);
  return scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
}

/** Why a mission is locked, in plain words, with where to go. */
export function lockReason(group, groups) {
  const n = group.module.moduleNumber;
  if (group.moduleState === LESSON_STATE.LOCKED) {
    const before = groups.find((g) => g.module.moduleNumber === n - 1);
    return { text: `Clear Module ${n - 1} first to unlock Module ${n}.`, link: before ? { label: `Go to Module ${n - 1}`, to: `/student/modules/${before.module._id}` } : null };
  }
  return {
    text: `Finish all topics of Module ${n} to unlock.`,
    progress: `${group.completedLessons} of ${group.totalLessons} topics done`,
    link: { label: `Go to Module ${n}`, to: `/student/modules/${group.module._id}` },
  };
}
