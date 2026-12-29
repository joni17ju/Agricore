/** The Missions page: summary, Next up, level path states, folded cleared missions and lock reasons. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { LESSON_STATE } from '../../frontend/src/constants/rules.js';
import { bestScore, levelName, levelNodes, lockReason, missionAction, missionView, missionsSummary, nextUp } from '../../frontend/src/utils/missionsOverview.js';

const S = LESSON_STATE;
const level = (n, state, extra = {}) => ({ position: n, state, isPassed: state === S.COMPLETED, isAttempted: state === S.IN_PROGRESS, bestScore: null, mission: { _id: `m${n}`, scenarioData: n === 2 ? {} : { title: `Title ${n}` } }, ...extra });
const group = (moduleNumber, missionState, levels, extra = {}) => ({
  module: { _id: `mod${moduleNumber}`, moduleNumber },
  moduleState: extra.moduleState ?? S.IN_PROGRESS,
  completedLessons: extra.completedLessons ?? 5,
  totalLessons: 5,
  mission: { title: `Mission ${moduleNumber}`, state: missionState, mainGameType: 'decision-making', levels, totalLevels: levels.length, passedLevels: levels.filter((l) => l.isPassed).length },
});
const cleared = group(1, S.COMPLETED, [level(1, S.COMPLETED, { bestScore: 90 }), level(2, S.COMPLETED, { bestScore: 80 })]);
const playing = group(2, S.IN_PROGRESS, [level(1, S.COMPLETED, { bestScore: 70 }), level(2, S.AVAILABLE), level(3, S.LOCKED)]);
const locked = group(3, S.LOCKED, [level(1, S.LOCKED), level(2, S.LOCKED)], { completedLessons: 4 });
const moduleLocked = group(4, S.LOCKED, [level(1, S.LOCKED)], { moduleState: S.LOCKED, completedLessons: 0 });
const all = [cleared, playing, locked, moduleLocked];

describe('the Missions page', () => {
  test('summary: missions cleared and levels passed', () => {
    assert.deepEqual(missionsSummary(all), { missionsCleared: 1, missionsTotal: 4, levelsPassed: 3, levelsTotal: 8 });
  });

  test('Next up is the first open level; all cleared says so; real titles or "Level N"', () => {
    const next = nextUp(all);
    assert.equal(next.kind, 'play');
    assert.equal(next.group, playing);
    assert.equal(next.level.position, 2);
    assert.equal(levelName(next.level), 'Level 2', 'a level with no title is "Level N"');
    assert.equal(levelName(playing.mission.levels[0]), 'Title 1');
    assert.equal(nextUp([cleared]).kind, 'all-cleared');
  });

  test('level path: done, current, locked', () => {
    assert.deepEqual(levelNodes(playing).map((n) => n.state), ['done', 'current', 'locked']);
    assert.deepEqual(levelNodes(locked).map((n) => n.state), ['locked', 'locked']);
  });

  test('one clear main button per card; cleared cards fold into a row; locked ones say why', () => {
    assert.equal(missionView(cleared), 'cleared');
    assert.equal(missionAction(cleared).label, 'Play again');
    assert.equal(missionAction(playing).label, 'Continue: Level 2');
    assert.equal(missionAction(group(5, S.AVAILABLE, [level(1, S.AVAILABLE)])).label, 'Start');
    assert.equal(missionAction(locked), null);
    assert.deepEqual(lockReason(locked, all), { text: 'Finish all topics of Module 3 to unlock.', progress: '4 of 5 topics done', link: { label: 'Go to Module 3', to: '/student/modules/mod3' } });
    assert.equal(lockReason(moduleLocked, all).text, 'Clear Module 3 first to unlock Module 4.');
    assert.equal(bestScore(cleared), 85);
    assert.equal(bestScore(locked), null);
  });
});
