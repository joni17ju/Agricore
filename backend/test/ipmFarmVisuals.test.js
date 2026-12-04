/**
 * IPM Farm Manager, version 2 of the rules:
 *
 *   - scoring no longer depends on naming pests, and the 0–100 scale holds;
 *   - old action logs with naming entries still replay (the entries are
 *     ignored), and an old page's claim does not get a season refused;
 *   - the guided objectives (3 or 4 per level) check correctly, live and at
 *     harvest, and are calibrated for one sitting;
 *   - the land's pictures (frontend landEffects.js) match the simulation: a
 *     bad picture appears only when the harm really happened, and a real harm
 *     always shows.
 * Pure functions only; no database.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as server from '../utils/ipmFarm.js';
import { STRATEGIES, playStrategy } from '../utils/ipmStrategies.js';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const CONTENT = here('../content/ipm-farm/');
const LEVELS = fs.readdirSync(CONTENT).filter((f) => f.endsWith('.json')).sort()
  .map((file) => ({ file, data: JSON.parse(fs.readFileSync(CONTENT + file, 'utf8')) }));
// The seeds of ipmFarm.test.js (the strategy checks over more seeds are in scripts/ipm-strategies.js).
const SEEDS = Array.from({ length: 12 }, (_, i) => 3001 + i * 7919);
const EFFECTS_FILE = here('../../frontend/src/components/missions/ipmfarm/landEffects.js');
const hasFrontend = fs.existsSync(EFFECTS_FILE);
const visuals = hasFrontend ? await import(pathToFileURL(EFFECTS_FILE).href) : null;

/** The same log with version 1 naming entries (right and wrong names) after scouting trips, within the old daily limit. */
function withNaming(log) {
  const perDay = {};
  for (const a of log) perDay[a.day] = (perDay[a.day] ?? 0) + 1;
  const out = [];
  for (const a of log) {
    out.push(a);
    for (const option of ['snail', 'aphid']) {
      if (a.action !== 'scout' || perDay[a.day] >= server.IPM_LIMITS.maxActionsPerDay) continue;
      out.push({ day: a.day, action: 'diagnose', plot: a.plot, option });
      perDay[a.day] += 1;
    }
  }
  assert.ok(out.some((a) => a.action === 'diagnose'));
  return out;
}

describe('ipm-farm scoring without naming', () => {
  test('the rule book has no naming objective, challenge or penalty', () => {
    assert.equal(server.OBJECTIVES.diagnoseAll, undefined);
    assert.equal(server.CHALLENGES.sharpEyes, undefined);
    assert.equal(server.IPM_SCORING.misdiagnosisPenalty, undefined);
    assert.equal(server.IPM_FARM_VERSION, 2);
    const weights = server.IPM_SCORING;
    assert.equal(weights.yield + weights.profit + weights.environment + weights.decisions + weights.records, 100);
  });

  test('scouting alone earns the whole records part in a level without a plan', () => {
    const { data } = LEVELS[0];
    const farm = playStrategy(data, 77, 'ipm');
    const { breakdown } = server.evaluateFarm(farm);
    assert.ok(breakdown.stats.scoutingShare >= 0.99);
    assert.equal(breakdown.parts.records, 10);
  });

  test('a control on a pest that is there gets full target credit without any name', () => {
    const { data } = LEVELS[0];
    const farm = playStrategy(data, 21, 'ipm');
    const controls = farm.decisions.filter((x) => x.category !== 'monitoring');
    assert.ok(controls.length > 0);
    assert.ok(controls.every((x) => !x.notes.includes('notDiagnosed')));
  });

  for (const { file, data } of LEVELS) {
    test(`${file}: the scale holds (IPM > 85, spray every week < 70, do nothing < 50) and stays 0 to 100`, () => {
      for (const seed of SEEDS) {
        for (const [name, ok] of [['ipm', (s) => s > 85], ['sprayAll', (s) => s < 70], ['nothing', (s) => s < 50], ['casual', () => true], ['imperfect', () => true]]) {
          const score = server.evaluateFarm(playStrategy(data, seed, name)).score;
          assert.ok(score >= 0 && score <= 100, `${name} seed ${seed}: ${score}`);
          assert.ok(ok(score), `${name} seed ${seed}: ${score}`);
        }
      }
    });
  }
});

