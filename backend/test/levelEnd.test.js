/**
 * The buttons at the end of a level (frontend/src/utils/curriculum.js,
 * levelEndActions), for every game type: the level that follows THIS level
 * in the module mission's order, never "the first unpassed level", and the
 * same unlock rules as the level map. Pure functions; no database.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { buildStudentCurriculum, levelEndActions } from '../../frontend/src/utils/curriculum.js';

// Module 1 as in the database: decision levels 1, 2, 3 and 5 and the field simulation (stored level 4).
const modules = [
  { _id: 'm1', moduleNumber: 1, title: 'Introduction to Crop Protection', gameType: 'decision-making' },
  { _id: 'm2', moduleNumber: 2, title: 'Plant Pathology', gameType: 'identification' },
];
const lessons = [
  { _id: 'l11', moduleId: 'm1', lessonNumber: 1, title: 'Food security' },
  { _id: 'l12', moduleId: 'm1', lessonNumber: 2, title: 'Pests' },
  { _id: 'l13', moduleId: 'm1', lessonNumber: 3, title: 'IPM' },
  { _id: 'l21', moduleId: 'm2', lessonNumber: 1, title: 'Plant Pathology' },
];
const M = (id, lessonId, levelNumber, gameType = null) => ({ _id: id, lessonId, levelNumber, gameType, maxXP: 150, scenarioData: { title: `Title ${id}` } });
const missions = [
  M('a1', 'l11', 1), M('a2', 'l11', 2), M('a3', 'l12', 3), M('sim4', 'l12', 4, 'population-sim'), M('a5', 'l13', 5),
  M('b1', 'l21', 1, 'plant-clinic'),
];
const done = (lessonId) => ({ lessonId, status: 'completed' });
const pass = (missionId) => ({ missionId, isPassed: true, score: 90, attemptedAt: '2026-11-01' });
const fail = (missionId) => ({ missionId, isPassed: false, score: 40, attemptedAt: '2026-11-02' });
const ALL_M1_TOPICS = ['l11', 'l12', 'l13'].map(done);
const build = (attempts, progress = ALL_M1_TOPICS) => buildStudentCurriculum({ modules, lessons, missions, attempts, progress });
const order = (c) => c.find((e) => e.module._id === 'm1').mission.levels.map((l) => l.mission._id);

describe('end-of-level buttons', () => {
  test('the module mission includes every level, whatever its game type', () => {
    assert.deepEqual(order(build([])), ['a1', 'a2', 'a3', 'a5', 'sim4']);
  });

  test('a passed middle level goes to the next level, by name', () => {
    const end = levelEndActions(build([pass('a1')]), 'm1', 'a1', true);
    assert.equal(end.primary, 'next');
    assert.equal(end.next.label, 'Next level: Title a2');
    assert.equal(end.next.to, '/student/missions/a2/play');
    assert.equal(end.next.enabled, true);
    assert.equal(end.finish, null);
    assert.equal(end.continueModule, null);
    assert.equal(end.secondary.label, 'Back to module missions');
  });

  test('replaying level 1 when every other level is passed still offers level 2 (the old bug: "Continue to Module 2")', () => {
    const c = build(['a1', 'a2', 'a3', 'a5', 'sim4'].map(pass));
    const end = levelEndActions(c, 'm1', 'a1', true);
    assert.equal(end.primary, 'next');
    assert.equal(end.next.to, '/student/missions/a2/play');
    assert.equal(end.continueModule, null);
  });

  test('levels done out of order: after level 3 comes level 4 in the mission (the stored level 5 decision), then the simulation', () => {
    const c = build(['a1', 'a2', 'a3'].map(pass));
    assert.equal(levelEndActions(c, 'm1', 'a3', true).next.to, '/student/missions/a5/play');
    const c2 = build(['a1', 'a2', 'a3', 'a5'].map(pass));
    assert.equal(levelEndActions(c2, 'm1', 'a5', true).next.to, '/student/missions/sim4/play');
  });

  test('a failed level: Retry is primary and Next is disabled with the reason', () => {
    const end = levelEndActions(build([fail('a2'), pass('a1')]), 'm1', 'a2', false);
    assert.equal(end.levelPassed, false, 'never passed: Retry level');
    assert.equal(end.primary, 'retry');
    assert.equal(end.next.enabled, false);
    assert.match(end.next.reason, /Score 70 or more to unlock level 3/);
    assert.equal(end.finish, null);
  });

  test('failing a replay of a level passed before keeps the next level open, as on the level map', () => {
    const end = levelEndActions(build([pass('a1'), fail('a1')]), 'm1', 'a1', false);
    assert.equal(end.levelPassed, true, 'the level is still passed, so its button says Play again');
    assert.equal(end.primary, 'retry');
    assert.equal(end.next.enabled, true);
  });

  test('the last level, passed, with the module cleared: Finish module and Continue to the next module', () => {
    const end = levelEndActions(build(['a1', 'a2', 'a3', 'a5', 'sim4'].map(pass)), 'm1', 'sim4', true);
    assert.equal(end.primary, 'finish');
    assert.equal(end.finish.label, 'Finish module');
    assert.equal(end.continueModule.label, 'Continue to Module 2: Plant Pathology');
    assert.equal(end.continueModule.to, '/student/lessons/l21');
    assert.equal(end.next, null);
  });

  test('the last level passed but an earlier one not: Back to modules, with what is still needed', () => {
    const end = levelEndActions(build(['a1', 'a3', 'a5', 'sim4'].map(pass)), 'm1', 'sim4', true);
    assert.equal(end.finish.label, 'Finish module');
    assert.equal(end.continueModule, null);
    assert.equal(end.backToModules.label, 'Back to modules');
    assert.match(end.backToModules.reason, /Pass level 2/);
  });

  test('the next module locked by the existing rules: Back to modules, never a way around the gate', () => {
    // A Module 1 topic with no levels that was never read keeps the module uncleared, so Module 2 stays locked.
    const extra = [...lessons, { _id: 'l14', moduleId: 'm1', lessonNumber: 4, title: 'Reading only' }];
    const c = buildStudentCurriculum({ modules, lessons: extra, missions, attempts: ['a1', 'a2', 'a3', 'a5', 'sim4'].map(pass), progress: ALL_M1_TOPICS });
    assert.notEqual(c.find((e) => e.module._id === 'm2').state, 'completed');
    const end = levelEndActions(c, 'm1', 'sim4', true);
    assert.equal(end.continueModule, null);
    assert.ok(end.backToModules);
  });

  test('the last level of the last module: Back to modules with a well done', () => {
    const progress = [...ALL_M1_TOPICS, done('l21')];
    const c = build(['a1', 'a2', 'a3', 'a5', 'sim4', 'b1'].map(pass), progress);
    const end = levelEndActions(c, 'm2', 'b1', true);
    assert.equal(end.primary, 'finish');
    assert.match(end.backToModules.reason, /last module/);
  });

  test('a level that is not in the curriculum gives nothing (the result screen keeps its old buttons)', () => {
    assert.equal(levelEndActions(build([]), 'm1', 'nope', true), null);
  });
});
