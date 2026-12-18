/**
 * Plant Clinic, observe only: the leaf is looked at (drag and zoom), never
 * tapped. A plant put under Closer Inspection counts its symptoms as found
 * (the same 25 points as before); pages saved with circles before this
 * change still score from their circles. The circle check and the spot hint
 * endpoints are gone; the plant hint still works.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { after, before, beforeEach, describe, test } from 'node:test';
import { ageSession, seedFixture, startTestServer } from './helpers.js';
import { CLINIC_POINTS, scoreClinic } from '../utils/plantClinic.js';
import * as browserRules from '../../frontend/src/utils/plantClinic.js';

const CONTENT = JSON.parse(fs.readFileSync(new URL('../content/plant-clinic/module-2.json', import.meta.url), 'utf8'));
const L1 = CONTENT.levels[0];

/** The right journal for a level (no circles at all). */
function rightPages(level) {
  const pages = {};
  for (const q of level.requests) {
    const p = level.plants.find((x) => x.id === q.answer.plantId);
    pages[p.id] = { status: p.diagnosis.status, symptoms: p.diagnosis.symptoms ?? [], cause: p.diagnosis.cause ?? 'none', disease: p.diagnosis.disease ?? 'none', request: q.id, marks: [] };
  }
  return pages;
}
const recordFor = (pages, seenIds) => ({ uses: { scope: seenIds.length }, seen: Object.fromEntries(seenIds.map((id) => [`${id}:scope`, true])), hints: 0, pages });

describe('Plant Clinic observe only: scoring', () => {
  test('every level: a leaf that was observed gets all its symptom points, with no circle', () => {
    CONTENT.levels.forEach((level, i) => {
      const pages = rightPages(level);
      const observed = scoreClinic(level, { pages }, recordFor(pages, Object.keys(pages))).breakdown;
      assert.equal(observed.marks.found, observed.marks.required, `level ${i + 1}`);
      assert.equal(observed.parts.marks, CLINIC_POINTS.marks, `level ${i + 1}: all 25 points`);
      assert.equal(observed.marks.wrong, 0);
    });
  });

  test('a leaf never looked at finds nothing; the browser copy agrees', () => {
    const pages = rightPages(L1);
    const none = scoreClinic(L1, { pages }, recordFor(pages, [])).breakdown;
    if (none.marks.required) assert.equal(none.marks.found, 0);
    const a = scoreClinic(L1, { pages }, recordFor(pages, Object.keys(pages)));
    const b = browserRules.scoreClinic(L1, { pages }, recordFor(pages, Object.keys(pages)));
    assert.equal(a.score, b.score);
  });

  test('an old page with circles still scores from its circles', () => {
    const pages = rightPages(L1);
    const sick = L1.plants.find((p) => pages[p.id] && (p.findings ?? []).length);
    const old = { ...pages, [sick.id]: { ...pages[sick.id], marks: [{ x: 1, y: 1, zoom: 1 }] } };
    const r = scoreClinic(L1, { pages: old }, recordFor(old, Object.keys(old))).breakdown;
    assert.ok(r.marks.found < r.marks.required, 'a circle in the wrong place does not find the symptom');
    assert.ok(r.marks.wrong >= 1);
  });

  test('no frontend file keeps the spot clicking', () => {
    const files = ['components/missions/clinic/ZoomScope.jsx', 'components/missions/clinic/PlantClinicGame.jsx', 'components/missions/clinic/clinicTour.js', 'components/missions/clinic/clinic.css', 'services/missionService.js'];
    for (const f of files) {
      const s = fs.readFileSync(new URL(`../../frontend/src/${f}`, import.meta.url), 'utf8');
      assert.doesNotMatch(s, /pc-mark|pc-pulse|InspectorSpot|clinic\/mark|spotHint|Find the sick spot|red circle|Great eye/i, f);
    }
  });
});

describe('Plant Clinic observe only: server', () => {
  let ctx;
  let fx;
  before(async () => { ctx = await startTestServer(); });
  after(async () => { await ctx?.stop(); });
  beforeEach(async () => {
    await Promise.all(Object.values(ctx.models).filter((m) => m?.deleteMany).map((m) => m.deleteMany({})));
    fx = await seedFixture(ctx, { missionFields: { maxXP: 150, gameType: 'plant-clinic', scenarioData: L1 } });
  });

  test('the circle check endpoint is gone; the hint names a plant, not a spot', async () => {
    const r = await ctx.call('POST', '/missionAttempts/start', { token: fx.tokens.ana, body: { missionId: fx.mission._id } });
    await ageSession(ctx.models, r.body.attemptId);
    const id = r.body.attemptId;
    const sick = L1.plants.find((p) => (p.findings ?? []).length);
    await ctx.call('POST', `/missionAttempts/${id}/clinic/tool`, { token: fx.tokens.ana, body: { plantId: sick.id, tool: 'scope' } });
    const mark = await ctx.call('POST', `/missionAttempts/${id}/clinic/mark`, { token: fx.tokens.ana, body: { plantId: sick.id, x: 50, y: 50, zoom: 2 } });
    assert.equal(mark.status, 404);
    const hint = await ctx.call('POST', `/missionAttempts/${id}/clinic/hint`, { token: fx.tokens.ana, body: { plantId: sick.id } });
    assert.equal(hint.status, 200);
    assert.equal(hint.body.spot, undefined);
    assert.ok(hint.body.plantId);
  });
});
