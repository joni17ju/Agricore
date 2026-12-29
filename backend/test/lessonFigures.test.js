/**
 * Lesson figures ("Figures and photos"):
 * - the API gives students only figures with a picture or video, gives
 *   instructors every figure (empty ones too), refuses a url that is not
 *   allowed, and stores an upload and a removal; students still cannot
 *   change a lesson;
 * - the install plan (scripts/lib/lessonFigures.js) writes only url, credit
 *   and creditUrl, is idempotent, leaves a renamed or already filled figure
 *   alone, and restores exactly; the shipped files, credits and seed agree;
 * - rendered with React: students never see a placeholder, the section is
 *   gone when nothing is shown, and the instructor sees "Not shown to
 *   students until you add a photo" on an empty figure.
 * Runs on an in-memory MongoDB only (see helpers.js).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { LESSON_FIGURES, checkFigures, planFigureInstall, planFigureRestore, readFigureCredits } from '../scripts/lib/lessonFigures.js';
import seedLessons from '../../frontend/src/data/lessons.js';
import { seedFixture, startTestServer } from './helpers.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
// The real path (as Vite resolves React): on Windows a path that differs only
// in the drive letter's case would load a second copy of React.
const FRONTEND = fs.realpathSync.native(path.resolve(HERE, '../../frontend'));
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const figures = () => [
  { assetId: 'f_empty', type: 'image', title: 'Empty slot', caption: 'Not filled yet', url: null, placeholderKey: 'leaf-spot' },
  { assetId: 'f_photo', type: 'image', title: 'Leaf spot', caption: 'Brown spots', url: '/images/lessons/2/1-symptoms-and-signs.jpg', credit: 'Photo: A. Person, CC BY 4.0', creditUrl: 'https://commons.wikimedia.org/wiki/File:X.jpg' },
  { assetId: 'f_video', type: 'video', title: 'Scouting video', caption: '', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' },
];

let ctx;
let fx;
before(async () => {
  ctx = await startTestServer();
  fx = await seedFixture(ctx);
});
after(async () => {
  await ctx?.stop();
});

describe('lesson figures over the API', () => {
  test('students get only figures with a picture or video; the instructor gets every figure', async () => {
    const saved = await ctx.call('PATCH', `/lessons/${fx.lesson._id}`, { token: fx.tokens.admin, body: { mediaAssets: figures() } });
    assert.equal(saved.status, 200, JSON.stringify(saved.body));
    assert.equal(saved.body.mediaAssets.length, 3, 'a lesson can be saved with an empty figure');

    const asStudent = await ctx.call('GET', `/lessons/${fx.lesson._id}`, { token: fx.tokens.ana });
    assert.deepEqual(asStudent.body.mediaAssets.map((a) => a.assetId), ['f_photo', 'f_video']);
    const listed = await ctx.call('GET', `/lessons?moduleId=${fx.module._id}`, { token: fx.tokens.ana });
    assert.ok(listed.body[0].mediaAssets.every((a) => a.url), 'the course list has no empty figure either');

    const asInstructor = await ctx.call('GET', `/lessons/${fx.lesson._id}`, { token: fx.tokens.admin });
    assert.deepEqual(asInstructor.body.mediaAssets.map((a) => a.assetId), ['f_empty', 'f_photo', 'f_video']);
    assert.equal(asInstructor.body.mediaAssets[1].credit, 'Photo: A. Person, CC BY 4.0');
  });

  test('an upload (data URL) is stored and a removal drops only that figure', async () => {
    const withUpload = [...figures().map((f) => (f.assetId === 'f_empty' ? { ...f, url: PNG } : f))];
    const up = await ctx.call('PATCH', `/lessons/${fx.lesson._id}`, { token: fx.tokens.admin, body: { mediaAssets: withUpload } });
    assert.equal(up.status, 200);
    assert.equal(up.body.mediaAssets[0].url, PNG);
    const seen = await ctx.call('GET', `/lessons/${fx.lesson._id}`, { token: fx.tokens.ana });
    assert.equal(seen.body.mediaAssets.length, 3, 'the filled figure now reaches students');

    const removed = await ctx.call('PATCH', `/lessons/${fx.lesson._id}`, { token: fx.tokens.admin, body: { mediaAssets: withUpload.filter((f) => f.assetId !== 'f_video') } });
    assert.deepEqual(removed.body.mediaAssets.map((a) => a.assetId), ['f_empty', 'f_photo']);
  });

  test('a url that is not allowed is refused and nothing changes', async () => {
    for (const url of ['javascript:alert(1)', 'https://example.com/a.jpg', 'data:text/html;base64,PGI+', '/images/../../etc/passwd.jpg']) {
      const r = await ctx.call('PATCH', `/lessons/${fx.lesson._id}`, { token: fx.tokens.admin, body: { mediaAssets: [{ assetId: 'x', type: 'image', title: 'x', url }] } });
      assert.equal(r.status, 400, url);
    }
    const bad = await ctx.call('PATCH', `/lessons/${fx.lesson._id}`, { token: fx.tokens.admin, body: { mediaAssets: [{ assetId: 'x', type: 'image', title: 'x', url: null, creditUrl: 'http://x' }] } });
    assert.equal(bad.status, 400, 'a credit link must be https');
    const still = await ctx.call('GET', `/lessons/${fx.lesson._id}`, { token: fx.tokens.admin });
    assert.deepEqual(still.body.mediaAssets.map((a) => a.assetId), ['f_empty', 'f_photo']);
  });

  test('permissions are unchanged: a student cannot change figures', async () => {
    const r = await ctx.call('PATCH', `/lessons/${fx.lesson._id}`, { token: fx.tokens.ana, body: { mediaAssets: [] } });
    assert.equal(r.status, 403);
    const anonymous = await ctx.call('GET', `/lessons/${fx.lesson._id}`);
    assert.equal(anonymous.status, 401);
  });
});

const live = () => [
  { _id: 'l1', moduleNumber: 2, lessonNumber: 1, title: 'Plant Pathology', mediaAssets: [{ assetId: 'asset_2_1_a', type: 'image', title: 'Symptoms and signs', caption: 'c', url: null, placeholderKey: 'leaf-spot' }] },
  { _id: 'l5', moduleNumber: 2, lessonNumber: 5, title: 'Disease Epidemiology', mediaAssets: [{ assetId: 'asset_2_4_a', type: 'image', title: 'Disease triangle', caption: 'c', url: null, placeholderKey: 'disease-triangle' }] },
];
const applyPlan = (lessons, plan) => lessons.map((l) => ({ ...l, mediaAssets: l.mediaAssets.map((a) => ({ ...a, ...(plan.find((r) => r.assetId === a.assetId && r.action === 'update')?.set ?? {}) })) }));

describe('lesson figure install', () => {
  test('sets only url, credit and creditUrl; a second run finds everything installed', () => {
    const plan = planFigureInstall(live());
    assert.deepEqual(plan.map((r) => r.action), ['update', 'update']);
    for (const r of plan) assert.deepEqual(Object.keys(r.set).sort(), ['credit', 'creditUrl', 'url']);
    assert.equal(plan[0].set.url, '/images/lessons/2/1-symptoms-and-signs.jpg');
    assert.ok(planFigureInstall(applyPlan(live(), plan)).every((r) => r.action === 'already'));
  });

  test('a renamed figure, a missing one and one an instructor already filled are left alone', () => {
    const lessons = live();
    lessons[0].mediaAssets[0].title = 'Leaf spots';
    lessons[1].mediaAssets[0].url = PNG;
    const plan = planFigureInstall(lessons);
    assert.equal(plan[0].action, 'title-mismatch');
    assert.equal(plan[1].action, 'keep-filled');
    assert.equal(planFigureInstall([])[0].action, 'missing');
  });

  test('restore puts back url, credit and creditUrl exactly as backed up', () => {
    const backup = { lessons: live() };
    const installed = applyPlan(live(), planFigureInstall(live()));
    const plan = planFigureRestore(installed, backup);
    assert.deepEqual(plan.map((r) => r.action), ['restore', 'restore']);
    assert.deepEqual(plan[0].set, { url: null });
    assert.deepEqual(plan[0].unset, { credit: '', creditUrl: '' });
    assert.ok(planFigureRestore(live(), backup).every((r) => r.action === 'already'));
  });

  test('the shipped files, credits and seed data agree', () => {
    const credits = readFigureCredits();
    const seedItems = seedLessons.flatMap((l) => (l.mediaAssets ?? []).map((a) => ({ where: a.assetId, ...a })));
    assert.deepEqual(checkFigures({ credits, items: seedItems }), []);
    for (const w of LESSON_FIGURES) {
      const a = seedItems.find((x) => x.assetId === w.assetId);
      assert.equal(a.url, w.url);
      assert.equal(a.credit, w.credit);
      assert.match(w.credit, /CC BY/);
    }
    const broken = checkFigures({ credits: [{ ...credits[0], licence: 'CC BY-NC 4.0' }], items: [{ where: 'x', url: credits[0] && `/images/lessons/${credits[0].file}` }, { where: 'y', url: '/images/lessons/9/nope.jpg' }] });
    assert.ok(broken.some((p) => /not allowed/.test(p)));
    assert.ok(broken.some((p) => /does not exist/.test(p)));
  });
});

describe('figures as rendered', () => {
  let vite;
  let mods;
  before(async () => {
    const require = createRequire(path.join(FRONTEND, 'package.json'));
    const { createServer } = await import(pathToFileURL(require.resolve('vite')).href);
    vite = await createServer({ root: FRONTEND, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false } });
    mods = {
      figures: await vite.ssrLoadModule('/src/components/common/lesson/LessonFigures.jsx'),
      manager: await vite.ssrLoadModule('/src/components/instructor/MediaManager.jsx'),
      toast: await vite.ssrLoadModule('/src/context/ToastContext.jsx'),
      react: await import(pathToFileURL(require.resolve('react')).href),
      statik: await import(pathToFileURL(require.resolve('react-dom/static')).href),
    };
  });
  after(async () => {
    await vite?.close();
  });

  const render = async (element) => {
    const { prelude } = await mods.statik.prerenderToNodeStream(element);
    let html = '';
    for await (const chunk of prelude) html += chunk;
    return html.replace(/<!-- -->/g, '');
  };

  test('students see real figures only, never a placeholder', async () => {
    const html = await render(mods.react.createElement(mods.figures.default, { items: figures() }));
    assert.match(html, /Figures and photos/);
    assert.match(html, /<img[^>]+src="\/images\/lessons\/2\/1-symptoms-and-signs.jpg"[^>]+alt="Leaf spot"/);
    assert.match(html, /loading="lazy"/);
    // The credit waits behind the small (i) button; no credit line stands under the photo.
    assert.match(html, /aria-label="About this picture: Leaf spot"/);
    assert.doesNotMatch(html, /Photo: A\. Person/);
    // The video waits in the player (nothing loads from YouTube before Play).
    assert.match(html, /lesson-figcard--video-link/);
    assert.doesNotMatch(html, /Empty slot|placeholder/i);
  });

  test('the section is gone when no figure has a picture', async () => {
    const html = await render(mods.react.createElement(mods.figures.default, { items: [figures()[0], { ...figures()[1], url: '  ' }] }));
    assert.equal(html, '');
  });

  test('the instructor sees every figure, and an empty one says it is not shown to students', async () => {
    const h = mods.react.createElement;
    const lesson = { _id: 'l1', mediaAssets: figures() };
    const html = await render(h(mods.toast.ToastProvider, null, h(mods.manager.default, { lesson, onChanged() {}, uploadOpen: false, onUploadOpenChange() {} })));
    assert.match(html, /Figures and photos/);
    assert.match(html, /Add pictures or videos that help students understand this lesson\./);
    assert.equal((html.match(/Not shown to students until you add a photo/g) ?? []).length, 1);
    assert.match(html, /Add photo/);
    assert.match(html, /Add a figure/);
    assert.match(html, /Photo credit \(optional\)/);
    assert.match(html, /aria-label="Move up"/);
    assert.equal((html.match(/>Remove</g) ?? []).length, 3);
  });
});
