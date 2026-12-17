/**
 * The Class Dashboard numbers, worked out on the server in one place (docs/instructor-dashboard.md).
 *
 * Who counts: role student, status active, in the instructor's own sections, not a test account.
 * What counts: only published content (modules with at least one published lesson, published
 * lessons and published levels; a placeholder module such as "testing" is left out).
 * Status: the one rule in ./studentStatus.js, always on the whole course, so a student has the
 * same status on every card, chart, table row and export.
 *
 * Filters: section and module narrow everything; the date range narrows scores, pass rates and
 * lessons (progress is all time); status narrows only the student table (the charts keep the whole
 * picture and mark the chosen status).
 */
import { Lesson, Mission, MissionAttempt, Module, Progress, Section, User } from '../models/index.js';
import { hiddenMissionIds } from './gameSettings.js';
import { httpError } from './http.js';
import { sectionIdsOf, requestScope } from './instructorSections.js';
import { PLAYABLE } from './playableMissions.js';
import { formatSectionLabel, withBatchName } from './sectionLabel.js';
import { curriculumChain } from './studentCurriculum.js';
import {
  INACTIVE_DAYS,
  PASS_MARK,
  SCORE_BUCKETS,
  STATUS,
  STATUS_LABELS,
  STATUS_ORDER,
  calendarDaysSince,
  scoreBucketOf,
  studentStatusOf,
} from './studentStatus.js';

export const RANGES = Object.freeze({ '7d': 7, '30d': 30, all: null });
export const PAGE_SIZE = 10;
export const SORTS = ['status', 'name', 'section', 'progress', 'score', 'passed', 'lastActive', 'firstTry', 'attempts', 'xp'];
const RETEACH_GAP = 10;
const FEW_STUDENTS = 5;
const ACTIVITY_DAYS = 30;
const PLACEHOLDER_TITLE = /^\s*(test|testing|sample|placeholder)\b/i;
const TEST_EMAIL = /@(example\.(com|org|net)|[^@]*\.test)$/i;

const average = (values) => {
  const valid = values.filter((v) => typeof v === 'number' && !Number.isNaN(v));
  return valid.length ? valid.reduce((sum, v) => sum + v, 0) / valid.length : null;
};
const round = (value) => (value === null ? null : Math.round(value));
const percent = (part, whole) => (whole ? Math.round((part / whole) * 100) : null);
const idOf = (value) => String(value?._id ?? value);

/** A test account: an example or .test email address, or the name "Test". Never counted. */
export function isTestAccount(user) {
  return TEST_EMAIL.test(user.email ?? '')
    || /^test$/i.test((user.firstName ?? '').trim())
    || /^test$/i.test((user.lastName ?? '').trim());
}

/** Only what students can see: published lessons and levels of modules that have any. */
export async function loadPublishedCourse() {
  const [modules, lessons, missions] = await Promise.all([
    Module.find().select('moduleNumber title gameType').sort({ moduleNumber: 1 }).lean(),
    Lesson.find({ isPublished: { $ne: false } }).select('moduleId lessonNumber title contentFormat').sort({ moduleId: 1, lessonNumber: 1 }).lean(),
    Mission.find(PLAYABLE).select('lessonId moduleId levelNumber title gameType maxXP').lean(),
  ]);
  const withLessons = new Set(lessons.map((l) => String(l.moduleId)));
  const keptModules = modules.filter((m) => withLessons.has(String(m._id)) && !PLACEHOLDER_TITLE.test(m.title ?? ''));
  const keep = new Set(keptModules.map((m) => String(m._id)));
  const keptLessons = lessons.filter((l) => keep.has(String(l.moduleId)));
  const lessonsById = new Map(keptLessons.map((l) => [String(l._id), l]));
  const keptMissions = missions.filter((m) => lessonsById.has(String(m.lessonId)));
  return {
    modules: keptModules,
    lessons: keptLessons,
    missions: keptMissions,
    lessonsById,
    modulesById: new Map(keptModules.map((m) => [String(m._id), m])),
    missionsById: new Map(keptMissions.map((m) => [String(m._id), m])),
  };
}

