import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ageSession, seedFixture, startTestServer } from './helpers.js';
import { applyTerms, planTerms } from '../scripts/lib/termsInstall.js';

let ctx;
let fx;
let courseEditor;
let courseEditorToken;
let regularToken;

before(async () => { ctx = await startTestServer(); });
after(async () => { await ctx?.stop(); });

beforeEach(async () => {
  const { models } = ctx;
  await Promise.all(Object.values(models).filter((m) => m?.deleteMany).map((m) => (m.collection ? m.collection.deleteMany({}) : m.deleteMany({}))));
  fx = await seedFixture(ctx);
  courseEditor = await models.User.create({ role: 'instructor', firstName: 'Head', lastName: 'Teacher', email: 'head@example.test', passwordHash: 'x', status: 'active', canEditCourseContent: true });
  courseEditorToken = ctx.issueToken(courseEditor);
  const regular = await models.User.create({ role: 'instructor', firstName: 'Regular', lastName: 'Teacher', email: 'regular@example.test', passwordHash: 'x', status: 'active', canEditCourseContent: false });
  regularToken = ctx.issueToken(regular);
  await applyTerms(await planTerms({ TERM_NAME: 'A.Y. 2025-2026' }));
});

const current = () => ctx.models.Term.findOne({ isCurrent: true }).lean();
const startTerm = (token, name, currentTermId) => ctx.call('POST', '/terms/start', { token, body: { name, currentTermId, confirm: true } });
const fourAsStages = () => Object.fromEntries(['activity', 'analysis', 'abstraction', 'application'].map((key) => [
  key,
  {
    contentBody: `<p>${key} snapshot content.</p>`,
    interaction: key === 'analysis'
      ? { type: 'reflection', prompt: 'What evidence matters?', reflectionGuidance: 'Review the observation.' }
      : {
          type: key === 'application' ? 'scenario' : 'choice',
          prompt: `Check ${key}.`,
          options: [{ id: 'yes', text: 'Use the evidence' }, { id: 'no', text: 'Guess' }],
          correctOptionId: 'yes',
          feedbackCorrect: 'Correct.',
          feedbackIncorrect: 'Try again.',
        },
  },
]));
async function play(token, student) {
  const s = await ctx.call('POST', '/missionAttempts/start', { token, body: { missionId: fx.mission._id } });
  await ageSession(ctx.models, s.body.attemptId, 60);
  await ctx.call('POST', '/missionAttempts', { token, body: { attemptId: s.body.attemptId, studentId: student._id, missionId: fx.mission._id, answers: { choices: { s1: 'good' } }, timeSpentSeconds: 60 } });
  return s.body.attemptId;
}

