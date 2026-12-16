/**
 * "Watch and learn" cards: the migration adds one card as a new version, keeps
 * the lesson text, is idempotent and can be restored; card fields survive the
 * media cleaning and other figures keep their old shape; the student lesson API
 * sends the card.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { seedFixture, startTestServer } from './helpers.js';
import cards from '../content/animations.js';
import { cleanMediaAssets } from '../utils/lessonMedia.js';
import { REMOVE_NOTE, applyRemoval, planRemoval, restoreRemoval } from '../scripts/remove-drawn-animations.js';
import { ADD_NOTE, applyAnimations, planAnimations, restoreAnimations } from '../scripts/migrate-lesson-animations.js';

let ctx;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'anim-'));
before(async () => { ctx = await startTestServer(); });
after(async () => {
  await ctx?.stop();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('card fields are kept and plain figures gain none', () => {
  const [card, plain] = cleanMediaAssets([cards[0].asset, { assetId: 'a', type: 'image', url: null }]);
  assert.equal(card.anchor, cards[0].asset.anchor);
  assert.equal(card.description, cards[0].asset.description);
  assert.ok(!('placement' in plain) && !('anchor' in plain));
});

test('the migration adds, repeats nothing and restores', async () => {
  const { Lesson, LessonVersion, Module } = ctx.models;
  const entry = cards[0];
  const module = await Module.create({ moduleNumber: entry.moduleNumber, title: 'Plant Pathology', gameType: 'decision-making' });
  const lesson = await Lesson.create({ moduleId: module._id, lessonNumber: entry.lessonNumber, title: entry.title, contentBody: '<p>Text</p>' });
  const quiet = { log: () => {}, backupDir: dir };

  const plan = await planAnimations();
  assert.equal(plan.changes.length, 1);
  const file = await applyAnimations(plan, quiet);
  let saved = await Lesson.findById(lesson._id).lean();
  assert.equal(saved.contentBody, '<p>Text</p>');
  assert.equal(saved.mediaAssets[0].placement, 'watch');
  const versions = await LessonVersion.find({ lessonId: lesson._id }).sort({ versionNumber: 1 }).lean();
  assert.equal(versions.length, 2);
  assert.equal(versions[0].mediaAssets.length, 0);
  assert.equal(versions[1].changeNote, ADD_NOTE);

  assert.equal((await planAnimations()).changes.length, 0);

  assert.equal(await restoreAnimations(file, quiet), 1);
  assert.equal((await Lesson.findById(lesson._id).lean()).mediaAssets.length, 1);
  await restoreAnimations(file, { ...quiet, apply: true });
  saved = await Lesson.findById(lesson._id).lean();
  assert.equal(saved.mediaAssets.length, 0);
  assert.equal(await restoreAnimations(file, quiet), 0);
});

test('the student lesson API sends the card', async () => {
  await Promise.all(Object.values(ctx.models).filter((m) => m?.collection).map((m) => m.collection.deleteMany({})));
  const fx = await seedFixture(ctx);
  const { asset } = cards[0];
  await ctx.models.Lesson.updateOne({ _id: fx.lesson._id }, { $set: { mediaAssets: cleanMediaAssets([asset]) } });

  const response = await ctx.call('GET', `/lessons/${fx.lesson._id}`, { token: fx.tokens.ana });
  assert.equal(response.status, 200);
  const sent = JSON.stringify(response.body);
  for (const value of [asset.url, asset.anchor, asset.description, asset.credit, '"placement":"watch"']) {
    assert.ok(sent.includes(value), `the card is missing ${value}`);
  }
});

test('drawn cards are removed as a new version and can be put back', async () => {
  await Promise.all(Object.values(ctx.models).filter((m) => m?.collection).map((m) => m.collection.deleteMany({})));
  const fx = await seedFixture(ctx);
  const video = cleanMediaAssets([cards[0].asset])[0];
  const drawn = { ...video, assetId: 'watch-m1l2', url: null, animationId: 'm1l2' };
  await ctx.models.Lesson.updateOne({ _id: fx.lesson._id }, { $set: { contentBody: '<p>Keep</p>', mediaAssets: [video, drawn] } });
  const quiet = { log: () => {}, backupDir: dir };
  const plan = await planRemoval();
  assert.equal(plan.length, 1);
  const file = await applyRemoval(plan, quiet);
  const lesson = await ctx.models.Lesson.findById(fx.lesson._id).lean();
  assert.deepEqual(lesson.mediaAssets.map((m) => m.assetId), [video.assetId]);
  assert.equal(lesson.contentBody, '<p>Keep</p>');
  const [last] = await ctx.models.LessonVersion.find({ lessonId: fx.lesson._id }).sort({ versionNumber: -1 }).limit(1).lean();
  assert.equal(last.changeNote, REMOVE_NOTE);
  assert.equal((await planRemoval()).length, 0);
  assert.equal(await restoreRemoval(file, { ...quiet, apply: true }), 1);
  assert.equal((await ctx.models.Lesson.findById(fx.lesson._id).lean()).mediaAssets.length, 2);
  assert.equal(await restoreRemoval(file, quiet), 0);
});
