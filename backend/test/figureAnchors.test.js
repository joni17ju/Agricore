/**
 * Figures inside the Abstraction: the migration gives each figure of a 4 A's
 * lesson an anchor (by caption, else by subsection), as one new version;
 * a second run changes nothing; old format lessons and lessons without
 * figures are untouched; restore takes the anchors away again; the student
 * lesson API keeps the anchors.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { startTestServer } from './helpers.js';
import { MOVE_NOTE, anchorForFigure, applyFigureAnchors, planFigureAnchors, restoreFigureAnchors } from '../scripts/migrate-figure-anchors.js';
import { cleanMediaAssets, forViewer } from '../utils/lessonMedia.js';

let ctx;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fig-'));
before(async () => { ctx = await startTestServer(); });
after(async () => {
  await ctx?.stop();
  fs.rmSync(dir, { recursive: true, force: true });
});

const ABSTRACTION = '<h2>Signs and symptoms</h2><p>A symptom is a change in the plant, like yellow leaves.</p><p>A sign is the pathogen itself, like white powdery mildew growth on the leaf.</p><h2>Disease triangle</h2><p>Host, pathogen and environment must meet.</p>';
const figure = (assetId, title, caption) => ({ assetId, type: 'image', url: `/images/${assetId}.webp`, title, caption, credit: 'Photo: test' });

test('a figure goes after the paragraph its caption matches, else at the end of a subsection', () => {
  assert.equal(anchorForFigure(ABSTRACTION, { title: 'Powdery mildew', caption: 'White powdery growth on a squash leaf.' }, 0, 2).anchor.startsWith('A sign is the pathogen itself'), true);
  const other = anchorForFigure(ABSTRACTION, { title: 'Field view', caption: 'A rice field.' }, 1, 2);
  assert.match(other.anchor, /^Host, pathogen and environment/);
});

test('migration: anchors set as one new version, nothing twice, others untouched, restore', async () => {
  const { Lesson, LessonVersion, Module } = ctx.models;
  const module = await Module.create({ moduleNumber: 2, title: 'Plant Pathology', gameType: 'identification' });
  const fourA = await Lesson.create({
    moduleId: module._id, lessonNumber: 2, title: 'Concepts', contentFormat: 'four-a', contentBody: '<p>x</p>',
    fourAs: { abstraction: { contentBody: ABSTRACTION } },
    mediaAssets: [figure('f1', 'Powdery mildew', 'White powdery growth on a squash leaf.'), figure('f2', 'Field view', 'A rice field.')],
  });
  const legacy = await Lesson.create({ moduleId: module._id, lessonNumber: 3, title: 'Old', contentBody: '<p>Old text</p>', mediaAssets: [figure('f3', 'Old one', 'Old caption')] });
  await Lesson.create({ moduleId: module._id, lessonNumber: 4, title: 'No figures', contentFormat: 'four-a', contentBody: '<p>y</p>', fourAs: { abstraction: { contentBody: ABSTRACTION } } });
  const quiet = { log: () => {}, backupDir: dir };

  const plan = await planFigureAnchors();
  assert.equal(plan.changes.length, 1, 'only the 4 A\'s lesson with figures');
  const file = await applyFigureAnchors(plan, quiet);
  const saved = await Lesson.findById(fourA._id).lean();
  assert.match(saved.mediaAssets[0].anchor, /^A sign is the pathogen/);
  assert.ok(saved.mediaAssets[1].anchor);
  assert.equal(saved.fourAs.abstraction.contentBody, ABSTRACTION, 'text unchanged');
  const versions = await LessonVersion.find({ lessonId: fourA._id }).sort({ versionNumber: 1 }).lean();
  assert.equal(versions.length, 2);
  assert.equal(versions[0].mediaAssets[0].anchor, undefined, 'version 1 unchanged');
  assert.equal(versions[1].changeNote, MOVE_NOTE);
  assert.equal((await planFigureAnchors()).changes.length, 0, 'second run: nothing to change');
  assert.equal((await Lesson.findById(legacy._id).lean()).mediaAssets[0].anchor, undefined);

  // The student lesson API keeps the anchors.
  const sent = JSON.parse(JSON.stringify(forViewer(await Lesson.findById(fourA._id), { role: 'student' })));
  assert.match(sent.mediaAssets[0].anchor, /^A sign is/);
  // Editing keeps them too.
  assert.equal(cleanMediaAssets(saved.mediaAssets)[0].anchor, saved.mediaAssets[0].anchor);

  assert.equal(await restoreFigureAnchors(file, { apply: true, log: () => {} }), 1);
  assert.equal((await Lesson.findById(fourA._id).lean()).mediaAssets[0].anchor, undefined);
});
