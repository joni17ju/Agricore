/**
 * Student detail panel on the server: who may open a student, published modules only, counts
 * such as "1 of 2", module statuses, Needs practice, email only where the roster shows it, no
 * answer keys or password data, the reminder (notification, 1 per 24 hours, logged), previous and
 * next in list order, and the profile picture with the initials fallback.
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { moduleStatusOf, needsPracticeOf, reminderMessage } from '../utils/studentDetail.js';
import { avatarColorOf, initialsOf } from '../utils/classDashboard.js';
import { seedFixture, startTestServer } from './helpers.js';

const DAY = 86400000;
const ago = (days) => new Date(Date.now() - days * DAY);
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

describe('panel rules', () => {
  test('module status: Completed, Locked, Not started, In progress', () => {
    assert.equal(moduleStatusOf({ isCleared: true, isUnlocked: true, lessonsRead: 5, attempts: 3 }), 'completed');
    assert.equal(moduleStatusOf({ isCleared: false, isUnlocked: false, lessonsRead: 0, attempts: 0 }), 'locked');
    assert.equal(moduleStatusOf({ isCleared: false, isUnlocked: true, lessonsRead: 0, attempts: 0 }), 'not-started');
    assert.equal(moduleStatusOf({ isCleared: false, isUnlocked: true, lessonsRead: 1, attempts: 0 }), 'in-progress');
  });
  test('Needs practice: the 3 lowest scores, and whether any is below 70', () => {
    const l = (n, score) => ({ lessonNumber: n, moduleNumber: 1, score });
    const low = needsPracticeOf([l(1, 90), l(2, 50), l(3, null), l(4, 75), l(5, 80)]);
    assert.deepEqual(low.lessons.map((x) => x.score), [50, 75, 80]);
    assert.equal(low.belowPassMark, true);
    assert.equal(needsPracticeOf([l(1, 90), l(2, 85)]).belowPassMark, false);
  });
  test('initials and a stable color', () => {
    assert.equal(initialsOf({ firstName: 'ana', lastName: 'cruz' }), 'AC');
    assert.equal(avatarColorOf('abc'), avatarColorOf('abc'));
    assert.ok(avatarColorOf('abc') >= 0 && avatarColorOf('abc') < 8);
  });
  test('reminder words depend on the status', () => {
    assert.equal(reminderMessage({ firstName: 'Ana', status: 'needs-help', reasonCode: 'inactive', moduleNumber: 2 }), 'Hi Ana, your instructor invites you to continue Module 2 in AgriCore.');
    assert.match(reminderMessage({ firstName: 'Ana', status: 'not-started', reasonCode: 'not-started', moduleNumber: 1 }), /start Module 1/);
    assert.match(reminderMessage({ firstName: 'Ana', status: 'needs-help', reasonCode: 'low-score', moduleNumber: 1 }), /practice Module 1 again/);
    assert.match(reminderMessage({ firstName: 'Ana', status: 'finished', reasonCode: 'finished', moduleNumber: 1 }), /great work/);
  });
});

describe('the student detail endpoint', () => {
  let ctx;
  let fx;
  const ids = {};
  before(async () => {
    ctx = await startTestServer();
    fx = await seedFixture(ctx, { moduleFields: { title: 'Pest Basics' } });
    const { User, Module, Lesson, Mission, MissionAttempt, Progress } = ctx.models;
    const lesson2 = await Lesson.create({ moduleId: fx.module._id, lessonNumber: 2, title: 'Natural enemies' });
    const mission2 = await Mission.create({ lessonId: lesson2._id, levelNumber: 1, maxXP: 100, answerKey: 'SECRET-KEY', scenarioData: { title: 'Second', scenarios: [{ id: 's1', choices: [{ id: 'good', points: 100, isCorrect: true }] }] } });
    const weeds = await Module.create({ moduleNumber: 2, title: 'Weeds', gameType: 'matching' });
    const weedLesson = await Lesson.create({ moduleId: weeds._id, lessonNumber: 1, title: 'Know the weeds' });
    await Mission.create({ lessonId: weedLesson._id, levelNumber: 1, maxXP: 100, gameType: 'matching', scenarioData: { title: 'Weeds', pairs: [] } });
    const draft = await Module.create({ moduleNumber: 3, title: 'Draft module', gameType: 'identification' });
    await Lesson.create({ moduleId: draft._id, lessonNumber: 1, title: 'Draft lesson', isPublished: false });
    await Module.create({ moduleNumber: 6, title: 'testing', gameType: 'decision-making' });
    const make = async (name, extra = {}, createdDaysAgo = 60) => {
      const user = await User.create({ role: 'student', firstName: name, lastName: 'Cruz', email: `${name.toLowerCase()}@class.agricore.local`, passwordHash: 'x', sectionId: fx.sectionA._id, ...extra });
      await User.collection.updateOne({ _id: user._id }, { $set: { createdAt: ago(createdDaysAgo) } });
      ids[name] = user._id;
      return user;
    };
    const fin = await make('Fin', { earnedBadges: [{ code: 'first-mission', earnedAt: ago(20) }] });
    const low = await make('Low');
    await make('Idle');
    await make('New', {}, 1);
    const good = await make('Good', { avatarUrl: PNG });
    const attempt = (student, mission, score, daysAgo) => ({ studentId: student._id, missionId: mission._id, score, xpEarned: score, timeSpentSeconds: 60, isPassed: score >= 70, attemptedAt: ago(daysAgo) });
    await MissionAttempt.create([
      attempt(fin, fx.mission, 95, 20), attempt(fin, mission2, 90, 20),
      attempt(low, fx.mission, 40, 2), attempt(low, fx.mission, 50, 1),
      attempt(good, fx.mission, 85, 1),
    ]);
    await Progress.create([
      { studentId: fin._id, lessonId: fx.lesson._id, status: 'completed' },
      { studentId: fin._id, lessonId: lesson2._id, status: 'completed' },
      { studentId: low._id, lessonId: fx.lesson._id, status: 'completed' },
    ]);
  });
  after(async () => { await ctx?.stop(); });

  const get = (path, token = fx.tokens.teachA) => ctx.call('GET', path, { token });

  test('who may open a student: own instructor and admin yes; another section and students no', async () => {
    assert.equal((await get(`/students/${ids.Fin}/detail`)).status, 200);
    assert.equal((await get(`/students/${fx.cara._id}/detail`)).status, 403);
    assert.equal((await get(`/students/${fx.cara._id}/detail`, fx.tokens.admin)).status, 200);
    assert.equal((await get(`/students/${ids.Fin}/detail`, fx.tokens.ana)).status, 403);
    assert.equal((await get('/students/nope/detail')).status, 400);
  });

  test('published modules only, counts, XP, badges, status and why', async () => {
    const { body } = await get(`/students/${ids.Fin}/detail`);
    assert.deepEqual(body.modules.map((m) => m.title), ['Pest Basics', 'Weeds']);
    assert.equal(body.student.levelsTotal, 3);
    assert.equal(body.student.levelsPassed, 2);
    assert.equal(body.student.status, 'needs-help');
    assert.equal(body.student.why, 'No activity for 20 days');
    assert.equal(body.student.progressPercent, 67);
    assert.equal(body.student.xp, 185);
    assert.deepEqual(body.student.badges.map((b) => b.code), ['first-mission']);
    assert.equal(body.modules[0].status, 'completed');
    assert.equal(body.modules[0].lessonsRead, 2);
    assert.equal(body.modules[0].levelsPassed, 2);
    assert.equal(body.modules[1].status, 'not-started');
    assert.equal(body.student.section.startsWith('Test A'), true);
  });

  test('module statuses, Locked until read, Needs practice and recent activity', async () => {
    const { body } = await get(`/students/${ids.Low}/detail`);
    assert.equal(body.student.why, 'Average score 50%');
    assert.equal(body.student.levelsPassed, 0);
    assert.equal(body.modules[0].status, 'in-progress');
    assert.equal(body.modules[0].levelsLocked, true, 'lesson 2 is not read, so the levels are locked');
    assert.equal(body.modules[1].status, 'locked');
    assert.equal(body.needsPractice.belowPassMark, true);
    assert.deepEqual(body.needsPractice.lessons.map((l) => [l.lessonNumber, l.score]), [[1, 50]]);
    assert.equal(body.recent.length, 3);
    assert.ok(body.recent.every((r, i) => i === 0 || new Date(body.recent[i - 1].at) >= new Date(r.at)), 'newest first');
    assert.ok(body.recent.some((r) => r.type === 'lesson' && r.text.startsWith('Read Module 1, Lesson 1')));
    assert.ok(body.recent.some((r) => r.type === 'attempt' && r.score === 50 && r.isPassed === false));
    const newbie = (await get(`/students/${ids.New}/detail`)).body;
    assert.equal(newbie.modules[0].status, 'not-started');
    assert.equal(newbie.recent.length, 0);
  });

  test('email only for those who see it on the roster; no answer keys or password data', async () => {
    const { body } = await get(`/students/${ids.Fin}/detail`);
    assert.equal(body.student.email, 'fin@class.agricore.local');
    const text = JSON.stringify(body);
    assert.ok(!/SECRET-KEY|isCorrect|choices|passwordHash|joinPassword|codeHash|scenario/i.test(text));
  });

  test('previous and next follow the list order', async () => {
    const byName = (await get(`/students/${ids.Idle}/detail?sort=name`)).body.nav;
    assert.deepEqual([byName.previousId, byName.nextId], [String(ids.Good), String(ids.Low)]);
    const first = (await get(`/students/${ids.Fin}/detail?sort=name`)).body.nav;
    assert.equal(first.previousId, null);
    assert.equal(first.position, 1);
    const roster = (await get(`/students/${ids.Fin}/detail?list=roster`)).body.nav;
    assert.ok(roster.total >= 5);
  });

  test('the profile picture, and the initials when there is none', async () => {
    const good = (await get(`/students/${ids.Good}/detail`)).body.student;
    assert.match(good.avatar, /^\/students\/[a-f0-9]{24}\/avatar\?v=\d+$/);
    const img = await get(good.avatar);
    assert.equal(img.status, 200);
    assert.equal(img.headers.get('content-type'), 'image/png');
    assert.equal((await get(good.avatar, fx.tokens.ana)).status, 403);
    const fin = (await get(`/students/${ids.Fin}/detail`)).body.student;
    assert.equal(fin.avatar, null);
    assert.equal(fin.initials, 'FC');
    assert.equal(typeof fin.avatarColor, 'number');
    assert.equal((await get(`/students/${ids.Fin}/avatar`)).status, 404);
  });

  test('the reminder: a notification, at most 1 per 24 hours, logged; students cannot send', async () => {
    const first = await ctx.call('POST', `/students/${ids.Low}/reminder`, { token: fx.tokens.admin });
    assert.equal(first.status, 200);
    assert.equal(first.body.body, 'Hi Low, your instructor invites you to practice Module 1 again in AgriCore. You can do it!');
    const notes = await ctx.models.Notification.find({ userId: ids.Low, type: 'reminder' }).lean();
    assert.equal(notes.length, 1);
    const again = await ctx.call('POST', `/students/${ids.Low}/reminder`, { token: fx.tokens.admin });
    assert.equal(again.status, 429);
    assert.match(again.body.message, /already got a reminder in the last 24 hours/);
    const log = await ctx.models.ActivityLog.findOne({ action: 'send-reminder', entityId: ids.Low }).lean();
    assert.ok(log && log.actorRole === 'admin' && /Sent a reminder to Low Cruz/.test(log.summary));
    assert.equal((await ctx.call('POST', `/students/${ids.Low}/reminder`, { token: fx.tokens.ana })).status, 403);
    // Sending a reminder is for the administrator only.
    assert.equal((await ctx.call('POST', `/students/${ids.Low}/reminder`, { token: fx.tokens.teachA })).status, 403);
    assert.equal((await ctx.call('POST', `/students/${fx.cara._id}/reminder`, { token: fx.tokens.teachA })).status, 403);
    const detail = (await get(`/students/${ids.Low}/detail`)).body;
    assert.equal(detail.reminder.canSend, false);
    assert.ok(detail.reminder.nextAllowedAt);
  });
});
