/**
 * Student Performance on the server: the same numbers as the Class Dashboard for the same
 * filters, heatmap percentages, first try or retry, the weekly trend, filters, sort, search,
 * paging, the CSV without emails, and who may open it (instructor: own sections; admin: all).
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { scoreTrend, studentsText } from '../utils/studentPerformance.js';
import { seedFixture, startTestServer } from './helpers.js';

const DAY = 86400000;
const ago = (days) => new Date(Date.now() - days * DAY);

describe('performance words and weeks', () => {
  test('singular and plural', () => {
    assert.equal(studentsText(1), '1 student');
    assert.equal(studentsText(0), '0 students');
    assert.equal(studentsText(3), '3 students');
  });
  test('the trend has 8 weeks, oldest first, and averages each week', () => {
    const now = new Date('2026-12-17T10:00:00');
    const rows = [{ scopedAttempts: [{ score: 80, attemptedAt: new Date('2026-12-16T09:00:00') }, { score: 60, attemptedAt: new Date('2026-12-15T09:00:00') }, { score: 90, attemptedAt: new Date('2026-12-02T09:00:00') }, { score: 10, attemptedAt: new Date('2025-01-01') }] }];
    const weeks = scoreTrend(rows, now);
    assert.equal(weeks.length, 8);
    assert.equal(weeks.at(-1).week, '2026-12-14');
    assert.deepEqual([weeks.at(-1).average, weeks.at(-1).tries], [70, 2]);
    assert.deepEqual([weeks.at(-3).average, weeks.at(-3).tries], [90, 1]);
    assert.equal(weeks[0].average, null);
  });
});

describe('the Student Performance endpoint', () => {
  let ctx;
  let fx;
  const ids = {};
  before(async () => {
    ctx = await startTestServer();
    fx = await seedFixture(ctx, { moduleFields: { title: 'Pest Basics' } });
    const { User, Lesson, Mission, MissionAttempt, Progress } = ctx.models;
    const lesson2 = await Lesson.create({ moduleId: fx.module._id, lessonNumber: 2, title: 'Natural enemies' });
    const mission2 = await Mission.create({ lessonId: lesson2._id, levelNumber: 1, maxXP: 100, answerKey: 'SECRET-KEY', scenarioData: { title: 'Second', scenarios: [] } });
    ids.m1 = String(fx.mission._id);
    ids.m2 = String(mission2._id);
    const make = async (name) => {
      const user = await User.create({ role: 'student', firstName: name, lastName: 'Cruz', email: `${name.toLowerCase()}@class.agricore.local`, passwordHash: 'x', sectionId: fx.sectionA._id });
      await User.collection.updateOne({ _id: user._id }, { $set: { createdAt: ago(60) } });
      ids[name] = String(user._id);
      return user;
    };
    const top = await make('Top');
    const retry = await make('Retry');
    const low = await make('Low');
    await make('Quiet');
    await User.create({ role: 'student', firstName: 'Bea', lastName: 'Lopez', email: 'bea@class.agricore.local', passwordHash: 'x', sectionId: fx.sectionB._id });
    const at = (student, mission, score, days) => ({ studentId: student._id, missionId: mission._id, score, xpEarned: score, timeSpentSeconds: 60, isPassed: score >= 70, attemptedAt: ago(days) });
    await MissionAttempt.create([
      at(top, fx.mission, 95, 2), at(top, mission2, 90, 2),
      at(retry, fx.mission, 50, 3), at(retry, fx.mission, 80, 2),
      at(low, fx.mission, 40, 40),
    ]);
    await Progress.create([{ studentId: top._id, lessonId: fx.lesson._id, status: 'completed' }, { studentId: top._id, lessonId: lesson2._id, status: 'completed' }]);
  });
  after(async () => { await ctx?.stop(); });

  const get = (path, token = fx.tokens.teachA) => ctx.call('GET', path, { token });

  test('instructor: own sections; admin: every section; student: refused', async () => {
    const own = await get('/performance');
    assert.equal(own.status, 200);
    assert.ok(!own.body.table.rows.some((r) => r.name.startsWith('Bea')));
    const admin = await get('/performance', fx.tokens.admin);
    assert.equal(admin.status, 200);
    assert.ok(admin.body.kpis.students > own.body.kpis.students, 'the admin also sees section B');
    assert.equal((await get('/performance', fx.tokens.ana)).status, 403);
    assert.equal((await get(`/performance?section=${fx.sectionB._id}`)).status, 403);
  });

  test('the same numbers as the Class Dashboard for the same filters', async () => {
    for (const q of ['', '?range=7d', `?module=${fx.module._id}`]) {
      const perf = (await get(`/performance${q}`)).body;
      const dash = (await get(`/instructor/dashboard${q}`)).body;
      assert.equal(perf.kpis.students, dash.kpis.students, q);
      assert.equal(perf.kpis.averageScore, dash.kpis.averageScore, q);
      assert.equal(perf.kpis.needHelp, dash.kpis.needHelp, q);
      assert.deepEqual(perf.statusCounts, dash.statusCounts, q);
      assert.deepEqual(perf.scoreBuckets.map((b) => b.count), dash.scoreBuckets.map((b) => b.count), q);
      assert.equal(perf.kpis.attempts, dash.kpis.tries, q);
    }
  });

  test('tiles, heatmap percentages and first try or retry', async () => {
    const { body } = await get('/performance');
    assert.equal(body.kpis.topScore.name, 'Top Cruz');
    assert.equal(body.kpis.topScore.score, 93);
    const m1 = body.heatmap[0];
    const level1 = m1.levels.find((l) => l.missionId === ids.m1);
    assert.equal(level1.level, 1);
    assert.equal(level1.passed, 2, 'Top and Retry (the fixture accounts are test accounts and do not count)');
    assert.equal(level1.students, 4);
    assert.equal(level1.percent, 50);
    const level2 = m1.levels.find((l) => l.missionId === ids.m2);
    assert.equal(level2.level, 2);
    assert.equal(level2.passed, 1);
    const tries = body.triesByModule[0];
    assert.equal(tries.afterRetries, 1, 'Retry passed after a retry');
    assert.deepEqual([tries.firstTry, tries.notYet], [2, 1]);
    assert.equal(body.trend.length, 8);
    assert.equal(body.topPerformers[0].name, 'Top Cruz');
    assert.ok(body.toSupport.some((p) => p.name === 'Low Cruz'));
    assert.ok(!JSON.stringify(body).match(/@|SECRET-KEY|passwordHash|joinPassword/), 'no email, answer key or password');
  });

  test('a heatmap cell lists the students who have not passed that level', async () => {
    const { body } = await get(`/performance?level=${ids.m2}`);
    assert.equal(body.level.label, 'Module 1, level 2');
    const names = body.table.rows.map((r) => r.name);
    assert.ok(!names.includes('Top Cruz'));
    assert.ok(names.includes('Retry Cruz') && names.includes('Quiet Cruz'));
    const nav = (await get(`/students/${ids.Retry}/detail?list=performance&level=${ids.m2}&sort=name`)).body.nav;
    assert.ok(nav.total === body.table.total, 'the panel arrows follow the same list');
  });

  test('filters change the numbers; sort, search and paging', async () => {
    const all = (await get('/performance')).body;
    const week = (await get('/performance?range=7d')).body;
    assert.ok(week.kpis.attempts < all.kpis.attempts, 'Low tried 40 days ago');
    const byXp = (await get('/performance?sort=xp&dir=desc')).body.table.rows;
    assert.equal(byXp[0].name, 'Top Cruz');
    assert.equal(byXp[0].xp, 185);
    const search = (await get('/performance?q=retry')).body.table;
    assert.deepEqual(search.rows.map((r) => r.name), ['Retry Cruz']);
    assert.equal(search.total, 1);
    const needs = (await get('/performance?status=needs-help')).body.table.rows;
    assert.ok(needs.every((r) => r.status === 'needs-help'));
    const first = (await get('/performance')).body.table;
    assert.equal(first.pageSize, 10);
    assert.equal(first.rows[0].status, 'needs-help', 'needs help first');
  });

  test('the CSV has the table columns and no emails', async () => {
    const r = await get('/performance/export.csv');
    assert.equal(r.status, 200);
    const text = String(r.body).replace(/^﻿/, '');
    assert.equal(text.split('\r\n')[0], 'Student,Section,Average score %,First try pass rate %,Mission levels passed,Attempts,XP,Last active,Status,Why this status');
    assert.ok(!text.includes('@'));
    assert.equal((await get('/performance/export.csv', fx.tokens.ana)).status, 403);
  });
});

describe('panel and page words: counts, singular and plural', async () => {
  const detail = await import('../../frontend/src/components/instructor/studentDetail/detailText.js');
  const perf = await import('../../frontend/src/components/instructor/performance/performanceText.js');
  test('the student panel', () => {
    assert.equal(detail.countOf(1, 25), '1 of 25');
    assert.equal(detail.attemptsText(1), '1 attempt');
    assert.equal(detail.attemptsText(3), '3 attempts');
    assert.equal(detail.badgesLine(1), '1 badge');
    assert.equal(detail.badgesLine(0), '0 badges');
    assert.equal(detail.lastActiveLine(22), 'Last active 22 days ago');
    assert.equal(detail.lastActiveLine(1), 'Last active yesterday');
    assert.equal(detail.lastActiveLine(null), 'Not active yet');
    assert.equal(detail.scoreText(null), 'No score yet');
    assert.deepEqual(detail.summaryTiles({ progressPercent: 4, averageScore: 52, levelsPassed: 1, levelsTotal: 25, xp: 1200, badges: [] }).map((t) => t.label), ['Overall progress', 'Average score', 'Mission levels passed', 'XP and badges']);
  });
  test('Student Performance', () => {
    assert.equal(perf.tries(1), '1 try');
    assert.equal(perf.tries(2), '2 tries');
    const tiles = perf.performanceTiles({ students: 2, averageScore: 80, scoredStudents: 1, firstTryPassRate: 50, firstTries: 1, attempts: 3, levelsPassed: 1, levelsTotal: 25, needHelp: 1, topScore: null });
    assert.deepEqual(tiles.map((t) => t.label), ['Average score', 'First try pass rate', 'Mission attempts', 'Mission levels passed', 'Students who need help', 'Top score']);
    assert.equal(tiles[0].help, '1 student with scores');
    assert.equal(tiles[1].help, 'Passed on the first of 1 try');
    assert.equal(tiles[3].display, '1 of 25');
    assert.equal(perf.heatCellText({ level: 2, passed: 1, students: 1, percent: 100 }, 3), 'Module 3, level 2: 100% passed (1 of 1 student)');
    assert.equal(perf.triesSummary([{ firstTry: 1, afterRetries: 0, notYet: 0 }]), 'Of 1 student level tried: 1 passed on the first try, 0 after retries, 0 not passed yet.');
  });
});
