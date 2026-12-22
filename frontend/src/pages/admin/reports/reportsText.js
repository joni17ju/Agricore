import { PASS_MARK, plural } from '../../../utils/studentStatus.js';

export const students = (n) => `${n} ${plural(n, 'student', 'students')}`;
export const pct = (v) => (v === null || v === undefined ? 'None yet' : `${v}%`);
export const score = (v) => (v === null || v === undefined ? '' : Number.isInteger(v) ? String(v) : v.toFixed(1));

export const TABS = [
  { value: 'overview', label: 'Overview', icon: 'chart' },
  { value: 'grades', label: 'Grades', icon: 'table' },
  { value: 'sections', label: 'Progress per section', icon: 'layers' },
  { value: 'exports', label: 'Exports', icon: 'save' },
];

export const RANGES = [
  { value: 'all', label: 'All time' },
  { value: '30d', label: 'Last 30 days' },
  { value: '7d', label: 'Last 7 days' },
];

export const REMARK_TONES = { Passed: 'pass', 'In progress': 'progress', 'Needs help': 'fail', 'Not started': 'none' };

/** The five summary tiles. Each opens the Grades tab with a matching filter. */
export function reportTiles(k) {
  return [
    { key: 'students', label: 'Students', value: k.students, display: String(k.students), icon: 'users', help: 'Approved, in the chosen sections', info: 'Only approved, active student accounts count. Instructors, admins and test accounts do not.', apply: { tab: 'grades', remarks: '' } },
    { key: 'score', label: 'Average score', value: k.averageScore, display: pct(k.averageScore), icon: 'target', help: k.averageScore === null ? 'No scores yet' : 'Best score on each level', info: `Each student's average of their best score on each mission level, then the average of all students. The thin mark is the pass mark (${PASS_MARK}).`, apply: { tab: 'grades', sort: 'overall' }, passMark: true },
    { key: 'completion', label: 'Completion rate', value: k.completionRate, display: pct(k.completionRate), icon: 'trend-up', help: 'Lessons finished, on average', info: 'For each student, the share of published lessons finished, then the average of all students.', apply: { tab: 'grades', sort: 'completion' } },
    { key: 'passed', label: 'Passed all modules', value: k.passedAll, display: String(k.passedAll), icon: 'award', help: `Finished, average ${PASS_MARK} or more`, info: `Students who finished every published module with an overall average of ${PASS_MARK} or more.`, apply: { tab: 'grades', remarks: 'Passed' } },
    { key: 'needs-help', label: 'Need help', value: k.needHelp, display: String(k.needHelp), icon: 'alert', help: `Below ${PASS_MARK} or away 7 days`, info: `Average below ${PASS_MARK}, or no activity for 7 days or more. A student who finished everything is never flagged.`, apply: { tab: 'grades', remarks: 'Needs help' }, risk: k.needHelp > 0 },
  ];
}

export const sectionBarsSummary = (rows) => (rows.length
  ? `Progress per section: ${rows.map((r) => `${r.section}, ${r.completion ?? 0} percent, ${students(r.students)}`).join('; ')}.`
  : 'No sections with students yet.');

export const moduleSummary = (rows) => (rows.length
  ? `Module completion: ${rows.map((m) => `Module ${m.moduleNumber} ${m.title}, ${m.percent} percent`).join('; ')}.`
  : 'No published modules yet.');

export function weeklySummary(weeks) {
  const total = weeks.reduce((sum, w) => sum + w.tries, 0);
  if (!total) return 'No mission tries in the last 8 weeks.';
  const best = weeks.reduce((a, b) => (b.tries > a.tries ? b : a));
  return `Mission tries in the last 8 weeks: ${total} in all. The busiest week started ${weekLabel(best.week)} with ${best.tries} ${plural(best.tries, 'try', 'tries')}.`;
}

/** "Dec 14" from "2026-12-14". */
export function weekLabel(key) {
  const [y, m, d] = String(key).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** "Dec 20, 2026" or "Never". */
export const dayText = (value) => (value ? new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Never');
