/**
 * Photo labelling through the real API (in-memory MongoDB): the key never
 * reaches a student; the server checks each round, counts tries and hints,
 * and scores its own record. Tampered, unfinished, double and cross-account
 * submissions record nothing.
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import { ageSession, seedFixture, startTestServer } from './helpers.js';
import { SAMPLE } from './labellingSample.js';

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
  mission = await ctx.models.Mission.create({ lessonId: fx.lesson._id, levelNumber: 2, maxXP: 200, gameType: 'photo-labelling', scenarioData: SAMPLE });
});

const start = async (token = fx.tokens.ana) => {
  const r = await ctx.call('POST', '/missionAttempts/start', { token, body: { missionId: mission._id } });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  await ageSession(ctx.models, r.body.attemptId);
  return r.body;
};
const check = (attemptId, roundId, placements, token = fx.tokens.ana) => ctx.call('POST', `/missionAttempts/${attemptId}/check`, { token, body: { roundId, placements } });
const hint = (attemptId, roundId, token = fx.tokens.ana) => ctx.call('POST', `/missionAttempts/${attemptId}/hint`, { token, body: { roundId } });
const submit = (attemptId, answers, token = fx.tokens.ana, studentId = fx.ana._id) =>
  ctx.call('POST', '/missionAttempts', { token, body: { attemptId, studentId, missionId: mission._id, answers, timeSpentSeconds: 90 } });
const attempts = () => ctx.models.MissionAttempt.find({ missionId: mission._id }).lean();

/** The right placements, worked out the way a student would: by checking (answers come back once a round ends). */
async function solveByChecking(attemptId, cards, roundId, boxes, token = fx.tokens.ana) {
  // Put the cards in order, check, and read the answers when they are revealed (3 tries).
  let placements = Object.fromEntries(boxes.map((b, i) => [b, cards[i].id]));
  for (let t = 0; t < 3; t += 1) {
    const r = await check(attemptId, roundId, placements, token);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    if (r.body.answers) return { last: placements, answers: r.body.answers, body: r.body };
    placements = Object.fromEntries(boxes.map((b, i) => [b, cards[(i + t + 1) % cards.length].id]));
  }
  throw new Error('never finished');
}

