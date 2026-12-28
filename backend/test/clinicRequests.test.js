// Module 2 Plant Clinic: every level shows 4 clearly different plants, and every
// request describes exactly one of them (the crop it names and all the symptoms
// it describes). The answer key points at that same plant.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { publicClinic } from '../utils/plantClinic.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/plant-clinic/module-2.json'), 'utf8'));

/** The shelf plants that fit a request's description. */
const fits = (level, match) =>
  level.plants.filter((p) => p.crop === match.crop && match.symptoms.every((s) => (p.diagnosis?.symptoms ?? []).includes(s)));

describe('Plant Clinic shelves and requests (Module 2)', () => {
  content.levels.forEach((level, i) => {
    test(`Level ${i + 1}: 4 plants, each a different crop`, () => {
      assert.equal(level.plants.length, 4);
      const crops = level.plants.map((p) => p.crop);
      assert.equal(new Set(crops).size, 4, `two plants of the same crop: ${crops.join(', ')}`);
      assert.equal(new Set(level.plants.map((p) => p.id)).size, 4, 'plant ids repeat');
    });

    test(`Level ${i + 1}: every request matches exactly one shelf plant, the answer`, () => {
      assert.ok(level.requests.length >= 1);
      for (const q of level.requests) {
        const m = q.requestMatch;
        assert.ok(m && m.crop && Array.isArray(m.symptoms) && m.symptoms.length, `${q.id}: requestMatch missing`);
        const found = fits(level, m).map((p) => p.id);
        assert.deepEqual(found, [q.answer.plantId], `${q.id}: plants fitting the description: ${found.join(', ') || 'none'}`);
        assert.equal(m.plantId, q.answer.plantId, `${q.id}: requestMatch and answer disagree`);
        const target = level.plants.find((p) => p.id === m.plantId);
        assert.equal(target.diagnosis.status, 'sick', `${q.id}: the answer plant must be sick`);
        // The clue comes first: the first sentence names the crop.
        const first = q.text.split(/(?<=[.?!])\s/)[0].toLowerCase();
        const word = { bean: 'bean', peanut: 'peanut' }[m.crop] ?? m.crop;
        assert.ok(first.includes(word), `${q.id}: the first sentence does not name the crop (${m.crop})`);
      }
    });

    test(`Level ${i + 1}: the request match never reaches the student's browser`, () => {
      const pub = JSON.stringify(publicClinic(level));
      assert.ok(!pub.includes('requestMatch'));
      assert.ok(!pub.includes('"answer"'));
    });
  });
});
