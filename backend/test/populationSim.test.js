/**
 * The population simulator: determinism (browser copy = server copy), action
 * validation, the scoring of reference strategies on the Module 1 Level 4
 * scenario, and the XP rule. Pure functions only; no database.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as server from '../utils/populationSim.js';
import { scoreMission } from '../utils/scoring.js';
import { calculateXpAward } from '../utils/gamification.js';
import { validateScenario } from '../utils/missionValidation.js';
import { PASSING_SCORE } from '../constants/rules.js';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const SERVER_FILE = here('../utils/populationSim.js');
const BROWSER_FILE = here('../../frontend/src/utils/populationSim.js');
const hasBrowserCopy = fs.existsSync(BROWSER_FILE);
const browser = hasBrowserCopy ? await import('../../frontend/src/utils/populationSim.js') : null;

const LV4 = JSON.parse(fs.readFileSync(here('../content/population/m1-lv4-spray-or-wait.json'), 'utf8'));
const SEEDS = Array.from({ length: 120 }, (_, i) => 1000 + i * 7919);

/** A player who only sees scouting estimates, like a student. */
function play(engine, data, seed, policy) {
  const sim = engine.createSimulation(data, seed);
  const memory = { estimate: null, scoutedOn: -99 };
  while (!sim.state.done) {
    policy(sim, memory);
    sim.advance();
  }
  return sim.actions.map((a) => ({ day: a.day, type: a.type }));
}

const PLAYERS = {
  // Scouts every 3 days (daily once pests are halfway to the ET) and sprays when the estimate reaches the ET.
  good: (sim, m) => {
    const day = sim.state.day;
    const every = m.estimate !== null && m.estimate >= 0.5 * sim.params.et ? 1 : 3;
    if (day - m.scoutedOn >= every) {
      const r = sim.scout();
      if (r.ok) {
        m.estimate = r.estimate;
        m.scoutedOn = day;
      }
    }
    if (m.scoutedOn === day && m.estimate >= sim.params.et && sim.canSpray()) {
      sim.spray();
      m.estimate = null;
    }
  },
  careless: () => {},
  overSprayer: (sim) => {
    if (sim.state.day % 4 === 0 && sim.canSpray()) sim.spray();
  },
};

const scoreOf = (actions, seed) => server.scorePopulationSim(LV4, { actions }, seed).score;

describe('population simulator: determinism', () => {
  test('the browser and server copies are identical files', { skip: !hasBrowserCopy }, () => {
    assert.equal(fs.readFileSync(BROWSER_FILE, 'utf8'), fs.readFileSync(SERVER_FILE, 'utf8'));
  });

  test('same scenario, seed and actions give exactly the same season, in both copies', { skip: !hasBrowserCopy }, () => {
    for (const seed of SEEDS.slice(0, 30)) {
      const actions = play(server, LV4, seed, PLAYERS.good);
      const a = server.replaySeason(LV4, seed, actions);
      const b = browser.replaySeason(LV4, seed, actions);
      const again = server.replaySeason(LV4, seed, actions);
      assert.ok(a.ok && b.ok && again.ok);
      assert.deepEqual(a.sim.history, b.sim.history);
      assert.deepEqual(a.sim.actions, b.sim.actions);
      assert.deepEqual(a.summary, b.summary);
      assert.deepEqual(a.summary, again.summary);
      assert.deepEqual(server.scorePopulationSim(LV4, { actions }, seed), browser.scorePopulationSim(LV4, { actions }, seed));
    }
  });

  test('playing live and replaying the action list give the same result', () => {
    for (const seed of SEEDS.slice(0, 20)) {
      const live = server.createSimulation(LV4, seed);
      const memory = { estimate: null, scoutedOn: -99 };
      while (!live.state.done) {
        PLAYERS.good(live, memory);
        live.advance();
      }
      const replay = server.replaySeason(LV4, seed, live.actions.map(({ day, type }) => ({ day, type })));
      assert.deepEqual(replay.summary, live.summary());
    }
  });

  test('a different seed gives a different season; scouting does not change the pests', () => {
    const one = server.replaySeason(LV4, 11, []).sim.history.map((h) => h.density);
    const two = server.replaySeason(LV4, 12, []).sim.history.map((h) => h.density);
    assert.notDeepEqual(one, two);
    const scouted = server.replaySeason(LV4, 11, [{ day: 3, type: 'scout' }, { day: 9, type: 'scout' }]).sim.history.map((h) => h.density);
    assert.deepEqual(scouted, one);
  });

  test('events (rain, migration) are seeded too, and only happen when enabled', () => {
    const withEvents = { ...LV4, sim: { ...LV4.sim, events: { ...LV4.sim.events, enabled: true, rainChance: 1, immigrationChance: 1 } } };
    const a = server.createSimulation(withEvents, 99).plan;
    const b = server.createSimulation(withEvents, 99).plan;
    assert.deepEqual(a, b);
    assert.ok(a.rainStart >= 5 && a.migrantDay >= 8);
    const off = server.createSimulation(LV4, 99).plan;
    assert.equal(off.rainStart, -1);
    assert.equal(off.migrantDay, -1);
  });

  test('a scouting estimate is noisy but close, never the exact density by design', () => {
    let exact = 0;
    for (const seed of SEEDS.slice(0, 40)) {
      const sim = server.createSimulation(LV4, seed);
      for (let d = 0; d < 20; d += 1) sim.advance();
      const truth = sim.state.density;
      const { estimate } = sim.scout();
      assert.ok(estimate > truth * 0.1 && estimate < truth * 2, `${estimate} vs ${truth}`);
      if (estimate === Math.round(truth * 10) / 10) exact += 1;
    }
    assert.ok(exact < 20, 'most estimates differ from the true density');
  });
});

