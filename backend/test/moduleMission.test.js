/**
 * One mission per module (manuscript Table 1): the grouping and unlock rules
 * in frontend/src/utils/curriculum.js. Pure functions; no database.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  buildStudentCurriculum,
  canAccessMission,
  findNextStep,
  lessonFooterLinks,
  missionNextStep,
} from '../../frontend/src/utils/curriculum.js';
import { isMainGameLevel } from '../../frontend/src/constants/gameTypes.js';

const modules = [
  { _id: 'm1', moduleNumber: 1, title: 'Introduction', gameType: 'decision-making' },
  { _id: 'm4', moduleNumber: 4, title: 'Weed Science', gameType: 'drag-and-drop' },
];
const lessons = [
  { _id: 'l1', moduleId: 'm1', lessonNumber: 1, title: 'Intro 1' },
  { _id: 'l41', moduleId: 'm4', lessonNumber: 1, title: 'Weeds' },
  { _id: 'l42', moduleId: 'm4', lessonNumber: 2, title: 'Classification' },
  { _id: 'l43', moduleId: 'm4', lessonNumber: 3, title: 'Effects' },
];
const M = (id, lessonId, levelNumber, gameType = null) => ({ _id: id, lessonId, levelNumber, gameType, maxXP: 200, scenarioData: { title: id } });
// Module 4 as in the database: drag-and-drop levels mixed with decision-making scenarios, by topic.
const missions = [
  M('d1', 'l1', 1),
  M('w1', 'l41', 1),
  M('w2', 'l42', 2),
  M('w3', 'l42', 3),
  M('r4', 'l43', 4, 'decision-making'),
  M('r5', 'l43', 5, 'decision-making'),
  M('w8', 'l43', 8, 'photo-labelling'),
];
const pass = (missionId) => ({ missionId, isPassed: true, score: 90, attemptedAt: '2026-11-01' });
const done = (lessonId) => ({ lessonId, status: 'completed' });
const build = (attempts = [], progress = []) => buildStudentCurriculum({ modules, lessons, missions, attempts, progress });
const m4 = (c) => c.find((e) => e.module._id === 'm4');

describe('one mission per module', () => {
  test('one mission per module, titled "Module N: Title Mission", main game levels first, then levels of another game type, all on one path', () => {
    const mission = m4(build()).mission;
    assert.equal(mission.title, 'Module 4: Weed Science Mission');
    assert.equal(mission.mainGameType, 'drag-and-drop');
    assert.deepEqual(mission.levels.map((l) => l.mission._id), ['w1', 'w2', 'w3', 'w8', 'r4', 'r5']);
    assert.deepEqual(mission.levels.map((l) => l.kind), ['main', 'main', 'main', 'main', 'other', 'other']);
    assert.deepEqual(mission.levels.map((l) => l.position), [1, 2, 3, 4, 5, 6]);
    assert.deepEqual(mission.mismatchedTypes, ['decision-making']);
    assert.equal(mission.totalLevels, 6);
  });

  test('the engines that play a module\'s main game count as main levels', () => {
    assert.ok(isMainGameLevel({ moduleNumber: 2, gameType: 'identification' }, { gameType: 'inspection' }));
    assert.ok(isMainGameLevel({ moduleNumber: 4, gameType: 'drag-and-drop' }, { gameType: 'photo-labelling' }));
    assert.ok(isMainGameLevel({ moduleNumber: 5, gameType: 'strategy-management' }, { gameType: 'ipm-farm' }));
    assert.ok(!isMainGameLevel({ moduleNumber: 1, gameType: 'decision-making' }, { gameType: 'population-sim' }));
  });

  test('the mission stays locked until every topic of the module is finished', () => {
    const c = build([pass('d1')], [done('l1'), done('l41'), done('l42')]);
    assert.equal(m4(c).mission.isUnlocked, false);
    assert.equal(canAccessMission(c, 'w1'), false);
    assert.equal(findNextStep(c).type, 'lesson');
    assert.equal(findNextStep(c).lesson._id, 'l43');
    const footer = lessonFooterLinks(c, 'l43');
    assert.equal(footer.next.muted, true, 'the mission link on the last topic is shown locked');
  });

  test('once every topic is finished, level 1 opens; each level opens when the one before is passed', () => {
    const c = build([pass('d1')], [done('l1'), done('l41'), done('l42'), done('l43')]);
    const mission = m4(c).mission;
    assert.equal(mission.isUnlocked, true);
    assert.deepEqual(mission.levels.map((l) => l.state), ['available', 'locked', 'locked', 'locked', 'locked', 'locked']);
    assert.equal(canAccessMission(c, 'w1'), true);
    assert.equal(canAccessMission(c, 'w2'), false);
    const next = findNextStep(c);
    assert.equal(next.type, 'mission');
    assert.equal(next.mission._id, 'w1');
    assert.equal(next.mission.levelNumber, 1, 'shown with its place in the mission');
    const c2 = build([pass('d1'), pass('w1')], [done('l1'), done('l41'), done('l42'), done('l43')]);
    assert.equal(canAccessMission(c2, 'w2'), true);
    assert.equal(missionNextStep(c2, 'm4').primary.to, '/student/missions/w2/play');
  });

  test('progress is passed levels over total levels; the module clears only when every level is passed', () => {
    const progress = [done('l1'), done('l41'), done('l42'), done('l43')];
    const half = m4(build([pass('d1'), pass('w1'), pass('w2'), pass('w3')], progress));
    assert.equal(half.mission.passedLevels, 3);
    assert.equal(half.mission.progressPercent, 50);
    assert.equal(half.isCleared, false);
    const all = m4(build(['d1', 'w1', 'w2', 'w3', 'w8', 'r4', 'r5'].map(pass), progress));
    assert.equal(all.isCleared, true);
    assert.equal(all.mission.state, 'completed');
  });

  test('students who passed everything before the change stay cleared (topics count as finished from passed levels)', () => {
    const c = build(['d1', 'w1', 'w2', 'w3', 'w8', 'r4', 'r5'].map(pass), []);
    assert.ok(c.every((e) => e.isCleared));
    assert.equal(findNextStep(c), null);
  });

  test('a passed level stays playable even if an earlier one is not passed', () => {
    const c = build([pass('d1'), pass('w3')], [done('l1'), done('l41'), done('l42'), done('l43')]);
    assert.equal(canAccessMission(c, 'w3'), true);
    assert.equal(canAccessMission(c, 'w2'), false);
  });

  test('Module 1 must be cleared (its mission passed) before Module 4 opens', () => {
    const c = build([], [done('l1')]);
    assert.equal(c[0].isCleared, false);
    assert.equal(m4(c).state, 'locked');
    assert.equal(canAccessMission(c, 'w1'), false);
  });
});
