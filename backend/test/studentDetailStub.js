/**
 * A student detail panel answer for stubbed screen tests (the same shape as
 * backend/utils/studentDetail.js). Self contained: it is sent into the page as text.
 */
export function detailStub(id, ids, list) {
  const at = ids.indexOf(id);
  const n = at + 1;
  const days = 9;
  return {
    student: {
      id, name: `Student ${String(n).padStart(2, '0')}`, firstName: 'Student', initials: 'S' + n, avatarColor: n % 6, avatar: null,
      email: `s${n}@x.test`, section: 'BSA 1-A | A.Y. 2026-2027', status: 'needs-help', statusLabel: 'Needs help', why: `No activity for ${days} days`,
      progressPercent: 40, averageScore: 52, levelsPassed: 1, levelsTotal: 25, xp: 320, badges: [{ code: 'first-mission', earnedAt: new Date().toISOString() }],
      lastActiveAt: new Date(Date.now() - days * 86400000).toISOString(), daysInactive: days, joinedAt: '2026-08-04T00:00:00.000Z',
    },
    modules: [
      { moduleId: 'm1', moduleNumber: 1, title: 'Pest Basics', status: 'in-progress', statusLabel: 'In progress', lessonsRead: 1, lessonsTotal: 5, levelsPassed: 0, levelsTotal: 5, levelsLocked: true, averageScore: 52,
        lessons: [{ lessonId: 'l1', lessonNumber: 1, moduleNumber: 1, title: 'Know the pests', read: true, score: 52, attempts: 3, levels: 1 }, { lessonId: 'l2', lessonNumber: 2, moduleNumber: 1, title: 'Natural enemies', read: false, score: null, attempts: 0, levels: 1 }] },
      { moduleId: 'm2', moduleNumber: 2, title: 'Plant Pathology', status: 'locked', statusLabel: 'Locked', lessonsRead: 0, lessonsTotal: 6, levelsPassed: 0, levelsTotal: 5, levelsLocked: true, averageScore: null, lessons: [] },
    ],
    needsPractice: { lessons: [{ lessonId: 'l1', lessonNumber: 1, moduleNumber: 1, title: 'Know the pests', score: 52 }], belowPassMark: true },
    recent: [
      { id: 'a1', type: 'attempt', at: new Date(Date.now() - days * 86400000).toISOString(), text: 'Module 1, Lesson 1: Know the pests, level 1', score: 52, isPassed: false },
      { id: 'p1', type: 'lesson', at: new Date(Date.now() - 10 * 86400000).toISOString(), text: 'Read Module 1, Lesson 1: Know the pests' },
    ],
    nav: { previousId: ids[at - 1] ?? null, nextId: ids[at + 1] ?? null, position: n, total: ids.length, list },
    reminder: { canSend: true, nextAllowedAt: null },
    passMark: 70,
  };
}

/** 24 character ids, like the server's, for stubbed rows. */
export const stubId = (i) => `aaaaaaaaaaaaaaaaaaaaaa${String(i).padStart(2, '0')}`;
