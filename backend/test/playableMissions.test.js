/**
 * One level count everywhere: the playable missions rule, the sync plan that
 * unpublishes leftover decision-making review levels (Module 4 goes from 11
 * to 5), the cleared counts it reports, and the mission-count checker.
 * Server parts run on an in-memory MongoDB only (see helpers.js).
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { seedFixture, startTestServer } from './helpers.js';
import { clearedCounts, planPlayableSync } from '../scripts/lib/playableSync.js';
import { countProblems } from '../scripts/check-mission-counts.js';
import seedModules from '../../frontend/src/data/modules.js';
import seedLessons from '../../frontend/src/data/lessons.js';
import seedMissions from '../../frontend/src/data/missions.js';

const modules = [
  { _id: 'm1', moduleNumber: 1, title: 'One', gameType: 'decision-making' },
  { _id: 'm4', moduleNumber: 4, title: 'Four', gameType: 'drag-and-drop' },
];
const lessons = [{ _id: 'l1', moduleId: 'm1', lessonNumber: 1, title: 'A' }, { _id: 'l4', moduleId: 'm4', lessonNumber: 1, title: 'B' }];
const M = (id, lessonId, levelNumber, gameType, extra = {}) => ({ _id: id, lessonId, levelNumber, gameType, maxXP: 100, scenarioData: { title: id }, ...extra });
const missions = () => [
  M('d1', 'l1', 1, null),
  M('sim', 'l1', 2, 'population-sim'),
  M('p1', 'l4', 1, 'photo-labelling'),
  M('p2', 'l4', 2, 'photo-labelling'),
  M('r1', 'l4', 3, 'decision-making'),
  M('r2', 'l4', 4, 'decision-making'),
  M('old', 'l4', 5, 'decision-making', { isPublished: false }),
];

describe('the sync plan', () => {
  test('only published decision-making levels in a module with another game are hidden', () => {
    const plan = planPlayableSync({ modules, lessons, missions: missions() });
    assert.deepEqual(plan.toHide.map((m) => m._id), ['r1', 'r2']);
    const four = plan.modules.find((r) => r.moduleNumber === 4);
    assert.deepEqual([four.publishedBefore, four.publishedAfter], [4, 2]);
    const one = plan.modules.find((r) => r.moduleNumber === 1);
    assert.equal(one.toHide.length, 0, 'Module 1 plays decision-making: nothing there changes, its Field Simulation level stays');
  });

  test('running it on the result changes nothing (idempotent)', () => {
    const after = missions().map((m) => (['r1', 'r2'].includes(m._id) ? { ...m, isPublished: false } : m));
    assert.equal(planPlayableSync({ modules, lessons, missions: after }).toHide.length, 0);
  });

  test('cleared counts are numbers only, and hiding levels never un-clears a student', () => {
    const plan = planPlayableSync({ modules, lessons, missions: missions() });
    const attempts = [
      ...['p1', 'p2', 'r1', 'r2'].map((missionId) => ({ studentId: 's1', missionId })), // cleared before and after
      ...['p1', 'p2'].map((missionId) => ({ studentId: 's2', missionId })), // cleared only after
      ...['r1'].map((missionId) => ({ studentId: 's3', missionId })), // passed only a level that will be hidden
    ];
    const [four] = clearedCounts({ plan, attempts });
    assert.deepEqual(four, { moduleNumber: 4, before: 1, after: 2, lost: 0, passedOnlyHidden: 1 });
    assert.ok(Object.values(four).every((v) => typeof v === 'number'));
  });
});

describe('check:mission-counts', () => {
  test('the seed data: Module 4 has 5 playable levels, and every card, levels screen and playable count agree', () => {
    const { rows, problems } = countProblems('seed data', { modules: seedModules, lessons: seedLessons, missions: seedMissions });
    assert.deepEqual(problems, []);
    const four = rows.find((r) => r.moduleNumber === 4);
    assert.deepEqual([four.card, four.screen, four.playable], [5, 5, 5]);
  });

  test('a published leftover review level is reported', () => {
    const { problems } = countProblems('test', { modules, lessons, missions: missions() });
    assert.equal(problems.filter((p) => /still publishes the review level/.test(p)).length, 2);
  });
});

describe('the server counts only playable levels', () => {
  let ctx;
  let fx;
  before(async () => {
    ctx = await startTestServer();
    fx = await seedFixture(ctx);
  });
  after(async () => {
    await ctx?.stop();
  });

  test('a hidden level does not block clearing, cannot be opened by a student, and keeps its attempts', async () => {
    const { Mission, MissionAttempt } = ctx.models;
    const hidden = await Mission.create({ lessonId: fx.lesson._id, levelNumber: 2, maxXP: 100, gameType: 'decision-making', isPublished: false, scenarioData: fx.mission.scenarioData });
    await MissionAttempt.create({ studentId: fx.ana._id, missionId: hidden._id, score: 90, xpEarned: 90, timeSpentSeconds: 30, isPassed: true });
    const { findClearedModuleNumbers } = await import('../utils/awards.js');
    assert.deepEqual(await findClearedModuleNumbers(fx.ana._id, [fx.module]), [], 'passing only the hidden level clears nothing');
    await MissionAttempt.create({ studentId: fx.ana._id, missionId: fx.mission._id, score: 90, xpEarned: 90, timeSpentSeconds: 30, isPassed: true });
    assert.deepEqual(await findClearedModuleNumbers(fx.ana._id, [fx.module]), [1]);
    const latest = await MissionAttempt.findOne({ missionId: fx.mission._id }).sort({ _id: -1 });
    assert.deepEqual(await findClearedModuleNumbers(fx.ana._id, [fx.module], { excludeAttemptId: latest._id }), [], 'leaving the new attempt out tells "just cleared" apart');

    const open = await ctx.call('GET', `/missions/${hidden._id}`, { token: fx.tokens.ana });
    assert.equal(open.status, 404);
    const list = await ctx.call('GET', `/missions?lessonId=${fx.lesson._id}`, { token: fx.tokens.ana });
    assert.ok(!list.body.some((m) => m._id === String(hidden._id)));
    assert.equal(await MissionAttempt.countDocuments({ missionId: hidden._id }), 1, 'its attempt is kept');
  });
});
