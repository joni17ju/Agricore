/**
 * Curriculum ordering and the linear unlock rules (Proposal functional requirement:
 * "a linear, restricted module map that locks future content until all prior
 * module prerequisites are fully cleared").
 *
 * Each module has ONE mission (Table 1 of the manuscript: one game type per
 * module) with many levels: all of the module's mission documents, ordered
 * with the levels of the module's main game type first (by topic, then level
 * number) and any levels of another game type after them, as "Review
 * scenarios". Nothing is merged or deleted: each level is still its own
 * mission document with its own attempts, scores and XP.
 *
 * Rules
 * - Module 1 is open. Module N opens when Module N-1 is cleared.
 * - Inside an open module, Topic 1 is open; Topic N opens when Topic N-1 is completed.
 * - A topic is completed when the student finishes reading it (its progress
 *   record says so) or, for students who played before missions were grouped
 *   by module, when every mission level of that topic has a passed attempt.
 * - The module's mission unlocks when every topic of the module is completed.
 *   Inside it, Level 1 is open and each level opens when the one before it is
 *   passed (a passed level can always be replayed).
 * - A module is cleared when every topic is completed and every level of its
 *   mission is passed.
 */
import { LESSON_STATE, PASSING_SCORE, PROGRESS_STATUS } from '../constants/rules.js';
import { GAME_TYPE_INFO, isMainGameLevel, missionGameType, moduleMainGameType } from '../constants/gameTypes.js';
import { getBestAttemptsByMission } from './gamification.js';

export const byNumber = (key) => (a, b) => a[key] - b[key];

export function sortModules(modules) {
  return [...modules].sort(byNumber('moduleNumber'));
}

export function getModuleLessons(lessons, moduleId) {
  return lessons.filter((lesson) => lesson.moduleId === moduleId).sort(byNumber('lessonNumber'));
}

/**
 * The one rule for which levels a student can play, and so which levels count
 * anywhere: module cards, the levels screen, clearing and unlocks, dashboards,
 * reports, XP totals and previews. A level is playable when it is published;
 * an unpublished one keeps its data, attempts and XP but is hidden and never
 * counted. The server uses the same rule (backend/utils/playableMissions.js).
 */
export const isPlayableMission = (mission) => mission?.isPublished !== false;

/** The playable levels of a lesson, in level order. */
export function getLessonGameMissions(missions, lessonId) {
  return missions
    .filter((mission) => mission.lessonId === lessonId && isPlayableMission(mission))
    .sort(byNumber('levelNumber'));
}

/** All game missions of a module in topic and level order. */
export function getModuleGameMissions(missions, moduleLessons) {
  return moduleLessons.flatMap((lesson) => getLessonGameMissions(missions, lesson._id));
}

/** The source topic can be outside the student's assigned lesson list. */
export function missionSourceLesson(mission, lessonsById) {
  return lessonsById.get(String(mission.lessonId)) ?? (mission.moduleId ? {
    _id: mission.lessonId,
    moduleId: mission.moduleId,
    lessonNumber: mission.lessonNumber ?? 0,
    title: mission.lessonTitle ?? 'Topic not included in this syllabus',
  } : undefined);
}

/**
 * The module's one mission: its levels in play order (main game levels first,
 * then any level that plays another game type), each with the topic it belongs to.
 */
export function orderModuleMissionLevels(module, moduleLessons, missions) {
  const lessonById = new Map(moduleLessons.map((lesson) => [String(lesson._id), lesson]));
  const all = missions
    .filter((mission) => isPlayableMission(mission)
      && (lessonById.has(String(mission.lessonId)) || String(mission.moduleId ?? '') === String(module._id)))
    .map((mission) => ({
      mission,
      lesson: missionSourceLesson(mission, lessonById),
    }))
    .sort((a, b) => a.lesson.lessonNumber - b.lesson.lessonNumber || a.mission.levelNumber - b.mission.levelNumber);
  const main = all.filter((x) => isMainGameLevel(module, x.mission));
  const review = all.filter((x) => !isMainGameLevel(module, x.mission));
  return [...main.map((x) => ({ ...x, kind: 'main' })), ...review.map((x) => ({ ...x, kind: 'other' }))]
    .map((x, i) => ({ ...x, position: i + 1 }));
}

