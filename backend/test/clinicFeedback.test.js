/**
 * Plant Clinic friendly feedback: one circle on a leaf is checked as found,
 * closer or miss (only after Closer Inspection, and it saves nothing), and
 * the spot hint shows where to look (one of the level's hints, same cost).
 * The browser's copy of the rules gives the same answers as the server's.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { after, before, beforeEach, describe, test } from 'node:test';
import { ageSession, seedFixture, startTestServer } from './helpers.js';
import { checkClinicMark, clinicRules, spotHintFor } from '../utils/plantClinic.js';
import * as browserRules from '../../frontend/src/utils/plantClinic.js';

const CONTENT = JSON.parse(fs.readFileSync(new URL('../content/plant-clinic/module-2.json', import.meta.url), 'utf8'));
const L1 = CONTENT.levels[0];

// A small level of our own: one sick plant with a big spot and a small one that needs 2x, one healthy plant.
const LEVEL = {
  plants: [
    { id: 'a', tag: 'A', art: { spots: [{ id: 'h1', x: 30, y: 30, r: 10, minZoom: 1 }, { id: 'h2', x: 75, y: 75, r: 8, minZoom: 2 }] }, diagnosis: { status: 'sick' } },
    { id: 'b', tag: 'B', art: { spots: [] }, diagnosis: { status: 'healthy' } },
  ],
};
const seen = { seen: { 'a:scope': true, 'b:scope': true } };

describe('Plant Clinic feedback rules', () => {
  test('found on a spot at its zoom, closer below it, miss elsewhere; refused before Closer Inspection', () => {
    for (const rules of [{ checkClinicMark }, browserRules]) {
      assert.equal(rules.checkClinicMark(LEVEL, seen, 'a', { x: 31, y: 29, zoom: 1 }).result, 'found');
      assert.equal(rules.checkClinicMark(LEVEL, seen, 'a', { x: 75, y: 76, zoom: 1 }).result, 'closer');
      assert.equal(rules.checkClinicMark(LEVEL, seen, 'a', { x: 75, y: 76, zoom: 2.5 }).result, 'found');
      assert.equal(rules.checkClinicMark(LEVEL, seen, 'a', { x: 5, y: 95, zoom: 4 }).result, 'miss');
      assert.equal(rules.checkClinicMark(LEVEL, seen, 'b', { x: 50, y: 50, zoom: 4 }).result, 'miss');
      assert.equal(rules.checkClinicMark(LEVEL, {}, 'a', { x: 31, y: 29, zoom: 1 }).ok, false, 'needs Closer Inspection first');
      assert.equal(rules.checkClinicMark(LEVEL, seen, 'zz', { x: 31, y: 29, zoom: 1 }).ok, false, 'unknown plant');
      assert.equal(rules.checkClinicMark(LEVEL, seen, 'a', { x: 'left', y: 29 }).ok, false, 'bad mark');
    }
  });

  test('the spot hint goes through the symptoms in turn; a healthy leaf gets a plain tip', () => {
    for (const rules of [{ spotHintFor }, browserRules]) {
      const first = rules.spotHintFor(LEVEL, seen, 'a');
      assert.deepEqual([first.ok, first.key, first.spot.x, first.spot.y, first.spot.zoom], [true, 'a:h1', 30, 30, 1]);
      const second = rules.spotHintFor(LEVEL, { ...seen, spotHints: ['a:h1'] }, 'a');
      assert.deepEqual([second.key, second.spot.zoom], ['a:h2', 2]);
      assert.match(second.text, /zoom in/);
      const healthy = rules.spotHintFor(LEVEL, seen, 'b');
      assert.deepEqual([healthy.ok, healthy.spot], [true, null]);
      assert.match(healthy.text, /Not every leaf/);
      assert.equal(rules.spotHintFor(LEVEL, {}, 'a').ok, false, 'needs Closer Inspection first');
    }
  });
});

let ctx;
let fx;
describe('Plant Clinic feedback on the server', () => {
  before(async () => {
    ctx = await startTestServer();
  });
  after(async () => {
    await ctx?.stop();
  });
  beforeEach(async () => {
    await Promise.all(Object.values(ctx.models).filter((m) => m?.deleteMany).map((m) => m.deleteMany({})));
    fx = await seedFixture(ctx, { missionFields: { maxXP: 150, gameType: 'plant-clinic', scenarioData: L1 } });
  });
  const begin = async () => {
    const r = await ctx.call('POST', '/missionAttempts/start', { token: fx.tokens.ana, body: { missionId: fx.mission._id } });
    await ageSession(ctx.models, r.body.attemptId);
    return r.body.attemptId;
  };
  const use = (id, plantId) => ctx.call('POST', `/missionAttempts/${id}/clinic/tool`, { token: fx.tokens.ana, body: { plantId, tool: 'scope' } });
  const mark = (id, plantId, m) => ctx.call('POST', `/missionAttempts/${id}/clinic/mark`, { token: fx.tokens.ana, body: { plantId, ...m } });
  const sick = L1.plants.find((p) => p.diagnosis.status !== 'healthy' && p.art.spots.length);
  const healthy = L1.plants.find((p) => p.diagnosis.status === 'healthy');

  test('a circle is checked (found or miss) only after Closer Inspection, and nothing is saved', async () => {
    const id = await begin();
    const s = sick.art.spots[0];
    const early = await mark(id, sick.id, { x: s.x, y: s.y, zoom: 4 });
    assert.equal(early.status, 400);
    await use(id, sick.id);
    await use(id, healthy.id);
    const before = await ctx.models.MissionSession.findById(id).lean();
    const found = await mark(id, sick.id, { x: s.x, y: s.y, zoom: 4 });
    assert.deepEqual([found.status, found.body.result], [200, 'found']);
    const miss = await mark(id, healthy.id, { x: 50, y: 50, zoom: 4 });
    assert.deepEqual([miss.status, miss.body.result], [200, 'miss']);
    const afterSession = await ctx.models.MissionSession.findById(id).lean();
    assert.deepEqual(afterSession.clinic, before.clinic, 'the check saves nothing');
    const other = await ctx.call('POST', `/missionAttempts/${id}/clinic/mark`, { token: fx.tokens.ben, body: { plantId: sick.id, x: s.x, y: s.y, zoom: 4 } });
    assert.equal(other.status, 403, 'another student cannot use this attempt');
  });

  test('a spot hint is one of the level hints: it is counted and runs out', async () => {
    const id = await begin();
    const rules = clinicRules(L1);
    const no = await ctx.call('POST', `/missionAttempts/${id}/clinic/hint`, { token: fx.tokens.ana, body: { plantId: sick.id } });
    assert.equal(no.status, 400, 'needs Closer Inspection first');
    await use(id, sick.id);
    await use(id, healthy.id);
    const a = await ctx.call('POST', `/missionAttempts/${id}/clinic/hint`, { token: fx.tokens.ana, body: { plantId: sick.id } });
    assert.equal(a.status, 200);
    assert.ok(a.body.spot && typeof a.body.spot.x === 'number');
    assert.equal(a.body.hintsLeft, rules.hintsPerLevel - 1);
    const b = await ctx.call('POST', `/missionAttempts/${id}/clinic/hint`, { token: fx.tokens.ana, body: { plantId: healthy.id } });
    assert.deepEqual([b.status, b.body.spot], [200, null]);
    const session = await ctx.models.MissionSession.findById(id).lean();
    assert.equal(session.clinic.hints, 2, 'both hints are counted (same cost as the plant hint)');
    for (let i = 2; i < rules.hintsPerLevel; i++) await ctx.call('POST', `/missionAttempts/${id}/clinic/hint`, { token: fx.tokens.ana, body: { plantId: sick.id } });
    const out = await ctx.call('POST', `/missionAttempts/${id}/clinic/hint`, { token: fx.tokens.ana, body: { plantId: sick.id } });
    assert.equal(out.status, 409, 'no hints left');
  });
});