/** The instructor's sections (with the batch name), checked against an optional chosen one. */
/** The sections a user looks after: an instructor's own sections; the administrator sees every section. */
export async function scopeSectionIds(user) {
  if (user.role === 'admin') return (await Section.find().select('_id').lean()).map((s) => String(s._id));
  return sectionIdsOf(user);
}

export async function instructorSections(instructor, sectionId) {
  const ids = await scopeSectionIds(instructor);
  const sections = await withBatchName(
    await Section.find({ _id: { $in: ids } }).select('sectionName termId joinPasswordIsTemporary requireSectionPassword').sort({ sectionName: 1 }).lean(),
  );
  if (sectionId && !sections.some((s) => String(s._id) === String(sectionId))) {
    throw httpError(403, 'You can only see your own sections.');
  }
  return { sections, scoped: sectionId ? sections.filter((s) => String(s._id) === String(sectionId)) : sections };
}

/** The students who count, in the given sections. */
export async function countedStudents(sectionIds) {
  const rows = await User.find({ role: 'student', status: 'active', sectionId: { $in: sectionIds } })
    .select('firstName lastName email sectionId createdAt enrolledAt')
    .lean();
  return rows.filter((u) => !isTestAccount(u));
}

/**
 * Everything about each student: the whole-course metrics and status, and the metrics inside the
 * chosen module and date range.
 */
export async function analyzeClass({ students, sections, course, moduleId = null, range = 'all', now = new Date() }) {
  const studentIds = students.map((s) => s._id);
  const [attempts, progress] = await Promise.all([
    MissionAttempt.find({ studentId: { $in: studentIds } }).select('studentId missionId score isPassed attemptedAt xpEarned').lean(),
    Progress.find({ studentId: { $in: studentIds } }).select('studentId lessonId status').lean(),
  ]);
  const hiddenBySection = new Map(
    await Promise.all(sections.map(async (s) => [String(s._id), await hiddenMissionIds(s._id)])),
  );
  const sectionById = new Map(sections.map((s) => [String(s._id), s]));
  const attemptsBy = groupBy(attempts.filter((a) => course.missionsById.has(String(a.missionId))), (a) => String(a.studentId));
  const progressBy = groupBy(progress, (p) => String(p.studentId));
  const days = RANGES[range] ?? null;
  const inRange = (date) => days === null || calendarDaysSince(date, now) < days;
  const inModule = (missionId) => !moduleId || String(course.lessonsById.get(String(course.missionsById.get(String(missionId))?.lessonId))?.moduleId) === String(moduleId);
  const firstModuleNumber = course.modules[0]?.moduleNumber ?? 1;

  const rows = students.map((student) => {
    const own = attemptsBy.get(String(student._id)) ?? [];
    const hidden = hiddenBySection.get(String(student.sectionId)) ?? new Set();
    const missions = course.missions.filter((m) => !hidden.has(String(m._id)));
    const passed = new Set(own.filter((a) => a.isPassed).map((a) => String(a.missionId)));
    const completed = new Map((progressBy.get(String(student._id)) ?? []).map((p) => [String(p.lessonId), p.status === 'completed']));
    const chain = curriculumChain({ modules: course.modules, lessons: sortedLessons(course), missions, lessonsById: course.lessonsById, passed, completed });

    const totalLessons = course.lessons.length;
    const lastActiveAt = own.reduce((latest, a) => (!latest || a.attemptedAt > latest ? a.attemptedAt : latest), null);
    const courseMetrics = {
      totalLessons,
      progressPercent: totalLessons ? Math.round((chain.completedLessons.size / totalLessons) * 100) : 0,
      attemptsCount: own.length,
      daysInactive: calendarDaysSince(lastActiveAt, now),
      averageBestScore: round(average([...bestByMission(own).values()].map((a) => a.score))),
    };
    const verdict = studentStatusOf(courseMetrics, { accountCreatedAt: student.createdAt ?? student.enrolledAt ?? null, firstModuleNumber, now });

    // Inside the chosen module and date range.
    const scopedLessons = moduleId ? course.lessons.filter((l) => String(l.moduleId) === String(moduleId)) : course.lessons;
    const scopedMissions = missions.filter((m) => inModule(m._id));
    const scopedAttempts = own.filter((a) => inModule(a.missionId) && inRange(a.attemptedAt));
    const done = scopedLessons.filter((l) => chain.completedLessons.has(String(l._id))).length;
    const passedScoped = new Set(scopedAttempts.filter((a) => a.isPassed).map((a) => String(a.missionId)));
    const firsts = [...firstByMission(scopedAttempts).values()];
    return {
      student,
      section: sectionById.get(String(student.sectionId)) ?? null,
      status: verdict.status,
      reason: verdict.reason,
      reasonCode: verdict.reasonCode,
      inactive: verdict.inactive,
      course: { ...courseMetrics, lastActiveAt },
      chain,
      progressPercent: scopedLessons.length ? Math.round((done / scopedLessons.length) * 100) : 0,
      averageScore: round(average([...bestByMission(scopedAttempts).values()].map((a) => a.score))),
      missionsPassed: passedScoped.size,
      missionsTotal: scopedMissions.length,
      firstTryPassRate: percent(firsts.filter((a) => a.isPassed).length, firsts.length),
      attemptsCount: scopedAttempts.length,
      xp: own.reduce((sum, a) => sum + (a.xpEarned ?? 0), 0),
      lastActiveAt,
      attempts: own,
      scopedAttempts,
    };
  });
  return { rows, firstModuleNumber, inRange, inModule };
}

