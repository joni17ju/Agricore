/**
 * Course Content: an instructor manages modules, lessons and missions;
 * permanent delete, game rules, other editors' restores and admin areas stay closed.
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import { seedFixture, startTestServer } from './helpers.js';

describe('Course Content access', () => {
  let ctx;
  let fx;
  before(async () => { ctx = await startTestServer(); });
  after(async () => { await ctx?.stop(); });
  beforeEach(async () => {
    await Promise.all(Object.values(ctx.models).filter((m) => m?.deleteMany).map((m) => m.deleteMany({})));
    fx = await seedFixture(ctx);
  });
  const as = (who, method, path, body) => ctx.call(method, path, { token: fx.tokens[who], body });
  const stages = (broken = false) => Object.fromEntries(['activity', 'analysis', 'abstraction', 'application'].map((key) => [key, {
    contentBody: `<p>${key} learner content.</p>`,
    interaction: key === 'analysis'
      ? { type: 'reflection', prompt: 'What evidence supports your explanation?', reflectionGuidance: 'Compare the observations before drawing a conclusion.' }
      : {
          type: key === 'application' ? 'scenario' : 'choice',
          prompt: `Choose the best response for ${key}.`,
          options: [{ id: 'correct', text: 'Use the evidence' }, { id: 'incorrect', text: 'Guess without evidence' }],
          correctOptionId: broken && key === 'activity' ? 'missing' : 'correct',
          feedbackCorrect: 'That choice follows the evidence.',
          feedbackIncorrect: 'Review the stage and try again.',
        },
  }]));

  test('instructor and admin can view, create, edit, reorder, publish toggle and archive', async () => {
    for (const who of ['teachA', 'admin']) {
      assert.equal((await as(who, 'GET', '/modules')).status, 200);
      assert.equal((await as(who, 'GET', '/lessons')).status, 200);
      const mod = await as(who, 'POST', '/modules', { title: `New by ${who}`, gameType: 'decision-making' });
      assert.equal(mod.status, 201, JSON.stringify(mod.body));
      const lessonA = await as(who, 'POST', '/lessons', { moduleId: mod.body._id, title: 'One', contentBody: '<p>a</p>' });
      const lessonB = await as(who, 'POST', '/lessons', { moduleId: mod.body._id, title: 'Two', contentBody: '<p>b</p>' });
      assert.equal(lessonA.status, 201, JSON.stringify(lessonA.body));
      const broken = await as(who, 'PATCH', `/lessons/${lessonA.body._id}/four-a-draft`, { title: 'One', fourAs: stages(true), baseDraftRevision: 0 });
      assert.equal(broken.status, 200, 'a work in progress draft saves');
      const refused = await as(who, 'POST', `/lessons/${lessonA.body._id}/four-a-publish`);
      assert.equal(refused.status, 400, 'publishing a draft that breaks the 4 A rules is refused');
      assert.ok(refused.body.message, 'with a message');
      const saved = await as(who, 'PATCH', `/lessons/${lessonA.body._id}/four-a-draft`, { title: 'One edited', fourAs: stages(), baseDraftRevision: broken.body.fourAsDraft?.revision ?? 1 });
      assert.equal(saved.status, 200, JSON.stringify(saved.body));
      assert.equal((await as(who, 'POST', `/lessons/${lessonA.body._id}/four-a-publish`)).status, 200);
      const legacy = await as(who, 'PATCH', `/lessons/${fx.lesson._id}`, { title: `Legacy by ${who}`, contentBody: '<p>changed</p>' });
      assert.equal(legacy.status, 200, JSON.stringify(legacy.body));
      assert.equal((await as(who, 'PATCH', '/lessons/reorder', { moduleId: mod.body._id, lessonIds: [lessonB.body._id, lessonA.body._id] })).status, 200);
      assert.equal((await as(who, 'PATCH', `/lessons/${lessonA.body._id}/published`, { published: false })).status, 200);
      assert.equal((await ctx.models.Lesson.findById(lessonA.body._id)).isPublished, false);
      assert.equal((await as(who, 'PATCH', `/lessons/${lessonA.body._id}/published`, { published: true })).status, 200);
      assert.equal((await as(who, 'PATCH', `/lessons/${lessonA.body._id}/published`, {})).status, 400);
      // Adding a level and the old way to change one are for the administrator; instructors use the mission content editor.
      const isAdmin = who === 'admin';
      assert.equal((await as(who, 'POST', '/missions', {})).status, isAdmin ? 400 : 403);
      assert.equal((await as(who, 'PATCH', `/missions/${fx.mission._id}`, { maxXP: 100 })).status, isAdmin ? 200 : 403);
      assert.equal((await as(who, 'DELETE', `/lessons/${lessonA.body._id}`)).status, 200);
      assert.equal((await as(who, 'GET', '/lessons/archived')).status, 200);
      assert.equal((await as(who, 'POST', `/lessons/${lessonA.body._id}/unarchive`)).status, 200);
    }
  });

  test('every save makes a new version with the editor name; version 1 stays', async () => {
    const id = fx.lesson._id;
    await as('teachA', 'PATCH', `/lessons/${id}`, { title: 'Test lesson', contentBody: '<p>v2</p>' });
    await as('admin', 'PATCH', `/lessons/${id}`, { title: 'Test lesson', contentBody: '<p>v3</p>' });
    const history = await as('teachA', 'GET', `/lessons/${id}/versions`);
    assert.equal(history.status, 200);
    const list = history.body.versions;
    assert.equal(list.length, 3);
    const byNumber = Object.fromEntries(list.map((v) => [v.versionNumber, v]));
    assert.equal(byNumber[1].isOriginal, true);
    assert.match(byNumber[2].editorName, /TeachA/);
    assert.match(byNumber[3].editorName, /Admin/);
    assert.ok(byNumber[2].editedAt);
    assert.equal(await ctx.models.Lesson.countDocuments({ _id: id }), 1);
  });

  test('an instructor restores their own version but not another editor\'s; an admin restores any', async () => {
    const id = fx.lesson._id;
    await as('admin', 'PATCH', `/lessons/${id}`, { title: 'Test lesson', contentBody: '<p>admin v2</p>' });
    await as('teachA', 'PATCH', `/lessons/${id}`, { title: 'Test lesson', contentBody: '<p>teacher v3</p>' });
    assert.equal((await as('teachA', 'POST', `/lessons/${id}/versions/2/restore`)).status, 403, 'the admin version');
    assert.equal((await as('teachA', 'POST', `/lessons/${id}/versions/1/restore`)).status, 403, 'the system baseline');
    assert.equal((await as('teachA', 'POST', `/lessons/${id}/versions/3/restore`)).status, 200);
    assert.equal((await as('admin', 'POST', `/lessons/${id}/versions/2/restore`)).status, 200);
    assert.equal((await as('admin', 'POST', `/lessons/${id}/versions/1/restore`)).status, 200);
    const moduleId = fx.module._id;
    await as('admin', 'PATCH', `/modules/${moduleId}`, { title: 'Module by admin' });
    assert.equal((await as('teachA', 'POST', `/modules/${moduleId}/versions/1/restore`)).status, 403);
  });

  test('permanent delete is admin only and needs an archived item', async () => {
    const mod = await as('admin', 'POST', '/modules', { title: 'Temp', gameType: 'decision-making' });
    const les = await as('admin', 'POST', '/lessons', { moduleId: mod.body._id, title: 'Temp lesson', contentBody: '<p>x</p>' });
    assert.equal((await as('teachA', 'DELETE', `/lessons/${les.body._id}/permanent`)).status, 403);
    assert.equal((await as('teachA', 'DELETE', `/modules/${mod.body._id}/permanent`)).status, 403);
    assert.equal((await as('ana', 'DELETE', `/lessons/${les.body._id}/permanent`)).status, 403);
    assert.equal((await as('admin', 'DELETE', `/lessons/${les.body._id}/permanent`)).status, 409);
    await as('teachA', 'DELETE', `/lessons/${les.body._id}`);
    assert.equal((await as('admin', 'DELETE', `/lessons/${les.body._id}/permanent`)).status, 200);
    assert.equal(await ctx.models.Lesson.findById(les.body._id).setOptions({ withArchived: true }), null);
    await as('admin', 'DELETE', `/modules/${mod.body._id}`);
    assert.equal((await as('admin', 'DELETE', `/modules/${mod.body._id}/permanent`)).status, 200);
  });

  test('game and XP rules and admin areas answer 403 to an instructor; the admin passes', async () => {
    for (const [method, path] of [['GET', '/game-settings/sections'], ['GET', '/terms'], ['GET', '/syllabus-versions'], ['GET', '/admin/overview'], ['GET', '/admin/settings'], ['GET', '/admin/instructors'], ['GET', '/admin/sections'], ['POST', '/sections']]) {
      assert.equal((await as('teachA', method, path, method === 'GET' ? undefined : {})).status, 403, `instructor ${path}`);
      assert.notEqual((await as('admin', method, path, method === 'GET' ? undefined : {})).status, 403, `admin ${path}`);
    }
  });

  test('a student gets 403 on every management route; student lesson routes still work', async () => {
    const id = fx.lesson._id;
    for (const [method, path] of [
      ['POST', '/modules'], ['PATCH', `/modules/${fx.module._id}`], ['DELETE', `/modules/${fx.module._id}`], ['GET', '/modules/archived'],
      ['POST', '/lessons'], ['PATCH', `/lessons/${id}`], ['PATCH', '/lessons/reorder'], ['DELETE', `/lessons/${id}`], ['PATCH', `/lessons/${id}/published`],
      ['GET', `/lessons/${id}/versions`], ['POST', `/lessons/${id}/versions/1/restore`], ['DELETE', `/lessons/${id}/permanent`],
      ['POST', '/missions'], ['PATCH', `/missions/${fx.mission._id}`], ['DELETE', `/missions/${fx.mission._id}`],
      ['GET', `/modules/${fx.module._id}/activity`],
    ]) {
      assert.equal((await as('ana', method, path, method === 'GET' ? undefined : {})).status, 403, `student ${method} ${path}`);
    }
    assert.equal((await as('ana', 'GET', '/lessons')).status, 200);
    assert.equal((await as('ana', 'GET', `/lessons/${id}`)).status, 200);
    assert.equal((await as('ana', 'GET', '/modules')).status, 200);
  });
});
