/**
 * "Review scenarios" is gone from the student screens: no text, no second
 * section on the level map, no review label on a level. Levels of another
 * game type stay on the one path (nothing deleted, gating unchanged).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { orderModuleMissionLevels } from '../../frontend/src/utils/curriculum.js';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../frontend/src');

describe('no Review scenarios', () => {
  test('no client file says "Review scenario(s)" or keeps the review section styles', () => {
    const hits = [];
    const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).forEach((e) => {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(jsx?|css)$/.test(e.name) && /review scenario|level-map--review|level-stop\.is-review|kind === 'review' \? ' ·/i.test(fs.readFileSync(p, 'utf8'))) hits.push(path.relative(SRC, p));
    });
    walk(SRC);
    assert.deepEqual(hits, []);
  });

  test('a level of another game type stays on the same path, after the main levels', () => {
    const module = { _id: 'm1', moduleNumber: 1, gameType: 'decision-making' };
    const lessons = [{ _id: 'l1', lessonNumber: 1, title: 'One' }];
    const missions = [
      { _id: 'a', lessonId: 'l1', levelNumber: 1, gameType: 'population-sim', isPublished: true, scenarioData: { title: 'Other game' } },
      { _id: 'b', lessonId: 'l1', levelNumber: 2, gameType: 'decision-making', isPublished: true, scenarioData: { title: 'Main' } },
    ];
    const levels = orderModuleMissionLevels(module, lessons, missions);
    assert.equal(levels.length, 2);
    assert.deepEqual(levels.map((l) => l.position), [1, 2]);
    assert.ok(!levels.some((l) => l.kind === 'review'));
  });
});
