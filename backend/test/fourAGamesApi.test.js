/**
 * The 4 A's game editor (Activity, Analysis and Application games): every game
 * type saves, publishes as a new version and grades on the server; keys and
 * per choice feedback never reach students; an unfinished game cannot be
 * published; lessons without a game stay exactly as they were.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, test } from 'node:test';
import { seedFixture, startTestServer } from './helpers.js';
import { sampleGameFourAs } from '../utils/fourAGameSamples.js';
import { STAGE_GAMES } from '../utils/fourAGames.js';

let ctx;
let fx;

const KEY_FIELDS = /"(matchKey|sortKey|orderKey|correctOptionId|answer|feedback|explanation)"/;

async function newLesson(title = 'Game lesson') {
  const created = await ctx.call('POST', '/lessons', { token: fx.tokens.admin, body: { moduleId: String(fx.module._id), title, contentBody: '<p>Start.</p>' } });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  return created.body;
}

async function saveDraft(id, fourAs, token = fx.tokens.admin) {
  const current = await ctx.models.Lesson.findById(id).lean();
  return ctx.call('PATCH', `/lessons/${id}/four-a-draft`, { token, body: { title: current.title, fourAs, baseDraftRevision: current.fourAsDraft?.revision ?? 0 } });
}

const publish = (id, token = fx.tokens.admin) => ctx.call('POST', `/lessons/${id}/four-a-publish`, { token });

before(async () => { ctx = await startTestServer(); });
after(async () => { await ctx?.stop(); });
beforeEach(async () => {
  await Promise.all(Object.values(ctx.models).filter((model) => model?.deleteMany).map((model) => model.deleteMany({})));
  fx = await seedFixture(ctx);
});

describe('practice types', () => {
  test('every practice type saves, publishes and keeps its type and settings', async () => {
    const combos = [
      ...STAGE_GAMES.activity.map((activity) => ({ activity })),
      ...STAGE_GAMES.analysis.map((analysis) => ({ analysis })),
      ...STAGE_GAMES.application.map((application) => ({ application })),
    ];
    for (const combo of combos) {
      const lesson = await newLesson(`Game ${Object.values(combo)[0]}`);
      const saved = await saveDraft(lesson._id, sampleGameFourAs(combo));
      assert.equal(saved.status, 200, JSON.stringify(saved.body));
      const done = await publish(lesson._id);
      assert.equal(done.status, 200, `${JSON.stringify(combo)}: ${JSON.stringify(done.body)}`);
      const [stage, type] = Object.entries(combo)[0];
      assert.equal(done.body.fourAs[stage].game.gameType, type);
      assert.equal(done.body.fourAs[stage].game.settings.attempts, 2);
    }
  });

  test('every save that is published makes a new version; version 1 stays as it was', async () => {
    const lesson = await newLesson();
    await saveDraft(lesson._id, sampleGameFourAs());
    assert.equal((await publish(lesson._id)).status, 200);
    const v1 = await ctx.models.LessonVersion.findOne({ lessonId: lesson._id }).sort({ versionNumber: 1 }).lean();
    const changed = sampleGameFourAs({ activity: 'true-false' });
    assert.equal((await ctx.call('POST', `/lessons/${lesson._id}/four-a-draft`, { token: fx.tokens.admin })).status < 300, true);
    assert.equal((await saveDraft(lesson._id, changed)).status, 200);
    assert.equal((await publish(lesson._id)).status, 200);
    const versions = await ctx.models.LessonVersion.find({ lessonId: lesson._id }).sort({ versionNumber: 1 }).lean();
    assert.equal(versions.length, 2);
    assert.deepEqual(versions[0], v1);
    assert.equal(versions[0].fourAs.activity.game.gameType, 'match');
    assert.equal(versions[1].fourAs.activity.game.gameType, 'true-false');
  });

  test('an unfinished game cannot be published, with a friendly reason', async () => {
    const lesson = await newLesson();
    const broken = sampleGameFourAs({ activity: 'match' });
    broken.activity.questions = [{ ...broken.activity.questions[0], left: broken.activity.questions[0].left.slice(0, 1), right: broken.activity.questions[0].right.slice(0, 1), matchKey: broken.activity.questions[0].matchKey.slice(0, 1) }];
    assert.equal((await saveDraft(lesson._id, broken)).status, 200, 'a draft may be unfinished');
    const refused = await publish(lesson._id);
    assert.equal(refused.status, 400);
    assert.match(JSON.stringify(refused.body), /pair/i);
    assert.equal(await ctx.models.LessonVersion.countDocuments({ lessonId: lesson._id }), 0);

    const farm = sampleGameFourAs({ application: 'farm-decision' });
    farm.application.questions[0].options[1].feedback = '';
    const other = await newLesson('Farm');
    await saveDraft(other._id, farm);
    const noFeedback = await publish(other._id);
    assert.equal(noFeedback.status, 400);
    assert.match(JSON.stringify(noFeedback.body), /feedback/i);
  });
});

describe('answer keys stay on the server', () => {
  test('students get the game but no key, no explanation and no per choice feedback', async () => {
    const lesson = await newLesson();
    await saveDraft(lesson._id, sampleGameFourAs({ activity: 'flip', analysis: 'case-true-false', application: 'farm-decision' }));
    assert.equal((await publish(lesson._id)).status, 200);
    const viewed = await ctx.call('GET', `/lessons/${lesson._id}`, { token: fx.tokens.ana });
    assert.equal(viewed.status, 200);
    for (const key of ['activity', 'analysis', 'application']) assert.doesNotMatch(JSON.stringify(viewed.body.fourAs[key].questions), KEY_FIELDS);
    assert.equal(viewed.body.fourAs.activity.game.flipCards.length, 2);
    assert.equal(viewed.body.fourAs.analysis.game.caseText, 'Mang Ben sees yellow leaves on his pechay.');

    const wrong = await ctx.call('POST', `/lessons/${lesson._id}/four-a/application/answer`, { token: fx.tokens.ana, body: { questionId: 'p2', optionId: 'b' } });
    assert.equal(wrong.status, 200, JSON.stringify(wrong.body));
    assert.equal(wrong.body.isCorrect, false);
    assert.match(wrong.body.choiceFeedback, /ladybirds/);
    const right = await ctx.call('POST', `/lessons/${lesson._id}/four-a/application/answer`, { token: fx.tokens.ana, body: { questionId: 'p2', optionId: 'a' } });
    assert.equal(right.body.isCorrect, true);
  });

  test('admin and instructors see the key as `answer`; saving `answer` stores the key', async () => {
    const lesson = await newLesson();
    const game = sampleGameFourAs({ activity: 'match' });
    const card = game.activity.questions[0];
    const { matchKey, ...rest } = card;
    game.activity.questions = [{ ...rest, answer: [{ left: 'l1', right: 'r2' }, { left: 'l2', right: 'r1' }] }];
    assert.ok(matchKey);
    assert.equal((await saveDraft(lesson._id, game)).status, 200);
    const pub = await publish(lesson._id);
    assert.equal(pub.status, 200, JSON.stringify(pub.body));
    const stored = await ctx.models.Lesson.findById(lesson._id).lean();
    assert.deepEqual(stored.fourAs.activity.questions[0].matchKey.map(({ left, right }) => ({ left, right })), [{ left: 'l1', right: 'r2' }, { left: 'l2', right: 'r1' }]);

    for (const token of [fx.tokens.admin, fx.tokens.teachA]) {
      const staff = await ctx.call('GET', `/lessons/${lesson._id}`, { token });
      assert.equal(staff.status, 200);
      assert.deepEqual(staff.body.fourAs.activity.questions[0].answer, [{ left: 'l1', right: 'r2' }, { left: 'l2', right: 'r1' }]);
    }
    const student = await ctx.call('GET', `/lessons/${lesson._id}`, { token: fx.tokens.ana });
    assert.equal(student.body.fourAs.activity.questions[0].answer, undefined);
  });
});

describe('older lessons', () => {
  test('a 4 A\'s lesson without a game publishes and reads as before (no game field)', async () => {
    const lesson = await newLesson();
    const plain = sampleGameFourAs({ activity: 'choice', analysis: 'case-choice', application: 'mission' });
    for (const key of ['activity', 'analysis', 'application']) delete plain[key].game;
    assert.equal((await saveDraft(lesson._id, plain)).status, 200);
    const pub = await publish(lesson._id);
    assert.equal(pub.status, 200, JSON.stringify(pub.body));
    const viewed = await ctx.call('GET', `/lessons/${lesson._id}`, { token: fx.tokens.ana });
    for (const key of ['activity', 'analysis', 'application']) assert.equal(viewed.body.fourAs[key].game, undefined);
    const answered = await ctx.call('POST', `/lessons/${lesson._id}/four-a/activity/answer`, { token: fx.tokens.ana, body: { questionId: 'c1', optionId: 'a' } });
    assert.equal(answered.body.isCorrect, true);
    assert.equal(answered.body.choiceFeedback, undefined);
  });

  test('the student page only adds game parts when a game is there', () => {
    const steps = readFileSync(new URL('../../frontend/src/components/common/lesson/FourASteps.jsx', import.meta.url), 'utf8');
    assert.match(steps, /game\?\.|game &&/);
  });
});
