import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { after, before, beforeEach, describe, test } from 'node:test';
import { seedFixture, startTestServer } from './helpers.js';
import { applyMigration, planMigration, restoreBackup, RESTORE_NOTE } from '../scripts/migrate-lessons-4as.js';
import { EDIT_NOTE } from '../content/four-as/helpers.js';
import moduleOne from '../content/four-as/module-1.js';

let ctx;
let fx;
let seedLesson;

const entry = moduleOne.lessons[0];
const answerOf = (stage, id) => entry[stage].find((card) => card.id === id).correctOptionId;
const wrongOf = (stage, id) => entry[stage].find((card) => card.id === id).options.find((option) => option.id !== answerOf(stage, id)).id;

before(async () => {
  ctx = await startTestServer();
  const lessons = (await import(pathToFileURL(path.resolve(import.meta.dirname, '..', '..', 'frontend', 'src', 'data', 'lessons.js')).href)).default;
  seedLesson = lessons.find((lesson) => lesson.moduleId === 'mod_1' && lesson.lessonNumber === 1);
});

after(async () => {
  await ctx?.stop();
});

/** The fixture lesson becomes Module 1, Lesson 1 (legacy), with its level 1, then the migration runs. */
async function migrateFixtureLesson() {
  await ctx.models.Module.updateOne({ _id: fx.module._id }, { $set: { moduleNumber: 1 } });
  await ctx.models.Lesson.updateOne({ _id: fx.lesson._id }, {
    $set: { title: entry.title, contentBody: seedLesson.contentBody, mediaAssets: seedLesson.mediaAssets, contentFormat: 'legacy' },
    $unset: { fourAs: 1, fourAsDraft: 1 },
  });
  await ctx.models.Mission.updateOne({ _id: fx.mission._id }, { $set: { levelNumber: 1 } });
  const plan = await planMigration({ moduleNumbers: [1] });
  plan.backupFile = await applyMigration(plan, { log: () => {} });
  return plan;
}

const answer = (stage, questionId, optionId, token = fx.tokens.ana) => ctx.call('POST', `/lessons/${fx.lesson._id}/four-a/${stage}/answer`, {
  token,
  body: { questionId, optionId },
});

beforeEach(async () => {
  await Promise.all(Object.values(ctx.models).filter((model) => model?.deleteMany).map((model) => model.deleteMany({})));
  fx = await seedFixture(ctx);
});

