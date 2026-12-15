import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import { seedFixture, startTestServer } from './helpers.js';

let ctx;
let fx;

const stages = () => Object.fromEntries(['activity', 'analysis', 'abstraction', 'application'].map((key) => [
  key,
  {
    contentBody: `<p>${key} learner content.</p>`,
    interaction: key === 'analysis'
      ? { type: 'reflection', prompt: 'What evidence supports your explanation?', reflectionGuidance: 'Compare the observations before drawing a conclusion.' }
      : {
          type: key === 'application' ? 'scenario' : 'choice',
          prompt: `Choose the best response for ${key}.`,
          options: [{ id: 'correct', text: 'Use the evidence' }, { id: 'incorrect', text: 'Guess without evidence' }],
          correctOptionId: 'correct',
          feedbackCorrect: 'That choice follows the evidence.',
          feedbackIncorrect: 'Review the stage and try again.',
        },
  },
]));

async function createDraft(title = 'Four A lesson') {
  const created = await ctx.call('POST', '/lessons', {
    token: fx.tokens.teachA,
    body: { moduleId: String(fx.module._id), title, contentBody: '<p>Observe the field example.</p>' },
  });
  return created;
}

async function saveCompleteDraft(lessonId, title = 'Four A lesson') {
  return ctx.call('PATCH', `/lessons/${lessonId}/four-a-draft`, {
    token: fx.tokens.teachA,
    body: { title, fourAs: stages(), baseDraftRevision: 0 },
  });
}

before(async () => {
  ctx = await startTestServer();
});

after(async () => {
  await ctx?.stop();
});

beforeEach(async () => {
  await Promise.all(Object.values(ctx.models).filter((model) => model?.deleteMany).map((model) => model.deleteMany({})));
  fx = await seedFixture(ctx);
});