function sortedLessons(course) {
  if (!course.sortedLessons) {
    course.sortedLessons = [...course.lessons].sort((a, b) => a.lessonNumber - b.lessonNumber);
  }
  return course.sortedLessons;
}

function groupBy(items, keyOf) {
  const map = new Map();
  for (const item of items) {
    const key = keyOf(item);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(item);
  }
  return map;
}

/** Best attempt per mission. */
export function bestByMission(attempts) {
  const best = new Map();
  for (const a of attempts) {
    const key = String(a.missionId);
    if (!best.has(key) || a.score > best.get(key).score) best.set(key, a);
  }
  return best;
}

/** Lessons with their class average (best score per student per level), N and first try pass rate. */
export function lessonStats(rows, course, { moduleId = null } = {}) {
  const lessons = moduleId ? course.lessons.filter((l) => String(l.moduleId) === String(moduleId)) : course.lessons;
  return lessons.map((lesson) => {
    const missionIds = new Set(course.missions.filter((m) => String(m.lessonId) === String(lesson._id)).map((m) => String(m._id)));
    const bests = [];
    const firsts = [];
    const students = new Set();
    for (const row of rows) {
      const own = row.scopedAttempts.filter((a) => missionIds.has(String(a.missionId)));
      if (!own.length) continue;
      students.add(String(row.student._id));
      for (const best of bestByMission(own).values()) bests.push(best.score);
      for (const first of firstByMission(own).values()) firsts.push(first.isPassed);
    }
    const module = course.modulesById.get(String(lesson.moduleId));
    return {
      lessonId: String(lesson._id),
      moduleId: String(lesson.moduleId),
      moduleNumber: module?.moduleNumber ?? null,
      lessonNumber: lesson.lessonNumber,
      title: lesson.title,
      averageScore: round(average(bests)),
      firstTryPassRate: percent(firsts.filter(Boolean).length, firsts.length),
      students: students.size,
      fewStudents: students.size > 0 && students.size < FEW_STUDENTS,
    };
  });
}

function firstByMission(attempts) {
  const first = new Map();
  for (const a of attempts) {
    const key = String(a.missionId);
    if (!first.has(key) || a.attemptedAt < first.get(key).attemptedAt) first.set(key, a);
  }
  return first;
}

/** Lessons to reteach: below the pass mark, or 10 points under the class average. Else a watch list of 3. */
export function lessonsToReteach(stats) {
  const scored = stats.filter((s) => s.averageScore !== null);
  const classAverage = average(scored.map((s) => s.averageScore));
  const lowFirst = (a, b) => a.averageScore - b.averageScore || (a.firstTryPassRate ?? 0) - (b.firstTryPassRate ?? 0);
  const reteach = scored
    .filter((s) => s.averageScore < PASS_MARK || (classAverage !== null && s.averageScore <= classAverage - RETEACH_GAP))
    .sort(lowFirst)
    .slice(0, 6);
  return { reteach, watchList: reteach.length ? [] : [...scored].sort(lowFirst).slice(0, 3), classAverage: round(classAverage) };
}

