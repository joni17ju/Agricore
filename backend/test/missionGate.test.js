/**
 * Mission gate: a module's mission starts only after the student has read
 * every lesson of the module (Abstraction read, or an old format lesson
 * finished). Staff are not gated; a session already started can finish.
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import { ageSession, seedFixture, startTestServer } from './helpers.js';

let ctx;
let fx;
let lesson2;
before(async () => { ctx = await startTestServer(); });
after(async () => { await ctx?.stop(); });
beforeEach(async () => {
  await Promise.all(Object.values(ctx.models).filter((m) => m?.deleteMany).map((m) => m.deleteMany({})));
  fx = await seedFixture(ctx);
  const { Lesson } = ctx.models;
  const first = await Lesson.findById(fx.mission.lessonId).lean();
  // A second lesson, 4 A's format, that Ana has not read yet.
  lesson2 = await Lesson.create({ moduleId: first.moduleId, lessonNumber: 2, title: 'Second lesson', contentFormat: 'four-a' });
});
const start = (token) => ctx.call('POST', '/missionAttempts/start', { token, body: { missionId: fx.mission._id } });
const markRead = (stages) => ctx.models.Progress.create({ studentId: fx.ana._id, lessonId: lesson2._id, status: 'in-progress', fourAStages: stages });

describe('mission gate', () => {
  test('a start before the whole module is read gets 403 with the message and no answers', async () => {
    const r = await start(fx.tokens.ana);
    assert.equal(r.status, 403);
    assert.equal(r.body.code, 'module_not_read');
    assert.equal(r.body.message, 'Read the whole module to unlock this mission. You have read 1 of 2 lessons.');
    assert.deepEqual(Object.keys(r.body).sort(), ['code', 'message']);
    assert.doesNotMatch(JSON.stringify(r.body), /points|good|hint|answer/i);
  });

  test('other 4 A steps do not count; the Abstraction read does', async () => {
    await markRead(['activity', 'analysis']);
    assert.equal((await start(fx.tokens.ana)).status, 403);
    await ctx.models.Progress.updateOne({ studentId: fx.ana._id, lessonId: lesson2._id }, { $push: { fourAStages: 'abstraction' }, $set: { status: 'completed' } });
    assert.equal((await start(fx.tokens.ana)).status, 201);
  });

  test('the reading count for the lock', async () => {
    const r = await ctx.call('GET', `/modules/${lesson2.moduleId}/reading`, { token: fx.tokens.ana });
    assert.deepEqual(r.body, { read: 1, total: 2, nextLessonId: String(lesson2._id), unlocked: false });
    await markRead(['abstraction']);
    const after = await ctx.call('GET', `/modules/${lesson2.moduleId}/reading`, { token: fx.tokens.ana });
    assert.equal(after.body.unlocked, true);
    assert.equal((await ctx.call('GET', `/modules/${lesson2.moduleId}/reading`, { token: fx.tokens.teachA })).body.unlocked, true, 'staff are not gated');
  });

  test('a session already started can still finish after a new lesson appears', async () => {
    await ctx.models.Lesson.deleteOne({ _id: lesson2._id });
    const started = await start(fx.tokens.ana);
    assert.equal(started.status, 201);
    await ctx.models.Lesson.create({ moduleId: lesson2.moduleId, lessonNumber: 3, title: 'New lesson' });
    await ageSession(ctx.models, started.body.attemptId ?? started.body.sessionId);
    const done = await ctx.call('POST', '/missionAttempts', {
      token: fx.tokens.ana,
      body: { attemptId: started.body.attemptId ?? started.body.sessionId, studentId: fx.ana._id, missionId: fx.mission._id, answers: { choices: { s1: 'good' } }, timeSpentSeconds: 30 },
    });
    assert.ok(done.status < 300, `submit ${done.status} ${JSON.stringify(done.body)}`);
  });
});
