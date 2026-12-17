/**
 * Performance analytics for instructors (Proposal Figs 24, 27) and the
 * instructor overview.
 */
import { BADGES_BY_CODE } from '../constants/badges.js';
import { ROLES } from '../constants/roles.js';
import { PASSING_SCORE, PERFORMANCE_STATUS } from '../constants/rules.js';
import {
  average,
  computeLessonMastery,
  computeModuleCompletionRates,
  computeStudentMetrics,
  comparePriority,
  publishedCourse,
  findLessonsToReteach,
  studentStatusOf,
} from '../utils/analytics.js';
import { buildStudentCurriculum } from '../utils/curriculum.js';
import { isBlank } from '../utils/validation.js';
import { api } from './apiClient.js';
import {
  fullName,
  getCourse,
  getMissionContext,
  getSectionStudents,
  getStudentActivity,
  requireInstructorSection,
  requireUser,
} from './serviceContext.js';

/**
 * Every student's attempts and progress in two requests, grouped by student.
 *
 * This used to be two requests per student (eighty for a class of forty),
 * each waiting its turn on the network. Instructors may read all records, so
 * the lists are fetched whole and split here.
 */
async function loadActivityByStudent() {
  const [attempts, progress] = await Promise.all([api.get('/missionAttempts'), api.get('/progress')]);
  const byStudent = new Map();
  const entry = (id) => {
    const key = String(id);
    if (!byStudent.has(key)) byStudent.set(key, { attempts: [], progress: [] });
    return byStudent.get(key);
  };
  for (const attempt of attempts) entry(attempt.studentId).attempts.push(attempt);
  for (const row of progress) entry(row.studentId).progress.push(row);
  return (studentId) => byStudent.get(String(studentId)) ?? { attempts: [], progress: [] };
}

/**
 * The activity lookup with only one term's attempts. Attempts from before
 * terms existed (no termId) count in the first term.
 */
async function termActivity(termId) {
  const [lookup, terms] = await Promise.all([loadActivityByStudent(), api.get('/terms/names')]);
  const first = [...terms].sort((a, b) => new Date(a.startedAt) - new Date(b.startedAt))[0];
  const inTerm = (a) => String(a.termId ?? first?._id ?? '') === String(termId);
  return (studentId) => {
    const entry = lookup(studentId);
    return { ...entry, attempts: entry.attempts.filter(inTerm) };
  };
}

/** Metrics, statuses and course-level analytics for a group of students. */
async function analyzeStudents(students, fullCourse, { activityOf, sectionList: knownSections } = {}, now = new Date()) {
  const course = publishedCourse(fullCourse);
  const [lookup, sectionList, hiddenBySection] = await Promise.all([
    activityOf ?? loadActivityByStudent(),
    knownSections ?? api.get('/sections'),
    // Levels a section hides (game settings) do not count for its students.
    api.get('/game-settings/hidden').catch(() => ({})),
  ]);
  const missionsFor = (sectionId) => {
    const hidden = new Set(hiddenBySection?.[String(sectionId)] ?? []);
    return hidden.size ? course.missions.filter((m) => !hidden.has(String(m._id))) : course.missions;
  };
  const studentData = students.map((student) => {
    const { attempts, progress } = lookup(student._id);
    const curriculum = buildStudentCurriculum({ ...course, missions: missionsFor(student.sectionId), attempts, progress });
    const metrics = computeStudentMetrics({ attempts, curriculum, missionsById: course.missionsById, now });
    return { student, attempts, curriculum, metrics };
  });

  // Sections are fetched once and looked up locally rather than per student.
  const sectionsById = new Map(sectionList.map((section) => [String(section._id), section]));

  const firstModuleNumber = course.modules[0]?.moduleNumber ?? 1;
  const rows = studentData.map(({ student, metrics }) => ({
    student,
    section: sectionsById.get(String(student.sectionId)) ?? null,
    metrics,
    ...(() => {
      const verdict = studentStatusOf(metrics, { accountCreatedAt: student.createdAt ?? student.enrolledAt ?? null, firstModuleNumber, now });
      return { status: verdict.status, reason: verdict.reason, reasonCode: verdict.reasonCode, inactive: verdict.inactive };
    })(),
  }));

  const allAttempts = studentData.flatMap((row) => row.attempts);
  const lessonMastery = computeLessonMastery({ lessons: course.lessons, missions: course.missions, attempts: allAttempts });
  const moduleCompletionRates = computeModuleCompletionRates(studentData.map((row) => row.curriculum));
  const withModule = (entry) => ({ ...entry, module: course.modulesById.get(entry.moduleId) });

  return {
    rows,
    summary: {
      totalStudents: rows.length,
      averageProgress: Math.round(average(rows.map((r) => r.metrics.progressPercent)) ?? 0),
      averageAssessmentScore: Math.round(average(rows.map((r) => r.metrics.overallWeightedScore)) ?? 0),
      averageModuleCompletion: Math.round(average(moduleCompletionRates.map((m) => m.completionRate)) ?? 0),
      needsHelpCount: rows.filter((r) => r.status === PERFORMANCE_STATUS.NEEDS_HELP).length,
      notStartedCount: rows.filter((r) => r.status === PERFORMANCE_STATUS.NOT_STARTED).length,
      finishedCount: rows.filter((r) => r.status === PERFORMANCE_STATUS.FINISHED).length,
      onTrackCount: rows.filter((r) => r.status === PERFORMANCE_STATUS.ON_TRACK).length,
      // Not finished and quiet for 7 days or more (a subset of Need help).
      inactiveCount: rows.filter((r) => r.inactive).length,
      passMark: PASSING_SCORE,
    },
    moduleCompletionRates,
    lessonMastery: lessonMastery.map(withModule),
    ...(({ reteach, watchList }) => ({ reteach: reteach.map(withModule), watchList: watchList.map(withModule) }))(findLessonsToReteach(lessonMastery)),
  };
}