/** The mission's display name: "Module 4: Weed Science Mission". */
export const moduleMissionTitle = (module) => `Module ${module.moduleNumber}: ${module.title} Mission`;

/** A level's mission with its place in the module mission as its level number (for display). */
export const levelMission = (level) => ({ ...level.mission, levelNumber: level.position, storedLevelNumber: level.mission.levelNumber });

/**
 * Full curriculum tree for one student with computed lock/progress state.
 *
 * @param {object} input
 * @param {object[]} input.modules
 * @param {object[]} input.lessons
 * @param {object[]} input.missions
 * @param {object[]} input.attempts  this student's attempts
 * @param {object[]} input.progress  this student's progress records
 */
export function buildStudentCurriculum({ modules, lessons, missions, attempts, progress }) {
  const bestByMission = getBestAttemptsByMission(attempts);
  const passedMissionIds = new Set(attempts.filter((a) => a.isPassed).map((a) => a.missionId));
  const attemptedMissionIds = new Set(attempts.map((a) => a.missionId));
  const progressByLesson = new Map(progress.map((record) => [record.lessonId, record.status]));
  // 4 A's steps finished per lesson (activity, analysis, abstraction, application), for the module page rings.
  const fourAByLesson = new Map(progress.map((record) => {
    const stages = (record.fourAStages ?? []).filter((step) => step !== 'bonus');
    return [record.lessonId, { steps: stages.length, stages, xp: record.fourAXp ?? 0 }];
  }));

  const describeMission = (mission) => ({
    mission,
    isPassed: passedMissionIds.has(mission._id),
    isAttempted: attemptedMissionIds.has(mission._id),
    bestScore: bestByMission.get(mission._id)?.score ?? null,
  });

  let previousModuleCleared = true;

  return sortModules(modules).map((module) => {
    const moduleLessons = getModuleLessons(lessons, module._id);
    const moduleUnlocked = previousModuleCleared;
    let previousLessonCompleted = true;

    const lessonEntries = moduleLessons.map((lesson) => {
      const levels = getLessonGameMissions(missions, lesson._id).map(describeMission);
      const passedLevels = levels.filter((level) => level.isPassed).length;
      const storedStatus = progressByLesson.get(lesson._id);
      const isCompleted =
        storedStatus === PROGRESS_STATUS.COMPLETED || (levels.length > 0 && passedLevels === levels.length);
      const isStarted = storedStatus === PROGRESS_STATUS.IN_PROGRESS;

      let state = LESSON_STATE.LOCKED;
      if (moduleUnlocked && previousLessonCompleted) {
        if (isCompleted) state = LESSON_STATE.COMPLETED;
        else if (isStarted) state = LESSON_STATE.IN_PROGRESS;
        else state = LESSON_STATE.AVAILABLE;
      }
      previousLessonCompleted = previousLessonCompleted && isCompleted;

      return { lesson, state, levels, passedLevels, totalLevels: levels.length, fourA: fourAByLesson.get(lesson._id) ?? { steps: 0, xp: 0 } };
    });

    const completedLessons = lessonEntries.filter((entry) => entry.state === LESSON_STATE.COMPLETED).length;
    const hasLessons = moduleLessons.length > 0;
    const allLessonsCompleted = hasLessons && completedLessons === moduleLessons.length;

    // The module's one mission.
    const missionUnlocked = moduleUnlocked && allLessonsCompleted;
    let previousLevelPassed = true;
    const missionLevels = orderModuleMissionLevels(module, moduleLessons, missions).map((item) => {
      const level = { ...describeMission(item.mission), lesson: item.lesson, kind: item.kind, position: item.position };
      let state = LESSON_STATE.LOCKED;
      if (missionUnlocked && (level.isPassed || previousLevelPassed)) {
        state = level.isPassed ? LESSON_STATE.COMPLETED : level.isAttempted ? LESSON_STATE.IN_PROGRESS : LESSON_STATE.AVAILABLE;
      }
      previousLevelPassed = level.isPassed;
      return { ...level, state };
    });
    const passedLevels = missionLevels.filter((level) => level.isPassed).length;
    const totalLevels = missionLevels.length;
    const mainGameType = moduleMainGameType(module);
    const mismatched = missionLevels.filter((level) => level.kind === 'other').map((level) => missionGameType(module, level.mission));

    /*
     * A module with no lessons yet is not "cleared" — there is nothing in it
     * to clear, and counting it would inflate "n of m modules cleared" the
     * moment an instructor adds an empty module. This matches the server's
     * own findClearedModuleNumbers, which skips empty modules when awarding
     * the module badges.
     */
    const isCleared = missionUnlocked && passedLevels === totalLevels;

    let missionState = LESSON_STATE.LOCKED;
    if (missionUnlocked) {
      if (totalLevels > 0 && passedLevels === totalLevels) missionState = LESSON_STATE.COMPLETED;
      else if (missionLevels.some((level) => level.isAttempted || level.isPassed)) missionState = LESSON_STATE.IN_PROGRESS;
      else missionState = LESSON_STATE.AVAILABLE;
    }

    let state = LESSON_STATE.LOCKED;
    if (moduleUnlocked) {
      if (isCleared) state = LESSON_STATE.COMPLETED;
      else if (lessonEntries.some((entry) => entry.state !== LESSON_STATE.AVAILABLE) || missionState !== LESSON_STATE.LOCKED) state = LESSON_STATE.IN_PROGRESS;
      else state = LESSON_STATE.AVAILABLE;
    }
    /*
     * An empty module cannot be a prerequisite either: treating it as unmet
     * would lock every module after it for good, with nothing a student could
     * do about it. It passes the chain through untouched instead.
     */
    previousModuleCleared = hasLessons ? isCleared : previousModuleCleared;

    return {
      module,
      state,
      isCleared,
      // The newest change to the module or its lessons (shown to students as "Updated DATE").
      updatedAt: [module.updatedAt, ...moduleLessons.map((l) => l.updatedAt)].filter(Boolean).sort().at(-1) ?? null,
      lessons: lessonEntries,
      completedLessons,
      totalLessons: moduleLessons.length,
      passedLevels,
      totalLevels,
      progressPercent: moduleLessons.length ? Math.round((completedLessons / moduleLessons.length) * 100) : 0,
      mission: {
        title: moduleMissionTitle(module),
        mainGameType,
        gameLabel: GAME_TYPE_INFO[mainGameType]?.label ?? 'Mission',
        state: missionState,
        isUnlocked: missionUnlocked,
        levels: missionLevels,
        passedLevels,
        totalLevels,
        progressPercent: totalLevels ? Math.round((passedLevels / totalLevels) * 100) : 0,
        lessonsLeft: moduleLessons.length - completedLessons,
        // Game types of levels that are not the module's main game (shown on the same path).
        mismatchedTypes: [...new Set(mismatched)],
      },
    };
  });
}