describe('ipm-farm old logs with naming actions', () => {
  test('they still replay, to exactly the score of the same season without them', () => {
    for (const { data } of LEVELS) {
      for (const name of ['ipm', 'casual']) {
        const farm = playStrategy(data, 314, name);
        const clean = server.scoreIpmFarm(data, { log: farm.log }, 314);
        const old = server.scoreIpmFarm(data, { log: withNaming(farm.log) }, 314);
        assert.equal(old.breakdown.invalid, undefined, old.breakdown.error);
        assert.equal(old.score, clean.score);
        assert.deepEqual(old.breakdown.objectives, clean.breakdown.objectives);
      }
    }
  });

  test('an old page\'s claim (scored under the old rules) is not compared: the replay decides', () => {
    const { data } = LEVELS[0];
    const farm = playStrategy(data, 8, 'ipm');
    const real = server.evaluateFarm(farm).score;
    const old = server.scoreIpmFarm(data, { log: withNaming(farm.log), claimed: { score: real - 7, challenges: ['sharpEyes'] } }, 8);
    assert.equal(old.score, real);
    assert.equal(old.breakdown.invalid, undefined);
    // A new log (no naming entries) is still held to its claim.
    const forged = server.scoreIpmFarm(data, { log: farm.log, claimed: { score: real - 7 } }, 8);
    assert.ok(forged.breakdown.invalid);
  });

  test('a season saved half way with naming entries resumes and finishes', () => {
    const { data } = LEVELS[1];
    const full = playStrategy(data, 99, 'ipm');
    const half = withNaming(full.log.filter((a) => a.day < 20));
    const farm = server.createFarm(data, 99);
    let i = 0;
    while (farm.state.day <= 20 && !farm.state.done) {
      while (i < half.length && half[i].day === farm.state.day) {
        assert.ok(farm.apply(half[i]).ok, JSON.stringify(half[i]));
        i += 1;
      }
      if (farm.state.day === 20) break;
      farm.advance();
    }
    assert.equal(i, half.length);
    while (!farm.state.done) farm.advance();
    assert.ok(server.evaluateFarm(farm).score >= 0);
  });

  test('a naming entry still has to be readable', () => {
    const { data } = LEVELS[0];
    const r = server.scoreIpmFarm(data, { log: [{ day: 1, action: 'diagnose', plot: 'rice-a', option: 'dragon' }] }, 5);
    assert.ok(r.breakdown.invalid);
  });
});

