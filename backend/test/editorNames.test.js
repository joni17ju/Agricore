import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { seedFixture, startTestServer } from './helpers.js';
import { applyEditorNames, planEditorNames } from '../scripts/lib/editorNamesInstall.js';
import { baselineIfMissing } from '../utils/contentHistory.js';

let ctx;
let fx;
const FIELDS = ['createdBy', 'createdByName', 'updatedBy', 'updatedByName'];

before(async () => { ctx = await startTestServer(); });
after(async () => { await ctx?.stop(); });
beforeEach(async () => {
  const { models } = ctx;
  await Promise.all(Object.values(models).filter((m) => m?.deleteMany).map((m) => (m.collection ? m.collection.deleteMany({}) : m.deleteMany({}))));
  fx = await seedFixture(ctx);
});

const raw = (Model, id) => Model.collection.findOne({ _id: id });
const second = async () => {
  const maria = await ctx.models.User.create({ role: 'instructor', firstName: 'Maria', lastName: 'Santos', email: 'maria.names@example.test', passwordHash: 'x', status: 'active', canEditCourseContent: true });
  return { maria, token: ctx.issueToken(maria) };
};

describe('who created and last edited', () => {
  test('create, edit and restore set the editor; createdBy never changes', async () => {
    const made = await ctx.call('POST', '/lessons', { token: fx.tokens.teachA, body: { moduleId: fx.module._id, title: 'Weeds', contentBody: '<p>One.</p>' } });
    assert.equal(made.status, 201);
    const id = new mongoose.Types.ObjectId(made.body._id);
    let doc = await raw(ctx.models.Lesson, id);
    assert.equal(String(doc.createdBy), String(fx.teachA._id));
    assert.equal(doc.createdByName, 'TeachA Tester');
    assert.equal(doc.updatedByName, 'TeachA Tester');
    const { maria, token } = await second();
    const stages = ['activity', 'analysis', 'abstraction', 'application'];
    const fourAs = Object.fromEntries(stages.map((stage) => [stage, {
      contentBody: `<p>${stage} content</p>`,
      interaction: { type: 'reflection', prompt: 'What did you observe?', reflectionGuidance: 'Refer to the evidence.' },
    }]));
    assert.equal((await ctx.call('PATCH', `/lessons/${id}`, { token, body: { contentBody: '<p>Two.</p>' } })).status, 409);
    const saved = await ctx.call('PATCH', `/lessons/${id}/four-a-draft`, { token, body: { fourAs, baseDraftRevision: 0 } });
    assert.equal(saved.status, 200);
    const published = await ctx.call('POST', `/lessons/${id}/four-a-publish`, { token });
    assert.equal(published.status, 200);
    doc = await raw(ctx.models.Lesson, id);
    assert.equal(String(doc.updatedBy), String(maria._id));
    assert.equal(doc.updatedByName, 'Maria Santos');
    assert.equal(String(doc.createdBy), String(fx.teachA._id));
    await ctx.call('POST', `/lessons/${id}/versions/1/restore`, { token: fx.tokens.teachA });
    doc = await raw(ctx.models.Lesson, id);
    assert.equal(doc.updatedByName, 'TeachA Tester');
    assert.equal(doc.createdByName, 'TeachA Tester');
    // A module: the game change also counts as an edit.
    const mod = await ctx.call('PATCH', `/modules/${fx.module._id}`, { token, body: { title: 'Renamed module' } });
    assert.equal(mod.status, 200);
    assert.equal((await raw(ctx.models.Module, fx.module._id)).updatedByName, 'Maria Santos');
  });

  test('the shown name: current name, the saved name for a removed account, "System" for scripts', async () => {
    const { maria, token } = await second();
    await ctx.call('PATCH', `/lessons/${fx.lesson._id}`, { token, body: { contentBody: '<p>Edited.</p>' } });
    // The fixture lesson existed before history: its creator is "System" after the backfill.
    await applyEditorNames(await planEditorNames(), mongoose);
    let got = (await ctx.call('GET', `/lessons/${fx.lesson._id}`, { token: fx.tokens.teachA })).body;
    assert.equal(got.updatedByName, 'Maria Santos');
    assert.equal(got.createdByName, 'System');
    await ctx.models.User.updateOne({ _id: maria._id }, { $set: { firstName: 'Mariel' } });
    got = (await ctx.call('GET', `/lessons/${fx.lesson._id}`, { token: fx.tokens.teachA })).body;
    assert.equal(got.updatedByName, 'Mariel Santos');
    await ctx.models.User.deleteOne({ _id: maria._id });
    got = (await ctx.call('GET', `/lessons/${fx.lesson._id}`, { token: fx.tokens.teachA })).body;
    assert.equal(got.updatedByName, 'Maria Santos');
    // A saved id with no saved name and no account: "Former user".
    await ctx.models.Lesson.collection.updateOne({ _id: fx.lesson._id }, { $unset: { updatedByName: '' } });
    got = (await ctx.call('GET', `/lessons/${fx.lesson._id}`, { token: fx.tokens.teachA })).body;
    assert.equal(got.updatedByName, 'Former user');
    // Only names: no email or school ID anywhere in the reply.
    assert.ok(!JSON.stringify(got).includes('@example.test'));
  });

  test('the backfill takes "created by" from version 1 and "last edited" from the latest version, once', async () => {
    const { maria } = await second();
    await baselineIfMissing('lesson', await ctx.models.Lesson.findById(fx.lesson._id).lean());
    await ctx.models.LessonVersion.create({ lessonId: fx.lesson._id, versionNumber: 2, title: 'x', contentBody: '', editedBy: maria._id, editorName: 'Maria Santos', editedAt: new Date(), changeType: 'edited' });
    const before = await raw(ctx.models.Lesson, fx.lesson._id);
    const plan = await planEditorNames();
    assert.equal(plan.changes.length, 2); // the fixture module and lesson
    await applyEditorNames(plan, mongoose);
    const doc = await raw(ctx.models.Lesson, fx.lesson._id);
    assert.equal(doc.createdBy, null);
    assert.equal(doc.createdByName, 'System');
    assert.equal(String(doc.updatedBy), String(maria._id));
    assert.equal(doc.updatedByName, 'Maria Santos');
    // Nothing else changed: content and timestamps stay.
    for (const k of Object.keys(before)) assert.deepEqual(doc[k], before[k], k);
    assert.equal((await raw(ctx.models.Module, fx.module._id)).createdByName, 'System');
    assert.equal((await planEditorNames()).changes.length, 0);
  });

  test('students never receive the editor fields', async () => {
    await ctx.call('PATCH', `/lessons/${fx.lesson._id}`, { token: fx.tokens.teachA, body: { contentBody: '<p>Edited.</p>' } });
    const replies = [
      await ctx.call('GET', '/modules', { token: fx.tokens.ana }),
      await ctx.call('GET', `/modules/${fx.module._id}`, { token: fx.tokens.ana }),
      await ctx.call('GET', '/lessons', { token: fx.tokens.ana }),
      await ctx.call('GET', '/lessons?fields=summary', { token: fx.tokens.ana }),
      await ctx.call('GET', `/lessons/${fx.lesson._id}`, { token: fx.tokens.ana }),
      await ctx.call('GET', '/dashboard', { token: fx.tokens.ana }),
    ];
    for (const r of replies) {
      assert.equal(r.status, 200);
      const text = JSON.stringify(r.body);
      for (const f of FIELDS) assert.ok(!text.includes(`"${f}"`), `${f} leaked`);
    }
    // Instructors do get them.
    const staff = await ctx.call('GET', '/lessons', { token: fx.tokens.teachA });
    assert.equal(staff.body[0].updatedByName, 'TeachA Tester');
  });

  test('history rows and the log carry the shown name and a role badge; settings show the last change', async () => {
    const { token } = await second();
    await ctx.call('PATCH', `/lessons/${fx.lesson._id}`, { token, body: { contentBody: '<p>Edited.</p>' } });
    const versions = (await ctx.call('GET', `/lessons/${fx.lesson._id}/versions`, { token: fx.tokens.teachA })).body.versions;
    assert.deepEqual(versions.map((v) => [v.editorName, v.role]), [['Maria Santos', 'instructor'], ['System', 'system']]);
    const log = (await ctx.call('GET', `/modules/${fx.module._id}/activity`, { token: fx.tokens.teachA })).body.items;
    assert.ok(log.every((r) => ['instructor', 'system'].includes(r.role)));
    await ctx.call('PUT', `/game-settings/${fx.mission._id}`, { token: fx.tokens.teachA, body: { sectionId: fx.sectionA._id, values: { passMark: 80 } } });
    const settings = (await ctx.call('GET', `/game-settings?sectionId=${fx.sectionA._id}`, { token: fx.tokens.teachA })).body;
    const level = settings.modules[0].levels[0];
    assert.equal(level.lastChange.name, 'TeachA Tester');
    assert.ok(level.lastChange.at);
  });
});