/** The module mission entry and level of a mission, or null. */
export function findMissionLevel(curriculum, missionId) {
  for (const moduleEntry of curriculum) {
    const level = moduleEntry.mission.levels.find((item) => String(item.mission._id) === String(missionId));
    if (level) return { moduleEntry, level };
  }
  return null;
}

/**
 * The next thing the student should do: the first unfinished topic of the
 * first open module, then that module's first unpassed level. Returns null
 * when everything is cleared.
 */
export function findNextStep(curriculum) {
  for (const moduleEntry of curriculum) {
    if (moduleEntry.state === LESSON_STATE.LOCKED || moduleEntry.isCleared) continue;
    const lessonEntry = moduleEntry.lessons.find((entry) => entry.state === LESSON_STATE.AVAILABLE || entry.state === LESSON_STATE.IN_PROGRESS);
    if (lessonEntry) return { type: 'lesson', module: moduleEntry.module, lesson: lessonEntry.lesson, mission: null };
    const level = moduleEntry.mission.levels.find((item) => !item.isPassed && item.state !== LESSON_STATE.LOCKED);
    if (level) return { type: 'mission', module: moduleEntry.module, lesson: level.lesson, mission: levelMission(level) };
  }
  return null;
}

/** Whether the student may play a mission level right now. */
export function canAccessMission(curriculum, missionId) {
  const found = findMissionLevel(curriculum, missionId);
  return Boolean(found) && found.level.state !== LESSON_STATE.LOCKED;
}

