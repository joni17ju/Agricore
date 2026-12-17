/**
 * Class Dashboard words: pure functions, so a test can check every count and its grammar.
 * Easy words for instructors; no long dashes.
 */
import { PASS_MARK, SCORE_BUCKETS, STATUS_LABELS, plural } from '../../../utils/studentStatus.js';

export { plural };

export const FILTER_KEYS = ['section', 'module', 'range', 'status', 'bucket', 'q', 'sort', 'dir', 'page'];
export const RANGE_OPTIONS = [
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: 'all', label: 'All time' },
];
export const STATUS_KEYS = ['needs-help', 'not-started', 'on-track', 'finished'];
export const STATUS_OPTIONS = [
  { value: '', label: 'All students' },
  ...STATUS_KEYS.map((key) => ({ value: key, label: STATUS_LABELS[key] })),
  { value: 'inactive', label: 'No activity for 7 days' },
];
export const STATUS_ICONS = { 'needs-help': 'alert', 'not-started': 'clock', 'on-track': 'check', finished: 'award', inactive: 'clock' };
export const statusLabel = (key) => (key === 'inactive' ? 'No activity for 7 days' : STATUS_LABELS[key] ?? 'All students');
export const bucketLabel = (key) => SCORE_BUCKETS.find((b) => b.key === key)?.label ?? '';

export const students = (n) => `${n} ${plural(n, 'student', 'students')}`;

/** The filters from the address bar, with safe defaults. */
export function readFilters(params) {
  const get = (key) => params.get(key) ?? '';
  return {
    section: get('section'),
    module: get('module'),
    range: ['7d', '30d'].includes(get('range')) ? get('range') : 'all',
    status: [...STATUS_KEYS, 'inactive'].includes(get('status')) ? get('status') : '',
    bucket: SCORE_BUCKETS.some((b) => b.key === get('bucket')) ? get('bucket') : '',
    q: get('q'),
    sort: get('sort') || 'status',
    dir: get('dir') === 'desc' ? 'desc' : 'asc',
    page: Math.max(1, Number.parseInt(get('page'), 10) || 1),
  };
}

/** How many of the four main filters differ from the default (for the phone "Filters" button). */
export const activeFilterCount = (f) => [f.section, f.module, f.range !== 'all' ? f.range : '', f.status].filter(Boolean).length;

/** Rows of the "Needs your attention" strip. Zero rows are left out. Never a password. */
export function attentionRows({ pendingRequests = 0, needHelp = 0, inactive = 0, temporaryPasswordSections = 0 } = {}) {
  const rows = [];
  if (pendingRequests > 0) {
    rows.push({ key: 'requests', icon: 'user-check', count: pendingRequests, text: `${pendingRequests} student ${plural(pendingRequests, 'request is', 'requests are')} waiting for you`, action: 'Review requests', to: '/instructor/requests' });
  }
  if (needHelp > 0) {
    rows.push({ key: 'needs-help', icon: 'alert', count: needHelp, text: `${needHelp} ${plural(needHelp, 'student needs', 'students need')} help`, action: 'Show them', status: 'needs-help', tone: 'risk' });
  }
  if (inactive > 0) {
    rows.push({ key: 'inactive', icon: 'clock', count: inactive, text: `${inactive} ${plural(inactive, 'student has', 'students have')} had no activity for 7 days or more`, action: 'Show them', status: 'inactive' });
  }
  if (temporaryPasswordSections > 0) {
    rows.push({ key: 'password', icon: 'lock', count: temporaryPasswordSections, text: `${temporaryPasswordSections} ${plural(temporaryPasswordSections, 'section still uses', 'sections still use')} a temporary password. Change it in My sections.`, action: 'Open My sections', to: '/instructor/sections', tone: 'neutral' });
  }
  return rows;
}

const pct = (value) => (value === null || value === undefined ? 'No data' : `${value}%`);

