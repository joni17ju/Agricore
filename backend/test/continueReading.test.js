/**
 * Student dashboard "Continue reading": own data only, module states, the
 * next lesson, the saved position and its fallback, the next mission and the
 * locked state, and the optional, throttled position field.
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import { seedFixture, startTestServer } from './helpers.js';
import { continueReading, MISSION_LOCKED_MESSAGE } from '../utils/continueReading.js';

describe('Continue reading', () => {
  let ctx;
  let fx;
  before(async () => { ctx = await startTestServer(); });
  after(async () => { await ctx?.stop(); });
  beforeEach(async () => {
    await Promise.all(Object.values(ctx.models).filter((m) => m?.deleteMany).map((m) => m.deleteMany({})));
    fx = await seedFixture(ctx);
  });
  const as = (who, method, path, body) => ctx.call(method, path, { token: fx.tokens[who], body });

  test('students get only their own summary; instructors and admins get 403', async () => {
    const own = await as('ana', 'GET', '/dashboard');
    assert.equal(own.status, 200);
    assert.ok(own.body.reading, 'the reading summary is in the dashboard');
    assert.equal(String(own.body.user._id), String(fx.ana._id));
    assert.equal((await as('teachA', 'GET', '/dashboard')).status, 403);
    assert.equal((await as('admin', 'GET', '/dashboard')).status, 403);
    assert.equal((await as('ana', 'GET', `/dashboard?studentId=${fx.ben._id}`)).body.user._id, String(fx.ana._id), 'a query cannot name someone else');
  });

  test('only published lessons count; a module with none is left out', async () => {
    const { Lesson, Module, Progress } = ctx.models;
    const empty = await Module.create({ moduleNumber: 2, title: 'Only drafts', gameType: 'decision-making' });
    await Lesson.create({ moduleId: empty._id, lessonNumber: 1, title: 'Draft', isPublished: false });
    await Lesson.create({ moduleId: fx.module._id, lessonNumber: 2, title: 'Hidden', isPublished: false });
    await Progress.deleteMany({});
    const { body } = await as('ana', 'GET', '/dashboard');
    assert.deepEqual(body.reading.modules.map((m) => m.title), ['Test module']);
    assert.equal(body.reading.modules[0].lessonsTotal, 1);
  });

  test('states, next lesson and the Continue target', async () => {
    const { Lesson, Module, Progress, Mission } = ctx.models;
    const second = await Lesson.create({ moduleId: fx.module._id, lessonNumber: 2, title: 'Second lesson' });
    const m2 = await Module.create({ moduleNumber: 2, title: 'Next module', gameType: 'decision-making' });
    await Lesson.create({ moduleId: m2._id, lessonNumber: 1, title: 'M2 first' });
    // Ana read lesson 1 only: module 1 in progress, its mission locked; module 2 not started.
    let r = (await as('ana', 'GET', '/dashboard')).body.reading;
    const [m1, m2s] = r.modules;
    assert.equal(m1.state, 'in-progress');
    assert.equal(m1.lessonsRead, 1);
    assert.equal(m1.nextLesson.title, 'Second lesson');
    assert.equal(m1.mission.state, 'locked');
    assert.equal(m1.mission.message, MISSION_LOCKED_MESSAGE);
    assert.equal(m2s.state, 'not-started');
    assert.equal(r.continueTarget.lessonId, String(second._id));
    assert.equal(r.continueTarget.stage, null, 'no saved position: the lesson start');
    assert.equal(r.nextMission.state, 'locked');
    assert.equal(r.nextMission.message, 'Read the whole module to unlock');

    // Read lesson 2: the mission opens and is the next mission.
    await Progress.create({ studentId: fx.ana._id, lessonId: second._id, status: 'completed' });
    r = (await as('ana', 'GET', '/dashboard')).body.reading;
    assert.equal(r.modules[0].mission.state, 'open');
    assert.equal(r.nextMission.state, 'open');
    assert.equal(r.nextMission.missionId, String(fx.mission._id));
    assert.equal(r.nextMission.level, 1);
    assert.equal(r.nextMission.xp, 100);
    assert.equal(r.continueTarget.kind, 'mission');

    // Pass the level: module 1 completed, missions cleared, module 2 suggested.
    await ctx.models.MissionAttempt.create({ studentId: fx.ana._id, missionId: fx.mission._id, score: 100, xpEarned: 100, isPassed: true, timeSpentSeconds: 10 });
    r = (await as('ana', 'GET', '/dashboard')).body.reading;
    assert.equal(r.modules.find((m) => m.title === 'Test module').state, 'completed');
    assert.equal(r.nextMission.state, 'cleared');
    assert.equal(r.nextMission.suggestion.title, 'Next module');
    assert.equal(r.continueTarget.moduleNumber, 2);
    assert.ok(Mission);
  });

  test('a brand new student starts Module 1; a student who finished everything reviews', () => {
    const modules = [{ _id: 'm1', moduleNumber: 1, title: 'Intro' }];
    const lessons = [{ _id: 'l1', moduleId: 'm1', lessonNumber: 1, title: 'First', contentFormat: 'legacy' }];
    const fresh = continueReading({ modules, lessons, missions: [], attempts: [], progress: [] });
    assert.equal(fresh.isNew, true);
    assert.equal(fresh.continueTarget.kind, 'start');
    assert.equal(fresh.modules[0].state, 'not-started');
    const doneAll = continueReading({ modules, lessons, missions: [], attempts: [], progress: [{ lessonId: 'l1', status: 'completed' }] });
    assert.equal(doneAll.modules[0].state, 'completed');
    assert.equal(doneAll.continueTarget.kind, 'review');
    assert.equal(doneAll.nextMission.state, 'cleared');
  });

  test('the saved position is used when stored; the field is optional and throttled', async () => {
    const { Lesson, Progress } = ctx.models;
    const second = await Lesson.create({ moduleId: fx.module._id, lessonNumber: 2, title: 'Second lesson' });
    assert.equal((await as('ana', 'PUT', `/lessons/${second._id}/position`, { stage: 'nowhere' })).status, 400);
    assert.equal((await as('teachA', 'PUT', `/lessons/${second._id}/position`, { stage: 'analysis' })).status, 403);
    const first = await as('ana', 'PUT', `/lessons/${second._id}/position`, { stage: 'analysis' });
    assert.equal(first.status, 200);
    assert.equal(first.body.saved, true);
    const again = await as('ana', 'PUT', `/lessons/${second._id}/position`, { stage: 'application' });
    assert.equal(again.body.saved, false, 'a second save within 15 seconds is skipped');
    let row = await Progress.findOne({ studentId: fx.ana._id, lessonId: second._id }).lean();
    assert.equal(row.lastStage, 'analysis');
    assert.equal(row.status, 'in-progress');
    let r = (await as('ana', 'GET', '/dashboard')).body.reading;
    assert.equal(r.continueTarget.stage, 'analysis');
    await Progress.updateOne({ _id: row._id }, { $set: { lastStageAt: new Date(Date.now() - 16000) } });
    assert.equal((await as('ana', 'PUT', `/lessons/${second._id}/position`, { stage: 'application' })).body.saved, true);
    row = await Progress.findOne({ _id: row._id }).lean();
    assert.equal(row.lastStage, 'application');
    // Ben has no position: his Continue opens the lesson start.
    r = (await as('ben', 'GET', '/dashboard')).body.reading;
    assert.equal(r.continueTarget.stage, null);
  });
});

describe('Next Mission details for the dashboard card', () => {
  const modules = [{ _id: 'M1', moduleNumber: 1, title: 'One' }, { _id: 'M2', moduleNumber: 2, title: 'Two' }];
  const lessons = [{ _id: 'L1', moduleId: 'M1', lessonNumber: 1, title: 'a' }, { _id: 'L2', moduleId: 'M2', lessonNumber: 1, title: 'b' }];
  const missions = [
    { _id: 'A1', lessonId: 'L1', lessonNumber: 1, levelNumber: 1, maxXP: 50 },
    { _id: 'A2', lessonId: 'L1', lessonNumber: 1, levelNumber: 2, maxXP: 50 },
    { _id: 'A3', lessonId: 'L1', lessonNumber: 1, levelNumber: 3, maxXP: 50 },
    { _id: 'B1', lessonId: 'L2', lessonNumber: 1, levelNumber: 1, maxXP: 50 },
  ];
  const read = [{ lessonId: 'L1', status: 'completed' }, { lessonId: 'L2', status: 'completed' }];

  test('open: the level path (levels and passed) and the best score on that level', () => {
    const attempts = [{ missionId: 'A1', isPassed: true, score: 90 }, { missionId: 'A2', isPassed: false, score: 55 }, { missionId: 'A2', isPassed: false, score: 61 }];
    const r = continueReading({ modules, lessons, missions, attempts, progress: read });
    assert.equal(r.nextMission.state, 'open');
    assert.equal(r.nextMission.level, 2);
    assert.equal(r.nextMission.levelsTotal, 3);
    assert.equal(r.nextMission.levelsPassed, 1);
    assert.equal(r.nextMission.bestScore, 61);
    const fresh = continueReading({ modules, lessons, missions, attempts: [{ missionId: 'A1', isPassed: true, score: 90 }], progress: read });
    assert.equal(fresh.nextMission.bestScore, null, 'not played yet');
  });

  test('all cleared: the best score of each module', () => {
    const attempts = ['A1', 'A2', 'A3', 'B1'].map((id, i) => ({ missionId: id, isPassed: true, score: 80 + i }));
    attempts.push({ missionId: 'A1', isPassed: true, score: 95 });
    const r = continueReading({ modules, lessons, missions, attempts, progress: read });
    assert.equal(r.nextMission.state, 'cleared');
    assert.deepEqual(r.nextMission.highlights, [{ moduleNumber: 1, title: 'One', bestScore: 95 }, { moduleNumber: 2, title: 'Two', bestScore: 83 }]);
  });
});