export function canAccessLesson(curriculum, lessonId) {
  for (const moduleEntry of curriculum) {
    const entry = moduleEntry.lessons.find((item) => item.lesson._id === lessonId);
    if (entry) return entry.state !== LESSON_STATE.LOCKED;
  }
  return false;
}

const missionMapPath = (module) => `/student/modules/${module._id}/mission`;

/**
 * Where to go after playing a level of a module's mission: the next open
 * level, else (module cleared) the next module, else back to the level map.
 * Same shape as the other next steps: { primary, secondary, note, isCourseComplete }.
 */
export function missionNextStep(curriculum, moduleId) {
  const index = curriculum.findIndex((entry) => String(entry.module._id) === String(moduleId));
  if (index === -1) return null;
  const moduleEntry = curriculum[index];
  const { module, mission } = moduleEntry;
  const result = { primary: null, secondary: null, previous: null, note: null, isCourseComplete: false };
  const next = mission.levels.find((level) => !level.isPassed && level.state !== LESSON_STATE.LOCKED);
  if (next) {
    result.primary = { kind: 'mission', to: `/student/missions/${next.mission._id}/play`, label: `Level ${next.position}`, ariaLabel: `Play level ${next.position}: ${next.mission.scenarioData?.title ?? ''}` };
    result.secondary = { to: missionMapPath(module), label: 'Level map', ariaLabel: `${mission.title}: level map` };
    return result;
  }
  const nextModule = curriculum.slice(index + 1).find((entry) => entry.lessons.length > 0);
  if (moduleEntry.isCleared && nextModule && nextModule.state !== LESSON_STATE.LOCKED) {
    const first = nextModule.lessons[0];
    const label = `Continue to Module ${nextModule.module.moduleNumber}: ${nextModule.module.title}`;
    result.primary = { kind: 'module', to: `/student/lessons/${first.lesson._id}`, label, ariaLabel: `${label}, first topic: ${first.lesson.title}` };
    return result;
  }
  if (moduleEntry.isCleared && !nextModule) {
    result.isCourseComplete = curriculum.filter((entry) => entry.lessons.length > 0).every((entry) => entry.isCleared);
    result.primary = { kind: 'dashboard', to: '/student', label: 'Back to dashboard', ariaLabel: 'Back to dashboard' };
    result.note = result.isCourseComplete ? 'You have cleared every module of the course. Well done!' : null;
    return result;
  }
  result.primary = { kind: 'module-page', to: missionMapPath(module), label: 'Back to the level map', ariaLabel: `${mission.title}: level map` };
  result.note = `Pass every level of the ${mission.title} to unlock the next module.`;
  return result;
}

/**
 * Where a level sits in its module's mission, after an attempt: the level
 * that follows it in the mission's order (and whether the student may open
 * it now, by the same unlock rules as the level map), or that it is the last
 * level. Nothing here unlocks anything; it only reads the curriculum.
 */