describe('terms and snapshots', () => {
  test('the install makes one current first term; a second run changes nothing', async () => {
    const terms = await ctx.models.Term.find().lean();
    assert.equal(terms.length, 1);
    assert.equal(terms[0].name, 'A.Y. 2025-2026');
    assert.equal(terms[0].isCurrent, true);
    const again = await planTerms({});
    assert.equal(again.needed, false);
    assert.equal(await applyTerms(again), null);
    assert.equal(await ctx.models.Term.countDocuments(), 1);
    await ctx.models.Term.deleteMany({});
    assert.match((await planTerms({})).name, /^A\.Y\. \d{4}-\d{4}$/);
  });

  test('new games and attempts carry the current term id', async () => {
    const term = await current();
    const attemptId = await play(fx.tokens.ana, fx.ana);
    assert.equal(String((await ctx.models.MissionSession.findById(attemptId).lean()).termId), String(term._id));
    assert.equal(String((await ctx.models.MissionAttempt.findOne({ studentId: fx.ana._id }).lean()).termId), String(term._id));
  });

  test('Course access starts a term; it snapshots, closes the old term and changes no live content or results', async () => {
    const old = await current();
    await play(fx.tokens.ana, fx.ana);
    const attemptBefore = await ctx.models.MissionAttempt.findOne({ studentId: fx.ana._id }).lean();
    const lessonBefore = await ctx.models.Lesson.findById(fx.lesson._id).lean();
    assert.equal((await startTerm(regularToken, 'A.Y. 2026-2027', old._id)).status, 403);
    assert.equal((await startTerm(fx.tokens.ana, 'A.Y. 2026-2027', old._id)).status, 403);
    assert.equal((await ctx.call('POST', '/terms/start', { token: courseEditorToken, body: { name: 'A.Y. 2026-2027', currentTermId: old._id } })).status, 400);
    const r = await startTerm(courseEditorToken, 'A.Y. 2026-2027', old._id);
    assert.equal(r.status, 201, JSON.stringify(r.body));
    const now = await current();
    assert.equal(now.name, 'A.Y. 2026-2027');
    const ended = await ctx.models.Term.findById(old._id).lean();
    assert.equal(ended.isCurrent, false);
    assert.ok(ended.endedAt);
    const snap = await ctx.models.TermSnapshot.find({ termId: old._id }).lean();
    assert.equal(snap.length, 1);
    assert.equal(snap[0].moduleVersionNumber, 1);
    assert.deepEqual(snap[0].lessons.map((l) => [String(l.lessonId), l.versionNumber]), [[String(fx.lesson._id), 1]]);
    // Live content and results are untouched.
    const lessonAfter = await ctx.models.Lesson.findById(fx.lesson._id).lean();
    assert.equal(lessonAfter.contentBody, lessonBefore.contentBody);
    assert.equal(lessonAfter.title, lessonBefore.title);
    assert.deepEqual(await ctx.models.MissionAttempt.findOne({ studentId: fx.ana._id }).lean(), attemptBefore);
    const log = await ctx.models.ActivityLog.findOne({ entityType: 'term' }).lean();
    assert.equal(log.action, 'start-term');
    assert.match(log.summary, /A.Y. 2025-2026/);
  });

  test('a repeated click or two at once never makes two terms', async () => {
    const old = await current();
    const [a, b] = await Promise.all([startTerm(courseEditorToken, 'A.Y. 2026-2027', old._id), startTerm(courseEditorToken, 'A.Y. 2027-2028', old._id)]);
    assert.deepEqual([a.status, b.status].sort(), [201, 409]);
    assert.equal(await ctx.models.Term.countDocuments({ isCurrent: true }), 1);
    assert.equal(await ctx.models.Term.countDocuments(), 2);
    // The same click again (the old term id) is refused.
    assert.equal((await startTerm(courseEditorToken, 'A.Y. 2028-2029', old._id)).status, 409);
    assert.equal(await ctx.models.Term.countDocuments(), 2);
  });

  test('the snapshot is read only and shows the content as it was, after later edits', async () => {
    const old = await current();
    await ctx.call('PATCH', `/lessons/${fx.lesson._id}`, { token: fx.tokens.teachA, body: { contentBody: '<p>Taught in the first term.</p>' } });
    await startTerm(courseEditorToken, 'A.Y. 2026-2027', old._id);
    await ctx.models.LessonVersion.updateMany({}, { $set: { editedAt: new Date(Date.now() - 3600e3) } }, { allowOriginal: true });
    await ctx.call('PATCH', `/lessons/${fx.lesson._id}`, { token: fx.tokens.teachA, body: { contentBody: '<p>Changed in the second term.</p>' } });
    const view = await ctx.call('GET', `/terms/${old._id}/snapshot`, { token: fx.tokens.teachA });
    assert.equal(view.status, 200);
    assert.equal(view.body.label, 'Snapshot of A.Y. 2025-2026, read only');
    const lesson = await ctx.call('GET', `/terms/${old._id}/snapshot/lessons/${fx.lesson._id}`, { token: fx.tokens.teachA });
    assert.match(lesson.body.version.contentBody, /Taught in the first term/);
    const mod = await ctx.call('GET', `/terms/${old._id}/snapshot/modules/${fx.module._id}`, { token: fx.tokens.teachA });
    assert.equal(mod.body.version.title, fx.module.title);
    // There is no route that writes to a snapshot.
    assert.equal((await ctx.call('PATCH', `/terms/${old._id}/snapshot/lessons/${fx.lesson._id}`, { token: courseEditorToken, body: {} })).status, 404);
    const list = await ctx.call('GET', '/terms', { token: fx.tokens.teachA });
    assert.deepEqual(list.body.map((t) => t.name), ['A.Y. 2026-2027', 'A.Y. 2025-2026']);
  });

  test('term snapshots preserve published 4 A’s content and omit unpublished lesson drafts', async () => {
    const old = await current();
    const started = await ctx.call('POST', `/lessons/${fx.lesson._id}/four-a-draft`, { token: fx.tokens.teachA });
    assert.equal(started.status, 201);
    const saved = await ctx.call('PATCH', `/lessons/${fx.lesson._id}/four-a-draft`, {
      token: fx.tokens.teachA,
      body: { title: fx.lesson.title, fourAs: fourAsStages(), baseDraftRevision: 0 },
    });
    assert.equal(saved.status, 200);
    assert.equal((await ctx.call('POST', `/lessons/${fx.lesson._id}/four-a-publish`, { token: fx.tokens.teachA })).status, 200);

    const privateDraft = await ctx.models.Lesson.create({
      moduleId: fx.module._id,
      lessonNumber: 2,
      title: 'Unpublished topic',
      contentFormat: 'four-a',
      isPublished: false,
    });
    const result = await startTerm(courseEditorToken, 'A.Y. 2026-2027', old._id);
    assert.equal(result.status, 201, JSON.stringify(result.body));
    const snapshot = await ctx.models.TermSnapshot.findOne({ termId: old._id, moduleId: fx.module._id }).lean();
    assert.equal(snapshot.lessons.length, 1);
    assert.equal(String(snapshot.lessons[0].lessonId), String(fx.lesson._id));
    assert.equal(await ctx.models.LessonVersion.countDocuments({ lessonId: privateDraft._id }), 0);

    const archivedLesson = await ctx.call('GET', `/terms/${old._id}/snapshot/lessons/${fx.lesson._id}`, { token: fx.tokens.teachA });
    assert.equal(archivedLesson.status, 200);
    assert.equal(archivedLesson.body.version.contentFormat, 'four-a');
    assert.equal(archivedLesson.body.version.fourAs.application.contentBody, '<p>application snapshot content.</p>');
  });

  test('viewing terms needs course editing rights; the names list is for every instructor', async () => {
    await ctx.models.User.updateOne({ _id: fx.teachA._id }, { $set: { canEditCourseContent: false } });
    assert.equal((await ctx.call('GET', '/terms', { token: fx.tokens.teachA })).status, 403);
    assert.equal((await ctx.call('GET', '/terms', { token: fx.tokens.ana })).status, 403);
    const names = await ctx.call('GET', '/terms/names', { token: fx.tokens.teachA });
    assert.equal(names.status, 200);
    assert.deepEqual(names.body.map((t) => t.name), ['A.Y. 2025-2026']);
  });

  test('only instructors with Course access can create and manage school years and batches', async () => {
    const term = await current();
    const regularRequests = [
      ctx.call('POST', '/terms', { token: regularToken, body: { name: 'A.Y. 2027-2028' } }),
      ctx.call('PATCH', `/terms/${term._id}`, { token: regularToken, body: { name: 'A.Y. 2026-2027' } }),
      ctx.call('POST', `/terms/${term._id}/current`, { token: regularToken, body: { currentTermId: term._id, confirm: true } }),
      ctx.call('GET', `/terms/${term._id}/sections`, { token: regularToken }),
    ];
    const studentRequests = [
      ctx.call('POST', '/terms', { token: fx.tokens.ana, body: { name: 'A.Y. 2027-2028' } }),
      ctx.call('PATCH', `/terms/${term._id}`, { token: fx.tokens.ana, body: { name: 'A.Y. 2026-2027' } }),
      ctx.call('POST', `/terms/${term._id}/current`, { token: fx.tokens.ana, body: { currentTermId: term._id, confirm: true } }),
      ctx.call('GET', `/terms/${term._id}/sections`, { token: fx.tokens.ana }),
    ];
    for (const response of await Promise.all([...regularRequests, ...studentRequests])) assert.equal(response.status, 403);

    const created = await ctx.call('POST', '/terms', { token: courseEditorToken, body: { name: 'A.Y. 2027-2028' } });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const renamed = await ctx.call('PATCH', `/terms/${created.body._id}`, { token: courseEditorToken, body: { name: 'A.Y. 2028-2029' } });
    assert.equal(renamed.status, 200, JSON.stringify(renamed.body));
    assert.equal(renamed.body.name, 'A.Y. 2028-2029');
  });

  test('records filter by term; attempts from before terms count in the first term', async () => {
    const first = await current();
    await ctx.models.MissionAttempt.create({ studentId: fx.ben._id, missionId: fx.mission._id, score: 100, xpEarned: 10, timeSpentSeconds: 60, isPassed: true, attemptedAt: new Date() });
    await play(fx.tokens.ana, fx.ana);
    await startTerm(courseEditorToken, 'A.Y. 2026-2027', first._id);
    await play(fx.tokens.cara, fx.cara);
    const second = await current();
    const inFirst = await ctx.call('GET', `/missionAttempts?termId=${first._id}`, { token: fx.tokens.teachA });
    assert.deepEqual(inFirst.body.map((a) => String(a.studentId)).sort(), [String(fx.ana._id), String(fx.ben._id)].sort());
    const inSecond = await ctx.call('GET', `/missionAttempts?termId=${second._id}`, { token: fx.tokens.teachA });
    assert.deepEqual(inSecond.body.map((a) => String(a.studentId)), [String(fx.cara._id)]);
  });
});
