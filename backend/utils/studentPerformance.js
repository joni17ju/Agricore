/**
 * Student Performance page: one request returns every number for the chosen filters.
 * Built on the same rows as the Class Dashboard (orderedClassRows), so the shared numbers
 * (average score, needs help, score groups) always match the dashboard for the same filters.
 * An instructor sees only their own sections; the administrator sees every section.
 * Read only. Never an email, password or answer key.
 */
import { PASS_MARK, SCORE_BUCKETS, STATUS, STATUS_LABELS, plural, scoreBucketOf } from './studentStatus.js';
import { formatSectionLabel } from './sectionLabel.js';
import {
  PAGE_SIZE,
  average,
  bestByMission,
  comparePriority,
  csvCell,
  dayKey,
  firstByMission,
  inModuleOf,
  orderedClassRows,
  percent,
  round,
  tableRow,
  withAvatars,
} from './classDashboard.js';

export const TREND_WEEKS = 8;
const LIST_SIZE = 5;
const DAY = 86400000;

/** The mission levels of a module in play order (lesson, then level), numbered 1, 2, 3 ... */
export function moduleLevels(course, moduleId) {
  return course.missions
    .map((m) => ({ mission: m, lesson: course.lessonsById.get(String(m.lessonId)) }))
    .filter(({ lesson }) => lesson && String(lesson.moduleId) === String(moduleId))
    .sort((a, b) => a.lesson.lessonNumber - b.lesson.lessonNumber || (a.mission.levelNumber ?? 0) - (b.mission.levelNumber ?? 0))
    .map(({ mission, lesson }, i) => ({ missionId: String(mission._id), level: i + 1, lessonNumber: lesson.lessonNumber }));
}

const passedMission = (row, missionId) => row.scopedAttempts.some((a) => String(a.missionId) === missionId && a.isPassed);