async function instructorStudents(instructorId, sectionId) {
  const instructor = await requireUser(instructorId, ROLES.INSTRUCTOR);
  if (sectionId) {
    await requireInstructorSection(instructorId, sectionId);
    return { instructor, students: await getSectionStudents(sectionId) };
  }
  return {
    instructor,
    students: (await Promise.all((instructor.assignedSectionIds ?? []).map((id) => getSectionStudents(id)))).flat(),
  };
}

const sortBySeverity = (rows) => [...rows].sort(comparePriority);

/**
 * Instructor dashboard overview.
 * @param {string} instructorId
 * @param {{ sectionId?: string }} options  omit sectionId for all assigned sections
 */
export async function getInstructorDashboard(instructorId, { sectionId } = {}) {
  // Everything at once: the students, the course, all activity and the sections.
  const [{ instructor, students }, course, activityOf, sectionList] = await Promise.all([
    instructorStudents(instructorId, sectionId),
    getCourse(),
    loadActivityByStudent(),
    api.get('/sections'),
  ]);
  const analysis = await analyzeStudents(students, course, { activityOf, sectionList });
  const assigned = new Set((instructor.assignedSectionIds ?? []).map(String));
  return {
    instructor,
    sections: sectionList.filter((section) => assigned.has(String(section._id))),
    selectedSectionId: sectionId ?? null,
    ...analysis,
    rows: sortBySeverity(analysis.rows),
  };
}

/**
 * Student Performance page: mastery heatmap and individual records.
 * @param {{ sectionId?: string, search?: string, status?: string }} filters
 */
export async function getStudentPerformance(instructorId, { sectionId, search, status, termId } = {}) {
  {
    const { instructor, students } = await instructorStudents(instructorId, sectionId);
    const analysis = await analyzeStudents(students, await getCourse(), termId ? { activityOf: await termActivity(termId) } : {});
    // A school year: its own sections only (sections from before school years belong to the first one).
    const years = termId ? await api.get('/terms/names').catch(() => []) : [];
    const firstYear = [...years].sort((a, b) => new Date(a.startedAt) - new Date(b.startedAt))[0];
    const inYear = (section) => !termId || String(section?.termId ?? firstYear?._id ?? '') === String(termId);
    const term = search?.trim().toLowerCase();
    const rows = analysis.rows.filter(
      (row) =>
        inYear(row.section) &&
        (!status || row.status === status) &&
        (isBlank(term) ||
          fullName(row.student).toLowerCase().includes(term) ||
          (row.student.schoolId ?? '').toLowerCase().includes(term)),
    );
    return {
      sections: (await Promise.all((instructor.assignedSectionIds ?? []).map((id) => api.get('/sections/' + id).catch(() => null)))).filter((s) => s && inYear(s)),
      summary: analysis.summary,
      lessonMastery: analysis.lessonMastery,
      rows: sortBySeverity(rows),
    };
  }
}

/** Full performance history of one student (instructor "view" action). */
export async function getStudentPerformanceDetail(instructorId, studentId) {
  {
    const student = await requireUser(studentId, ROLES.STUDENT);
    await requireInstructorSection(instructorId, student.sectionId);
    const course = await getCourse();
    const peers = await getSectionStudents(student.sectionId, { includeInactive: true });
    const sectionAnalysis = await analyzeStudents(peers, course);
    const row = sectionAnalysis.rows.find((item) => String(item.student._id) === String(studentId));
    const { attempts, progress } = await getStudentActivity(studentId);
    const hidden = new Set(((await api.get('/game-settings/hidden').catch(() => ({})))?.[String(student.sectionId)]) ?? []);
    const curriculum = buildStudentCurriculum({ ...course, missions: course.missions.filter((m) => !hidden.has(String(m._id))), attempts, progress });

    return {
      ...row,
      modules: curriculum.map((entry) => ({
        module: entry.module,
        state: entry.state,
        completedLessons: entry.completedLessons,
        totalLessons: entry.totalLessons,
        passedLevels: entry.passedLevels,
        totalLevels: entry.totalLevels,
      })),
      attempts: [...attempts]
        .sort((a, b) => String(b.attemptedAt).localeCompare(String(a.attemptedAt)))
        .map((attempt) => {
          const mission = course.missionsById.get(String(attempt.missionId));
          return { attempt, mission, ...(mission ? getMissionContext(mission, course) : {}) };
        }),
      badges: (student.earnedBadges ?? []).map((badge) => ({ ...BADGES_BY_CODE[badge.code], earnedAt: badge.earnedAt })),
    };
  }
}
