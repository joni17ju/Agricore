/**
 * Class Dashboard on the server: one status rule, who counts, only published modules, equal
 * counts across tiles, charts and the table, histogram buckets, sort, search and paging, the CSV
 * export, and the role checked drawers (no answer keys, no personal data).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { after, before, describe, test } from 'node:test';
import { scoreBucketOf, studentStatusOf, SCORE_BUCKETS } from '../utils/studentStatus.js';
import { isTestAccount, normalizeQuery, toCsv } from '../utils/classDashboard.js';
import { seedFixture, startTestServer } from './helpers.js';

const metrics = (over = {}) => ({ totalLessons: 4, progressPercent: 50, attemptsCount: 3, daysInactive: 1, averageBestScore: 80, ...over });
const DAY = 86400000;
const ago = (days) => new Date(Date.now() - days * DAY);

describe('the one status rule', () => {
  test('the server and browser copies are the same file', () => {
    const server = fs.readFileSync(new URL('../utils/studentStatus.js', import.meta.url));
    const browser = fs.readFileSync(new URL('../../frontend/src/utils/studentStatus.js', import.meta.url));
    assert.ok(server.equals(browser), 'backend/utils/studentStatus.js and frontend/src/utils/studentStatus.js must match');
  });
  test('100% is Finished and never flagged, even after weeks of no activity and a low score', () => {
    assert.equal(studentStatusOf(metrics({ progressPercent: 100, daysInactive: 40, averageBestScore: 30 })).status, 'finished');
  });
  test('no activity for 7 days needs help; 6 days does not', () => {
    assert.deepEqual(
      [studentStatusOf(metrics({ daysInactive: 7 })).status, studentStatusOf(metrics({ daysInactive: 6 })).status],
      ['needs-help', 'on-track'],
    );
    assert.equal(studentStatusOf(metrics({ daysInactive: 9 })).reason, 'No activity for 9 days');
    assert.equal(studentStatusOf(metrics({ daysInactive: 1, averageBestScore: 52 })).reason, 'Average score 52%');
  });
  test('below the pass mark (70) needs help; 70 is on track', () => {
    assert.equal(studentStatusOf(metrics({ averageBestScore: 69 })).status, 'needs-help');
    assert.equal(studentStatusOf(metrics({ averageBestScore: 70 })).status, 'on-track');
  });
  test('not started is separate until the account is 7 days old', () => {
    const now = new Date('2026-12-17T08:00:00');
    const none = metrics({ attemptsCount: 0, daysInactive: null, averageBestScore: null, progressPercent: 0 });
    assert.equal(studentStatusOf(none, { accountCreatedAt: new Date('2026-12-12T08:00:00'), now }).status, 'not-started');
    assert.equal(studentStatusOf(none, { accountCreatedAt: new Date('2026-12-10T08:00:00'), now }).status, 'needs-help');
  });
  test('histogram buckets: 0 to 59, 60 to 69, 70 to 79, 80 to 89, 90 to 100', () => {
    assert.deepEqual(SCORE_BUCKETS.map((b) => b.label), ['0 to 59', '60 to 69', '70 to 79', '80 to 89', '90 to 100']);
    assert.deepEqual([0, 59, 59.4, 60, 69, 70, 79, 80, 89, 90, 100].map(scoreBucketOf), ['0-59', '0-59', '0-59', '60-69', '60-69', '70-79', '70-79', '80-89', '80-89', '90-100', '90-100']);
    assert.equal(scoreBucketOf(null), null);
  });
  test('test accounts and filters are read safely', () => {
    assert.equal(isTestAccount({ email: 'ana@example.test', firstName: 'Ana', lastName: 'Cruz' }), true);
    assert.equal(isTestAccount({ email: 'x@example.com', firstName: 'X', lastName: 'Y' }), true);
    assert.equal(isTestAccount({ email: 'maria@gmail.com', firstName: 'Maria', lastName: 'Santos' }), false);
    const q = normalizeQuery({ section: 'nope', range: 'forever', status: 'bad', sort: 'x', page: '-3' });
    assert.deepEqual([q.sectionId, q.range, q.status, q.sort, q.page], [null, 'all', null, 'status', 1]);
  });
});

describe('the Class Dashboard endpoint', () => {
  let ctx;
  let fx;
  const ids = {};
  before(async () => {
    ctx = await startTestServer();
    fx = await seedFixture(ctx, { moduleFields: { title: 'Pest Basics' } });
    const { User, Module, Lesson, Mission, MissionAttempt, Progress } = ctx.models;
    const lesson2 = await Lesson.create({ moduleId: fx.module._id, lessonNumber: 2, title: 'Natural enemies of rice pests and how to keep them in the field' });
    const mission2 = await Mission.create({ lessonId: lesson2._id, levelNumber: 1, maxXP: 100, answerKey: 'SECRET-KEY', scenarioData: { title: 'Second', scenarios: [{ id: 's1', choices: [{ id: 'good', points: 100, isCorrect: true }] }] } });
    // A module with only an unpublished lesson, and the empty "testing" module: neither is counted.
    const hiddenModule = await Module.create({ moduleNumber: 2, title: 'Plant Pathology', gameType: 'identification' });
    await Lesson.create({ moduleId: hiddenModule._id, lessonNumber: 1, title: 'Draft lesson', isPublished: false });
    await Module.create({ moduleNumber: 6, title: 'testing', gameType: 'decision-making' });
    const make = async (name, extra = {}, createdDaysAgo = 60) => {
      const user = await User.create({ role: 'student', firstName: name, lastName: 'Cruz', email: `${name.toLowerCase()}@class.agricore.local`, passwordHash: 'x', sectionId: fx.sectionA._id, ...extra });
      await User.collection.updateOne({ _id: user._id }, { $set: { createdAt: ago(createdDaysAgo) } });
      ids[name] = user._id;
      return user;
    };
    const fin = await make('Fin');
    const low = await make('Low');
    const idle = await make('Idle');
    await make('New', {}, 1);
    await make('Old', {}, 30);
    const good = await make('Good');
    await make('Pending', { status: 'pending' });
    await make('Rejected', { status: 'inactive' });
    await User.updateOne({ _id: fx.admin._id }, { $set: { sectionId: fx.sectionA._id } });
    const attempt = (student, mission, score, daysAgo) => ({ studentId: student._id, missionId: mission._id, score, xpEarned: score, timeSpentSeconds: 60, isPassed: score >= 70, attemptedAt: ago(daysAgo) });
    await MissionAttempt.create([
      attempt(fin, fx.mission, 95, 20), attempt(fin, mission2, 90, 20),
      attempt(low, fx.mission, 40, 2), attempt(low, fx.mission, 50, 1),
      attempt(idle, fx.mission, 90, 10),
      attempt(good, fx.mission, 85, 1),
      // Another instructor's student: never counted here.
      attempt(fx.cara, fx.mission, 10, 1),
    ]);
    await Progress.create([
      { studentId: fin._id, lessonId: fx.lesson._id, status: 'completed' },
      { studentId: fin._id, lessonId: lesson2._id, status: 'completed' },
    ]);
    ids.lesson2 = lesson2._id;
  });
  after(async () => { await ctx?.stop(); });

  const get = (path, token = fx.tokens.teachA) => ctx.call('GET', path, { token });

  test('who counts, only published modules, and equal counts everywhere', async () => {
    const r = await get('/instructor/dashboard');
    assert.equal(r.status, 200);
    const d = r.body;
    // Fixture students use example.test addresses (test accounts); the admin, pending and rejected are out.
    assert.equal(d.kpis.students, 6);
    assert.deepEqual(d.statusCounts, { 'needs-help': 3, 'not-started': 1, 'on-track': 1, finished: 1 });
    assert.equal(d.kpis.needHelp, d.statusCounts['needs-help']);
    assert.equal(d.attention.needHelp, d.statusCounts['needs-help']);
    assert.equal(d.table.total, 6);
    const all = await get('/instructor/dashboard?status=needs-help');
    assert.equal(all.body.table.total, 3);
    assert.ok(all.body.table.rows.every((row) => row.status === 'needs-help'));
    assert.equal(d.scoreBuckets.reduce((s, b) => s + b.count, 0), d.kpis.scoredStudents);
    assert.deepEqual(Object.fromEntries(d.scoreBuckets.map((b) => [b.key, b.count])), { '0-59': 1, '60-69': 0, '70-79': 0, '80-89': 1, '90-100': 2 });
    assert.deepEqual(d.modules.map((m) => m.title), ['Pest Basics']);
    assert.equal(d.modules[0].cleared, 1);
    assert.ok(!JSON.stringify(d).includes('testing'));
    assert.equal(d.attention.temporaryPasswordSections, 0);
    assert.equal(d.kpis.passMark, 70);
  });

  test('the student at 100% is Finished, and the reasons are in easy words', async () => {
    const { rows } = (await get('/instructor/dashboard?sort=name')).body.table;
    const by = Object.fromEntries(rows.map((row) => [row.name.split(' ')[0], row]));
    assert.equal(by.Fin.status, 'finished');
    assert.equal(by.Fin.progressPercent, 100);
    assert.equal(by.Low.reason, 'Average score 50%');
    assert.equal(by.Idle.reason, 'No activity for 10 days');
    assert.equal(by.Old.reason, 'Has not started Module 1');
    assert.equal(by.New.status, 'not-started');
    assert.equal(by.Good.status, 'on-track');
  });

  test('the default order puts Needs help first; sort, search and paging work', async () => {
    const first = (await get('/instructor/dashboard')).body.table.rows;
    assert.deepEqual(first.slice(0, 3).map((row) => row.status), ['needs-help', 'needs-help', 'needs-help']);
    assert.equal(first.at(-1).status, 'finished');
    const byScore = (await get('/instructor/dashboard?sort=score&dir=desc')).body.table.rows.map((row) => row.averageScore);
    assert.deepEqual(byScore.slice(0, 4), [93, 90, 85, 50]);
    const found = (await get('/instructor/dashboard?q=idl')).body.table;
    assert.deepEqual([found.total, found.rows[0].name], [1, 'Idle Cruz']);
    const paged = (await get('/instructor/dashboard?page=9')).body.table;
    assert.deepEqual([paged.page, paged.pages, paged.pageSize], [1, 1, 10]);
  });

  test('filters change the numbers: date range and module', async () => {
    const week = (await get('/instructor/dashboard?range=7d')).body;
    // Fin's and Idle's attempts are older than 7 days.
    assert.equal(week.kpis.scoredStudents, 2);
    assert.equal(week.kpis.activeThisWeek, 2);
    assert.equal(week.filters.range, '7d');
    const mod = (await get(`/instructor/dashboard?module=${fx.module._id}`)).body;
    assert.equal(mod.filters.module, String(fx.module._id));
    assert.equal(mod.modules.length, 1);
  });

  test('lessons: N, first try pass rate and the Few students tag', async () => {
    const { lessons } = (await get('/instructor/dashboard')).body;
    const all = [...lessons.reteach, ...lessons.watchList];
    assert.ok(all.length >= 1);
    const first = all.find((l) => l.lessonNumber === 1);
    assert.equal(first.students, 4);
    assert.equal(first.fewStudents, true);
    assert.equal(first.firstTryPassRate, 75);
  });

  test('only the instructor\'s own sections; students and other sections are refused', async () => {
    assert.equal((await get(`/instructor/dashboard?section=${fx.sectionB._id}`)).status, 403);
    assert.equal((await get('/instructor/dashboard', fx.tokens.ana)).status, 403);
    assert.equal((await get('/instructor/dashboard', fx.tokens.admin)).status, 403);
    assert.equal((await get(`/instructor/dashboard/students/${fx.cara._id}`)).status, 404);
    assert.equal((await get(`/instructor/dashboard/students/${ids.Fin}`, fx.tokens.ana)).status, 403);
  });

  test('the student drawer: module progress, recent attempts and why, without personal data', async () => {
    const r = await get(`/instructor/dashboard/students/${ids.Low}`);
    assert.equal(r.status, 200);
    assert.equal(r.body.why, 'Average score 50%');
    assert.equal(r.body.recent.length, 2);
    assert.equal(r.body.modules.length, 1);
    assert.ok(!/@|schoolId|passwordHash/.test(JSON.stringify(r.body)));
  });

  test('the lesson drawer is numbers only: no answer keys or choices', async () => {
    const r = await get(`/instructor/dashboard/lessons/${ids.lesson2}`);
    assert.equal(r.status, 200);
    assert.equal(r.body.levels.length, 1);
    assert.equal(r.body.levels[0].students, 1);
    assert.ok(!/SECRET-KEY|isCorrect|choices|points|scenario/i.test(JSON.stringify(r.body)));
    assert.equal((await get(`/instructor/dashboard/lessons/${ids.lesson2}`, fx.tokens.ben)).status, 403);
  });

  test('CSV export: the filtered rows, names and numbers only', async () => {
    const r = await ctx.call('GET', '/instructor/dashboard/export.csv?status=needs-help', { token: fx.tokens.teachA });
    assert.equal(r.status, 200);
    const text = typeof r.body === 'string' ? r.body : JSON.stringify(r.body);
    const lines = text.replace(/^﻿/, '').trim().split(/\r?\n/);
    assert.equal(lines[0], 'Student,Section,Progress %,Average score %,Missions passed,Last active,Status,Why this status');
    assert.equal(lines.length, 4);
    assert.ok(!/@|2024-\d{4}/.test(text), 'no emails or school ids');
  });

  test('CSV cells cannot start a formula', () => {
    const csv = toCsv([{ student: { _id: 'a', firstName: '=cmd', lastName: 'X' }, section: null, progressPercent: 0, averageScore: null, missionsPassed: 0, missionsTotal: 1, lastActiveAt: null, course: { daysInactive: null }, status: 'not-started', reason: 'r' }]);
    assert.match(csv, /\n'=cmd X,/);
  });
});
