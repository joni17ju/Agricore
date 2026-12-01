/**
 * IPM Farm Manager missions through the real API (in-memory MongoDB): the
 * server replays the submitted action log with the session's seed and scores
 * the season itself. A score sent by the browser is ignored (or, when claimed
 * inside the answers, must match), a tampered log records nothing, and the
 * XP rule (improvement only) applies as for every mission.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { after, before, beforeEach, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ageSession, seedFixture, startTestServer } from './helpers.js';
import { evaluateFarm } from '../utils/ipmFarm.js';
import { playStrategy } from '../utils/ipmStrategies.js';

const LV1 = JSON.parse(fs.readFileSync(fileURLToPath(new URL('../content/ipm-farm/m5-lv1-scout-and-diagnose.json', import.meta.url)), 'utf8'));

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
  mission = await ctx.models.Mission.create({ lessonId: fx.lesson._id, levelNumber: 2, maxXP: 250, gameType: 'ipm-farm', scenarioData: LV1 });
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
    body: { attemptId, studentId: fx.ana._id, missionId: mission._id, answers, timeSpentSeconds: 300, ...extra },
  });
const attempts = () => ctx.models.MissionAttempt.find({ studentId: fx.ana._id, missionId: mission._id }).lean();

describe('ipm-farm attempts', () => {
  test('the server replays the log with its seed; the client score is ignored', async () => {
    const { attemptId, seed } = await start();
    const farm = playStrategy(LV1, seed, 'ipm');
    const expected = evaluateFarm(farm).score;
    const r = await submit(attemptId, { log: farm.log, claimed: { score: expected } }, { score: 3, xpEarned: 9999, isPassed: false });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.score, expected);
    assert.ok(r.body.isPassed);
    assert.equal(r.body.breakdown.weekly.length, LV1.farm.weeks);
    assert.ok(r.body.breakdown.tips.length > 0);
    assert.equal((await attempts()).length, 1);
  });

  test('the server stores the challenges its replay achieved; score and XP are unaffected by them', async () => {
    const { attemptId, seed } = await start();
    const farm = playStrategy(LV1, seed, 'ipm');
    const { score, breakdown } = evaluateFarm(farm);
    const achieved = breakdown.challenges.filter((c) => c.done).map((c) => c.id);
    const r = await submit(attemptId, { log: farm.log, claimed: { score, challenges: achieved } });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.score, score);
    assert.equal(r.body.xpEarned, Math.round((score / 100) * 250));
    const [saved] = await attempts();
    assert.deepEqual([...saved.challenges].sort(), [...achieved].sort());
    assert.equal(saved.stars, breakdown.stars);
    assert.ok(saved.stars > 0, 'the IPM season earns at least one star');
  });

  test('a forged challenge claim is refused and records nothing', async () => {
    const { attemptId, seed } = await start();
    const farm = playStrategy(LV1, seed, 'nothing');
    const r = await submit(attemptId, { log: farm.log, claimed: { challenges: ['perfectIpm'] } });
    assert.equal(r.status, 400);
    assert.match(r.body.message, /challenges/);
    assert.equal((await attempts()).length, 0);
  });

  test('a claimed score that does not match the replay is refused and records nothing', async () => {
    const { attemptId, seed } = await start();
    const farm = playStrategy(LV1, seed, 'nothing');
    const r = await submit(attemptId, { log: farm.log, claimed: { score: 100 } });
    assert.equal(r.status, 400);
    assert.match(r.body.message, /replays to/);
    assert.equal((await attempts()).length, 0);
  });

  test('a tampered log is refused and records nothing', async () => {
    const { attemptId } = await start();
    const r = await submit(attemptId, { log: [{ day: 0, action: 'spray', plot: 'rice-a', option: 'ddt', dose: 'label', ppe: true }] });
    assert.equal(r.status, 400);
    assert.equal((await attempts()).length, 0);
    const r2 = await submit(attemptId, { log: Array.from({ length: 3000 }, () => ({ day: 0, action: 'hint' })) });
    assert.ok(r2.status === 400 || r2.status === 409);
    assert.equal((await attempts()).length, 0);
  });

  test('an impossible log (more spending than the budget) is refused', async () => {
    const { attemptId } = await start();
    const log = Array.from({ length: 30 }, (_, i) => ({ day: i, action: 'spray', plot: 'corn-b', option: 'diamide', dose: 'high', ppe: true }));
    const r = await submit(attemptId, { log });
    assert.equal(r.status, 400);
    assert.equal((await attempts()).length, 0);
  });

  test('a submission without an attempt id is refused (a seeded game needs a session)', async () => {
    const r = await ctx.call('POST', '/missionAttempts', {
      token: fx.tokens.ana,
      body: { studentId: fx.ana._id, missionId: mission._id, answers: { log: [] } },
    });
    assert.equal(r.status, 428);
  });

  test('double submission of one attempt counts once', async () => {
    const { attemptId, seed } = await start();
    const log = playStrategy(LV1, seed, 'ipm').log;
    const [a, b] = await Promise.all([submit(attemptId, { log }), submit(attemptId, { log })]);
    assert.deepEqual([a.status, b.status].sort(), [201, 409]);
    assert.equal((await attempts()).length, 1);
  });

  test('doing nothing fails and earns no XP; replaying a pass earns only the improvement', async () => {
    let s = await start();
    let r = await submit(s.attemptId, { log: [] });
    assert.equal(r.status, 201);
    assert.equal(r.body.isPassed, false);
    assert.equal(r.body.xpEarned, 0);
    s = await start();
    r = await submit(s.attemptId, { log: playStrategy(LV1, s.seed, 'ipm').log });
    assert.ok(r.body.isPassed);
    const first = r.body.xpEarned;
    assert.ok(first > 0);
    s = await start();
    r = await submit(s.attemptId, { log: playStrategy(LV1, s.seed, 'ipm').log });
    assert.ok(r.body.xpEarned <= 250 - first);
  });
});
