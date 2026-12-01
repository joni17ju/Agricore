/**
 * Population-simulator missions through the real API (in-memory MongoDB):
 * the server makes the seed, replays the submitted actions with it and scores
 * the season itself. A score sent by the browser is ignored, and invalid or
 * oversized action lists are refused without recording anything.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { after, before, beforeEach, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ageSession, seedFixture, startTestServer } from './helpers.js';
import { createSimulation, referenceStrategies, scorePopulationSim } from '../utils/populationSim.js';

const LV4 = JSON.parse(fs.readFileSync(fileURLToPath(new URL('../content/population/m1-lv4-spray-or-wait.json', import.meta.url)), 'utf8'));

let ctx;
let fx;
let mission;

before(async () => {
  ctx = await startTestServer();
});
after(async () => {
  await ctx?.stop();
});
beforeEach(async () => {
  await Promise.all(Object.values(ctx.models).filter((m) => m?.deleteMany).map((m) => m.deleteMany({})));
  fx = await seedFixture(ctx);
  mission = await ctx.models.Mission.create({ lessonId: fx.lesson._id, levelNumber: 2, maxXP: 100, gameType: 'population-sim', scenarioData: LV4 });
});

const start = async () => {
  const r = await ctx.call('POST', '/missionAttempts/start', { token: fx.tokens.ana, body: { missionId: mission._id } });
  assert.equal(r.status, 201);
  await ageSession(ctx.models, r.body.attemptId);
  return r.body;
};
const submit = (attemptId, answers, extra = {}) =>
  ctx.call('POST', '/missionAttempts', {
    token: fx.tokens.ana,
    body: { attemptId, studentId: fx.ana._id, missionId: mission._id, answers, timeSpentSeconds: 60, ...extra },
  });
const attempts = () => ctx.models.MissionAttempt.find({ studentId: fx.ana._id, missionId: mission._id }).lean();

describe('population-sim attempts', () => {
  test('start returns a server-made seed, stored on the session', async () => {
    const started = await start();
    assert.ok(Number.isInteger(started.seed) && started.seed > 0);
    const session = await ctx.models.MissionSession.findById(started.attemptId).lean();
    assert.equal(session.seed, started.seed);
  });

  test('the server replays the actions with its own seed; a score in the request is ignored', async () => {
    const { attemptId, seed } = await start();
    const { actions } = referenceStrategies(LV4, seed).et;
    const expected = scorePopulationSim(LV4, { actions }, seed).score;
    const r = await submit(attemptId, { actions, score: 0 }, { score: 0, xpEarned: 999, isPassed: false });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.score, expected);
    assert.ok(r.body.isPassed);
    assert.equal(r.body.xpEarned, Math.round(expected));
    assert.equal(r.body.breakdown.series.length, LV4.sim.days + 1);
    assert.equal((await attempts()).length, 1);
  });

  test('actions planned on another seed are scored on the server seed, not on the one they were made for', async () => {
    const { attemptId, seed } = await start();
    const other = seed + 1;
    const { actions } = referenceStrategies(LV4, other).et;
    const r = await submit(attemptId, { actions });
    assert.equal(r.status, 201);
    assert.equal(r.body.score, scorePopulationSim(LV4, { actions }, seed).score);
  });

  test('never spraying fails and earns no XP', async () => {
    const { attemptId } = await start();
    const r = await submit(attemptId, { actions: [] });
    assert.equal(r.status, 201);
    assert.ok(r.body.score < 70);
    assert.equal(r.body.isPassed, false);
    assert.equal(r.body.xpEarned, 0);
  });

  test('invalid and oversized action lists are refused, and nothing is recorded', async () => {
    const { attemptId } = await start();
    for (const actions of [
      'spray',
      [{ day: 60, type: 'spray' }],
      [{ day: 5, type: 'scout' }, { day: 2, type: 'scout' }],
      [{ day: 5, type: 'teleport' }],
      Array.from({ length: 500 }, () => ({ day: 1, type: 'scout' })),
    ]) {
      const r = await submit(attemptId, { actions });
      assert.equal(r.status, 400, JSON.stringify(actions).slice(0, 60));
    }
    assert.equal((await attempts()).length, 0);
    // The play was not used up by the refused lists: a valid one is still accepted.
    const ok = await submit(attemptId, { actions: [] });
    assert.equal(ok.status, 201);
  });

  test('a population mission cannot be submitted without a started attempt', async () => {
    const r = await submit(undefined, { actions: [] });
    assert.equal(r.status, 428);
    assert.equal((await attempts()).length, 0);
  });

  test('replaying only pays the improvement (XP rule)', async () => {
    const first = await start();
    const good = referenceStrategies(LV4, first.seed).et.actions;
    const r1 = await submit(first.attemptId, { actions: good });
    const second = await start();
    const r2 = await submit(second.attemptId, { actions: referenceStrategies(LV4, second.seed).et.actions });
    assert.equal(r1.status, 201);
    assert.equal(r2.status, 201);
    const expectedSecond = Math.max(0, r2.body.score - r1.body.score);
    assert.equal(r2.body.xpEarned, expectedSecond);
  });

  test('the engine run in the browser matches what the server records', async () => {
    const { attemptId, seed } = await start();
    const live = createSimulation(LV4, seed);
    while (!live.state.done) {
      if (live.state.day % 3 === 0) live.scout();
      if (live.state.density >= LV4.sim.et && live.canSpray()) live.spray();
      live.advance();
    }
    const actions = live.actions.map(({ day, type }) => ({ day, type }));
    const r = await submit(attemptId, { actions });
    assert.equal(r.status, 201);
    assert.equal(r.body.breakdown.profit, Math.round(live.summary().profit));
  });
});
