/**
 * The admin Reports page: one read only request for the chosen filters (batch, section, module,
 * date range). Every number comes from utils/gradebook.js, so the page, the exports and Student
 * Performance agree. Only real students (role student) and published modules are counted.
 */
import { PASS_MARK, SCORE_BUCKETS, STATUS, scoreBucketOf } from './studentStatus.js';
import { avatarColorOf, average, initialsOf, percent, withAvatars } from './classDashboard.js';
import { scoreTrend } from './studentPerformance.js';
import { formatSectionLabel } from './sectionLabel.js';
import { REMARKS, buildGrades, sectionDisplayName, sectionSummary } from './gradebook.js';

/** The status chip of a section row. */
export function sectionStatusOf(row) {
  if (!row.students) return { key: 'empty', label: 'No students' };
  if (row.averageScore === null) return { key: 'not-started', label: 'No scores yet' };
  if (row.completion >= 100 && row.averageScore >= PASS_MARK) return { key: 'finished', label: 'Finished' };
  if (row.averageScore < PASS_MARK) return { key: 'needs-help', label: 'Needs help' };
  return { key: 'on-track', label: 'On track' };
}

export async function buildAdminReports(viewer, raw = {}, now = new Date()) {
  const { filters, course, modules, terms, termOf, ownSections, sections, rows, grades } = await buildGrades(viewer, raw, now);
  const scored = grades.filter((g) => g.overall !== null);
  const kpis = {
    students: grades.length,
    averageScore: scored.length ? Math.round(average(scored.map((g) => g.overall))) : null,
    completionRate: grades.length ? Math.round(average(grades.map((g) => g.completion))) : null,
    passedAll: grades.filter((g) => g.remarks === REMARKS.PASSED).length,
    needHelp: rows.filter((r) => r.status === STATUS.NEEDS_HELP).length,
    passMark: PASS_MARK,
  };
  const sectionRows = sectionSummary(sections, grades).map((s) => ({ ...s, status: sectionStatusOf(s) }));
  const moduleCompletion = modules.map((m) => {
    const lessons = course.lessons.filter((l) => String(l.moduleId) === String(m._id)).length;
    const done = rows.reduce((sum, r) => sum + (r.chain.modules.find((x) => x.moduleId === String(m._id))?.completedLessons ?? 0), 0);
    return { id: String(m._id), moduleNumber: m.moduleNumber, title: m.title, percent: percent(done, rows.length * lessons) ?? 0 };
  });
  const options = {
    batches: terms.map((t) => ({ id: String(t._id), name: t.name, isCurrent: Boolean(t.isCurrent) })),
    sections: ownSections
      .filter((s) => !filters.batchId || termOf(s) === filters.batchId)
      .map((s) => ({ id: String(s._id), name: sectionDisplayName(s.sectionName), batch: s.schoolYear ?? '', label: formatSectionLabel({ sectionName: sectionDisplayName(s.sectionName), schoolYear: s.schoolYear }) }))
      .sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true })),
    modules: course.modules.map((m) => ({ id: String(m._id), name: `Module ${m.moduleNumber}`, title: m.title })),
  };
  // Profile circles for the section panel: initials, a stable color, and the photo path when there is one.
  const avatars = new Map((await withAvatars(rows)).map((r) => [String(r.student._id), r.avatar]));
  const byId = new Map(rows.map((r) => [String(r.student._id), r.student]));
  return {
    refreshedAt: now.toISOString(),
    filters: { batch: filters.batchId, section: filters.sectionId, module: filters.moduleId, range: filters.range },
    options,
    kpis,
    sections: sectionRows,
    scoreBuckets: SCORE_BUCKETS.map((b) => ({ key: b.key, label: b.label, count: scored.filter((g) => scoreBucketOf(g.overall) === b.key).length })),
    moduleCompletion,
    weekly: scoreTrend(rows, now).map((w) => ({ week: w.week, tries: w.tries, average: w.average })),
    gradebook: {
      modules: modules.map((m) => ({ id: String(m._id), label: `M${m.moduleNumber}`, title: m.title })),
      rows: grades.map((g) => ({
        id: g.id, no: g.no, lastName: g.lastName, firstName: g.firstName, email: g.email, initials: initialsOf(byId.get(g.id)), avatarColor: avatarColorOf(g.id), avatar: avatars.get(g.id) ?? null, sectionId: g.sectionId, section: g.section, batch: g.batch,
        scores: g.scores, missionsAverage: g.missionsAverage, overall: g.overall, xp: g.xp, completion: g.completion, remarks: g.remarks, lastActiveAt: g.lastActiveAt,
      })),
    },
  };
}
