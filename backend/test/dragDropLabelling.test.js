/**
 * The Module 4 drag-and-drop levels, checked on the server like photo
 * labelling (in-memory MongoDB, the real API): the answer key never reaches a
 * student; each Check spends one of 3 tries; the score comes from the
 * server's own record (100 − 20 per extra try − 10 per hint, or up to 60 for
 * the share right on the last try when the tries run out); tampered, old-
 * shaped, double and cross-account submissions record nothing; attempts
 * recorded before keep their score and XP.
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import { ageSession, seedFixture, startTestServer } from './helpers.js';

// Stored exactly as the installed drag-and-drop levels are (no gameType: the module's).
const DND = {
  title: 'Goosegrass Morphology',
  instructions: 'Drag each label onto the matching part of this grass weed.',
  timeLimitSeconds: 90,
  specimen: { commonName: 'Goosegrass', scientificName: 'Eleusine indica', group: 'Grass', imageKey: 'goosegrass' },
  targets: [
    { id: 'z1', x: 30, y: 84, correctLabelId: 'l1' },
    { id: 'z2', x: 47, y: 55, correctLabelId: 'l2' },
    { id: 'z3', x: 44, y: 68, correctLabelId: 'l3' },
    { id: 'z4', x: 70, y: 28, correctLabelId: 'l4' },
  ],
  labels: [
    { id: 'l1', text: 'Roots of a Monocot', hint: 'Hint one' },
    { id: 'l2', text: 'Node (Joint)', hint: 'Hint two' },
    { id: 'l3', text: 'Leaf Sheath', hint: 'Hint three' },
    { id: 'l4', text: 'Seed Head', hint: 'Hint four' },
    { id: 'l5', text: 'Tuber', hint: 'Not a grass part' },
  ],
};
const BOXES = ['b1', 'b2', 'b3', 'b4'];
const RIGHT_TEXT = { b1: 'Roots of a Monocot', b2: 'Node (Joint)', b3: 'Leaf Sheath', b4: 'Seed Head' };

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
  const m4 = await ctx.models.Module.create({ moduleNumber: 4, title: 'Weed Science', gameType: 'drag-and-drop' });
  const lesson = await ctx.models.Lesson.create({ moduleId: m4._id, lessonNumber: 1, title: 'Weeds' });
  mission = await ctx.models.Mission.create({ lessonId: lesson._id, levelNumber: 1, maxXP: 200, scenarioData: DND });
});

const start = async (token = fx.tokens.ana) => {
  const r = await ctx.call('POST', '/missionAttempts/start', { token, body: { missionId: mission._id } });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  await ageSession(ctx.models, r.body.attemptId);
  return r.body;
};
const check = (attemptId, placements, token = fx.tokens.ana) => ctx.call('POST', `/missionAttempts/${attemptId}/check`, { token, body: { roundId: 'specimen', placements } });
const hint = (attemptId, token = fx.tokens.ana) => ctx.call('POST', `/missionAttempts/${attemptId}/hint`, { token, body: { roundId: 'specimen' } });
const submit = (attemptId, answers, token = fx.tokens.ana, studentId = fx.ana._id) =>
  ctx.call('POST', '/missionAttempts', { token, body: { attemptId, studentId, missionId: mission._id, answers, timeSpentSeconds: 60 } });
const attempts = () => ctx.models.MissionAttempt.find({ missionId: mission._id }).lean();

/** Placements by card text: right ones, or with the given boxes swapped/wrong. */
function place(cards, wrongBoxes = []) {
  const id = (text) => cards.find((c) => c.text === text).id;
  const out = Object.fromEntries(BOXES.map((b) => [b, id(RIGHT_TEXT[b])]));
  // Wrong boxes get the decoy, then each other's cards.
  if (wrongBoxes.length === 1) out[wrongBoxes[0]] = id('Tuber');
  if (wrongBoxes.length >= 2) {
    const texts = wrongBoxes.map((b) => RIGHT_TEXT[b]);
    wrongBoxes.forEach((b, i) => { out[b] = id(texts[(i + 1) % texts.length]); });
  }
  return out;
}