describe('population simulator: action validation', () => {
  const bad = (actions) => server.validateActions(LV4, actions);
  test('accepts a normal list and returns a clean copy', () => {
    const r = bad([{ day: 0, type: 'scout' }, { day: 0, type: 'spray', extra: 1 }, { day: 5, type: 'scout' }]);
    assert.equal(r.ok, true);
    assert.deepEqual(r.actions[1], { day: 0, type: 'spray' });
  });
  test('rejects wrong shapes, days out of range or order, repeats, unknown actions and too many', () => {
    assert.equal(bad('spray').ok, false);
    assert.equal(bad([null]).ok, false);
    assert.equal(bad([{ day: -1, type: 'scout' }]).ok, false);
    assert.equal(bad([{ day: 50, type: 'scout' }]).ok, false);
    assert.equal(bad([{ day: 1.5, type: 'scout' }]).ok, false);
    assert.equal(bad([{ day: 5, type: 'scout' }, { day: 4, type: 'scout' }]).ok, false);
    assert.equal(bad([{ day: 5, type: 'spray' }, { day: 5, type: 'spray' }]).ok, false);
    assert.equal(bad([{ day: 5, type: 'harvest' }]).ok, false);
    const sevenSprays = [0, 5, 10, 15, 20, 25, 30].map((day) => ({ day, type: 'spray' }));
    assert.match(bad(sevenSprays).error, /Too many sprays/);
    const huge = Array.from({ length: 101 }, (_, i) => ({ day: Math.min(49, i >> 1), type: i % 2 ? 'spray' : 'scout' }));
    assert.match(bad(huge).error, /Too many actions/);
  });
  test('the replay refuses moves the season does not allow (no money left)', () => {
    const poor = { ...LV4, sim: { ...LV4.sim, budget: 2000 } };
    const r = server.replaySeason(poor, 5, [{ day: 1, type: 'spray' }, { day: 2, type: 'spray' }]);
    assert.equal(r.ok, false);
    assert.match(r.error, /Not enough money/);
  });
  test('a season without a valid seed cannot be scored', () => {
    const r = scoreMission({ gameType: 'population-sim', scenarioData: LV4, answers: { actions: [] }, context: {} });
    assert.equal(r.score, 0);
    assert.equal(r.breakdown.invalid, true);
  });
});

describe('population simulator: scoring the Level 4 scenario', () => {
  test('the scenario passes the mission editor rules', () => {
    const { errors } = validateScenario('population-sim', LV4);
    assert.deepEqual(errors, []);
  });

  test('the lesson rule (spray at the ET) passes; never spraying and always spraying fail — on every seed', () => {
    for (const seed of SEEDS) {
      const refs = server.referenceStrategies(LV4, seed);
      assert.ok(scoreOf(refs.et.actions, seed) >= 90, `ET reference on seed ${seed}`);
      assert.ok(scoreOf(refs.never.actions, seed) < PASSING_SCORE, `never on seed ${seed}`);
      assert.ok(scoreOf(refs.weekly.actions, seed) < PASSING_SCORE, `weekly on seed ${seed}`);
    }
  });

  test('a student who scouts and sprays near the ET passes; careless and over-spraying students fail', () => {
    for (const seed of SEEDS) {
      assert.ok(scoreOf(play(server, LV4, seed, PLAYERS.good), seed) >= PASSING_SCORE, `good player on seed ${seed}`);
      assert.ok(scoreOf(play(server, LV4, seed, PLAYERS.careless), seed) < PASSING_SCORE, `careless player on seed ${seed}`);
      assert.ok(scoreOf(play(server, LV4, seed, PLAYERS.overSprayer), seed) < PASSING_SCORE, `over-sprayer on seed ${seed}`);
    }
  });

  test('the breakdown explains the season: profit, yield saved, sprays, the curve and the timing', () => {
    const seed = SEEDS[3];
    const actions = play(server, LV4, seed, PLAYERS.good);
    const { breakdown } = server.scorePopulationSim(LV4, { actions }, seed);
    assert.equal(breakdown.series.length, LV4.sim.days + 1);
    assert.equal(breakdown.sprayCount, actions.filter((a) => a.type === 'spray').length);
    assert.ok(breakdown.yieldSavedPercent > 95);
    assert.ok(breakdown.profit > breakdown.references.never.profit);
    assert.ok(breakdown.sprays.every((s) => s.shareOfEt > 0.5));
  });
});

describe('population simulator: XP', () => {
  test('XP is only paid for improving the best score, up to the mission max', () => {
    const seed = SEEDS[0];
    const good = server.scorePopulationSim(LV4, { actions: play(server, LV4, seed, PLAYERS.good) }, seed).score;
    const careless = server.scorePopulationSim(LV4, { actions: [] }, seed).score;
    const first = calculateXpAward({ maxXP: 100, score: good, isPassed: true, previousAttempts: [] });
    assert.equal(first, Math.round((100 * good) / 100));
    const replay = calculateXpAward({ maxXP: 100, score: good, isPassed: true, previousAttempts: [{ score: good, isPassed: true }] });
    assert.equal(replay, 0);
    const failed = calculateXpAward({ maxXP: 100, score: careless, isPassed: false, previousAttempts: [] });
    assert.equal(failed, 0);
  });
});
