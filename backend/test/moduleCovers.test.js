/**
 * Module cover photos (scripts/lib/moduleCovers.js, install-module-covers.js):
 * the install plan writes only coverImage and description, is idempotent,
 * leaves a renamed module and an uploaded cover alone, restores exactly; the
 * shipped files, credits and seed data agree.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import { ALLOWED_LICENCE, COVER_DIR, MODULE_COVERS, NO_ATTRIBUTION_LICENCE, checkCovers, imageSize, planCoverInstall, planCoverRestore, readCredits } from '../scripts/lib/moduleCovers.js';
import seedModules from '../../frontend/src/data/modules.js';

const before = () => [
  { _id: 'a1', moduleNumber: 1, title: 'Introduction to Crop Protection', gameType: 'decision-making', coverImage: null },
  { _id: 'a2', moduleNumber: 2, title: 'Plant Pathology', gameType: 'identification' },
  { _id: 'a3', moduleNumber: 3, title: 'Agricultural Entomology', gameType: 'matching' },
  { _id: 'a4', moduleNumber: 4, title: 'Weed Science', gameType: 'drag-and-drop' },
  { _id: 'a5', moduleNumber: 5, title: 'Integrated Pest Management', gameType: 'strategy-management' },
];
const applyPlan = (modules, plan) => modules.map((m) => ({ ...m, ...(plan.find((r) => r._id === m._id && r.action === 'update')?.set ?? {}) }));

describe('module cover install', () => {
  test('sets only coverImage (all five) and description (Modules 2 and 3); a second run finds everything installed', () => {
    const plan = planCoverInstall(before());
    assert.deepEqual(plan.map((r) => r.action), ['update', 'update', 'update', 'update', 'update']);
    for (const r of plan) {
      assert.deepEqual(Object.keys(r.set).filter((k) => !['coverImage', 'description'].includes(k)), [], 'no other field');
      assert.equal(r.set.coverImage, `/images/modules/module-${r.moduleNumber}-cover.${[1, 4, 5].includes(r.moduleNumber) ? 'webp' : 'jpg'}`);
    }
    assert.equal(plan[1].set.description, "Inspect each client's plant with tools, then diagnose healthy or sick and name the cause.");
    assert.equal(plan[2].set.description, "Find the pest's body parts with the hand lens, use the key to name it, and beat the clock for bonus XP.");
    for (const n of [0, 3, 4]) assert.equal(plan[n].set.description, undefined, 'other descriptions are kept');
    const after = applyPlan(before(), plan);
    assert.ok(planCoverInstall(after).every((r) => r.action === 'already'));
  });

  test('a module with another title, a missing module and an uploaded cover are left alone', () => {
    const modules = before();
    modules[3].title = 'Weeds';
    modules[0].coverImage = 'data:image/jpeg;base64,AAAA';
    const plan = planCoverInstall(modules.filter((m) => m.moduleNumber !== 5));
    assert.equal(plan[0].action, 'already', 'module 1 keeps its uploaded cover');
    assert.match(plan[0].notes.join(), /uploaded/);
    assert.equal(plan[3].action, 'title-mismatch');
    assert.deepEqual(plan[3].set, {});
    assert.equal(plan[4].action, 'missing');
  });

  test('restore puts back coverImage and description exactly as backed up', () => {
    const backup = { modules: before() };
    const after = applyPlan(before(), planCoverInstall(before()));
    const plan = planCoverRestore(after, backup);
    assert.equal(plan[0].action, 'restore');
    assert.deepEqual(plan[0].set, { coverImage: null });
    assert.deepEqual(plan[1].unset, { coverImage: '', description: '' }, 'fields the module did not have are removed');
    assert.ok(planCoverRestore(before(), backup).every((r) => r.action === 'already'));
  });
});

describe('module cover files and credits', () => {
  const credits = readCredits();

  test('every module has its photo (1920 px, under 400 KB, 16:9), its 640 px copy and an allowed licence', () => {
    assert.deepEqual(checkCovers({ credits }), []);
    for (const w of MODULE_COVERS) {
      const name = path.basename(w.coverImage);
      assert.deepEqual(imageSize(fs.readFileSync(path.join(COVER_DIR, name))), { width: 1920, height: 1080 }, name);
      assert.deepEqual(imageSize(fs.readFileSync(path.join(COVER_DIR, name.replace(/\.(jpg|webp)$/, '-sm.$1')))), { width: 640, height: 360 });
    }
    for (const c of credits) assert.match(c.licence, ALLOWED_LICENCE);
    for (const bad of ['CC BY-NC 4.0', 'CC BY-ND 4.0', 'CC BY-NC-SA 2.0', 'All rights reserved']) assert.doesNotMatch(bad, ALLOWED_LICENCE, bad);
  });

  test('the checker reports a missing credit, a wrong licence and a database path that differs', () => {
    const broken = credits.filter((c) => c.module !== 2).map((c) => (c.module === 3 ? { ...c, licence: 'CC BY-NC 2.0' } : c));
    const problems = checkCovers({ credits: broken, stored: { 1: '/images/modules/module-1-cover.webp', 2: null, 3: 'data:image/png;base64,AA', 4: '/images/modules/module-4-cover.webp', 5: '/images/modules/module-5-cover.webp' } });
    assert.ok(problems.some((p) => /Module 2: no entry/.test(p)));
    assert.ok(problems.some((p) => /Module 3: licence "CC BY-NC 2.0"/.test(p)));
    assert.ok(problems.some((p) => /Module 2: the database has coverImage null/.test(p)));
    assert.ok(!problems.some((p) => /Module 3: the database/.test(p)), 'an uploaded cover is accepted');
  });

  test('the seed data keeps the covers and the new descriptions after a re-seed', () => {
    for (const w of MODULE_COVERS) {
      const m = seedModules.find((x) => x.moduleNumber === w.moduleNumber);
      assert.equal(m.title, w.title);
      assert.equal(m.coverImage, w.coverImage);
      if (w.description) assert.equal(m.description, w.description);
      else assert.equal(m.description, undefined);
    }
  });

  test('the cards and the module page use the cover, its alt text, the shade and the module description', () => {
    const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
    const map = read('../../frontend/src/components/student/CourseMap.jsx');
    assert.match(map, /alt=\{moduleCoverAlt\(module\)\}/);
    assert.match(map, /width="1920"\s+height="1080"/);
    assert.match(map, /loading=\{eager \? 'eager' : 'lazy'\}/);
    assert.match(map, /module-card__shade/);
    assert.match(map, /moduleDescription\(module\)/);
    assert.match(read('../../frontend/src/pages/student/ModuleDetailPage.jsx'), /--module-cover/);
    assert.match(read('../models/Module.js'), /description: \{ type: String, default: null/);
  });
});

describe('cover photos that need no credit (2026-12-28)', () => {
  const credits = readCredits();
  const OLD = { 1: 'Øyvind Holmstad', 4: 'Josef Schlaghecken', 5: 'Hedwig Storch' };

  test('every cover is CC0 or public domain and marked "attribution not required"', () => {
    for (const c of credits) {
      assert.match(c.licence, NO_ATTRIBUTION_LICENCE, c.file);
      assert.equal(c.attributionRequired, false, c.file);
      assert.match(c.attribution, /Attribution not required/);
    }
  });

  test('Modules 1, 4 and 5 use new WebP covers (1920 x 1080 under 400 KB, 640 x 360 copy) and keep the old credit as history', () => {
    for (const n of [1, 4, 5]) {
      const c = credits.find((x) => x.module === n);
      assert.equal(c.file, `module-${n}-cover.webp`);
      const buf = fs.readFileSync(path.join(COVER_DIR, c.file));
      assert.ok(buf.length <= 400 * 1024 && buf.length >= 60 * 1024, `${c.file} is ${buf.length} bytes`);
      assert.deepEqual(imageSize(buf), { width: 1920, height: 1080 });
      assert.deepEqual(imageSize(fs.readFileSync(path.join(COVER_DIR, c.sm))), { width: 640, height: 360 });
      assert.ok(c.photo.length > 20, 'alt text');
      assert.equal(c.history[0].author, OLD[n]);
      assert.match(c.history[0].licence, /^CC BY/);
      assert.equal(fs.existsSync(path.join(COVER_DIR, `module-${n}-cover.jpg`)), false, 'old photo is out of the bundle');
      assert.equal(fs.existsSync(path.join(COVER_DIR, `module-${n}-cover-sm.jpg`)), false);
    }
  });
});