describe('drag-and-drop levels checked on the server', () => {
  test('the key never reaches a student: not in the mission, the list, the dashboard or the start', async () => {
    const got = await ctx.call('GET', `/missions/${mission._id}`, { token: fx.tokens.ana });
    const list = await ctx.call('GET', '/missions', { token: fx.tokens.ana });
    const dash = await ctx.call('GET', '/dashboard', { token: fx.tokens.ana });
    for (const body of [got.body, list.body, dash.body]) {
      const text = JSON.stringify(body);
      for (const leak of ['correctLabelId', 'Roots of a Monocot', 'Hint one', '"targets"', '"labels"']) assert.ok(!text.includes(leak), `leaked ${leak}`);
    }
    const sd = got.body.scenarioData;
    assert.ok(sd.public);
    assert.equal(sd.rounds.length, 1);
    assert.equal(sd.rounds[0].art, 'goosegrass');
    assert.deepEqual(sd.rounds[0].boxes.map((b) => [b.id, b.x, b.y]), [['b1', 30, 84], ['b2', 47, 55], ['b3', 44, 68], ['b4', 70, 28]]);
    const started = await start();
    const cards = started.labelling.cards.specimen;
    assert.equal(cards.length, 5, 'four answers and one decoy');
    assert.ok(cards.every((c) => /^[0-9a-f]{12}$/.test(c.id)), 'random card ids');
    const startText = JSON.stringify(started);
    assert.ok(!startText.includes('l1') && !startText.includes('Hint') && !startText.includes('"key"'), 'no key with the cards');
    const teacher = await ctx.call('GET', `/missions/${mission._id}`, { token: fx.tokens.teachA });
    assert.ok(JSON.stringify(teacher.body).includes('correctLabelId'), 'instructors see the stored level');
    // The stored level is untouched.
    const stored = await ctx.models.Mission.findById(mission._id).lean();
    assert.deepEqual(stored.scenarioData, DND);
  });

  test('a wrong check marks boxes, gives facts only for right ones, and hides the answers while tries remain', async () => {
    const s = await start();
    const cards = s.labelling.cards.specimen;
    const r1 = await check(s.attemptId, place(cards, ['b3', 'b4']));
    assert.equal(r1.status, 200, JSON.stringify(r1.body));
    assert.deepEqual(r1.body.results, { b1: true, b2: true, b3: false, b4: false });
    assert.equal(r1.body.triesLeft, 2);
    assert.deepEqual(Object.keys(r1.body.facts).sort(), ['b1', 'b2']);
    assert.ok(!('answers' in r1.body));
    assert.ok(!JSON.stringify(r1.body).includes('Leaf Sheath') && !JSON.stringify(r1.body).includes('Hint three'), 'no answer for a wrong box');
    const r2 = await check(s.attemptId, place(cards, ['b3', 'b4']));
    assert.equal(r2.body.triesLeft, 1);
    assert.ok(!('answers' in r2.body), 'still hidden with one try left');
    const r3 = await check(s.attemptId, place(cards, ['b3', 'b4']));
    assert.equal(r3.body.revealed, true);
    assert.equal(r3.body.answers.b3.text, 'Leaf Sheath', 'the answers come with the last try');
    const r4 = await check(s.attemptId, place(cards));
    assert.equal(r4.status, 409, 'no checks after the round is over');
    // Tries used up: up to 60 for the share right on the last try (2 of 4 → 30).
    const sub = await submit(s.attemptId, { rounds: { specimen: place(cards, ['b3', 'b4']) } });
    assert.equal(sub.status, 201, JSON.stringify(sub.body));
    assert.equal(sub.body.score, 30);
    assert.equal(sub.body.isPassed, false);
    assert.equal(sub.body.xpEarned, 0);
  });

  test('solved on the second try scores 80 and passes; a hint costs 10 more', async () => {
    const s = await start();
    const cards = s.labelling.cards.specimen;
    await check(s.attemptId, place(cards, ['b1']));
    const ok = await check(s.attemptId, place(cards));
    assert.equal(ok.body.solved, true);
    assert.equal(ok.body.answers.b1.text, 'Roots of a Monocot');
    const sub = await submit(s.attemptId, { rounds: { specimen: place(cards) } });
    assert.equal(sub.body.score, 80);
    assert.equal(sub.body.isPassed, true);
    assert.equal(sub.body.xpEarned, 160, '80% of 200 XP');
    assert.equal(sub.body.breakdown.rounds[0].art, 'goosegrass');

    const t = await start();
    const c2 = t.labelling.cards.specimen;
    const h = await hint(t.attemptId);
    assert.equal(h.status, 200);
    assert.equal(h.body.boxId, 'b1');
    assert.equal(h.body.text, 'Roots of a Monocot');
    const solved = await check(t.attemptId, place(c2));
    assert.equal(solved.body.solved, true);
    const sub2 = await submit(t.attemptId, { rounds: { specimen: place(c2) } });
    assert.equal(sub2.body.score, 90, 'first try with one hint');
    assert.equal(sub2.body.xpEarned, 20, 'XP only for the improvement (90% − 80% of 200)');
  });

  test('tampered, unfinished, old-shaped, double and other-account submissions record nothing', async () => {
    const s = await start();
    const cards = s.labelling.cards.specimen;
    // Unfinished: never checked.
    assert.equal((await submit(s.attemptId, { rounds: { specimen: place(cards) } })).status, 400);
    const again = await start();
    const c = again.labelling.cards.specimen;
    // Another student cannot check or submit this attempt.
    assert.equal((await check(again.attemptId, place(c), fx.tokens.ben)).status, 403);
    await check(again.attemptId, place(c, ['b2']));
    await check(again.attemptId, place(c));
    // Tampered: not the placements the server checked last.
    assert.equal((await submit(again.attemptId, { rounds: { specimen: place(c, ['b4']) } })).status, 400);
    const third = await start();
    const c3 = third.labelling.cards.specimen;
    await check(third.attemptId, place(c3));
    // The old browser-scored shape is refused.
    const old = await submit(third.attemptId, { placements: { z1: 'l1', z2: 'l2', z3: 'l3', z4: 'l4' } });
    assert.equal(old.status, 400);
    const fourth = await start();
    const c4 = fourth.labelling.cards.specimen;
    await check(fourth.attemptId, place(c4));
    assert.equal((await submit(fourth.attemptId, { rounds: { specimen: place(c4) } }, fx.tokens.ben, fx.ana._id)).status, 403, 'other account');
    const first = await submit(fourth.attemptId, { rounds: { specimen: place(c4) } });
    assert.equal(first.status, 201, JSON.stringify(first.body));
    assert.equal(first.body.score, 100);
    const twice = await submit(fourth.attemptId, { rounds: { specimen: place(c4) } });
    assert.equal(twice.status, 409);
    assert.equal(twice.body.code, 'attempt_already_submitted');
    assert.equal((await attempts()).length, 1, 'only the honest submission was recorded');
    // A submission without an attempt (old app) is refused.
    const legacy = await ctx.call('POST', '/missionAttempts', { token: fx.tokens.ana, body: { studentId: fx.ana._id, missionId: mission._id, answers: { placements: {} } } });
    assert.equal(legacy.status, 428);
  });

  test('attempts recorded before keep their score and XP; a lower new score never lowers the best', async () => {
    const old = await ctx.models.MissionAttempt.create({ studentId: fx.ana._id, missionId: mission._id, score: 100, xpEarned: 200, timeSpentSeconds: 40, isPassed: true, attemptedAt: new Date('2026-11-20') });
    const s = await start();
    const cards = s.labelling.cards.specimen;
    for (let i = 0; i < 3; i += 1) await check(s.attemptId, place(cards, ['b1', 'b2']));
    const sub = await submit(s.attemptId, { rounds: { specimen: place(cards, ['b1', 'b2']) } });
    assert.equal(sub.body.score, 30);
    assert.equal(sub.body.xpEarned, 0);
    const kept = await ctx.models.MissionAttempt.findById(old._id).lean();
    assert.equal(kept.score, 100);
    assert.equal(kept.xpEarned, 200);
    assert.equal(kept.isPassed, true);
    const best = Math.max(...(await attempts()).map((a) => a.score));
    assert.equal(best, 100);
  });
});