export function levelNavigation(curriculum, moduleId, missionId) {
  const entry = curriculum.find((e) => String(e.module._id) === String(moduleId));
  if (!entry) return null;
  const levels = entry.mission.levels;
  const index = levels.findIndex((l) => String(l.mission._id) === String(missionId));
  if (index === -1) return null;
  const next = levels[index + 1] ?? null;
  return {
    position: levels[index].position,
    total: levels.length,
    isLast: !next,
    mapPath: missionMapPath(entry.module),
    moduleCleared: Boolean(entry.isCleared),
    next: next
      ? {
        missionId: next.mission._id,
        position: next.position,
        title: next.mission.scenarioData?.title ?? '',
        kind: next.kind,
        isUnlocked: next.state !== LESSON_STATE.LOCKED,
        to: `/student/missions/${next.mission._id}/play`,
      }
      : null,
  };
}

/**
 * The buttons at the end of a level, for every game type (one rule, read
 * from the module mission's own level order and the level map's unlock
 * states; nothing here unlocks anything):
 *
 *   - passed, another level follows: primary "Next level: <title>";
 *   - not passed: primary "Retry level"; "Next level" stays disabled with
 *     the reason, unless the level map already has it open (for example
 *     this level was passed on an earlier try);
 *   - passed and it is the module's last level: "Finish module", then
 *     "Continue to Module N: <title>" only when the module is cleared and
 *     the next module is open; otherwise "Back to modules" with what is
 *     still needed;
 *   - always: "Back to module missions" (the level map).
 *
 * Replays, levels played out of order and resumed runs all use the same
 * order: the level that follows THIS level, never "the first unpassed one".
 */
export function levelEndActions(curriculum, moduleId, missionId, isPassed) {
  const index = curriculum.findIndex((e) => String(e.module._id) === String(moduleId));
  if (index === -1) return null;
  const entry = curriculum[index];
  const levels = entry.mission.levels;
  const at = levels.findIndex((l) => String(l.mission._id) === String(missionId));
  if (at === -1) return null;
  const passed = Boolean(isPassed);
  const level = levels[at];
  const nextLevel = levels[at + 1] ?? null;
  const isLast = !nextLevel;
  const mapPath = missionMapPath(entry.module);
  const result = {
    passed,
    position: level.position,
    total: levels.length,
    isLast,
    mapPath,
    moduleCleared: Boolean(entry.isCleared),
    primary: passed ? (isLast ? 'finish' : 'next') : 'retry',
    // Passed now or on an earlier try: the replay button says "Play again".
    levelPassed: passed || Boolean(level.isPassed),
    next: null,
    finish: null,
    continueModule: null,
    backToModules: null,
    secondary: { label: 'Back to module missions', to: mapPath },
  };
  if (nextLevel) {
    const title = nextLevel.mission.scenarioData?.title ?? '';
    const open = nextLevel.state !== LESSON_STATE.LOCKED;
    const enabled = open && (passed || nextLevel.isPassed || level.isPassed);
    result.next = {
      position: nextLevel.position,
      title,
      label: title ? `Next level: ${title}` : `Next level (${nextLevel.position})`,
      to: `/student/missions/${nextLevel.mission._id}/play`,
      enabled,
      reason: enabled ? null : !passed ? `Score ${PASSING_SCORE} or more to unlock level ${nextLevel.position}.` : `Pass the earlier levels first to open level ${nextLevel.position}.`,
    };
  }
  if (passed && isLast) {
    result.finish = { label: 'Finish module', to: mapPath, state: { moduleFinished: true, moduleCleared: Boolean(entry.isCleared) } };
    const nextModule = curriculum.slice(index + 1).find((e) => e.lessons.length > 0) ?? null;
    if (entry.isCleared && nextModule && nextModule.state !== LESSON_STATE.LOCKED) {
      const first = nextModule.lessons[0];
      result.continueModule = { label: `Continue to Module ${nextModule.module.moduleNumber}: ${nextModule.module.title}`, to: `/student/lessons/${first.lesson._id}` };
    } else {
      const left = levels.filter((l) => !l.isPassed).map((l) => l.position);
      result.backToModules = {
        label: 'Back to modules',
        to: '/student/modules',
        reason: !entry.isCleared
          ? `Pass ${left.length === 1 ? `level ${left[0]}` : `levels ${left.join(', ')}`} of the ${entry.mission.title} to finish the module and unlock the next one.`
          : nextModule
            ? `Module ${nextModule.module.moduleNumber} is not open yet.`
            : 'You have finished the last module of the course. Well done!',
      };
    }
  }
  return result;
}