const byName = (a, b) => a.student.lastName.localeCompare(b.student.lastName) || a.student.firstName.localeCompare(b.student.firstName);

/** "Who first": needs help (quiet longest, then lowest score), not started, on track, finished. */
export function comparePriority(a, b) {
  return STATUS_ORDER[a.status] - STATUS_ORDER[b.status]
    || (b.course.daysInactive ?? 0) - (a.course.daysInactive ?? 0)
    || (a.course.averageBestScore ?? 101) - (b.course.averageBestScore ?? 101)
    || byName(a, b);
}

const nullsLast = (value, dir) => (value === null || value === undefined ? (dir === 'asc' ? Infinity : -Infinity) : value);

export function sortRows(rows, sort = 'status', dir = 'asc') {
  const sign = dir === 'desc' ? -1 : 1;
  const key = {
    name: null,
    section: (r) => formatSectionLabel(r.section, { fallback: '' }),
    progress: (r) => r.progressPercent,
    score: (r) => nullsLast(r.averageScore, dir),
    passed: (r) => r.missionsPassed,
    lastActive: (r) => nullsLast(r.lastActiveAt ? new Date(r.lastActiveAt).getTime() : null, dir),
    firstTry: (r) => nullsLast(r.firstTryPassRate, dir),
    attempts: (r) => r.attemptsCount,
    xp: (r) => r.xp,
  }[sort];
  const list = [...rows];
  if (sort === 'status' || !SORTS.includes(sort)) return dir === 'desc' ? list.sort(comparePriority).reverse() : list.sort(comparePriority);
  if (sort === 'name') return list.sort((a, b) => sign * byName(a, b));
  return list.sort((a, b) => {
    const x = key(a);
    const y = key(b);
    const order = typeof x === 'string' ? x.localeCompare(y) : x - y;
    return sign * order || byName(a, b);
  });
}

/** The table's status chip (a status, or "inactive": no activity for 7 days or more) and score bucket. */
export function filterRows(rows, { status = null, bucket = null } = {}) {
  return rows.filter((r) => (!status || (status === 'inactive' ? r.inactive : r.status === status))
    && (!bucket || scoreBucketOf(r.averageScore) === bucket));
}

export function searchRows(rows, q) {
  const term = String(q ?? '').trim().toLowerCase();
  if (!term) return rows;
  return rows.filter((r) => `${r.student.firstName} ${r.student.lastName}`.toLowerCase().includes(term)
    || `${r.student.lastName}, ${r.student.firstName}`.toLowerCase().includes(term));
}

/** The table row sent to the browser: names and numbers only (no email, no school id). */
export function tableRow(row) {
  return {
    id: String(row.student._id),
    name: `${row.student.firstName} ${row.student.lastName}`,
    sortName: `${row.student.lastName}, ${row.student.firstName}`,
    sectionId: row.section ? String(row.section._id) : null,
    section: formatSectionLabel(row.section, { fallback: 'No section' }),
    progressPercent: row.progressPercent,
    averageScore: row.averageScore,
    missionsPassed: row.missionsPassed,
    missionsTotal: row.missionsTotal,
    firstTryPassRate: row.firstTryPassRate,
    attempts: row.attemptsCount,
    xp: row.xp,
    initials: initialsOf(row.student),
    avatarColor: avatarColorOf(row.student._id),
    avatar: row.avatar ?? null,
    lastActiveAt: row.lastActiveAt,
    daysInactive: row.course.daysInactive,
    status: row.status,
    statusLabel: STATUS_LABELS[row.status],
    reason: row.reason,
  };
}

