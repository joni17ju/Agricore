/**
 * A topic the student finished reading stays completed when they then play
 * one of its levels without passing them all (missions are per module now).
 */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { ageSession, seedFixture, startTestServer } from './helpers.js';

let ctx;
let fx;
before(async () => {
  ctx = await startTestServer();
  fx = await seedFixture(ctx);
});
after(async () => {
  await ctx?.stop();
});

test('playing a level does not demote a finished topic', async () => {
  // A second level in the same topic, so passing one is not "all passed".
  await ctx.models.Mission.create({ lessonId: fx.lesson._id, levelNumber: 2, maxXP: 100, scenarioData: { title: 'Second', scenarios: [{ id: 's1', choices: [{ id: 'good', points: 100 }, { id: 'bad', points: 0 }] }] } });
  const finished = await ctx.call('PATCH', '/progress', { token: fx.tokens.ana, body: { studentId: fx.ana._id, lessonId: fx.lesson._id, status: 'completed' } });
  assert.equal(finished.status, 200);
  const started = await ctx.call('POST', '/missionAttempts/start', { token: fx.tokens.ana, body: { missionId: fx.mission._id } });
  await ageSession(ctx.models, started.body.attemptId);
  const r = await ctx.call('POST', '/missionAttempts', {
    token: fx.tokens.ana,
    body: { attemptId: started.body.attemptId, studentId: fx.ana._id, missionId: fx.mission._id, answers: { choices: { s1: 'good' } } },
  });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const row = await ctx.models.Progress.findOne({ studentId: fx.ana._id, lessonId: fx.lesson._id }).lean();
  assert.equal(row.status, 'completed');
});