describe('photo-labelling attempts', () => {
  test('a student never receives the key: not in the mission, the list, the dashboard or the start', async () => {
    const got = await ctx.call('GET', `/missions/${mission._id}`, { token: fx.tokens.ana });
    const list = await ctx.call('GET', '/missions', { token: fx.tokens.ana });
    const dash = await ctx.call('GET', '/dashboard', { token: fx.tokens.ana });
    const started = await start();
    for (const body of [got.body, list.body, dash.body]) {
      const text = JSON.stringify(body);
      assert.ok(!text.includes('Fact A') && !text.includes('A one') && !text.includes('"labels"'), 'key leaked');
    }
    assert.ok(got.body.scenarioData.public);
    const startText = JSON.stringify(started);
    assert.ok(startText.includes('A one'), 'the cards come with the start');
    assert.ok(!startText.includes('Fact A') && !startText.includes('"key"') && !startText.includes('"b1"'), 'but not the key');
    const teacher = await ctx.call('GET', `/missions/${mission._id}`, { token: fx.tokens.teachA });
    assert.ok(JSON.stringify(teacher.body).includes('Fact A'), 'instructors see the full mission');
  });

  test('a perfect run: checks mark right boxes with facts; the server scores 100 from its record', async () => {
    const s = await start();
    // Learn the answers on a throwaway attempt, then use them (cards differ per attempt, so map by text).
    const learn = await start(fx.tokens.ben);
    const answersByText = {};
    for (const r of SAMPLE.rounds) {
      const res = await solveByChecking(learn.attemptId, learn.labelling.cards[r.id], r.id, ['b1', 'b2', 'b3'], fx.tokens.ben);
      for (const [b, a] of Object.entries(res.answers)) answersByText[`${r.id}:${b}`] = a.text;
    }
    const sent = {};
    for (const r of SAMPLE.rounds) {
      const cards = s.labelling.cards[r.id];
      const placements = Object.fromEntries(['b1', 'b2', 'b3'].map((b) => [b, cards.find((c) => c.text === answersByText[`${r.id}:${b}`]).id]));
      const res = await check(s.attemptId, r.id, placements);
      assert.equal(res.status, 200);
      assert.equal(res.body.solved, true);
      assert.equal(res.body.facts.b1, 'Fact A');
      sent[r.id] = placements;
    }
    const done = await submit(s.attemptId, { rounds: sent, score: 0 });
    assert.equal(done.status, 201, JSON.stringify(done.body));
    assert.equal(done.body.score, 100);
    assert.equal(done.body.isPassed, true);
    assert.equal(done.body.breakdown.rounds.length, 3);
  });

  test('wrong checks spend tries; after the last try the answers are revealed and the round is closed', async () => {
    const s = await start();
    const cards = s.labelling.cards.one;
    const res = await solveByChecking(s.attemptId, cards, 'one', ['b1', 'b2', 'b3']);
    assert.ok(res.body.solved || res.body.revealed);
    const again = await check(s.attemptId, 'one', res.last);
    assert.equal(again.status, 409, 'a finished round cannot be checked again');
    const incomplete = await check(s.attemptId, 'two', { b1: s.labelling.cards.two[0].id });
    assert.equal(incomplete.status, 400, 'every box must hold a card');
  });

  test('a hint gives one correct box and lowers the score; hints run out', async () => {
    const s = await start();
    const h1 = await hint(s.attemptId, 'one');
    assert.equal(h1.status, 200);
    assert.equal(h1.body.boxId, 'b1');
    assert.ok(s.labelling.cards.one.some((c) => c.id === h1.body.cardId));
    assert.equal((await hint(s.attemptId, 'one')).status, 200);
    assert.equal((await hint(s.attemptId, 'one')).status, 409, 'two hints per round');
    const session = await ctx.models.MissionSession.findById(s.attemptId).lean();
    assert.equal(session.labelling.rounds.one.hints, 2);
  });

  test('tampered, unfinished, foreign and double submissions record nothing', async () => {
    const s = await start();
    const last = {};
    for (const r of SAMPLE.rounds) last[r.id] = (await solveByChecking(s.attemptId, s.labelling.cards[r.id], r.id, ['b1', 'b2', 'b3'])).last;
    // Tampered: placements that were never checked.
    const swapped = { ...last, one: { ...last.one, b1: last.one.b2, b2: last.one.b1 } };
    assert.equal((await submit(s.attemptId, { rounds: swapped })).status, 400);
    assert.equal((await attempts()).length, 0);
    // The failed claim closed that session: a new one must start.
    const s2 = await start();
    const partial = {};
    partial.one = (await solveByChecking(s2.attemptId, s2.labelling.cards.one, 'one', ['b1', 'b2', 'b3'])).last;
    assert.equal((await submit(s2.attemptId, { rounds: partial })).status, 400, 'unfinished rounds');
    // Another student cannot check or submit this attempt.
    const s3 = await start();
    assert.equal((await check(s3.attemptId, 'one', {}, fx.tokens.ben)).status, 403);
    assert.equal((await submit(s3.attemptId, { rounds: {} }, fx.tokens.ben, fx.ben._id)).status, 403);
    // Double submission: only one counts.
    const done = {};
    for (const r of SAMPLE.rounds) done[r.id] = (await solveByChecking(s3.attemptId, s3.labelling.cards[r.id], r.id, ['b1', 'b2', 'b3'])).last;
    const [a, b] = await Promise.all([submit(s3.attemptId, { rounds: done }), submit(s3.attemptId, { rounds: done })]);
    assert.deepEqual([a.status, b.status].sort(), [201, 409]);
    assert.equal((await attempts()).length, 1);
    // Checks after submitting are refused.
    assert.equal((await check(s3.attemptId, 'one', done.one)).status, 409);
  });

  test('without an attempt id a labelling submission is refused', async () => {
    const r = await ctx.call('POST', '/missionAttempts', { token: fx.tokens.ana, body: { studentId: fx.ana._id, missionId: mission._id, answers: { rounds: {} } } });
    assert.equal(r.status, 428);
  });
});
