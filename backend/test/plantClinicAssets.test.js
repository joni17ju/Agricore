// Unit 5 of the quality pass: the Plant Clinic photos on the live levels
// (scripts/update-plant-clinic-assets.js) and what the Stem & Roots photos show.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { startTestServer } from './helpers.js';
import { applyAssetUpdate, planAssetUpdate } from '../scripts/lib/plantClinicAssets.js';
import { planClinicInstall } from '../scripts/lib/plantClinicInstall.js';
import { applyToolUse } from '../utils/plantClinic.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const read = (f) => JSON.parse(fs.readFileSync(path.resolve(HERE, '../content/plant-clinic', f), 'utf8'));
const CONTENT = read('module-2.json');
const MANIFEST = read('photos-manifest.json');

let ctx;
before(async () => { ctx = await startTestServer(); });
after(async () => { await ctx?.stop(); });

describe('Stem & Roots in every level', () => {
  test('no level has a use limit, and the tool answers for every plant again and again', () => {
    for (const level of CONTENT.levels) {
      assert.ok(!('stem' in (level.toolLimits ?? {})), `${level.title}: Stem & Roots has a limit`);
      // An old level that still has the limit must not block the tool either.
      const data = { ...level, toolLimits: { ...level.toolLimits, stem: 1 } };
      let usage = { uses: {}, seen: {} };
      for (let round = 0; round < 3; round += 1) {
        for (const p of level.plants) {
          const r = applyToolUse(data, usage, p.id, 'stem');
          assert.equal(r.ok, true, `${level.title} ${p.tag}: ${r.error}`);
          usage = r.record;
        }
      }
    }
  });

  test('every plant has a stem photo that shows roots; only the two cut-stem wilts show the inside of the stem', () => {
    const cut = [];
    for (const level of CONTENT.levels) {
      for (const p of level.plants) {
        const entry = MANIFEST.files[path.basename(p.photos.stem.src, '.webp')];
        if (entry.rootsVisible !== true) cut.push(p.diagnosis.disease);
      }
    }
    assert.deepEqual(cut.sort(), ['bacterial-wilt', 'fusarium-wilt']);
  });
});

test('update-plant-clinic-assets: dry plan, write, nothing the second time; only photos and the stem limit change', async () => {
  const { Module, Lesson, Mission } = ctx.models;
  const module = await Module.create({ moduleNumber: 2, title: 'Plant Pathology', gameType: 'plant-clinic' });
  const lessons = await Lesson.create(CONTENT.lessonNumbers.map((n) => ({ moduleId: module._id, lessonNumber: n, title: `Topic ${n}` })));
  const old = structuredClone(CONTENT.levels).map((l) => {
    l.toolLimits = { ...l.toolLimits, stem: 2 };
    for (const p of l.plants) {
      for (const v of ['plant', 'thumb', 'stem']) p.photos[v] = { ...p.photos[v], src: '/images/inspection/module-2/c/0c7a39be.webp' };
      for (const c of p.photos.credits) if (c.view !== 'leaf') c.author = 'Old author';
    }
    l.introduction = 'Changed by the instructor';
    return l;
  });
  await Mission.create(lessons.map((les, i) => ({ lessonId: les._id, levelNumber: i + 1, maxXP: 150, gameType: 'plant-clinic', scenarioData: old[i] })));
  const plan = async () => {
    const missions = await Mission.find({}).lean();
    const { rows } = planClinicInstall({ module, lessons, missions, levels: CONTENT.levels, lessonNumbers: CONTENT.lessonNumbers });
    return planAssetUpdate({ missions, levels: CONTENT.levels, rows });
  };
  const first = await plan();
  assert.ok(first.every((r) => !r.problem && r.changes.length === 17), JSON.stringify(first.map((r) => r.problem ?? r.changes.length)));
  assert.equal((await Mission.findOne({ levelNumber: 1 }).lean()).scenarioData.toolLimits.stem, 2, 'planning writes nothing');
  assert.ok((await applyAssetUpdate(Mission, first)).every((d) => d.written));
  const now = await Mission.findOne({ levelNumber: 1 }).lean();
  assert.deepEqual(now.scenarioData.plants[0].photos.stem, CONTENT.levels[0].plants[0].photos.stem);
  assert.ok(!('stem' in (now.scenarioData.toolLimits ?? {})));
  assert.equal(now.scenarioData.introduction, 'Changed by the instructor', 'the instructor text stays');
  assert.deepEqual(now.scenarioData.plants[0].diagnosis, CONTENT.levels[0].plants[0].diagnosis);
  assert.ok((await plan()).every((r) => r.changes.length === 0), 'a second run changes nothing');

  await Mission.updateOne({ levelNumber: 2 }, { $pull: { 'scenarioData.plants': { id: CONTENT.levels[1].plants[0].id } } });
  assert.match((await plan())[1].problem, /not on the level/, 'other plants: it stops');
});