export function normalizeQuery(query = {}) {
  const range = Object.prototype.hasOwnProperty.call(RANGES, query.range) ? query.range : 'all';
  const status = [...Object.values(STATUS), 'inactive'].includes(query.status) ? query.status : null;
  const bucket = SCORE_BUCKETS.some((b) => b.key === query.bucket) ? query.bucket : null;
  const sort = SORTS.includes(query.sort) ? query.sort : 'status';
  const dir = query.dir === 'desc' ? 'desc' : 'asc';
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const ok = (v) => typeof v === 'string' && /^[a-f0-9]{24}$/i.test(v);
  return {
    sectionId: ok(query.section) ? query.section : null,
    moduleId: ok(query.module) ? query.module : null,
    range,
    status,
    bucket,
    q: typeof query.q === 'string' ? query.q.slice(0, 80) : '',
    sort,
    dir,
    page,
  };
}

/** Two letters for the initials circle. */
export const initialsOf = (u) => `${(u?.firstName ?? '').trim()[0] ?? ''}${(u?.lastName ?? '').trim()[0] ?? ''}`.toUpperCase() || '?';

/** A stable color (0 to 5, the frontend AVATAR_TONES) for a student's initials circle, from the id, so it never changes between pages. */
export function avatarColorOf(id) {
  const text = String(id ?? '');
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  return hash % 6;
}

/** The address of a student's picture (served by GET /api/students/:id/avatar), or null without one. */
export const avatarPathOf = (id, updatedAt) => `/students/${id}/avatar?v=${new Date(updatedAt ?? 0).getTime()}`;

/** Adds the picture address to the rows that have a picture (only those rows are looked up). */
export async function withAvatars(rows) {
  const ids = rows.map((r) => r.student._id);
  if (!ids.length) return rows;
  const has = await User.find({ _id: { $in: ids }, avatarUrl: { $nin: [null, ''] } }).select('_id updatedAt').lean();
  const byId = new Map(has.map((u) => [String(u._id), avatarPathOf(u._id, u.updatedAt)]));
  return rows.map((r) => ({ ...r, avatar: byId.get(String(r.student._id)) ?? null }));
}

/**
 * The students in the user's scope for the filters, in the table's order (filters, search and
 * sort applied). Shared by the Class Dashboard, Student Performance and the panel's arrows.
 */
export async function orderedClassRows(user, rawQuery = {}, now = new Date()) {
  const query = normalizeQuery(rawQuery);
  const [{ sections, scoped }, course] = await Promise.all([instructorSections(user, query.sectionId), loadPublishedCourse()]);
  if (query.moduleId && !course.modulesById.has(query.moduleId)) query.moduleId = null;
  const students = await countedStudents(scoped.map((s) => s._id));
  const { rows } = await analyzeClass({ students, sections: scoped, course, moduleId: query.moduleId, range: query.range, now });
  return { query, sections, scoped, course, rows, ordered: sortRows(searchRows(filterRows(rows, query), query.q), query.sort, query.dir) };
}

/** Pending requests the user may handle (the administrator sees all). */
async function pendingRequestCount(user) {
  const pending = await User.find({ role: 'student', status: 'pending' }).select('sectionId').lean();
  if (user.role === 'admin') return pending.length;
  const scope = await requestScope(user);
  return pending.filter((u) => scope.allows(u.sectionId)).length;
}

