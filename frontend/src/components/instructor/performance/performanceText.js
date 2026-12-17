/**
 * Student Performance words: pure functions, so a test can check each count and its grammar.
 * Easy words for instructors; no long dashes.
 */
import { PASS_MARK, plural } from '../../../utils/studentStatus.js';
import { readFilters as readDashboardFilters, shortDate, students } from '../dashboard/dashboardText.js';

export const PERFORMANCE_KEYS = ['section', 'module', 'range', 'status', 'bucket', 'q', 'sort', 'dir', 'page', 'level'];

/** The filters from the address bar: the dashboard's, plus a heatmap level. */
export function readFilters(params) {
  const level = params.get('level') ?? '';
  return { ...readDashboardFilters(params), level: /^[a-f0-9]{24}$/i.test(level) ? level : '' };
}

const pct = (value) => (value === null || value === undefined ? 'No data' : `${value}%`);
export const tries = (n) => `${n} ${plural(n, 'try', 'tries')}`;

/** The six tiles: value, a help line, an info sentence and what a tap does. */
export function performanceTiles(k) {
  return [
    { key: 'score', label: 'Average score', value: k.averageScore, display: pct(k.averageScore), icon: 'target', help: k.scoredStudents ? `${students(k.scoredStudents)} with scores` : 'No scores yet', info: `Each student's best score on each level, averaged. The same number as on the dashboard. The mark shows the pass mark (${PASS_MARK}). Tap to list the lowest first.`, apply: { sort: 'score', dir: 'asc' }, passMark: true },
    { key: 'first-try', label: 'First try pass rate', value: k.firstTryPassRate, display: pct(k.firstTryPassRate), icon: 'check-circle', help: k.firstTries ? `Passed on the first of ${tries(k.firstTries)}` : 'No tries yet', info: `For each student and level, was the first try ${PASS_MARK} or more? Tap to list the lowest first.`, apply: { sort: 'firstTry', dir: 'asc' } },
    { key: 'attempts', label: 'Mission attempts', value: k.attempts, display: k.attempts.toLocaleString(), icon: 'refresh', help: 'Every try in the chosen time', info: 'All mission level tries by these students in the chosen time and module. Tap to list the most tries first.', apply: { sort: 'attempts', dir: 'desc' } },
    { key: 'levels', label: 'Mission levels passed', value: k.levelsPassed, display: `${k.levelsPassed} of ${k.levelsTotal}`, icon: 'layers', help: 'All students together', info: `Levels passed with ${PASS_MARK} or more, added up for all students, out of every level they can play. Tap to list the fewest first.`, apply: { sort: 'passed', dir: 'asc' } },
    { key: 'needs-help', label: 'Students who need help', value: k.needHelp, display: String(k.needHelp), icon: 'alert', help: `Below ${PASS_MARK} or away 7 days`, info: 'Average score below 70, or no activity for 7 days. A student who finished everything is never flagged. Tap to show only them.', apply: { status: 'needs-help', bucket: '' }, risk: k.needHelp > 0 },
    { key: 'top', label: 'Top score', value: k.topScore?.score ?? null, display: pct(k.topScore?.score ?? null), icon: 'award', help: k.topScore ? k.topScore.name : 'No scores yet', info: 'The highest average score of one student. Tap to list the highest first.', apply: { sort: 'score', dir: 'desc' } },
  ];
}

export function byModuleSummary(rows) {
  if (!rows.length) return 'No published modules yet.';
  return `${rows.map((m) => `Module ${m.moduleNumber}: ${m.average === null ? 'no scores' : `${m.average}%`}`).join('. ')}.`;
}

export function trendSummary(weeks) {
  const withData = weeks.filter((w) => w.average !== null);
  if (!withData.length) return 'No tries in the last 8 weeks.';
  const last = withData.at(-1);
  return `Tries in ${withData.length} of the last 8 weeks. The latest week with tries (from ${shortDate(last.week)}) averaged ${last.average}% over ${tries(last.tries)}.`;
}

export function heatCellText(cell, moduleNumber) {
  if (!cell.students) return `Module ${moduleNumber}, level ${cell.level}: no students`;
  return `Module ${moduleNumber}, level ${cell.level}: ${cell.percent}% passed (${cell.passed} of ${students(cell.students)})`;
}

export function heatmapSummary(heatmap) {
  const cells = heatmap.flatMap((m) => m.levels.map((l) => ({ ...l, moduleNumber: m.moduleNumber }))).filter((c) => c.students);
  if (!cells.length) return 'No mission levels yet.';
  const low = cells.reduce((a, b) => (b.percent < a.percent ? b : a));
  return `The hardest level is Module ${low.moduleNumber}, level ${low.level}: ${low.percent}% passed.`;
}

export function triesSummary(rows) {
  const total = rows.reduce((s, m) => s + m.firstTry + m.afterRetries + m.notYet, 0);
  if (!total) return 'No tries yet.';
  const first = rows.reduce((s, m) => s + m.firstTry, 0);
  const retry = rows.reduce((s, m) => s + m.afterRetries, 0);
  return `Of ${total} student ${plural(total, 'level', 'levels')} tried: ${first} passed on the first try, ${retry} after retries, ${total - first - retry} not passed yet.`;
}