/** The six KPI tiles: value, a one line help, an info sentence and the filter a tap applies. */
export function kpiTiles(kpis) {
  return [
    { key: 'students', label: 'Students', value: kpis.students, display: String(kpis.students), icon: 'users', help: 'Approved, in your sections', info: 'Only approved, active students in your own sections count. Pending requests and test accounts do not.', apply: { status: '', bucket: '' } },
    { key: 'progress', label: 'Average progress', value: kpis.averageProgress, display: pct(kpis.averageProgress), icon: 'trend-up', help: 'Lessons finished, on average', info: 'For each student, the share of published lessons finished, then the average of all students. Tap to list the lowest first.', apply: { sort: 'progress', dir: 'asc' } },
    { key: 'score', label: 'Average score', value: kpis.averageScore, display: pct(kpis.averageScore), icon: 'target', help: kpis.scoredStudents ? 'Best score on each level' : 'No scores yet', info: `Each student's best score on each level, averaged (${students(kpis.scoredStudents)} with scores). The thin mark shows the pass mark (${PASS_MARK}). Tap to list the lowest first.`, apply: { sort: 'score', dir: 'asc' }, passMark: true },
    { key: 'pass', label: 'Mission pass rate', value: kpis.missionPassRate, display: pct(kpis.missionPassRate), icon: 'check-circle', help: kpis.tries ? `Tries scoring ${PASS_MARK} or more` : 'No tries yet', info: `Of all ${kpis.tries} mission level ${plural(kpis.tries, 'try', 'tries')} in the chosen time, the share that scored ${PASS_MARK} or more. Tap to list students with the fewest passed missions first.`, apply: { sort: 'passed', dir: 'asc' } },
    { key: 'needs-help', label: 'Need help', value: kpis.needHelp, display: String(kpis.needHelp), icon: 'alert', help: `Below ${PASS_MARK} or away 7 days`, info: 'A student needs help when the average score is below 70, or there was no activity for 7 days. A student who finished everything is never flagged. Tap to show only them.', apply: { status: 'needs-help', bucket: '' }, risk: kpis.needHelp > 0 },
    { key: 'active', label: 'Active this week', value: kpis.activeThisWeek, display: String(kpis.activeThisWeek), icon: 'clock', help: 'Played in the last 7 days', info: 'Students who tried at least one mission level in the last 7 days. Tap to see the last 7 days only.', apply: { range: '7d' } },
  ];
}

/** One line text summaries of each chart (shown under the chart and read by screen readers). */
export function statusSummary(counts) {
  const parts = STATUS_KEYS.map((key) => `${STATUS_LABELS[key]}: ${counts[key] ?? 0}`);
  return `${parts.join(', ')}.`;
}

export function bucketSummary(buckets, passMark = PASS_MARK) {
  const total = buckets.reduce((sum, b) => sum + b.count, 0);
  if (!total) return 'No scores yet.';
  const below = buckets.filter((b) => b.max < passMark).reduce((sum, b) => sum + b.count, 0);
  return `${students(total)} with scores. ${below} below the pass mark of ${passMark}, ${total - below} at or above it.`;
}

export function moduleSummary(modules) {
  if (!modules.length) return 'No published modules yet.';
  return `${modules.map((m) => `Module ${m.moduleNumber}: ${m.cleared} of ${students(m.students)}`).join('. ')}.`;
}

export function activitySummary(activity) {
  const total = activity.reduce((sum, d) => sum + d.active, 0);
  if (!total) return 'No activity in the last 30 days.';
  const best = activity.reduce((a, b) => (b.active > a.active ? b : a));
  const days = activity.filter((d) => d.active > 0).length;
  return `Students were active on ${days} of the last 30 days. The busiest day was ${shortDate(best.date)} with ${students(best.active)}.`;
}

export function radarSummary(modules) {
  if (!modules.length) return 'No published modules yet.';
  return `${modules.map((m) => `Module ${m.moduleNumber}: average score ${pct(m.averageScore)}, completion ${m.completionRate}%`).join('. ')}.`;
}

export function shortDate(value) {
  if (!value) return 'Never';
  const date = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00`) : new Date(value);
  return date.toLocaleDateString('en-PH', { month: 'short', day: 'numeric' });
}

/** "Today", "Yesterday", "9 days ago" or "Never". */
export function lastActiveText(days) {
  if (days === null || days === undefined) return 'Never';
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return `${days} days ago`;
}

/** "1 to 10 of 23" */
export function pageText({ page, pageSize, total }) {
  if (!total) return '0 of 0';
  const from = (page - 1) * pageSize + 1;
  return `${from} to ${Math.min(total, page * pageSize)} of ${total}`;
}

export const basedOn = (n) => `based on ${students(n)}`;