describe('ipm-farm objectives', () => {
  test('every level has 3 or 4 objectives, all in the rule book with a title and a hint', () => {
    for (const { file, data } of LEVELS) {
      const list = server.resolveFarm(data).objectives;
      assert.ok(list.length >= 3 && list.length <= 4, file);
      for (const id of list) {
        assert.ok(server.OBJECTIVES[id]?.title && server.OBJECTIVES[id]?.hint, id);
        assert.ok(server.OBJECTIVES[id].hint.split(/\s+/).length <= 16, `${id}: the hint is one short line`);
      }
    }
  });

  const level = (objectives, extra = {}) => ({ ...LEVELS[0].data, farm: { ...LEVELS[0].data.farm, objectives, ...extra } });

  test('Scout every plot ticks when the last plot is scouted, with progress', () => {
    const farm = server.createFarm(level(['scoutAll', 'actAtLine', 'healthy']), 4);
    farm.apply({ action: 'scout', plot: 'rice-a' });
    let o = server.checkObjectives(farm)[0];
    assert.equal(o.done, false);
    assert.equal(o.progress, '1 of 3 plots scouted');
    farm.apply({ action: 'scout', plot: 'corn-b' });
    farm.apply({ action: 'scout', plot: 'eggplant-d' });
    o = server.checkObjectives(farm)[0];
    assert.equal(o.done, true);
    assert.equal(o.status, 'done');
  });

  test('Act at the action line: one good control ticks it; two far too early ones miss it', () => {
    const data = level(['actAtLine', 'scoutAll', 'healthy']);
    const early = server.createFarm(data, 4);
    // Day 0: the armyworms have not reached the corn yet, so both controls come far too early.
    early.apply({ action: 'trap', plot: 'corn-b', option: 'handpick' });
    early.apply({ action: 'clear', plot: 'corn-b', option: 'rogue' });
    const o = server.checkObjectives(early)[0];
    assert.equal(o.failed, true);
    assert.match(o.progress, /2 too early/);
    const good = server.createFarm(data, 4);
    while (good.plots[0].pests.stemBorer / server.PESTS.stemBorer.et < 0.7) good.advance();
    good.apply({ action: 'trap', plot: 'rice-a', option: 'handpick' });
    assert.equal(server.checkObjectives(good)[0].done, true);
  });

  test('Healthy crops are "on track" during play and decided at harvest', () => {
    const farm = server.createFarm(level(['healthy', 'scoutAll', 'actAtLine']), 4);
    assert.equal(server.checkObjectives(farm)[0].status, 'track');
    assert.equal(server.checkObjectives(farm)[0].done, false);
    while (!farm.state.done) farm.advance();
    const o = server.checkObjectives(farm)[0];
    assert.equal(o.done, o.failed === false);
    assert.ok(o.status === 'done' || o.status === 'failed');
  });

  test('Season Plan, non-chemical first and protective gear', () => {
    const { data } = LEVELS[2];
    const plan = { ...data, farm: { ...data.farm, objectives: ['planSet', 'nonChemFirst', 'ppe'] } };
    const a = server.createFarm(plan, 6);
    a.apply({ action: 'plan', plot: 'farm', option: 'recordBook' });
    assert.equal(server.checkObjectives(a)[0].done, false);
    a.apply({ action: 'plan', plot: 'farm', option: 'certifiedSeed' });
    assert.equal(server.checkObjectives(a)[0].done, true);
    a.apply({ action: 'spray', plot: 'rice-a', option: 'pymetrozine', dose: 'label', ppe: false });
    const [, nonChem, ppe] = server.checkObjectives(a);
    assert.equal(nonChem.failed, true, 'a spray came before any non-chemical control');
    assert.equal(ppe.failed, true);
    const b = server.createFarm(plan, 6);
    b.apply({ action: 'trap', plot: 'rice-a', option: 'handpick' });
    b.apply({ action: 'spray', plot: 'rice-a', option: 'pymetrozine', dose: 'label', ppe: true });
    const [, nonChemB, ppeB] = server.checkObjectives(b);
    assert.equal(nonChemB.done, true);
    assert.equal(ppeB.status, 'track');
  });

  test('a level without the old ids still loads: unknown objectives are dropped, never crash', () => {
    const farm = server.createFarm(level(['diagnoseAll', 'scoutAll']), 3);
    assert.deepEqual(server.checkObjectives(farm).map((o) => o.id), ['scoutAll']);
  });

  for (const { file, data } of LEVELS) {
    test(`${file}: objectives are calibrated (IPM meets all; the extremes miss most)`, () => {
      for (const seed of SEEDS) {
        const share = (name) => {
          const obj = server.evaluateFarm(playStrategy(data, seed, name)).breakdown.objectives;
          return obj.filter((o) => o.done).length / obj.length;
        };
        assert.equal(share('ipm'), 1, `IPM seed ${seed}`);
        assert.ok(share('sprayAll') <= 0.5, `spray everything seed ${seed}`);
        assert.ok(share('nothing') <= 0.5, `do nothing seed ${seed}`);
        assert.ok(share('casual') >= 0.25, `casual seed ${seed}`);
      }
    });
  }
});

