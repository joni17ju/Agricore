/**
 * "Continue reading" for the student dashboard: one summary per module, the
 * Continue target and the next mission to play. Pure: it works on rows the
 * dashboard already loaded (published lessons and visible levels only).
 * The states are explained in docs/student-dashboard.md.
 */
import { isLessonRead } from './missionGate.js';

export const MODULE_STATES = Object.freeze({ NOT_STARTED: 'not-started', IN_PROGRESS: 'in-progress', COMPLETED: 'completed' });
export const MISSION_LOCKED_MESSAGE = 'Read the whole module to unlock';
export const POSITION_STAGES = Object.freeze(['activity', 'analysis', 'abstraction', 'application']);

const id = (value) => String(value);
const latest = (...dates) => dates.filter(Boolean).map((d) => new Date(d)).sort((a, b) => b - a)[0] ?? null;

/** A saved reading position of a progress row, or null. */
export function savedPosition(row) {
  if (!row?.lastStage || !POSITION_STAGES.includes(row.lastStage)) return null;
  return { stage: row.lastStage, at: row.lastStageAt ?? null };
}

export function continueReading({ modules, lessons, missions, attempts, progress }) {
  const progressBy = new Map(progress.map((row) => [id(row.lessonId), row]));
  const passed = new Set(attempts.filter((a) => a.isPassed).map((a) => id(a.missionId)));
  const attemptsBy = new Map();
  for (const attempt of attempts) {
    const list = attemptsBy.get(id(attempt.missionId)) ?? [];
    list.push(attempt);
    attemptsBy.set(id(attempt.missionId), list);
  }

  const summaries = [];
  for (const module of modules) {
    const own = lessons.filter((l) => id(l.moduleId) === id(module._id)).sort((a, b) => a.lessonNumber - b.lessonNumber);
    if (own.length === 0) continue; // a module with no published lesson does not count
    const lessonIds = new Set(own.map((l) => id(l._id)));
    const levels = missions
      .filter((m) => lessonIds.has(id(m.lessonId)))
      .sort((a, b) => (a.lessonNumber ?? 0) - (b.lessonNumber ?? 0) || a.levelNumber - b.levelNumber);
    const unread = own.filter((l) => !isLessonRead(l, progressBy.get(id(l._id))));
    const lessonsRead = own.length - unread.length;
    const levelsPassed = levels.filter((m) => passed.has(id(m._id))).length;
    const rows = own.map((l) => progressBy.get(id(l._id))).filter(Boolean);
    const lastActivity = latest(
      ...rows.map((r) => r.lastStageAt ?? r.updatedAt),
      ...levels.flatMap((m) => (attemptsBy.get(id(m._id)) ?? []).map((a) => a.attemptedAt)),
    );
    const started = rows.length > 0 || lastActivity !== null;
    const done = unread.length === 0 && levelsPassed === levels.length;
    const state = done ? MODULE_STATES.COMPLETED : started ? MODULE_STATES.IN_PROGRESS : MODULE_STATES.NOT_STARTED;
    const next = unread[0] ?? null;
    const nextLevelIndex = levels.findIndex((m) => !passed.has(id(m._id)));
    // Best score of a level, and of the whole module (null before any try).
    const bestOf = (missionsList) => {
      const scores = missionsList.flatMap((m) => (attemptsBy.get(id(m._id)) ?? []).map((a) => Number(a.score))).filter(Number.isFinite);
      return scores.length ? Math.max(...scores) : null;
    };
    let mission;
    if (levels.length === 0) mission = { state: 'none', passed: 0, total: 0 };
    else if (unread.length > 0) mission = { state: 'locked', passed: levelsPassed, total: levels.length, message: MISSION_LOCKED_MESSAGE };
    else if (nextLevelIndex === -1) mission = { state: 'cleared', passed: levelsPassed, total: levels.length };
    else {
      const level = levels[nextLevelIndex];
      mission = {
        state: 'open',
        passed: levelsPassed,
        total: levels.length,
        next: {
          missionId: id(level._id),
          level: nextLevelIndex + 1,
          title: level.scenarioData?.title ?? `Level ${nextLevelIndex + 1}`,
          practices: level.lessonTitle ?? null,
          xp: level.maxXP ?? 0,
          gameType: level.gameType ?? null,
          levelsTotal: levels.length,
          levelsPassed,
          bestScore: bestOf([level]),
        },
      };
    }
    summaries.push({
      moduleId: id(module._id),
      moduleNumber: module.moduleNumber,
      title: module.title,
      coverImage: module.coverImage ?? null,
      lessonsRead,
      lessonsTotal: own.length,
      levelsPassed,
      levelsTotal: levels.length,
      bestScore: bestOf(levels),
      state,
      nextLesson: next ? { lessonId: id(next._id), title: next.title, lessonNumber: next.lessonNumber, position: savedPosition(progressBy.get(id(next._id))) } : null,
      firstLesson: { lessonId: id(own[0]._id), title: own[0].title },
      lastActivity,
      mission,
    });
  }

  const byRecent = (a, b) => new Date(b.lastActivity ?? 0) - new Date(a.lastActivity ?? 0) || a.moduleNumber - b.moduleNumber;
  const inProgress = summaries.filter((m) => m.state === MODULE_STATES.IN_PROGRESS).sort(byRecent);
  const notStarted = summaries.filter((m) => m.state === MODULE_STATES.NOT_STARTED).sort((a, b) => a.moduleNumber - b.moduleNumber);
  const completed = summaries.filter((m) => m.state === MODULE_STATES.COMPLETED).sort((a, b) => a.moduleNumber - b.moduleNumber);

  // The Continue target: the most recent unfinished module, else the first not started one.
  let target = null;
  const focus = inProgress[0] ?? notStarted[0] ?? null;
  const isNew = summaries.length > 0 && inProgress.length === 0 && completed.length === 0;
  if (focus) {
    if (focus.nextLesson) {
      target = {
        kind: isNew ? 'start' : 'lesson',
        moduleId: focus.moduleId,
        moduleNumber: focus.moduleNumber,
        lessonId: focus.nextLesson.lessonId,
        title: focus.nextLesson.title,
        stage: focus.nextLesson.position?.stage ?? null,
      };
    } else if (focus.mission.state === 'open') {
      target = { kind: 'mission', moduleId: focus.moduleId, moduleNumber: focus.moduleNumber, missionId: focus.mission.next.missionId, title: focus.mission.next.title, stage: null };
    }
  }
  if (!target && summaries.length > 0) {
    const first = [...summaries].sort((a, b) => a.moduleNumber - b.moduleNumber)[0];
    target = { kind: 'review', moduleId: first.moduleId, moduleNumber: first.moduleNumber, lessonId: first.firstLesson.lessonId, title: first.firstLesson.title, stage: null };
  }

  // Next mission: the first open level in module order; else why it is locked; else all cleared.
  const ordered = [...summaries].sort((a, b) => a.moduleNumber - b.moduleNumber);
  const open = ordered.find((m) => m.mission.state === 'open');
  let nextMission;
  if (open) nextMission = { state: 'open', moduleId: open.moduleId, moduleNumber: open.moduleNumber, moduleTitle: open.title, ...open.mission.next };
  else {
    const locked = ordered.find((m) => m.mission.state === 'locked');
    if (locked) {
      nextMission = {
        state: 'locked',
        moduleId: locked.moduleId,
        moduleNumber: locked.moduleNumber,
        moduleTitle: locked.title,
        message: MISSION_LOCKED_MESSAGE,
        lessonsLeft: locked.lessonsTotal - locked.lessonsRead,
        nextLesson: locked.nextLesson ? { lessonId: locked.nextLesson.lessonId, title: locked.nextLesson.title, stage: locked.nextLesson.position?.stage ?? null } : null,
      };
    } else {
      const suggestion = ordered.find((m) => m.state !== MODULE_STATES.COMPLETED) ?? null;
      // The best score of each module with levels, for the "all cleared" card.
      const highlights = ordered.filter((m) => m.levelsTotal > 0 && m.bestScore !== null).map((m) => ({ moduleNumber: m.moduleNumber, title: m.title, bestScore: m.bestScore }));
      nextMission = { state: 'cleared', highlights, suggestion: suggestion ? { moduleId: suggestion.moduleId, moduleNumber: suggestion.moduleNumber, title: suggestion.title } : null };
    }
  }

  return { modules: [...inProgress, ...notStarted, ...completed], isNew, continueTarget: target, nextMission };
}