/**
 * What a student should do at the end of a lesson (the lesson page and the
 * result screen of older links). Shape: { primary, secondary, previous, note,
 * isCourseComplete }; never a disabled or dead action.
 *   - topic not finished yet: finish it (the lesson page offers the button);
 *   - another topic follows: the next topic;
 *   - last topic: the module's mission (it unlocks when every topic is done).
 */
export function lessonNextStep(curriculum, lessonId) {
  const modules = curriculum.filter((entry) => entry.lessons.length > 0);
  const moduleIndex = modules.findIndex((entry) => entry.lessons.some((item) => String(item.lesson._id) === String(lessonId)));
  if (moduleIndex === -1) return null;
  const moduleEntry = modules[moduleIndex];
  const { module, mission } = moduleEntry;
  const lessonIndex = moduleEntry.lessons.findIndex((item) => String(item.lesson._id) === String(lessonId));
  const lessonEntry = moduleEntry.lessons[lessonIndex];
  const nextLessonEntry = moduleEntry.lessons[lessonIndex + 1] ?? null;
  const lessonPath = (lesson) => `/student/lessons/${lesson._id}`;
  const result = { primary: null, secondary: null, previous: null, note: null, isCourseComplete: false };

  if (lessonEntry.state === LESSON_STATE.LOCKED) {
    result.primary = { kind: 'module-page', to: `/student/modules/${module._id}`, label: `Back to Module ${module.moduleNumber}`, ariaLabel: `Back to Module ${module.moduleNumber}: ${module.title}` };
    result.note = 'This topic opens once the topics before it are finished.';
    return result;
  }
  if (lessonEntry.state !== LESSON_STATE.COMPLETED) {
    result.primary = { kind: 'module-page', to: `/student/modules/${module._id}`, label: `Back to Module ${module.moduleNumber}`, ariaLabel: `Back to Module ${module.moduleNumber}: ${module.title}` };
    result.note = nextLessonEntry ? `Finish this topic to unlock ${nextLessonEntry.lesson.title}.` : `Finish this topic to unlock the ${mission.title}.`;
    return result;
  }
  if (nextLessonEntry && nextLessonEntry.state !== LESSON_STATE.LOCKED) {
    const label = `Next topic: ${nextLessonEntry.lesson.title}`;
    result.primary = { kind: 'lesson', to: lessonPath(nextLessonEntry.lesson), label, ariaLabel: label };
    return result;
  }
  if (mission.isUnlocked && mission.totalLevels > 0) {
    result.primary = { kind: 'mission', to: missionMapPath(module), label: `Open the ${mission.title}`, ariaLabel: `Open the ${mission.title}` };
    return result;
  }
  return missionNextStep(curriculum, module._id);
}

/**
 * The previous / next links in a student lesson's footer, from the curriculum
 * the unlock rules above already computed.
 *
 *   next      the next topic when it is unlocked; on a module's last topic the
 *             module's mission once it is unlocked, otherwise the next
 *             module's first topic (or, locked, what unlocks it); on the
 *             course's last topic the dashboard. Never a dead link.
 *   previous  the topic before; on a module's first topic, the previous
 *             module's last topic when it is unlocked.
 *
 * Each link: { to, title, label, ariaLabel, muted?, hint? }. Returns
 * { previous: null, next: null } for a lesson that is not in the curriculum.
 */
