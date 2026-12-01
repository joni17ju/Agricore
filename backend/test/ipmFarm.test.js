/**
 * IPM Farm Manager (Module 5): the shared rule engine and its replay.
 *
 *   - the browser copy is byte for byte the server copy;
 *   - every level file passes the mission editor's validation;
 *   - the three strategies the rules are tuned for: pure IPM above 85,
 *     spraying everything every week below 70, doing nothing below 50;
 *   - a log replays to exactly the live score, and a tampered log or claimed
 *     score is refused.
 * Pure functions only; no database.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as server from '../utils/ipmFarm.js';
import { playStrategy } from '../utils/ipmStrategies.js';
import { validateScenario } from '../utils/missionValidation.js';
import { scoreMission } from '../utils/scoring.js';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const BROWSER_FILE = here('../../frontend/src/utils/ipmFarm.js');
const hasBrowserCopy = fs.existsSync(BROWSER_FILE);
const CONTENT = here('../content/ipm-farm/');
const LEVELS = fs.readdirSync(CONTENT).filter((f) => f.endsWith('.json')).sort()
  .map((file) => ({ file, data: JSON.parse(fs.readFileSync(CONTENT + file, 'utf8')) }));
const SEEDS = Array.from({ length: 12 }, (_, i) => 3001 + i * 7919);

describe('ipm-farm engine', () => {
  test('the browser and server copies are identical', { skip: !hasBrowserCopy && 'no frontend checkout' }, () => {
    assert.equal(fs.readFileSync(BROWSER_FILE, 'utf8'), fs.readFileSync(here('../utils/ipmFarm.js'), 'utf8'));
  });

  test('there are four levels and each passes validation', () => {
    assert.equal(LEVELS.length, 4);
    for (const { file, data } of LEVELS) {
      const { errors } = validateScenario('ipm-farm', data);
      assert.deepEqual(errors, [], file);
    }
  });

  test('the same seed and log give the same season', () => {
    const { data } = LEVELS[3];
    const a = playStrategy(data, 42, 'ipm');
    const b = server.replayFarm(data, 42, a.log);
    assert.ok(b.ok);
    assert.deepEqual(server.evaluateFarm(b.farm), server.evaluateFarm(a));
  });

  for (const { file, data } of LEVELS) {
    test(`${file}: IPM > 85, spray every week < 70, do nothing < 50`, () => {
      for (const seed of SEEDS) {
        const ipm = server.evaluateFarm(playStrategy(data, seed, 'ipm')).score;
        const spray = server.evaluateFarm(playStrategy(data, seed, 'sprayAll')).score;
        const nothing = server.evaluateFarm(playStrategy(data, seed, 'nothing')).score;
        assert.ok(ipm > 85, `seed ${seed}: IPM scored ${ipm}`);
        assert.ok(spray < 70, `seed ${seed}: spraying everything scored ${spray}`);
        assert.ok(nothing < 50, `seed ${seed}: doing nothing scored ${nothing}`);
      }
    });
  }

  test('the server replay gives exactly the live score, through scoreMission', () => {
    for (const { data } of LEVELS) {
      for (const name of ['ipm', 'mixed', 'sprayAll']) {
        const farm = playStrategy(data, 777, name);
        const live = server.evaluateFarm(farm).score;
        const r = scoreMission({ gameType: 'ipm-farm', scenarioData: data, answers: { log: farm.log, claimed: { score: live } }, context: { seed: 777 } });
        assert.equal(r.score, live);
        assert.equal(r.breakdown.invalid, undefined);
      }
    }
  });

  test('a claimed score that is not the replayed one is refused', () => {
    const { data } = LEVELS[1];
    const farm = playStrategy(data, 9, 'sprayAll');
    const real = server.evaluateFarm(farm).score;
    const r = server.scoreIpmFarm(data, { log: farm.log, claimed: { score: 100 } }, 9);
    assert.ok(real < 100);
    assert.equal(r.score, 0);
    assert.ok(r.breakdown.invalid);
  });

  test('tampered logs are refused', () => {
    const { data } = LEVELS[3];
    const log = playStrategy(data, 11, 'ipm').log;
    const cases = {
      'unknown action': [...log, { day: 5, action: 'teleport' }],
      'day outside the season': [{ day: 999, action: 'scout', plot: 'rice-a' }],
      'out of order': [{ day: 9, action: 'scout', plot: 'rice-a' }, { day: 3, action: 'scout', plot: 'rice-b' }],
      'unknown plot': [{ day: 1, action: 'scout', plot: 'moon' }],
      'unknown product': [{ day: 1, action: 'spray', plot: 'rice-a', option: 'ddt', dose: 'label', ppe: true }],
      'season plan after day 0': [{ day: 4, action: 'plan', plot: 'farm', option: 'recordBook' }],
      'the same plot scouted twice in a day': [{ day: 2, action: 'scout', plot: 'rice-a' }, { day: 2, action: 'scout', plot: 'rice-a' }],
      'more money than the budget': Array.from({ length: 40 }, (_, i) => ({ day: i, action: 'spray', plot: 'corn-c', option: 'diamide', dose: 'high', ppe: true })),
      'not a list': 'scout everything',
    };
    for (const [why, bad] of Object.entries(cases)) {
      const r = server.scoreIpmFarm(data, { log: bad }, 11);
      assert.ok(r.breakdown.invalid, `${why} should be refused`);
      assert.equal(r.score, 0);
    }
  });

  test('a log replayed on another seed scores on that seed (the server seed decides)', () => {
    const { data } = LEVELS[2];
    const log = playStrategy(data, 1, 'ipm').log;
    const r = server.scoreIpmFarm(data, { log }, 2);
    if (!r.breakdown.invalid) assert.equal(r.score, server.evaluateFarm(server.replayFarm(data, 2, log).farm).score);
  });

  test('spraying early without scouting backfires: enemies die, resistance develops, money runs short', () => {
    const { data } = LEVELS[3];
    const { breakdown: b } = server.evaluateFarm(playStrategy(data, 5, 'sprayAll'));
    assert.ok(b.stats.enemies < 0.4, `enemies ${b.stats.enemies}`);
    assert.ok(b.stats.resistance > 0);
    assert.ok(b.stats.resurgences > 0);
    assert.ok(b.tips.length >= 2 && b.tips.length <= 3);
  });

  test('hints and wrong diagnoses cost points', () => {
    const { data } = LEVELS[0];
    const farm = server.createFarm(data, 3);
    farm.apply({ action: 'hint' });
    farm.apply({ action: 'scout', plot: 'rice-a' });
    farm.apply({ action: 'diagnose', plot: 'rice-a', option: 'snail' });
    while (!farm.state.done) farm.advance();
    const { breakdown } = server.evaluateFarm(farm);
    assert.equal(breakdown.parts.hintPenalty, 2);
    assert.equal(breakdown.parts.misdiagnosisPenalty, 2);
  });
});