/** Everything the dashboard shows for the chosen filters. */
export async function buildClassDashboard(instructor, rawQuery = {}, now = new Date()) {
  const [{ query, sections, scoped, course, rows, ordered }, pendingCount] = await Promise.all([
    orderedClassRows(instructor, rawQuery, now),
    pendingRequestCount(instructor),
  ]);

  const count = (status) => rows.filter((r) => r.status === status).length;
  const statusCounts = Object.fromEntries(Object.values(STATUS).map((s) => [s, count(s)]));
  const scored = rows.filter((r) => r.averageScore !== null);
  const tries = rows.flatMap((r) => r.scopedAttempts);
  const modules = query.moduleId ? course.modules.filter((m) => String(m._id) === query.moduleId) : course.modules;
  const stats = lessonStats(rows, course, { moduleId: query.moduleId });

  const kpis = {
    students: rows.length,
    averageProgress: rows.length ? Math.round(average(rows.map((r) => r.progressPercent))) : null,
    averageScore: round(average(scored.map((r) => r.averageScore))),
    scoredStudents: scored.length,
    missionPassRate: percent(tries.filter((a) => a.isPassed).length, tries.length),
    tries: tries.length,
    needHelp: statusCounts[STATUS.NEEDS_HELP],
    activeThisWeek: rows.filter((r) => r.attempts.some((a) => (!query.moduleId || inModuleOf(course, a.missionId, query.moduleId)) && calendarDaysSince(a.attemptedAt, now) < 7)).length,
    passMark: PASS_MARK,
  };

  const scoreBuckets = SCORE_BUCKETS.map((b) => ({ ...b, count: scored.filter((r) => scoreBucketOf(r.averageScore) === b.key).length }));

  const moduleRows = modules.map((m) => {
    const cleared = rows.filter((r) => r.chain.modules.find((x) => x.moduleId === String(m._id))?.isCleared).length;
    const moduleScores = rows.map((r) => average([...bestByMission(r.scopedAttempts.filter((a) => inModuleOf(course, a.missionId, m._id))).values()].map((a) => a.score)));
    return {
      moduleId: String(m._id),
      moduleNumber: m.moduleNumber,
      title: m.title,
      cleared,
      students: rows.length,
      completionRate: percent(cleared, rows.length) ?? 0,
      averageScore: round(average(moduleScores)),
    };
  });

  const activity = [];
  for (let i = ACTIVITY_DAYS - 1; i >= 0; i -= 1) {
    const day = new Date(now);
    day.setHours(12, 0, 0, 0);
    day.setDate(day.getDate() - i);
    const active = rows.filter((r) => r.attempts.some((a) => (!query.moduleId || inModuleOf(course, a.missionId, query.moduleId)) && calendarDaysSince(a.attemptedAt, day) === 0)).length;
    activity.push({ date: dayKey(day), active });
  }

  const tableAll = ordered;
  const pages = Math.max(1, Math.ceil(tableAll.length / PAGE_SIZE));
  const page = Math.min(query.page, pages);

  return {
    refreshedAt: now.toISOString(),
    filters: { section: query.sectionId, module: query.moduleId, range: query.range, status: query.status, bucket: query.bucket, q: query.q, sort: query.sort, dir: query.dir, page },
    options: {
      sections: sections.map((s) => ({ id: String(s._id), label: formatSectionLabel(s) })),
      modules: course.modules.map((m) => ({ id: String(m._id), moduleNumber: m.moduleNumber, title: m.title })),
    },
    rule: { passMark: PASS_MARK, inactiveDays: INACTIVE_DAYS },
    attention: {
      pendingRequests: pendingCount,
      needHelp: statusCounts[STATUS.NEEDS_HELP],
      inactive: rows.filter((r) => r.inactive).length,
      temporaryPasswordSections: scoped.filter((s) => s.joinPasswordIsTemporary).length,
    },
    kpis,
    statusCounts,
    scoreBuckets,
    modules: moduleRows,
    lessons: lessonsToReteach(stats),
    activity,
    table: {
      rows: (await withAvatars(tableAll.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE))).map(tableRow),
      total: tableAll.length,
      page,
      pageSize: PAGE_SIZE,
      pages,
    },
    _all: tableAll,
    _course: course,
  };
}

function inModuleOf(course, missionId, moduleId) {
  const lesson = course.lessonsById.get(String(course.missionsById.get(String(missionId))?.lessonId));
  return String(lesson?.moduleId) === String(moduleId);
}

function dayKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

