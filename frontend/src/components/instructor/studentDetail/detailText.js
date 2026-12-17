/**
 * Student detail panel words: pure functions, so a test can check each count and its grammar.
 * Easy words; no long dashes.
 */
import { PASS_MARK, plural } from '../../../utils/studentStatus.js';

export const countOf = (n, total) => `${n ?? 0} of ${total ?? 0}`;
export const attemptsText = (n) => `${n} ${plural(n, 'attempt', 'attempts')}`;
export const scoreText = (score) => (score === null || score === undefined ? 'No score yet' : `${score}%`);

export function lastActiveLine(days) {
  if (days === null || days === undefined) return 'Not active yet';
  if (days <= 0) return 'Last active today';
  if (days === 1) return 'Last active yesterday';
  return `Last active ${days} days ago`;
}

export function longDate(value) {
  if (!value) return '';
  return new Date(value).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });
}

export const joinedLine = (value) => (value ? `Joined ${longDate(value)}` : '');

export function activityDate(value) {
  const date = new Date(value);
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) });
}

export function xpLine(xp) {
  return `${(xp ?? 0).toLocaleString()} XP`;
}
export const badgesLine = (n) => `${n} ${plural(n, 'badge', 'badges')}`;

/** The four summary tiles. */
export function summaryTiles(s) {
  return [
    { key: 'progress', label: 'Overall progress', value: `${s.progressPercent ?? 0}%`, ring: s.progressPercent ?? 0, info: 'The share of published lessons this student has finished.' },
    { key: 'score', label: 'Average score', value: scoreText(s.averageScore), bar: s.averageScore, info: `The best score on each mission level, averaged. The mark shows the pass mark of ${PASS_MARK}.` },
    { key: 'levels', label: 'Mission levels passed', value: countOf(s.levelsPassed, s.levelsTotal), info: `Mission levels with a score of ${PASS_MARK} or more, out of all published levels.` },
    { key: 'xp', label: 'XP and badges', value: xpLine(s.xp), sub: badgesLine(s.badges?.length ?? 0), info: 'XP earned in mission levels, and the badges this student has earned.' },
  ];
}

export const MODULE_STATUS_ICONS = { completed: 'check-circle', 'in-progress': 'trend-up', 'not-started': 'clock', locked: 'lock' };

export function moduleAria(m) {
  return `Module ${m.moduleNumber}, ${m.statusLabel}. Lessons read ${countOf(m.lessonsRead, m.lessonsTotal)}. Mission levels passed ${countOf(m.levelsPassed, m.levelsTotal)}.`;
}

/** "Hi Ana ..." confirmation text before sending. */
export const reminderConfirmText = (firstName) => `${firstName} will get a notification in AgriCore inviting them to keep going. You can send one reminder per student every 24 hours.`;
