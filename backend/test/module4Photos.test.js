/**
 * Module 4 photo labelling content: every ready round has a real photo of the
 * right size, a credit with an allowed licence, and points on the photo that
 * are far enough apart for a finger; every Module 4 labelling mission has at
 * least 3 ready rounds (so it switches to photos). And an attempt started
 * before a level was updated is refused with a clear 409, never checked or
 * scored against rounds it never showed.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, beforeEach, describe, test } from 'node:test';
import { buildLabellingMission, crowdedPoints, isAllowedLicence, loadLabellingModule, STATES } from '../utils/labellingContent.js';
import { ageSession, seedFixture, startTestServer } from './helpers.js';
import { SAMPLE } from './labellingSample.js';

const mod = loadLabellingModule('module-4');
const ready = Object.values(mod.rounds).filter((r) => r.state === STATES.READY);

describe('Module 4 photo content', () => {
  test('the folder has no problems and every listed mission has at least 3 ready rounds', () => {
    assert.deepEqual(mod.problems, []);
    for (const entry of mod.manifest.missions) {
      const built = buildLabellingMission(mod, entry);
      assert.ok(built.scenarioData, `level ${entry.level} switches to photos (ready: ${built.ready.length})`);
      assert.ok(built.ready.length >= 3);
      for (const r of built.scenarioData.rounds) assert.ok(r.width > 0 && r.height > 0, `${r.id} carries the photo size`);
    }
  });

  test('every ready round: a JPG of 1600 to 1800 px, under 400 KB, credited with an allowed licence', () => {
    assert.ok(ready.length >= 15, `ready rounds: ${ready.length}`);
    for (const r of ready) {
      const long = Math.max(r.image.width, r.image.height);
      assert.ok(long >= 1600 && long <= 1800, `${r.id}: ${long} px`);
      assert.ok(r.image.bytes < 400 * 1024, `${r.id}: ${r.image.bytes} bytes`);
      const c = mod.credits[r.data.photo];
      assert.ok(c, `${r.id} has a credit`);
      assert.ok(isAllowedLicence(c.license), `${r.id}: ${c.license}`);
      for (const k of ['author', 'source', 'licenseUrl', 'original']) assert.ok(c[k], `${r.id} credit has ${k}`);
      assert.ok(r.data.credit && r.data.license, `${r.id} shows its credit in the game`);
    }
  });

  test('points are on the photo and far enough apart for a finger', () => {
    for (const r of ready) {
      for (const l of r.data.labels) assert.ok(l.x >= 0 && l.x <= 100 && l.y >= 0 && l.y <= 100, `${r.id}/${l.id}`);
      assert.deepEqual(crowdedPoints(r.data.labels, r.image), [], r.id);
    }
  });

  test('round texts have no long dashes', () => {
    for (const r of ready) {
      const text = JSON.stringify([r.data.title, r.data.intro, r.data.labels, r.data.decoys]);
      assert.ok(!/[–—]/.test(text), r.id);
    }
  });

  test('the licence rule: CC0, public domain, CC BY and CC BY-SA only', () => {
    for (const ok of ['CC0', 'Public domain', 'CC BY 2.0', 'CC BY-SA 4.0', 'CC BY 3.0', 'Public Domain Mark 1.0']) assert.ok(isAllowedLicence(ok), ok);
    for (const no of ['CC BY-NC 4.0', 'CC BY-ND 2.0', 'CC BY-NC-SA 3.0', 'All rights reserved', '', 'GFDL']) assert.ok(!isAllowedLicence(no), no);
  });

  test('credits.json lists only photos that exist', () => {
    for (const file of Object.keys(mod.credits)) assert.ok(fs.existsSync(path.join(mod.dir, file)), file);
  });
});

describe('an attempt started before the level was updated', () => {
  let ctx;
  let fx;
  let mission;
  before(async () => {
    ctx = await startTestServer();
  });
  after(async () => {
    await ctx?.stop();
  });
  beforeEach(async () => {
    await Promise.all(Object.values(ctx.models).filter((m) => m?.deleteMany).map((m) => m.deleteMany({})));
    fx = await seedFixture(ctx);
    mission = await ctx.models.Mission.create({ lessonId: fx.lesson._id, levelNumber: 2, maxXP: 200, gameType: 'photo-labelling', scenarioData: SAMPLE });
  });

  test('is refused with 409 "please start again" on check, hint and submit, and records nothing', async () => {
    const started = await ctx.call('POST', '/missionAttempts/start', { token: fx.tokens.ana, body: { missionId: mission._id } });
    assert.equal(started.status, 201);
    await ageSession(ctx.models, started.body.attemptId);
    // The level is updated: new rounds with other labels (as the photo install does).
    const updated = structuredClone(SAMPLE);
    updated.rounds = updated.rounds.map((r) => ({ ...r, id: `${r.id}-photo`, labels: r.labels.map((l) => ({ ...l, id: `${l.id}-new` })) }));
    await ctx.models.Mission.updateOne({ _id: mission._id }, { $set: { scenarioData: updated } });

    const roundId = updated.rounds[0].id;
    const check = await ctx.call('POST', `/missionAttempts/${started.body.attemptId}/check`, { token: fx.tokens.ana, body: { roundId, placements: { b1: 'x' } } });
    assert.equal(check.status, 409, JSON.stringify(check.body));
    assert.equal(check.body.code, 'attempt_invalid');
    assert.match(check.body.message, /updated while you were playing/);
    const hint = await ctx.call('POST', `/missionAttempts/${started.body.attemptId}/hint`, { token: fx.tokens.ana, body: { roundId } });
    assert.equal(hint.status, 409);
    const submit = await ctx.call('POST', '/missionAttempts', { token: fx.tokens.ana, body: { attemptId: started.body.attemptId, studentId: fx.ana._id, missionId: mission._id, answers: { rounds: {} }, timeSpentSeconds: 90 } });
    assert.equal(submit.status, 409, JSON.stringify(submit.body));
    assert.equal(submit.body.code, 'attempt_invalid');
    assert.equal(await ctx.models.MissionAttempt.countDocuments({ missionId: mission._id }), 0);

    // Starting again works on the new rounds.
    const again = await ctx.call('POST', '/missionAttempts/start', { token: fx.tokens.ana, body: { missionId: mission._id } });
    assert.equal(again.status, 201);
    assert.ok(again.body.labelling.cards[roundId]);
  });
});