export function lessonFooterLinks(curriculum, lessonId) {
  const modules = curriculum.filter((entry) => entry.lessons.length > 0);
  const moduleIndex = modules.findIndex((entry) => entry.lessons.some((item) => String(item.lesson._id) === String(lessonId)));
  if (moduleIndex === -1) return { previous: null, next: null };

  const moduleEntry = modules[moduleIndex];
  const lessonIndex = moduleEntry.lessons.findIndex((item) => String(item.lesson._id) === String(lessonId));
  const isOpen = (entry) => Boolean(entry) && entry.state !== LESSON_STATE.LOCKED;
  const lessonPath = (lesson) => `/student/lessons/${lesson._id}`;
  const moduleName = (entry) => `Module ${entry.module.moduleNumber}: ${entry.module.title}`;

  let previous = null;
  if (lessonIndex > 0) {
    const entry = moduleEntry.lessons[lessonIndex - 1];
    if (isOpen(entry)) previous = { to: lessonPath(entry.lesson), title: entry.lesson.title, label: 'Previous topic', ariaLabel: `Previous topic: ${entry.lesson.title}` };
  } else if (moduleIndex > 0) {
    const previousModule = modules[moduleIndex - 1];
    const entry = previousModule.lessons.at(-1);
    if (isOpen(entry)) {
      previous = { to: lessonPath(entry.lesson), title: moduleName(previousModule), label: 'Previous module', ariaLabel: `Previous module, ${moduleName(previousModule)}: last topic, ${entry.lesson.title}` };
    }
  }

  let next = null;
  const nextLesson = moduleEntry.lessons[lessonIndex + 1];
  const nextModule = modules[moduleIndex + 1];
  const { mission } = moduleEntry;
  if (nextLesson) {
    if (isOpen(nextLesson)) next = { to: lessonPath(nextLesson.lesson), title: nextLesson.lesson.title, label: 'Next topic', ariaLabel: `Next topic: ${nextLesson.lesson.title}` };
    else next = { to: `/student/modules/${moduleEntry.module._id}`, title: nextLesson.lesson.title, label: 'Next topic', muted: true, hint: 'Finish this topic to unlock it', ariaLabel: `${nextLesson.lesson.title} is locked. Finish this topic to unlock it: go to the module` };
  } else if (mission.totalLevels > 0 && !moduleEntry.isCleared) {
    next = mission.isUnlocked
      ? { to: missionMapPath(moduleEntry.module), title: mission.title, label: 'Module mission', ariaLabel: `Open the ${mission.title}` }
      : { to: `/student/modules/${moduleEntry.module._id}`, title: mission.title, label: 'Module mission', muted: true, hint: 'Finish every topic to unlock it', ariaLabel: `The ${mission.title} is locked. Finish every topic of the module to unlock it: go to the module` };
  } else if (nextModule) {
    const first = nextModule.lessons[0];
    if (isOpen(nextModule) && isOpen(first)) {
      next = { to: lessonPath(first.lesson), title: moduleName(nextModule), label: 'Next module', ariaLabel: `Next module, ${moduleName(nextModule)}: first topic, ${first.lesson.title}` };
    } else {
      // Locked: shown muted, and it leads to what unlocks it.
      next = { to: missionMapPath(moduleEntry.module), title: moduleName(nextModule), label: 'Next module', muted: true, hint: 'Clear the module mission to unlock this module', ariaLabel: `${moduleName(nextModule)} is locked. Clear the ${mission.title} to unlock it: open the level map` };
    }
  } else {
    next = { to: '/student', title: 'Dashboard', label: 'Back to dashboard', ariaLabel: 'Back to dashboard' };
  }
  return { previous, next };
}

export function countCompletedLessons(curriculum) {
  return curriculum.reduce((sum, moduleEntry) => sum + moduleEntry.completedLessons, 0);
}
