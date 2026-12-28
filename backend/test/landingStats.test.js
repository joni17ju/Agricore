// The home page "about" block: new text, and the three counts come from the data.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { seedFixture, startTestServer } from './helpers.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

let ctx;
before(async () => { ctx = await startTestServer(); });
after(async () => { await ctx?.stop(); });

test('GET /api/public/stats counts live modules, published mission levels and badges, without sign in', async () => {
  const { models } = ctx;
  const fx = await seedFixture(ctx);
  const { Module, Lesson, Mission } = models;
  // A second published module with two levels, one of them unpublished.
  const m2 = await Module.create({ moduleNumber: 2, title: 'Second', gameType: 'decision-making' });
  const l2 = await Lesson.create({ moduleId: m2._id, lessonNumber: 1, title: 'L2' });
  const level = { maxXP: 100, scenarioData: { title: 'x', scenarios: [] } };
  await Mission.create([{ lessonId: l2._id, levelNumber: 1, ...level }, { lessonId: l2._id, levelNumber: 2, isPublished: false, ...level }]);
  // An archived module: neither it nor its levels count.
  const m3 = await Module.create({ moduleNumber: 3, title: 'Hidden', gameType: 'decision-making', isArchived: true });
  const l3 = await Lesson.create({ moduleId: m3._id, lessonNumber: 1, title: 'L3' });
  await Mission.create({ lessonId: l3._id, levelNumber: 1, ...level });
  assert.ok(fx.mission);

  const { BADGES } = await import('../constants/badges.js');
  const res = await ctx.call('GET', '/public/stats');
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { modules: 2, missionLevels: 2, badges: BADGES.length });
});

test('the about block shows the new text and the counts from the API, not typed numbers', () => {
  const src = read('frontend/src/pages/LandingPage.jsx');
  assert.ok(src.includes('Learn at your own pace.'));
  assert.ok(src.includes('Lessons, missions and badges that help you understand Principles of Crop Protection I.'));
  for (const old of ['Study smarter', 'XP for every attempt', 'for every attempt', 'actually', 'game you want to play', 'hands-on', 'BS Agriculture']) {
    assert.ok(!src.includes(old), `old or banned text: ${old}`);
  }
  assert.ok(!/LandingStat value=\{\d+\}/.test(src), 'no hand typed count');
  assert.match(src, /getPublicStats\(\)/);
  assert.match(src, /\['missionLevels', 'mission levels'\]/);
  assert.match(src, /LandingStatSkeleton/);
  assert.match(read('frontend/src/services/publicStatsService.js'), /api\.get\('\/public\/stats'\)/);
});