describe('4 A’s lesson authoring and delivery', () => {
  test('new lessons are private drafts and incomplete stages cannot be published', async () => {
    const created = await createDraft();
    assert.equal(created.status, 201);
    assert.equal(created.body.contentFormat, 'four-a');
    assert.equal(created.body.isPublished, false);
    assert.equal(created.body.fourAsDraft.fourAs.activity.contentBody, '<p>Observe the field example.</p>');

    const listed = await ctx.call('GET', '/lessons', { token: fx.tokens.ana });
    assert.ok(!listed.body.some((lesson) => String(lesson._id) === String(created.body._id)));
    assert.equal((await ctx.call('GET', `/lessons/${created.body._id}`, { token: fx.tokens.ana })).status, 404);
    const hiddenMission = await ctx.models.Mission.create({
      lessonId: created.body._id,
      levelNumber: 1,
      maxXP: 100,
      scenarioData: { title: 'Private draft level', scenarios: [{ id: 's1', choices: [{ id: 'good', points: 100 }, { id: 'bad', points: 0 }] }] },
    });
    const studentMissions = await ctx.call('GET', '/missions', { token: fx.tokens.ana });
    assert.ok(!studentMissions.body.some((mission) => String(mission._id) === String(hiddenMission._id)));
    assert.equal((await ctx.call('GET', `/missions/${hiddenMission._id}`, { token: fx.tokens.ana })).status, 404);
    assert.equal((await ctx.call('POST', '/missionAttempts', {
      token: fx.tokens.ana,
      body: { studentId: fx.ana._id, missionId: hiddenMission._id, answers: { choices: { s1: 'good' } }, timeSpentSeconds: 30 },
    })).status, 404);
    assert.equal((await ctx.call('POST', `/lessons/${created.body._id}/four-a-publish`, { token: fx.tokens.teachA })).status, 400);
    const unchanged = await ctx.models.Lesson.findById(created.body._id).lean();
    assert.equal(unchanged.isPublished, false);
    assert.equal(unchanged.fourAs, undefined);
    assert.equal(await ctx.models.LessonVersion.countDocuments({ lessonId: created.body._id }), 0);
  });

  test('all stages publish together; the student API hides answer keys and grades without storing answers', async () => {
    const created = await createDraft();
    assert.equal((await saveCompleteDraft(created.body._id)).status, 200);
    const published = await ctx.call('POST', `/lessons/${created.body._id}/four-a-publish`, { token: fx.tokens.teachA });
    assert.equal(published.status, 200, JSON.stringify(published.body));
    assert.equal(published.body.isPublished, true);
    assert.equal(published.body.contentFormat, 'four-a');
    assert.equal(published.body.fourAs.application.interaction.type, 'scenario');

    const viewed = await ctx.call('GET', `/lessons/${created.body._id}`, { token: fx.tokens.ana });
    assert.equal(viewed.status, 200, JSON.stringify(viewed.body));
    assert.equal(viewed.body.fourAs.activity.interaction.correctOptionId, undefined);
    assert.equal(viewed.body.fourAs.activity.interaction.feedbackCorrect, undefined);
    assert.equal(viewed.body.fourAs.analysis.interaction.reflectionGuidance, 'Compare the observations before drawing a conclusion.');

    const correct = await ctx.call('POST', `/lessons/${created.body._id}/four-a/activity/answer`, {
      token: fx.tokens.ana,
      body: { optionId: 'correct' },
    });
    assert.deepEqual(correct.body, { isCorrect: true, feedback: 'That choice follows the evidence.' });
    const incorrect = await ctx.call('POST', `/lessons/${created.body._id}/four-a/activity/answer`, {
      token: fx.tokens.ana,
      body: { optionId: 'incorrect' },
    });
    assert.deepEqual(incorrect.body, { isCorrect: false, feedback: 'Review the stage and try again.' });
    assert.equal((await ctx.call('POST', `/lessons/${created.body._id}/four-a/analysis/answer`, {
      token: fx.tokens.ana,
      body: { optionId: 'correct' },
    })).status, 400);
    assert.equal(await ctx.models.MissionAttempt.countDocuments({ studentId: fx.ana._id }), 0);
    assert.equal(await ctx.models.Progress.countDocuments({ studentId: fx.ana._id, lessonId: created.body._id }), 0);
  });

  test('draft changes never replace the published legacy content and stale draft revisions are rejected', async () => {
    const start = await ctx.call('POST', `/lessons/${fx.lesson._id}/four-a-draft`, { token: fx.tokens.teachA });
    assert.equal(start.status, 201);
    const body = { title: 'New draft title', fourAs: stages(), baseDraftRevision: 0 };
    const saved = await ctx.call('PATCH', `/lessons/${fx.lesson._id}/four-a-draft`, { token: fx.tokens.teachA, body });
    assert.equal(saved.status, 200);
    assert.equal((await ctx.call('PATCH', `/lessons/${fx.lesson._id}/four-a-draft`, { token: fx.tokens.teachA, body })).status, 409);

    const live = await ctx.call('GET', `/lessons/${fx.lesson._id}`, { token: fx.tokens.ana });
    assert.equal(live.status, 200);
    assert.equal(live.body.title, 'Test lesson');
    assert.equal(live.body.contentFormat, 'legacy');
    assert.equal(live.body.fourAs, null);

    const published = await ctx.call('POST', `/lessons/${fx.lesson._id}/four-a-publish`, { token: fx.tokens.teachA });
    assert.equal(published.status, 200, JSON.stringify(published.body));
    const current = await ctx.call('GET', `/lessons/${fx.lesson._id}`, { token: fx.tokens.ana });
    assert.equal(current.body.title, 'New draft title');
    assert.equal(current.body.contentFormat, 'four-a');
  });

  test('direct Mission starts and progress updates enforce topic and level prerequisites', async () => {
    await ctx.models.Progress.deleteMany({ studentId: fx.ana._id, lessonId: fx.lesson._id });
    const nextLesson = await ctx.models.Lesson.create({
      moduleId: fx.module._id,
      lessonNumber: 2,
      title: 'Next topic',
    });
    const outOfOrderProgress = await ctx.call('PATCH', '/progress', {
      token: fx.tokens.ana,
      body: { studentId: fx.ana._id, lessonId: nextLesson._id, status: 'completed' },
    });
    assert.equal(outOfOrderProgress.status, 403);
    const lockedMission = await ctx.call('POST', '/missionAttempts/start', {
      token: fx.tokens.ana,
      body: { missionId: fx.mission._id },
    });
    assert.equal(lockedMission.status, 403);
    const directAttempt = await ctx.call('POST', '/missionAttempts', {
      token: fx.tokens.ana,
      body: { studentId: fx.ana._id, missionId: fx.mission._id, answers: { choices: { s1: 'good' } }, timeSpentSeconds: 30 },
    });
    assert.equal(directAttempt.status, 403);
    const forgedProgress = await ctx.call('PATCH', '/progress', {
      token: fx.tokens.ana,
      body: { studentId: fx.ana._id, lessonId: fx.lesson._id, status: 'completed' },
    });
    assert.equal(forgedProgress.status, 200);
    assert.equal((await ctx.call('POST', '/missionAttempts/start', {
      token: fx.tokens.ana,
      body: { missionId: fx.mission._id },
    })).status, 403, 'the following topic must also be completed');
    assert.equal((await ctx.call('PATCH', '/progress', {
      token: fx.tokens.ana,
      body: { studentId: fx.ana._id, lessonId: nextLesson._id, status: 'completed' },
    })).status, 200);
    const first = await ctx.call('POST', '/missionAttempts/start', {
      token: fx.tokens.ana,
      body: { missionId: fx.mission._id },
    });
    assert.equal(first.status, 201);

    await ctx.models.Progress.create({ studentId: fx.ana._id, lessonId: fx.lesson._id, status: 'completed' }).catch(() => null);
    const second = await ctx.models.Mission.create({
      lessonId: fx.lesson._id,
      levelNumber: 2,
      maxXP: 100,
      scenarioData: { title: 'Second level', scenarios: [{ id: 's1', choices: [{ id: 'good', points: 100 }, { id: 'bad', points: 0 }] }] },
    });
    assert.equal((await ctx.call('POST', '/missionAttempts/start', {
      token: fx.tokens.ana,
      body: { missionId: second._id },
    })).status, 403);
    await ctx.models.MissionAttempt.create({
      studentId: fx.ana._id,
      missionId: fx.mission._id,
      score: 100,
      xpEarned: 100,
      timeSpentSeconds: 30,
      isPassed: true,
    });
    assert.equal((await ctx.call('POST', '/missionAttempts/start', {
      token: fx.tokens.ana,
      body: { missionId: second._id },
    })).status, 201);
  });
});
