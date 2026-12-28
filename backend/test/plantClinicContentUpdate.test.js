// The live data script for the Module 2 Plant Clinic (scripts/update-plant-clinic-content.js),
// on an in-memory database: dry run first, a backup before writing, a second run
// with nothing to change, attempts never touched, a restore, and only the live
// AgriCore database accepted (the host is read without the password).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { startTestServer } from './helpers.js';
import { applyContentUpdate, contentErrors, hostOf, isLiveTarget, planContentUpdate, restoreContentBackup } from '../scripts/lib/plantClinicContentUpdate.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CONTENT = JSON.parse(fs.readFileSync(path.resolve(HERE, '../content/plant-clinic/module-2.json'), 'utf8'));

let ctx;
before(async () => {
  ctx = await startTestServer();
});
after(async () => {
  await ctx?.stop();
});

describe('update-plant-clinic-content', () => {
  test('only the live AgriCore database, and the host is read without the password', () => {
    assert.equal(hostOf('mongodb+srv://user:secret@cluster0.yr9hbuy.mongodb.net/agricore_db?retryWrites=true'), 'cluster0.yr9hbuy.mongodb.net');
    assert.equal(hostOf('mongodb://127.0.0.1:27017/test'), '127.0.0.1');
    assert.equal(isLiveTarget('cluster0.yr9hbuy.mongodb.net', 'agricore_db'), true);
    assert.equal(isLiveTarget('cluster0.yr9hbuy.mongodb.net', 'agricore_test'), false);
    assert.equal(isLiveTarget('other.mongodb.net', 'agricore_db'), false);
    assert.deepEqual(contentErrors(CONTENT), []);
  });

  test('dry run, backup then write, nothing to change the second time, attempts kept, restore', async () => {
    const { Module, Lesson, Mission, MissionAttempt, User } = ctx.models;
    const mod = await Module.create({ moduleNumber: 2, title: 'Plant Pathology', gameType: 'plant-clinic' });
    const lessons = await Lesson.create(CONTENT.lessonNumbers.map((n) => ({ moduleId: mod._id, lessonNumber: n, title: `Topic ${n}` })));
    // The levels as they were before: 6 or more plants, a "Likely cause" era level (no look-for lines).
    const old = structuredClone(CONTENT.levels).map((l) => {
      l.plants = [...l.plants, { ...structuredClone(l.plants[l.plants.length - 1]), id: 'p99', tag: 'Old extra plant' }];
      for (const p of l.plants) delete p.lookFor;
      return l;
    });
    const missions = await Mission.create(lessons.map((les, i) => ({ lessonId: les._id, levelNumber: i + 1, maxXP: 150, gameType: 'plant-clinic', scenarioData: old[i] })));
    const student = await User.create({ role: 'student', firstName: 'Ana', lastName: 'T', email: 'ana-clinic@example.test', passwordHash: 'x', schoolId: '2026-0001' });
    await MissionAttempt.create({ studentId: student._id, missionId: missions[0]._id, score: 80, isPassed: true, xpEarned: 120, timeSpentSeconds: 300, answers: { pages: { p99: { status: 'healthy', cause: null } } } });
    const models = ctx.models;

    const dry = await planContentUpdate(models, CONTENT);
    assert.equal(dry.changes, true);
    assert.equal(dry.lines.filter((l) => /update ".*": plants 5 to 4/.test(l)).length, 5, dry.lines.join('\n'));
    assert.equal(JSON.stringify((await Mission.findById(missions[0]._id).lean()).scenarioData), JSON.stringify(old[0]), 'a dry run writes nothing');

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clinic-update-'));
    const { file, done } = await applyContentUpdate(models, dry, { backupDir: dir });
    assert.ok(fs.existsSync(file), 'a backup first');
    assert.equal(done.filter((d) => d.result === 'converted').length, 5);
    const now = await Mission.findById(missions[0]._id).lean();
    assert.equal(now.scenarioData.plants.length, 4);
    assert.equal(String(now._id), String(missions[0]._id), 'same mission: attempts stay linked');

    const again = await planContentUpdate(models, CONTENT);
    assert.equal(again.changes, false, 'a second run finds nothing to change');
    assert.ok(again.lines.every((l) => /is up to date/.test(l)));
    const attempts = await MissionAttempt.find({ missionId: missions[0]._id }).lean();
    assert.equal(attempts.length, 1, 'the stored attempt is kept');
    assert.equal(attempts[0].score, 80);
    assert.equal(attempts[0].xpEarned, 120);

    const backup = JSON.parse(fs.readFileSync(file, 'utf8'));
    const restoreDry = await restoreContentBackup(models, backup, { apply: false });
    assert.equal(restoreDry.changed, 5);
    await restoreContentBackup(models, backup, { apply: true });
    assert.equal((await Mission.findById(missions[0]._id).lean()).scenarioData.plants.length, 5);
    const restoreAgain = await restoreContentBackup(models, backup, { apply: true });
    assert.equal(restoreAgain.changed, 0);
    assert.match(restoreAgain.lines.join('\n'), /Nothing to change/);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