/** Monday of the week of `date`, at noon (local time). */
function weekStart(date) {
  const d = new Date(date);
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

/** Weekly class average of every try in the filters, oldest week first. */
export function scoreTrend(rows, now = new Date(), weeks = TREND_WEEKS) {
  const first = weekStart(now);
  first.setDate(first.getDate() - (weeks - 1) * 7);
  const buckets = Array.from({ length: weeks }, (_, i) => ({ week: dayKey(new Date(first.getTime() + i * 7 * DAY)), scores: [] }));
  for (const a of rows.flatMap((r) => r.scopedAttempts)) {
    const index = Math.floor((weekStart(a.attemptedAt) - first) / (7 * DAY) + 0.01);
    if (index >= 0 && index < weeks) buckets[index].scores.push(a.score);
  }
  return buckets.map((b) => ({ week: b.week, average: round(average(b.scores)), tries: b.scores.length }));
}

/** First try or retry, per module: each student and level with at least one try counts once. */
export function triesByModule(rows, course, modules) {
  return modules.map((m) => {
    let firstTry = 0;
    let afterRetries = 0;
    let notYet = 0;
    for (const row of rows) {
      const own = row.scopedAttempts.filter((a) => inModuleOf(course, a.missionId, m._id));
      const firsts = firstByMission(own);
      for (const [missionId, first] of firsts) {
        if (first.isPassed) firstTry += 1;
        else if (own.some((a) => String(a.missionId) === missionId && a.isPassed)) afterRetries += 1;
        else notYet += 1;
      }
    }
    return { moduleId: String(m._id), moduleNumber: m.moduleNumber, title: m.title, firstTry, afterRetries, notYet };
  });
}

/** Pass rate per module and level: of the students who can see the level, the share who passed it. */
export function levelHeatmap(rows, course, modules) {
  return modules.map((m) => ({
    moduleId: String(m._id),
    moduleNumber: m.moduleNumber,
    title: m.title,
    levels: moduleLevels(course, m._id).map((l) => {
      const eligible = rows.filter((r) => r.missionIds.has(l.missionId));
      const passed = eligible.filter((r) => passedMission(r, l.missionId)).length;
      return { ...l, passed, students: eligible.length, percent: percent(passed, eligible.length) };
    }),
  }));
}

/** A student's module score: the average of the best score on each mission level of the module (blank when not started). */
export const moduleScore = (row, course, moduleId) => average([...bestByMission(row.scopedAttempts.filter((a) => inModuleOf(course, a.missionId, moduleId))).values()].map((a) => a.score));

/** Average score by module; with every section chosen, one bar per section as well. */
export function scoresByModule(rows, course, modules, sections) {
  return modules.map((m) => {
    const scores = rows.map((r) => ({ section: String(r.section?._id ?? ''), score: moduleScore(r, course, m._id) }));
    const bySection = Object.fromEntries(sections.map((s) => [String(s._id), round(average(scores.filter((x) => x.section === String(s._id)).map((x) => x.score)))]));
    return { moduleId: String(m._id), moduleNumber: m.moduleNumber, title: m.title, average: round(average(scores.map((x) => x.score))), bySection };
  });
}

const person = (row) => {
  const r = tableRow(row);
  return { id: r.id, name: r.name, initials: r.initials, avatarColor: r.avatarColor, avatar: r.avatar, section: r.section, averageScore: r.averageScore, status: r.status, statusLabel: r.statusLabel, reason: r.reason };
};

/**
 * The table's students in order. `rawQuery.level` (a mission id, from a heatmap cell) keeps only
 * the students who can see that level and have not passed it. Also used by the panel's arrows.
 */
export async function performanceRows(viewer, rawQuery = {}, now = new Date()) {
  const base = await orderedClassRows(viewer, rawQuery, now);
  const { query, course, ordered } = base;
  const level = typeof rawQuery.level === 'string' && course.missionsById.has(rawQuery.level) && (!query.moduleId || inModuleOf(course, rawQuery.level, query.moduleId)) ? rawQuery.level : null;
  let levelInfo = null;
  let tableAll = ordered;
  if (level) {
    const mission = course.missionsById.get(level);
    const lesson = course.lessonsById.get(String(mission.lessonId));
    const module = course.modulesById.get(String(lesson?.moduleId));
    const number = moduleLevels(course, module?._id).find((l) => l.missionId === level)?.level ?? mission.levelNumber;
    levelInfo = { missionId: level, label: `Module ${module?.moduleNumber ?? '?'}, level ${number}` };
    tableAll = ordered.filter((r) => r.missionIds.has(level) && !passedMission(r, level));
  }
  return { ...base, level, levelInfo, tableAll };
}

/** Everything the Student Performance page shows. */
export async function buildStudentPerformance(viewer, rawQuery = {}, now = new Date()) {
  const { query, sections, scoped, course, rows, level, levelInfo, tableAll } = await performanceRows(viewer, rawQuery, now);
  const modules = query.moduleId ? course.modules.filter((m) => String(m._id) === query.moduleId) : course.modules;

  const scored = rows.filter((r) => r.averageScore !== null);
  const tries = rows.flatMap((r) => r.scopedAttempts);
  const firsts = rows.flatMap((r) => [...firstByMission(r.scopedAttempts).values()]);
  const top = [...scored].sort((a, b) => b.averageScore - a.averageScore || a.student.lastName.localeCompare(b.student.lastName))[0] ?? null;
  const count = (status) => rows.filter((r) => r.status === status).length;
  const withStudents = scoped.filter((s) => rows.some((r) => String(r.section?._id) === String(s._id)));
  const chartSections = query.sectionId || withStudents.length < 2 ? [] : withStudents;

  const kpis = {
    students: rows.length,
    averageScore: round(average(scored.map((r) => r.averageScore))),
    scoredStudents: scored.length,
    firstTryPassRate: percent(firsts.filter((a) => a.isPassed).length, firsts.length),
    firstTries: firsts.length,
    attempts: tries.length,
    levelsPassed: rows.reduce((sum, r) => sum + r.missionsPassed, 0),
    levelsTotal: rows.reduce((sum, r) => sum + r.missionsTotal, 0),
    needHelp: count(STATUS.NEEDS_HELP),
    topScore: top ? { score: top.averageScore, name: `${top.student.firstName} ${top.student.lastName}`, id: String(top.student._id) } : null,
    passMark: PASS_MARK,
  };

  const pages = Math.max(1, Math.ceil(tableAll.length / PAGE_SIZE));
  const page = Math.min(query.page, pages);
  const support = rows.filter((r) => r.status === STATUS.NEEDS_HELP).sort(comparePriority).slice(0, LIST_SIZE);
  const listed = await withAvatars([...new Set([...scored.sort((a, b) => b.averageScore - a.averageScore).slice(0, LIST_SIZE), ...support])]);
  const byId = new Map(listed.map((r) => [String(r.student._id), r]));
  const withPicture = (list) => list.map((r) => person(byId.get(String(r.student._id)) ?? r));

  return {
    refreshedAt: now.toISOString(),
    filters: { section: query.sectionId, module: query.moduleId, range: query.range, status: query.status, q: query.q, sort: query.sort, dir: query.dir, page, level },
    options: {
      sections: sections.map((s) => ({ id: String(s._id), label: formatSectionLabel(s) })),
      modules: course.modules.map((m) => ({ id: String(m._id), moduleNumber: m.moduleNumber, title: m.title })),
    },
    rule: { passMark: PASS_MARK },
    kpis,
    statusCounts: Object.fromEntries(Object.values(STATUS).map((s) => [s, count(s)])),
    // Only sections with students in these filters get a bar (and a color).
    chartSections: chartSections.map((s) => ({ id: String(s._id), label: formatSectionLabel(s) })),
    byModule: scoresByModule(rows, course, modules, chartSections),
    trend: scoreTrend(rows, now),
    heatmap: levelHeatmap(rows, course, modules),
    triesByModule: triesByModule(rows, course, modules),
    scoreBuckets: SCORE_BUCKETS.map((b) => ({ ...b, count: scored.filter((r) => scoreBucketOf(r.averageScore) === b.key).length })),
    topPerformers: withPicture(scored.sort((a, b) => b.averageScore - a.averageScore || a.student.lastName.localeCompare(b.student.lastName)).slice(0, LIST_SIZE)),
    toSupport: withPicture(support),
    level: levelInfo,
    table: {
      rows: (await withAvatars(tableAll.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE))).map(tableRow),
      total: tableAll.length,
      page,
      pageSize: PAGE_SIZE,
      pages,
    },
    _all: tableAll,
  };
}

/** The table as CSV, for the filters. No email or other personal data. */
export function toPerformanceCsv(rows) {
  const head = ['Student', 'Section', 'Average score %', 'First try pass rate %', 'Mission levels passed', 'Attempts', 'XP', 'Last active', 'Status', 'Why this status'];
  const lines = rows.map(tableRow).map((r) => [
    r.name, r.section, r.averageScore ?? '', r.firstTryPassRate ?? '', `${r.missionsPassed} of ${r.missionsTotal}`, r.attempts, r.xp,
    r.lastActiveAt ? dayKey(new Date(r.lastActiveAt)) : 'Never', STATUS_LABELS[r.status], r.reason,
  ]);
  return [head, ...lines].map((line) => line.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export const studentsText = (n) => `${n} ${plural(n, 'student', 'students')}`;
