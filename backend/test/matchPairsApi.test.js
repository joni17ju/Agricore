/**
 * Match cards through the API: the answer order is shuffled by the server and
 * kept per student, each pair is graded on its own, and the right pairs never
 * reach the student.
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { after, before, beforeEach, describe, test } from 'node:test';
import { seedFixture, startTestServer } from './helpers.js';
import { applyMigration, planMigration } from '../scripts/migrate-lessons-4as.js';
import { applyLessonVisuals, planLessonVisuals } from '../scripts/migrate-lesson-visuals.js';
import { shuffleOrder } from '../utils/matchOrder.js';
import moduleOne from '../content/four-as/module-1.js';
import os from 'node:os';

let ctx;
let fx;
let seedLesson;
const entry = moduleOne.lessons[0];

before(async () => {
  ctx = await startTestServer();
  const lessons = (await import(pathToFileURL(path.resolve(import.meta.dirname, '..', '..', 'frontend', 'src', 'data', 'lessons.js')).href)).default;
  seedLesson = lessons.find((lesson) => lesson.moduleId === 'mod_1' && lesson.lessonNumber === 1);
});
after(async () => { await ctx?.stop(); });
beforeEach(async () => {
  await Promise.all(Object.values(ctx.models).filter((model) => model?.deleteMany).map((model) => model.deleteMany({})));
  fx = await seedFixture(ctx);
  await ctx.models.Module.updateOne({ _id: fx.module._id }, { $set: { moduleNumber: 1 } });
  await ctx.models.Lesson.updateOne({ _id: fx.lesson._id }, { $set: { title: entry.title, contentBody: seedLesson.contentBody, mediaAssets: seedLesson.mediaAssets, contentFormat: 'legacy' }, $unset: { fourAs: 1, fourAsDraft: 1 } });
  await ctx.models.Mission.updateOne({ _id: fx.mission._id }, { $set: { levelNumber: 1 } });
  await applyMigration(await planMigration({ moduleNumbers: [1] }), { log: () => {}, backupDir: os.tmpdir() });
  await applyLessonVisuals(await planLessonVisuals({ module: 1 }), { log: () => {}, backupDir: os.tmpdir() });
});

const view = async (token = fx.tokens.ana) => (await ctx.call('GET', `/lessons/${fx.lesson._id}`, { token })).body;
const matchOf = (lesson) => lesson.fourAs.activity.questions.find((q) => q.kind === 'match');
const answer = (pairs) => ctx.call('POST', `/lessons/${fx.lesson._id}/four-a/activity/answer`, { token: fx.tokens.ana, body: { questionId: 'a1m', pairs } });

describe('match cards through the API', () => {
  test('the answer order is stored per student and kept on refresh; no key is sent', async () => {
    const first = await view();
    const card = matchOf(first);
    assert.ok(card, 'the match card is in the lesson');
    const again = matchOf(await view());
    assert.deepEqual(again.right.map((r) => r.id), card.right.map((r) => r.id), 'same order after a refresh');
    const row = await ctx.models.Progress.findOne({ studentId: fx.ana._id, lessonId: fx.lesson._id }).lean();
    assert.deepEqual(row.fourAMatchOrders['activity:a1m'], card.right.map((r) => r.id));
    const text = JSON.stringify(first);
    for (const secret of ['matchKey', 'correctOptionId', 'explanation', 'answerEvidence']) assert.doesNotMatch(text, new RegExp(`"${secret}"`), secret);
  });

  test('each pair is graded on its own; wrong pairs never reveal their partner', async () => {
    const wrong = await answer([{ left: 'l1', right: 'r2' }, { left: 'l2', right: 'r1' }]);
    assert.equal(wrong.body.isCorrect, false);
    assert.deepEqual(wrong.body.pairResults.map((p) => p.correct), [false, false]);
    assert.doesNotMatch(JSON.stringify(wrong.body), /matchKey/);
    const right = await answer([{ left: 'l1', right: 'r1' }, { left: 'l2', right: 'r2' }]);
    assert.equal(right.body.isCorrect, true);
    assert.deepEqual(right.body.pairResults.map((p) => p.correct), [true, true]);
    assert.ok(right.body.explanation);
  });

  test('a shuffle of two or more is never the stored order', () => {
    for (let i = 0; i < 500; i += 1) assert.notDeepEqual(shuffleOrder(['a', 'b']), ['a', 'b']);
    assert.deepEqual(shuffleOrder(['x']), ['x']);
  });
});
