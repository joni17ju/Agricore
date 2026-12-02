/**
 * Unpublished mission levels (the Module 2 levels left over when the Plant
 * Clinic went from 8 levels to 5): kept with all their attempts and XP, but
 * hidden from students and not counted in the level map, module progress,
 * module clearing or "Next level". Instructors still see them.
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import { ageSession, seedFixture, startTestServer } from './helpers.js';
import { buildStudentCurriculum, levelEndActions } from '../../frontend/src/utils/curriculum.js';
import { calculateTotalXP } from '../utils/gamification.js';
import { findClearedModuleNumbers } from '../utils/awards.js';

describe('unpublished levels in the curriculum', () => {
  const modules = [{ _id: 'm2', moduleNumber: 2, title: 'Plant Pathology', gameType: 'identification' }, { _id: 'm3', moduleNumber: 3, title: 'Entomology', gameType: 'matching' }];
  const lessons = [{ _id: 'l1', moduleId: 'm2', lessonNumber: 1, title: 'A' }, { _id: 'l3', moduleId: 'm3', lessonNumber: 1, title: 'B' }];
  const M = (id, levelNumber, extra = {}) => ({ _id: id, lessonId: 'l1', levelNumber, maxXP: 150, gameType: 'plant-clinic', scenarioData: { title: id }, ...extra });
  const missions = [M('a', 1), M('hidden', 2, { isPublished: false }), M('b', 3), { _id: 'c', lessonId: 'l3', levelNumber: 1, maxXP: 100, scenarioData: { title: 'c' } }];
  const pass = (missionId) => ({ missionId, isPassed: true, score: 90, xpEarned: 135, attemptedAt: '2026-11-01' });
  const build = (attempts) => buildStudentCurriculum({ modules, lessons, missions, attempts, progress: [{ lessonId: 'l1', status: 'completed' }] });

  test('the level map, the counts and "Next level" skip an unpublished level', () => {
    const c = build([pass('a')]);
    const m2 = c.find((e) => e.module._id === 'm2');
    assert.deepEqual(m2.mission.levels.map((l) => l.mission._id), ['a', 'b']);
    assert.equal(m2.mission.totalLevels, 2);
    assert.equal(levelEndActions(c, 'm2', 'a', true).next.to, '/student/missions/b/play');
  });

  test('a module is cleared by its published levels; an unpassed unpublished level does not block it', () => {
    const c = build([pass('a'), pass('b')]);
    const m2 = c.find((e) => e.module._id === 'm2');
    assert.equal(m2.isCleared, true);
    assert.equal(m2.mission.passedLevels, 2);
  });

  test('XP earned on an unpublished level is kept', () => {
    assert.equal(calculateTotalXP([pass('a'), pass('hidden')]), 270);
  });
});

describe('unpublished levels on the server', () => {
  let ctx;
  let fx;
  let shown;
  let hidden;
  before(async () => {
    ctx = await startTestServer();
  });
  after(async () => {
    await ctx?.stop();
  });
  beforeEach(async () => {
    await Promise.all(Object.values(ctx.models).filter((m) => m?.deleteMany).map((m) => m.deleteMany({})));
    fx = await seedFixture(ctx);
    const data = { title: 'Level', scenarios: [{ id: 's1', prompt: 'P', explanation: 'E', choices: [{ id: 'c1', title: 'A', description: 'a', points: 100, outcome: 'o' }, { id: 'c2', title: 'B', description: 'b', points: 0, outcome: 'o' }, { id: 'c3', title: 'C', description: 'c', points: 0, outcome: 'o' }] }] };
    shown = await ctx.models.Mission.create({ lessonId: fx.lesson._id, levelNumber: 7, maxXP: 150, scenarioData: { ...data, title: 'Shown' } });
    hidden = await ctx.models.Mission.create({ lessonId: fx.lesson._id, levelNumber: 8, maxXP: 150, scenarioData: { ...data, title: 'Hidden' }, isPublished: false });
  });

  test('students do not see it, cannot open or start it; instructors still see it, marked unpublished', async () => {
    const list = await ctx.call('GET', '/missions', { token: fx.tokens.ana });
    assert.ok(!list.body.some((m) => String(m._id) === String(hidden._id)));
    assert.ok(list.body.some((m) => String(m._id) === String(shown._id)));
    assert.equal((await ctx.call('GET', `/missions/${hidden._id}`, { token: fx.tokens.ana })).status, 404);
    assert.equal((await ctx.call('POST', '/missionAttempts/start', { token: fx.tokens.ana, body: { missionId: hidden._id } })).status, 404);
    const dash = await ctx.call('GET', '/dashboard', { token: fx.tokens.ana });
    assert.ok(!JSON.stringify(dash.body).includes(String(hidden._id)));
    const teacher = await ctx.call('GET', '/missions', { token: fx.tokens.teachA });
    const row = teacher.body.find((m) => String(m._id) === String(hidden._id));
    assert.equal(row?.isPublished, false);
  });

  test('an earlier attempt and its XP on the hidden level stay; module clearing counts published levels only', async () => {
    await ctx.models.MissionAttempt.create({ studentId: fx.ana._id, missionId: hidden._id, score: 90, xpEarned: 135, isPassed: true, timeSpentSeconds: 60, attemptedAt: new Date() });
    const s = await ctx.call('POST', '/missionAttempts/start', { token: fx.tokens.ana, body: { missionId: shown._id } });
    await ageSession(ctx.models, s.body.attemptId);
    const r = await ctx.call('POST', '/missionAttempts', { token: fx.tokens.ana, body: { attemptId: s.body.attemptId, studentId: fx.ana._id, missionId: shown._id, answers: { choices: { s1: 'c1' } }, timeSpentSeconds: 30 } });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    const attempts = await ctx.models.MissionAttempt.find({ studentId: fx.ana._id }).lean();
    assert.equal(attempts.find((a) => String(a.missionId) === String(hidden._id)).xpEarned, 135, 'the XP on the hidden level is unchanged');
    // Every published mission of the fixture module passed: cleared, whatever the hidden level holds.
    const others = await ctx.models.Mission.find({ lessonId: fx.lesson._id, isPublished: { $ne: false }, _id: { $ne: shown._id } }).lean();
    for (const m of others) await ctx.models.MissionAttempt.create({ studentId: fx.ana._id, missionId: m._id, score: 90, xpEarned: 1, isPassed: true, timeSpentSeconds: 60, attemptedAt: new Date() });
    const cleared = await findClearedModuleNumbers(fx.ana._id, [fx.module]);
    assert.deepEqual(cleared, [fx.module.moduleNumber]);
  });
});