const csvCell = (value) => {
  const text = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** CSV of the table for the current filters: names and numbers already on the page, nothing more. */
export function toCsv(rows) {
  const head = ['Student', 'Section', 'Progress %', 'Average score %', 'Missions passed', 'Last active', 'Status', 'Why this status'];
  const lines = rows.map(tableRow).map((r) => [
    r.name, r.section, r.progressPercent, r.averageScore ?? '', `${r.missionsPassed} of ${r.missionsTotal}`,
    r.lastActiveAt ? dayKey(new Date(r.lastActiveAt)) : 'Never', r.statusLabel, r.reason,
  ]);
  return [head, ...lines].map((line) => line.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

/** The drawer for one student: module progress, recent attempts and why this status. */
export async function studentDetail(instructor, studentId, now = new Date()) {
  const ids = await sectionIdsOf(instructor);
  const student = await User.findOne({ _id: studentId, role: 'student', status: 'active', sectionId: { $in: ids } })
    .select('firstName lastName email sectionId createdAt enrolledAt').lean();
  if (!student || isTestAccount(student)) throw httpError(404, 'Student not found in your sections.');
  const [{ scoped }, course] = await Promise.all([instructorSections(instructor, String(student.sectionId)), loadPublishedCourse()]);
  const { rows } = await analyzeClass({ students: [student], sections: scoped, course, now });
  const row = rows[0];
  const recent = [...row.attempts].sort((a, b) => b.attemptedAt - a.attemptedAt).slice(0, 8).map((a) => {
    const mission = course.missionsById.get(String(a.missionId));
    const lesson = course.lessonsById.get(String(mission?.lessonId));
    const module = course.modulesById.get(String(lesson?.moduleId));
    return {
      id: String(a._id),
      lesson: lesson ? `Module ${module?.moduleNumber}, Lesson ${lesson.lessonNumber}: ${lesson.title}` : 'A level',
      level: mission?.levelNumber ?? null,
      score: a.score,
      isPassed: a.isPassed,
      attemptedAt: a.attemptedAt,
    };
  });
  return {
    student: tableRow(row),
    modules: course.modules.map((m) => {
      const state = row.chain.modules.find((x) => x.moduleId === String(m._id));
      return {
        moduleId: String(m._id),
        moduleNumber: m.moduleNumber,
        title: m.title,
        completedLessons: state?.completedLessons ?? 0,
        totalLessons: state?.totalLessons ?? 0,
        passedLevels: state?.passedLevels ?? 0,
        totalLevels: state?.totalLevels ?? 0,
        isCleared: Boolean(state?.isCleared),
      };
    }),
    recent,
    why: row.reason,
  };
}

/**
 * The drawer for one lesson: each level's class numbers (students, average, first try pass rate).
 * Attempts keep no answers to single questions, so this is the closest "missed most" view.
 * Numbers only: no questions, no answer keys.
 */
export async function lessonDetail(instructor, lessonId, rawQuery = {}, now = new Date()) {
  const query = normalizeQuery(rawQuery);
  const [{ scoped }, course] = await Promise.all([instructorSections(instructor, query.sectionId), loadPublishedCourse()]);
  const lesson = course.lessonsById.get(String(lessonId));
  if (!lesson) throw httpError(404, 'Lesson not found.');
  const students = await countedStudents(scoped.map((s) => s._id));
  const { rows } = await analyzeClass({ students, sections: scoped, course, range: query.range, now });
  const module = course.modulesById.get(String(lesson.moduleId));
  const levels = course.missions
    .filter((m) => String(m.lessonId) === String(lesson._id))
    .sort((a, b) => (a.levelNumber ?? 0) - (b.levelNumber ?? 0))
    .map((m) => {
      const own = rows.map((r) => r.scopedAttempts.filter((a) => String(a.missionId) === String(m._id))).filter((list) => list.length);
      const bests = own.map((list) => Math.max(...list.map((a) => a.score)));
      const firsts = own.map((list) => [...list].sort((a, b) => a.attemptedAt - b.attemptedAt)[0].isPassed);
      return {
        missionId: String(m._id),
        levelNumber: m.levelNumber,
        title: m.title ?? `Level ${m.levelNumber}`,
        students: own.length,
        averageScore: round(average(bests)),
        firstTryPassRate: percent(firsts.filter(Boolean).length, firsts.length),
        missedFirstTry: firsts.filter((ok) => !ok).length,
      };
    })
    .sort((a, b) => (a.firstTryPassRate ?? 101) - (b.firstTryPassRate ?? 101) || a.levelNumber - b.levelNumber);
  const stat = lessonStats(rows, course).find((s) => s.lessonId === String(lesson._id));
  return {
    lesson: { id: String(lesson._id), title: lesson.title, lessonNumber: lesson.lessonNumber, moduleNumber: module?.moduleNumber ?? null, moduleTitle: module?.title ?? '' },
    averageScore: stat?.averageScore ?? null,
    firstTryPassRate: stat?.firstTryPassRate ?? null,
    students: stat?.students ?? 0,
    levels,
  };
}