describe("4 A's question cards and lesson XP", () => {
  test('the migration makes a new version, keeps v1 and the lesson text, and a second run changes nothing', async () => {
    const plan = await migrateFixtureLesson();
    assert.equal(plan.changes.length, 1);
    const lesson = await ctx.models.Lesson.findById(fx.lesson._id).lean();
    assert.equal(lesson.contentFormat, 'four-a');
    assert.equal(lesson.contentBody, seedLesson.contentBody);
    assert.equal(lesson.fourAs.abstraction.contentBody.length > 1000, true);
    assert.deepEqual(Object.keys(lesson.fourAs), ['activity', 'analysis', 'abstraction', 'application']);
    const versions = await ctx.models.LessonVersion.find({ lessonId: fx.lesson._id }).sort({ versionNumber: 1 }).lean();
    assert.equal(versions.length, 2);
    assert.equal(versions[0].contentFormat, 'legacy');
    assert.equal(versions[0].contentBody, seedLesson.contentBody);
    assert.equal(versions[1].changeNote, EDIT_NOTE);
    const again = await planMigration({ moduleNumbers: [1] });
    assert.equal(again.changes.length, 0);
  });

  test('restore puts the old format back as a new version, and a second restore changes nothing', async () => {
    const plan = await migrateFixtureLesson();
    assert.equal(await restoreBackup(plan.backupFile, { apply: true, log: () => {} }), 1);
    const lesson = await ctx.models.Lesson.findById(fx.lesson._id).lean();
    assert.equal(lesson.contentFormat, 'legacy');
    assert.equal(lesson.contentBody, seedLesson.contentBody);
    const latest = await ctx.models.LessonVersion.findOne({ lessonId: fx.lesson._id }).sort({ versionNumber: -1 }).lean();
    assert.equal(latest.changeNote, RESTORE_NOTE);
    assert.equal(await restoreBackup(plan.backupFile, { apply: true, log: () => {} }), 0);
  });

  test('the mapped level exists and belongs to the lesson', async () => {
    await migrateFixtureLesson();
    const lesson = await ctx.models.Lesson.findById(fx.lesson._id).lean();
    const level = lesson.fourAs.application.missionLevelNumber;
    assert.equal(level, 1);
    assert.ok(await ctx.models.Mission.exists({ lessonId: fx.lesson._id, levelNumber: level }));
  });

  test('students never receive answer keys, explanations or evidence', async () => {
    await migrateFixtureLesson();
    const viewed = await ctx.call('GET', `/lessons/${fx.lesson._id}`, { token: fx.tokens.ana });
    assert.equal(viewed.status, 200, JSON.stringify(viewed.body));
    const text = JSON.stringify(viewed.body.fourAs);
    for (const key of ['correctOptionId', 'correctOptionIds', 'explanation', 'answerEvidence', 'sourceAnchor', 'feedbackCorrect']) {
      assert.equal(text.includes(`"${key}"`), false, key);
    }
    assert.equal(viewed.body.fourAs.activity.questions.length, 3);
    assert.deepEqual(viewed.body.fourAProgress.stages, []);
    const listed = await ctx.call('GET', '/lessons', { token: fx.tokens.ana });
    assert.equal(JSON.stringify(listed.body).includes('"correctOptionId"'), false);
  });

  test('each step pays XP once, a second submit pays nothing, and the lesson stops at 40', async () => {
    await migrateFixtureLesson();
    const wrong = await answer('activity', 'a1', wrongOf('activity', 'a1'));
    assert.equal(wrong.body.isCorrect, false);
    assert.ok(wrong.body.explanation.length > 0);
    assert.equal(wrong.body.xpAwarded, 0);

    assert.equal((await answer('activity', 'a1', answerOf('activity', 'a1'))).body.xpAwarded, 0);
    assert.equal((await answer('activity', 'a2', answerOf('activity', 'a2'))).body.xpAwarded, 0);
    const done = await answer('activity', 'a3', answerOf('activity', 'a3'));
    assert.equal(done.body.xpAwarded, 5);
    assert.equal(done.body.stepDone, true);
    const repeat = await answer('activity', 'a3', answerOf('activity', 'a3'));
    assert.equal(repeat.body.xpAwarded, 0);

    for (const card of entry.analysis) await answer('analysis', card.id, card.correctOptionId);
    const read = await ctx.call('POST', `/lessons/${fx.lesson._id}/four-a/abstraction/read`, { token: fx.tokens.ana });
    assert.equal(read.body.xpAwarded, 5);
    assert.equal((await ctx.call('POST', `/lessons/${fx.lesson._id}/four-a/abstraction/read`, { token: fx.tokens.ana })).body.xpAwarded, 0);
    let last;
    for (const card of entry.application) last = await answer('application', card.id, card.correctOptionId);
    assert.equal(last.body.xpAwarded, 20, 'application 10 plus the 10 bonus');
    assert.equal(last.body.lessonDone, true);
    assert.equal(last.body.badge.code, 'LESSON_COMPLETE');

    // Replaying everything pays nothing more.
    for (const stage of ['activity', 'analysis', 'application']) {
      for (const card of entry[stage]) assert.equal((await answer(stage, card.id, card.correctOptionId)).body.xpAwarded, 0);
    }
    const row = await ctx.models.Progress.findOne({ studentId: fx.ana._id, lessonId: fx.lesson._id }).lean();
    assert.equal(row.fourAXp, 40);
    assert.equal(row.status, 'completed', 'the lesson status is never changed by the steps');
    assert.ok(row.fourABadgeAt);
    assert.equal(await ctx.models.MissionAttempt.countDocuments({ studentId: fx.ana._id }), 0);
    assert.equal(await ctx.models.Notification.countDocuments({ userId: fx.ana._id, 'meta.badgeCode': 'LESSON_COMPLETE' }), 1);
  });

  test('concurrent submits of the same step pay once', async () => {
    await migrateFixtureLesson();
    for (const card of entry.activity.slice(0, 2)) await answer('activity', card.id, card.correctOptionId);
    const last = entry.activity[2];
    const results = await Promise.all([1, 2, 3, 4].map(() => answer('activity', last.id, last.correctOptionId)));
    assert.equal(results.reduce((sum, result) => sum + result.body.xpAwarded, 0), 5);
  });

  test('an instructor edit of a card publishes a new version and v1 stays unchanged', async () => {
    await migrateFixtureLesson();
    const draft = await ctx.call('POST', `/lessons/${fx.lesson._id}/four-a-draft`, { token: fx.tokens.teachA });
    assert.equal(draft.status, 201, JSON.stringify(draft.body));
    const fourAs = draft.body.fourAsDraft.fourAs;
    assert.equal(fourAs.activity.questions.length, 3);
    fourAs.activity.questions[0].prompt = 'Edited prompt for the first card.';
    const saved = await ctx.call('PATCH', `/lessons/${fx.lesson._id}/four-a-draft`, {
      token: fx.tokens.teachA,
      body: { fourAs, baseDraftRevision: draft.body.fourAsDraft.revision },
    });
    assert.equal(saved.status, 200, JSON.stringify(saved.body));
    const published = await ctx.call('POST', `/lessons/${fx.lesson._id}/four-a-publish`, { token: fx.tokens.teachA });
    assert.equal(published.status, 200, JSON.stringify(published.body));
    assert.equal(published.body.fourAs.activity.questions[0].prompt, 'Edited prompt for the first card.');
    assert.equal(published.body.fourAs.activity.questions[0].sourceAnchor, entry.activity[0].sourceAnchor);
    const versions = await ctx.models.LessonVersion.find({ lessonId: fx.lesson._id }).sort({ versionNumber: 1 }).lean();
    assert.equal(versions.length, 3);
    assert.equal(versions[0].contentFormat, 'legacy');
    assert.equal(versions[0].contentBody, seedLesson.contentBody);
  });

  test('old lessons without sections keep working and do not pay lesson XP', async () => {
    const viewed = await ctx.call('GET', `/lessons/${fx.lesson._id}`, { token: fx.tokens.ana });
    assert.equal(viewed.status, 200);
    assert.equal(viewed.body.fourAs, null);
    assert.equal(viewed.body.fourAProgress, undefined);
    assert.equal((await ctx.call('POST', `/lessons/${fx.lesson._id}/four-a/abstraction/read`, { token: fx.tokens.ana })).status, 404);
  });
});
