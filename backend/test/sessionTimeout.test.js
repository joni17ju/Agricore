/**
 * Mission session time out: a session ends after 3 hours WITHOUT activity
 * (answers, tool uses, journal pages or the keep alive ping), with a hard cap
 * of 24 hours from its start. A timed out session records nothing and gives no
 * XP; Restart level starts a new one. The page shows one calm banner with a
 * Restart level button instead of an error inside the game.
 * Runs on an in-memory MongoDB only (see helpers.js).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { after, before, beforeEach, describe, test } from 'node:test';
import { seedFixture, startTestServer } from './helpers.js';

const HOUR = 60 * 60 * 1000;
let ctx;
let fx;

before(async () => {
  ctx = await startTestServer();
});
after(async () => {
  await ctx?.stop();
});
beforeEach(async () => {
  const { models } = ctx;
  await Promise.all(Object.values(models).filter((m) => m?.deleteMany).map((m) => m.deleteMany({})));
  fx = await seedFixture(ctx);
});

const start = (token = fx.tokens.ana) => ctx.call('POST', '/missionAttempts/start', { token, body: { missionId: fx.mission._id } });
const submit = (attemptId) =>
  ctx.call('POST', '/missionAttempts', {
    token: fx.tokens.ana,
    body: { attemptId, studentId: fx.ana._id, missionId: fx.mission._id, answers: { choices: { s1: 'good' } }, timeSpentSeconds: 60 },
  });
const ping = (attemptId, token = fx.tokens.ana) => ctx.call('POST', `/missionAttempts/${attemptId}/ping`, { token, body: {} });
/** Moves a session's start and last activity back in time. */
const setTimes = (attemptId, { startedAgo, activeAgo = null }) =>
  ctx.models.MissionSession.updateOne(
    { _id: attemptId },
    { $set: { startedAt: new Date(Date.now() - startedAgo), lastActiveAt: activeAgo == null ? null : new Date(Date.now() - activeAgo) } },
  );
const attempts = () => ctx.models.MissionAttempt.countDocuments({ studentId: fx.ana._id });

describe('mission session time out', () => {
  test('a stale session (idle more than 3 hours) cannot submit answers and records nothing', async () => {
    const { body } = await start();
    await setTimes(body.attemptId, { startedAgo: 4 * HOUR });
    const res = await submit(body.attemptId);
    assert.equal(res.status, 409);
    assert.equal(res.body.code, 'attempt_expired');
    assert.equal(res.body.message, 'Your session timed out. Tap Restart level to continue.');
    assert.equal(await attempts(), 0, 'no attempt and no XP from a timed out session');
    // Still refused when sent again.
    assert.equal((await submit(body.attemptId)).status, 409);
  });

  test('a session in active use does not time out, even when started long ago', async () => {
    const { body } = await start();
    await setTimes(body.attemptId, { startedAgo: 5 * HOUR, activeAgo: 10 * 60 * 1000 });
    const res = await submit(body.attemptId);
    assert.equal(res.status, 201);
    assert.equal(await attempts(), 1);
  });

  test('the keep alive ping marks the session as active and keeps it open', async () => {
    const { body } = await start();
    await setTimes(body.attemptId, { startedAgo: 2.5 * HOUR });
    const ok = await ping(body.attemptId);
    assert.equal(ok.status, 200);
    const s = await ctx.models.MissionSession.findById(body.attemptId).lean();
    assert.ok(Date.now() - s.lastActiveAt.getTime() < 60 * 1000, 'lastActiveAt was just set');
    // An hour later (3.5 hours after the start) the session is still open.
    await ctx.models.MissionSession.updateOne({ _id: body.attemptId }, { $set: { lastActiveAt: new Date(Date.now() - HOUR) } });
    assert.equal((await submit(body.attemptId)).status, 201);
  });

  test('the ping is refused for a timed out session, another student or a submitted one', async () => {
    const { body } = await start();
    assert.equal((await ping(body.attemptId, fx.tokens.ben)).status, 403);
    await setTimes(body.attemptId, { startedAgo: 4 * HOUR, activeAgo: 3.5 * HOUR });
    const late = await ping(body.attemptId);
    assert.equal(late.status, 409);
    assert.equal(late.body.code, 'attempt_expired');
    // A ping cannot bring a timed out session back.
    assert.equal((await submit(body.attemptId)).status, 409);

    const fresh = await start();
    await setTimes(fresh.body.attemptId, { startedAgo: 30 * 1000 });
    assert.equal((await submit(fresh.body.attemptId)).status, 201);
    assert.equal((await ping(fresh.body.attemptId)).body.code, 'attempt_already_submitted');
  });

  test('however active, a session ends 24 hours after its start', async () => {
    const { body } = await start();
    await setTimes(body.attemptId, { startedAgo: 25 * HOUR, activeAgo: 60 * 1000 });
    assert.equal((await ping(body.attemptId)).body.code, 'attempt_expired');
    assert.equal((await submit(body.attemptId)).body.code, 'attempt_expired');
  });

  test('Restart level creates a new session that can be submitted; the old one stays closed', async () => {
    const old = await start();
    await setTimes(old.body.attemptId, { startedAgo: 4 * HOUR });
    assert.equal((await submit(old.body.attemptId)).status, 409);
    const again = await start();
    assert.equal(again.status, 201);
    assert.notEqual(String(again.body.attemptId), String(old.body.attemptId));
    await setTimes(again.body.attemptId, { startedAgo: 30 * 1000 });
    assert.equal((await submit(again.body.attemptId)).status, 201);
    assert.equal((await submit(old.body.attemptId)).status, 409, 'the old session cannot be reused for XP');
    assert.equal(await attempts(), 1);
  });

  test('the page shows one banner with a Restart level button, never the message inside the plant card', () => {
    const page = fs.readFileSync(new URL('../../frontend/src/pages/student/MissionPlayPage.jsx', import.meta.url), 'utf8');
    const game = fs.readFileSync(new URL('../../frontend/src/components/missions/clinic/PlantClinicGame.jsx', import.meta.url), 'utf8');
    assert.equal(page.match(/className="mission-timeout"/g)?.length, 1, 'one banner');
    assert.match(page, /<p>Your session timed out\. Tap Restart level to continue\.<\/p>/);
    assert.match(page, /onClick=\{restartLevel\}[^>]*>Restart level<\/Button>/);
    assert.match(page, /visibilityState !== 'visible'/, 'the keep alive runs only while the tab is visible');
    assert.match(page, /addEventListener\('visibilitychange', ping\)/);
    // Every server call in the clinic hands an ended attempt to the page before showing any error.
    const catches = game.match(/catch \(err\) \{\n?\s*(.*)/g) ?? [];
    const serverCatches = catches.filter((c) => !/Offline/.test(c));
    assert.ok(serverCatches.filter((c) => c.includes('attemptEnded(err)')).length >= 4, 'tool, hint, page and match calls');
    assert.doesNotMatch(game, /started too long ago/);
  });
});