describe('ipm-farm land pictures', { skip: !hasFrontend && 'no frontend checkout' }, () => {
  const BAD_CHECKS = {
    soilHurt: (b, a) => a.soil < b.soil,
    ducksHurt: (b, a) => a.duckHarm > b.duckHarm,
    poisoned: (b, a) => a.poisoned > b.poisoned,
    noGear: (b, a) => a.noPpe > b.noPpe,
    resurgence: (b, a) => a.resurgences > b.resurgences,
  };

  /** Plays a strategy, checking the pictures of every action against the numbers. */
  function checkStrategy(data, seed, name) {
    const seen = new Set();
    const policy = STRATEGIES[name];
    const watched = (farm, m) => {
      const apply = farm.apply;
      farm.apply = (action) => {
        const before = visuals.snapFarm(farm);
        const r = apply(action);
        const after = visuals.snapFarm(farm);
        const list = visuals.actionEffects(farm, before, after, action, r);
        for (const e of list) {
          seen.add(e.type);
          if (e.kindOf === 'beesHurt') assert.ok(after.pollinators < before.pollinators, 'bees hurt without a loss');
          if (e.kindOf === 'waterPolluted') assert.ok(after.water < before.water, 'water polluted without a loss');
          if (BAD_CHECKS[e.type]) assert.ok(BAD_CHECKS[e.type](before, after), `${e.type} shown without the harm (${name}, day ${before.day})`);
          if (e.type === 'helpersDown') assert.ok(after.plots[e.plot].enemies < before.plots[e.plot].enemies, 'helpers hurt without a loss');
          if (e.type === 'pestsDown') assert.ok(after.plots[e.plot].total < before.plots[e.plot].total, 'pests down without fewer pests');
          if (e.type === 'helpersUp') assert.ok(after.plots[e.plot].enemies > before.plots[e.plot].enemies || after.plots[e.plot].wasps > before.plots[e.plot].wasps || after.plots[e.plot].ducks, 'helpers up without helpers');
          if (e.type === 'resistance') assert.ok(r.resisted?.length > 0);
          if (e.type === 'wasted') assert.ok(visuals.wasEarly(farm.decisions[farm.decisions.length - 1]));
          if (e.tone === 'bad' && e.type !== 'mist') assert.ok(r.ok);
        }
        // And the other way: a real harm always shows.
        for (const [type, harmed] of Object.entries(BAD_CHECKS)) {
          // "Sprayer poisoned" already says the gear was missing.
          if (r.ok && harmed(before, after)) assert.ok(list.some((e) => e.type === type || (type === 'noGear' && e.type === 'poisoned')), `${type} happened but was not shown (${name}, day ${before.day})`);
        }
        if (r.ok && r.resisted?.length) assert.ok(list.some((e) => e.type === 'resistance'));
        if (r.ok && after.pollinators < before.pollinators - 0.05) assert.ok(list.some((e) => e.kindOf === 'beesHurt'), `bee harm not shown (${name}, day ${before.day})`);
        if (r.ok && after.water < before.water - 0.05) assert.ok(list.some((e) => e.kindOf === 'waterPolluted'), `water harm not shown (${name}, day ${before.day})`);
        return r;
      };
      policy(farm, m);
      farm.apply = apply;
    };
    server.playFarm(data, seed, watched);
    return seen;
  }

  test('a bad picture appears only when the simulation applied that harm, and every harm shows', () => {
    const seen = new Set();
    for (const { data } of LEVELS) {
      for (const name of ['ipm', 'sprayAll', 'casual', 'imperfect', 'mixed']) {
        for (const seed of SEEDS.slice(0, 3)) for (const t of checkStrategy(data, seed, name)) seen.add(t);
      }
    }
    for (const t of ['pestsDown', 'helpersUp', 'helpersDown', 'beesHurt', 'waterPolluted', 'resurgence', 'resistance', 'wasted', 'mist']) assert.ok(seen.has(t), `${t} was never shown in these seasons`);
  });

  test('safe controls never show harm; a broad spray on rice shows the harm it did', () => {
    const { data } = LEVELS[1];
    const farm = server.createFarm(data, 12);
    for (let d = 0; d < 10; d += 1) farm.advance();
    for (const action of [
      { action: 'trap', plot: 'corn-c', option: 'handpick' },
      { action: 'bio', plot: 'rice-a', option: 'releasePredators' },
      { action: 'bio', plot: 'corn-c', option: 'trichogramma' },
    ]) {
      const before = visuals.snapFarm(farm);
      const r = farm.apply(action);
      const list = visuals.actionEffects(farm, before, visuals.snapFarm(farm), action, r);
      assert.ok(r.ok, action.option);
      assert.deepEqual(list.filter((e) => e.tone === 'bad').map((e) => e.type), [], action.option);
      assert.ok(list.some((e) => e.type === 'helpersUp' || e.type === 'pestsDown'), action.option);
    }
    const before = visuals.snapFarm(farm);
    const spray = { action: 'spray', plot: 'rice-a', option: 'cypermethrin', dose: 'label', ppe: true };
    const r = farm.apply(spray);
    const types = visuals.actionEffects(farm, before, visuals.snapFarm(farm), spray, r).map((e) => e.type);
    for (const t of ['mist', 'helpersDown', 'beesHurt', 'waterPolluted', 'resurgence']) assert.ok(types.includes(t), t);
    // A gentle spray's small harm says so.
    farm.advance();
    const b2 = visuals.snapFarm(farm);
    const gentle = { action: 'spray', plot: 'corn-c', option: 'diamide', dose: 'label', ppe: true };
    const r2 = farm.apply(gentle);
    const types2 = visuals.actionEffects(farm, b2, visuals.snapFarm(farm), gentle, r2).map((e) => e.type);
    assert.ok(types2.includes('waterLittle') && !types2.includes('waterPolluted'), types2.join(','));
    const mist = visuals.actionEffects(farm, before, visuals.snapFarm(farm), spray, r).find((e) => e.type === 'mist');
    assert.equal(mist.drift, true, 'the mist drifts because it really polluted the water');
  });

  test('a refused action or an old naming entry shows nothing', () => {
    const { data } = LEVELS[0];
    const farm = server.createFarm(data, 2);
    const before = visuals.snapFarm(farm);
    const refused = farm.apply({ action: 'spray', plot: 'rice-a', option: 'ddt', dose: 'label', ppe: true });
    assert.deepEqual(visuals.actionEffects(farm, before, visuals.snapFarm(farm), { action: 'spray', plot: 'rice-a', option: 'ddt' }, refused), []);
    const named = farm.apply({ action: 'diagnose', plot: 'rice-a', option: 'stemBorer' });
    assert.deepEqual(visuals.actionEffects(farm, before, visuals.snapFarm(farm), { action: 'diagnose', plot: 'rice-a' }, named), []);
  });

  test('lasting states: polluted water, pale plots and a resistance warning until the spray type changes', () => {
    const { data } = LEVELS[1];
    const farm = server.createFarm(data, 31);
    let land = visuals.landState(farm);
    assert.equal(land.pollution, 0);
    assert.ok(Object.values(land.plots).every((x) => !x.resistant && x.pale === 0));
    for (let d = 0; d < 12; d += 1) farm.advance();
    // Rice paddy B has only planthoppers, so one change of spray type clears its warning.
    farm.apply({ action: 'spray', plot: 'rice-b', option: 'chlorpyrifos', dose: 'label', ppe: true });
    farm.advance();
    farm.apply({ action: 'spray', plot: 'rice-b', option: 'chlorpyrifos', dose: 'label', ppe: true });
    land = visuals.landState(farm);
    assert.ok(farm.state.resistanceEvents > 0);
    assert.equal(land.plots['rice-b'].resistant, true, 'the same type twice: pests resist it');
    // Resistance belongs to the pest across the farm: the other rice paddy's hoppers resist too; the corn does not.
    assert.equal(land.plots['rice-a'].resistant, true);
    assert.equal(land.plots['corn-c'].resistant, false, 'armyworms were never sprayed');
    assert.ok(land.pollution > 0, 'two strong sprays dirtied the water');
    farm.advance();
    farm.apply({ action: 'spray', plot: 'rice-b', option: 'pymetrozine', dose: 'label', ppe: true });
    assert.equal(visuals.landState(farm).plots['rice-b'].resistant, false, 'another type: the warning goes');
    // Water recovers by itself, and the tint with it.
    const dirty = visuals.landState(farm).pollution;
    for (let d = 0; d < 30 && !farm.state.done; d += 1) farm.advance();
    assert.ok(visuals.landState(farm).pollution < dirty);
    // A plot that loses health looks pale.
    const weak = server.createFarm(data, 31);
    weak.plots[0].health = 0.5;
    assert.ok(visuals.landState(weak).plots[weak.plots[0].id].pale > 0.5);
  });
});
