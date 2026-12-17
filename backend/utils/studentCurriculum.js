import { Mission, MissionAttempt, Module, Progress, Lesson } from '../models/index.js';
import { PLAYABLE } from './playableMissions.js';
import { hiddenMissionIds } from './gameSettings.js';
import { httpError } from './http.js';
import { studentSyllabusScope } from './studentSyllabus.js';

const MAIN_GAMES = {
  1: 'decision-making',
  2: 'identification',
  3: 'matching',
  4: 'drag-and-drop',
  5: 'strategy-management',
};

const GAME_FAMILIES = {
  identification: ['identification', 'inspection', 'plant-clinic'],
  matching: ['matching', 'pest-identification'],
  'drag-and-drop': ['drag-and-drop', 'photo-labelling'],
  'strategy-management': ['strategy-management', 'ipm-farm'],
};

const gameTypeOf = (module, mission) => mission.gameType ?? module.gameType;
const isMainGameLevel = (module, mission) =>
  (GAME_FAMILIES[MAIN_GAMES[module.moduleNumber] ?? module.gameType] ?? [MAIN_GAMES[module.moduleNumber] ?? module.gameType])
    .includes(gameTypeOf(module, mission));

function sortByLessonAndLevel(missions, lessonsById) {
  return [...missions].sort((a, b) => {
    const lessonA = lessonsById.get(String(a.lessonId));
    const lessonB = lessonsById.get(String(b.lessonId));
    return (lessonA?.lessonNumber ?? 0) - (lessonB?.lessonNumber ?? 0) || a.levelNumber - b.levelNumber;
  });
}

/**
 * Server-side counterpart of frontend/src/utils/curriculum.js. A lesson or
 * Mission is only reachable when its prior curriculum requirements are met.
 */
export async function getStudentCurriculumState(student) {
  const [allModules, allLessons, missionRows, attempts, progress, syllabus] = await Promise.all([
    Module.find().sort({ moduleNumber: 1 }).lean(),
    Lesson.find({ isPublished: { $ne: false } }).sort({ moduleId: 1, lessonNumber: 1 }).lean(),
    Mission.find(PLAYABLE).lean(),
    MissionAttempt.find({ studentId: student._id }).select('missionId isPassed').lean(),
    Progress.find({ studentId: student._id }).select('lessonId status').lean(),
    studentSyllabusScope(student),
  ]);
  const modules = syllabus ? allModules.filter((module) => syllabus.moduleIds.has(String(module._id))) : allModules;
  const lessons = syllabus ? allLessons.filter((lesson) => syllabus.lessonIds.has(String(lesson._id))) : allLessons;
  const allLessonsById = new Map(allLessons.map((lesson) => [String(lesson._id), lesson]));
  const hidden = await hiddenMissionIds(student.sectionId);
  const missions = missionRows.filter((mission) => {
    const source = allLessonsById.get(String(mission.lessonId));
    return !hidden.has(String(mission._id)) && source && (!syllabus || syllabus.moduleIds.has(String(source.moduleId)));
  });
  const lessonsById = allLessonsById;
  const modulesById = new Map(modules.map((module) => [String(module._id), module]));
  const passed = new Set(attempts.filter((attempt) => attempt.isPassed).map((attempt) => String(attempt.missionId)));
  const completed = new Map(progress.map((record) => [String(record.lessonId), record.status === 'completed']));

  const { accessibleLessons, accessibleMissions } = curriculumChain({ modules, lessons, missions, lessonsById, passed, completed });
  return { accessibleLessons, accessibleMissions, lessonsById, modulesById };
}

/**
 * The unlock chain, pure: which lessons and levels a student can reach, which lessons count as
 * done (done AND reachable, the same as the frontend's LESSON_STATE.COMPLETED) and which modules are
 * cleared. `modules` must be in module order. `passed` holds passed mission ids, `completed` maps a
 * lesson id to true when its progress row is completed. Used by the gate and the Class Dashboard.
 */
export function curriculumChain({ modules, lessons, missions, lessonsById, passed, completed }) {
  const lessonsByModule = new Map(modules.map((module) => [String(module._id), []]));
  for (const lesson of lessons) {
    if (lessonsByModule.has(String(lesson.moduleId))) lessonsByModule.get(String(lesson.moduleId)).push(lesson);
  }
  const missionsByLesson = new Map();
  for (const mission of missions) {
    const key = String(mission.lessonId);
    if (!missionsByLesson.has(key)) missionsByLesson.set(key, []);
    missionsByLesson.get(key).push(mission);
  }
  for (const items of missionsByLesson.values()) items.sort((a, b) => a.levelNumber - b.levelNumber);

  let previousModuleCleared = true;
  const accessibleLessons = new Set();
  const accessibleMissions = new Set();
  const completedLessons = new Set();
  const moduleStates = [];

  for (const module of modules) {
    const moduleLessons = lessonsByModule.get(String(module._id)) ?? [];
    const moduleUnlocked = previousModuleCleared;
    let previousLessonCompleted = true;
    const lessonCompletion = new Map();
    let completedInModule = 0;
    for (const lesson of moduleLessons) {
      const lessonLevels = missionsByLesson.get(String(lesson._id)) ?? [];
      const passedLevels = lessonLevels.filter((mission) => passed.has(String(mission._id))).length;
      const isCompleted = completed.get(String(lesson._id)) === true || (lessonLevels.length > 0 && passedLevels === lessonLevels.length);
      if (moduleUnlocked && previousLessonCompleted) {
        accessibleLessons.add(String(lesson._id));
        if (isCompleted) { completedLessons.add(String(lesson._id)); completedInModule += 1; }
      }
      lessonCompletion.set(String(lesson._id), isCompleted);
      previousLessonCompleted = previousLessonCompleted && isCompleted;
    }

    const hasLessons = moduleLessons.length > 0;
    const missionUnlocked = moduleUnlocked && hasLessons && moduleLessons.every((lesson) => lessonCompletion.get(String(lesson._id)));
    const allModuleLevels = sortByLessonAndLevel(
      missions.filter((mission) => String(lessonsById.get(String(mission.lessonId))?.moduleId) === String(module._id)),
      lessonsById,
    );
    const main = allModuleLevels.filter((mission) => isMainGameLevel(module, mission));
    const review = allModuleLevels.filter((mission) => !isMainGameLevel(module, mission));
    const orderedLevels = [...main, ...review];
    let previousLevelPassed = true;
    for (const mission of orderedLevels) {
      const isPassed = passed.has(String(mission._id));
      if (missionUnlocked && (isPassed || previousLevelPassed)) accessibleMissions.add(String(mission._id));
      previousLevelPassed = isPassed;
    }
    const allLevelsPassed = orderedLevels.every((mission) => passed.has(String(mission._id)));
    const isCleared = missionUnlocked && allLevelsPassed;
    moduleStates.push({
      moduleId: String(module._id),
      totalLessons: moduleLessons.length,
      completedLessons: completedInModule,
      totalLevels: orderedLevels.length,
      passedLevels: orderedLevels.filter((mission) => passed.has(String(mission._id))).length,
      isCleared: hasLessons && isCleared,
      isUnlocked: moduleUnlocked,
    });
    previousModuleCleared = hasLessons ? isCleared : previousModuleCleared;
  }

  return { accessibleLessons, accessibleMissions, completedLessons, modules: moduleStates };
}

export async function assertStudentLessonAccessible(student, lessonId) {
  const state = await getStudentCurriculumState(student);
  if (!state.accessibleLessons.has(String(lessonId))) {
    throw httpError(403, 'This topic is locked. Complete the previous topic first.');
  }
  return state;
}

export async function assertStudentMissionAccessible(student, missionId) {
  const state = await getStudentCurriculumState(student);
  if (!state.accessibleMissions.has(String(missionId))) {
    throw httpError(403, 'This Mission level is locked. Complete the required topics and previous levels first.');
  }
  return state;
}
