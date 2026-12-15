/**
 * Plant Clinic progress, points and XP:
 * - ANY submitted page matched to a client answers that client (Healthy or
 *   Sick, right or wrong), by one shared rule (clinicProgress) on the browser
 *   and the server; extra practice pages (no client) never count; one page
 *   per client;
 * - older in-progress attempts (a Healthy page stored without a client) are
 *   counted from their pages and can still add that client once;
 * - the points breakdown adds up exactly to the score, the XP shares to the
 *   XP earned, and the XP shown is the XP recorded on the attempt.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { after, before, beforeEach, describe, test } from 'node:test';
import { ageSession, seedFixture, startTestServer } from './helpers.js';
import { apportion, clinicProgress, scoreClinic, xpShares } from '../utils/plantClinic.js';
import * as browserRules from '../../frontend/src/utils/plantClinic.js';

const CONTENT = JSON.parse(fs.readFileSync(new URL('../content/plant-clinic/module-2.json', import.meta.url), 'utf8'));
const L1 = CONTENT.levels[0];

/** A seeded random generator, so a failure can be replayed. */
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}
const pick = (r, list) => list[Math.floor(r() * list.length)];

/** A random (valid) journal for a level, with random tool uses, hints and circles. */
function randomJournal(level, r) {
  const pages = {};
  const plants = [...level.plants].sort(() => r() - 0.5);
  level.requests.forEach((q, i) => {
    const p = r() < 0.7 ? level.plants.find((x) => x.id === q.answer.plantId) : plants[i];
    if (pages[p.id]) return;
    const sick = r() < 0.75;
    const spots = p.art.spots ?? [];
    pages[p.id] = {
      status: sick ? 'sick' : 'healthy',
      symptoms: sick ? level.symptomOptions.filter(() => r() < 0.4).map((o) => o.id).concat(level.symptomOptions[0].id) : [],
      cause: sick ? pick(r, ['fungus', 'bacterium', 'virus', 'nematode', 'oomycete', 'abiotic']) : null,
      disease: sick ? pick(r, level.diseaseOptions).id : 'none',
      request: q.id,
      marks: spots.filter(() => r() < 0.5).map((s) => ({ x: s.x, y: s.y, zoom: r() < 0.7 ? 20 : 1 })).concat(r() < 0.3 ? [{ x: 2, y: 2, zoom: 1 }] : []),
      pinned: r() < 0.5 ? ['scope'] : [],
    };
  });
  for (const p of plants.slice(0, Math.floor(r() * 3))) if (!pages[p.id]) pages[p.id] = { status: r() < 0.5 ? 'healthy' : 'sick', symptoms: [], cause: 'fungus', disease: level.diseaseOptions[0].id, request: null, marks: [], pinned: [] };
  const record = {
    uses: { scope: 3, stem: Math.floor(r() * 5), microscope: Math.floor(r() * 4) },
    seen: Object.fromEntries(Object.keys(pages).filter(() => r() < 0.85).map((id) => [`${id}:scope`, true])),
    hints: Math.floor(r() * 3),
  };
  return { pages, record };
}

describe('Plant Clinic: the shared rule for answered clients', () => {
  test('the browser and the server count with the same function and get the same answer', () => {
    assert.equal(browserRules.clinicProgress.toString(), clinicProgress.toString());
    const r = rng(7);
    for (let i = 0; i < 200; i += 1) {
      const level = CONTENT.levels[i % CONTENT.levels.length];
      const { pages } = randomJournal(level, r);
      assert.deepEqual(browserRules.clinicProgress(level, pages), clinicProgress(level, pages));
    }
  });

  test('a Healthy page counts, a wrong page counts, a page for no client does not', () => {
    const [q1, q2] = L1.requests;
    const healthy = { status: 'healthy', request: q1.id };
    const wrong = { status: 'sick', cause: 'virus', disease: 'mosaic-virus', symptoms: ['x'], request: q2.id };
    assert.deepEqual(clinicProgress(L1, { p1: healthy }), { answered: { [q1.id]: 'p1' }, count: 1, total: 2, done: false });
    assert.equal(clinicProgress(L1, { p1: healthy, p4: wrong }).done, true, 'any answer counts');
    assert.equal(clinicProgress(L1, { p2: { status: 'healthy', request: null }, p3: { status: 'sick', request: 'none' } }).count, 0, 'extra practice does not count');
    assert.equal(clinicProgress(L1, { p1: { status: 'sick', request: 'q9' } }).count, 0, 'an unknown client does not count');
  });
});

describe('Plant Clinic: points and XP add up', () => {
  test('the points breakdown adds up exactly to the score, part by part, for any journal', () => {
    const r = rng(11);
    for (let i = 0; i < 400; i += 1) {
      const level = CONTENT.levels[i % CONTENT.levels.length];
      const { pages, record } = randomJournal(level, r);
      const { score, breakdown } = scoreClinic(level, { pages }, record);
      const pts = breakdown.points;
      const parts = pts.rows.reduce((s, row) => s + row.earned, 0) + pts.level.tools.earned + pts.level.marksFlat - pts.level.hints.penalty;
      assert.equal(pts.total, parts);
      if (pts.floored) assert.equal(score, 0, 'only a negative total is floored');
      else assert.equal(parts, score, `level ${i % 5 + 1}, journal ${i}`);
      const possible = pts.rows.reduce((s, row) => s + row.possible, 0) + pts.level.tools.possible + pts.level.marksFlat;
      assert.equal(possible, 100, 'the possible points add up to 100');
      for (const row of pts.rows) {
        for (const it of [...row.items, ...row.symptoms]) assert.ok(it.earned >= 0 && it.earned <= it.possible, `${row.plantId} ${it.id ?? it.spot}: ${it.earned} of ${it.possible}`);
        for (const it of row.items) if (!it.right && it.id !== 'symptoms') assert.equal(it.earned, 0, 'a wrong part earns nothing');
        for (const sym of row.symptoms) if (!sym.found) assert.equal(sym.earned, 0, 'a missed symptom earns nothing');
      }
    }
  });

  test('XP shares add up exactly to the XP earned (and are 0 when no XP was earned)', () => {
    const r = rng(3);
    for (let i = 0; i < 300; i += 1) {
      const level = CONTENT.levels[i % CONTENT.levels.length];
      const { pages, record } = randomJournal(level, r);
      const { breakdown } = scoreClinic(level, { pages }, record);
      const xp = Math.floor(r() * 160);
      const shares = xpShares(breakdown.points, xp);
      const sum = Object.values(shares).reduce((a, b) => a + b, 0);
      const anyPoints = breakdown.points.rows.some((row) => row.earned > 0);
      assert.equal(sum, anyPoints ? xp : 0);
      assert.ok(Object.values(xpShares(breakdown.points, 0)).every((v) => v === 0));
    }
    assert.deepEqual(apportion([1.5, 1.5, 0], 3), [2, 1, 0], 'largest remainder, never to a zero share');
  });
});

let ctx;
let fx;
let mission;
describe('Plant Clinic: counting on the server, older attempts, XP recorded', () => {
  before(async () => {
    ctx = await startTestServer();
  });
  after(async () => {
    await ctx?.stop();
  });
  beforeEach(async () => {
    await Promise.all(Object.values(ctx.models).filter((m) => m?.deleteMany).map((m) => m.deleteMany({})));
    fx = await seedFixture(ctx, { missionFields: { maxXP: 150, gameType: 'plant-clinic', scenarioData: L1 } });
    mission = fx.mission;
  });
  const begin = async () => {
    const r = await ctx.call('POST', '/missionAttempts/start', { token: fx.tokens.ana, body: { missionId: mission._id } });
    await ageSession(ctx.models, r.body.attemptId);
    return r.body.attemptId;
  };
  const use = (id, plantId, t = 'scope') => ctx.call('POST', `/missionAttempts/${id}/clinic/tool`, { token: fx.tokens.ana, body: { plantId, tool: t } });
  const send = (id, plantId, page) => ctx.call('POST', `/missionAttempts/${id}/clinic/page`, { token: fx.tokens.ana, body: { plantId, page } });
  const finish = (id) => ctx.call('POST', '/missionAttempts', { token: fx.tokens.ana, body: { attemptId: id, studentId: fx.ana._id, missionId: mission._id, answers: { pages: {} }, timeSpentSeconds: 60 } });
  const [q1, q2] = L1.requests;
  const p4 = L1.plants.find((p) => p.id === q2.answer.plantId);
  const right4 = { status: 'sick', symptoms: p4.diagnosis.symptoms, cause: p4.diagnosis.cause, disease: p4.diagnosis.disease, request: q2.id, marks: [], pinned: ['scope'] };

  test('a Healthy diagnosis answers its client; a page for no client does not; one page per client; the level completes when the last is Healthy', async () => {
    const id = await begin();
    for (const p of ['p1', 'p2', 'p3', 'p4']) await use(id, p);
    // p4 first (a right Sick page), then extra practice, then the last client with a (wrong) Healthy page.
    const a = await send(id, 'p4', right4);
    assert.deepEqual([a.status, a.body.answered, a.body.total, a.body.ready], [200, 1, 2, false]);
    const extra = await send(id, 'p2', { status: 'healthy', request: 'none', pinned: ['scope'] });
    assert.deepEqual([extra.status, extra.body.answered], [200, 1], 'extra practice does not count');
    const noMatch = await send(id, 'p1', { status: 'healthy', pinned: [] });
    assert.equal(noMatch.status, 400, 'a Healthy page answering nobody must say so (None)');
    assert.match(noMatch.body.message, /client match/);
    const healthy = await send(id, 'p1', { status: 'healthy', request: q1.id, pinned: ['scope'] });
    assert.deepEqual([healthy.status, healthy.body.answered, healthy.body.ready], [200, 2, true], 'a Healthy page (wrong here) answers the client');
    const twice = await send(id, 'p3', { status: 'healthy', request: q1.id, pinned: ['scope'] });
    assert.equal(twice.body.code, 'request_taken', 'one page per client');
    const state = await ctx.call('GET', `/missionAttempts/${id}/clinic`, { token: fx.tokens.ana });
    assert.equal(state.body.ready, true);
    const done = await finish(id);
    assert.equal(done.status, 201, JSON.stringify(done.body));
    const req1 = done.body.breakdown.requests.find((x) => x.requestId === q1.id);
    assert.deepEqual([req1.match, req1.cause, req1.disease], [true, false, false], 'the right plant, called healthy: the match counts, the diagnosis does not');
    const row1 = done.body.breakdown.points.rows.find((x) => x.plantId === 'p1');
    assert.deepEqual(row1.items.map((x) => x.id), ['status', 'symptoms', 'cause', 'disease', 'match']);
    const pts = done.body.breakdown.points;
    assert.equal(pts.rows.reduce((s, x) => s + x.earned, 0) + pts.level.tools.earned + pts.level.marksFlat - pts.level.hints.penalty, done.body.score);
  });

  test('an older attempt (a Healthy page stored without a client) is counted from its pages and can add that client once', async () => {
    const id = await begin();
    await use(id, 'p1');
    await use(id, 'p4');
    const legacy = { status: 'healthy', symptoms: [], cause: null, disease: 'none', request: null, marks: [], pinned: ['scope'] };
    await ctx.models.MissionSession.updateOne({ _id: id }, { $set: { 'clinic.pages': { p1: legacy } } });
    const before = await ctx.call('GET', `/missionAttempts/${id}/clinic`, { token: fx.tokens.ana });
    assert.equal(before.body.pages.p1.ver, undefined, 'stored before the format version');
    assert.equal(before.body.ready, false);
    const other = await send(id, 'p1', { status: 'sick', symptoms: ['leaf-spots'], cause: 'fungus', disease: 'peanut-leaf-spot', request: q1.id, pinned: ['scope'] });
    assert.equal(other.body.code === 'page_locked' || other.status === 400, true, 'only the client may be added, nothing else');
    const amend = await send(id, 'p1', { status: 'healthy', request: q1.id, pinned: ['scope'], marks: [] });
    assert.deepEqual([amend.status, amend.body.amended, amend.body.answered], [200, true, 1]);
    const again = await send(id, 'p1', { status: 'healthy', request: q1.id, pinned: ['scope'], marks: [] });
    assert.equal(again.body.repeat, true, 'repeating is harmless');
    const change = await send(id, 'p1', { status: 'healthy', request: 'none', pinned: ['scope'], marks: [] });
    assert.equal(change.body.code, 'page_locked', 'added once, then locked');
    assert.equal((await send(id, 'p4', right4)).body.ready, true);
    assert.equal((await finish(id)).status, 201, 'the older attempt completes');
    // A new Healthy page for no client cannot get a client later.
    const id2 = await begin();
    await use(id2, 'p2');
    await send(id2, 'p2', { status: 'healthy', request: 'none', pinned: ['scope'] });
    assert.equal((await send(id2, 'p2', { status: 'healthy', request: q1.id, pinned: ['scope'] })).body.code, 'page_locked');
  });

  test('the XP shown is the XP recorded; a lower replay earns 0 and says which best score to beat', async () => {
    const p1 = L1.plants.find((p) => p.id === q1.answer.plantId);
    const right1 = { status: 'sick', symptoms: p1.diagnosis.symptoms, cause: p1.diagnosis.cause, disease: p1.diagnosis.disease, request: q1.id, marks: [], pinned: ['scope'] };
    const play = async (page1) => {
      const id = await begin();
      for (const p of ['p1', 'p4']) await use(id, p);
      await send(id, 'p1', page1);
      await send(id, 'p4', right4);
      return { id, res: await finish(id) };
    };
    const first = await play(right1);
    const rec1 = await ctx.models.MissionAttempt.findById(first.res.body.attempt._id).lean();
    assert.ok(first.res.body.xpEarned > 0);
    assert.equal(first.res.body.xpEarned, rec1.xpEarned, 'the XP shown is the XP recorded');
    assert.equal(first.res.body.previousBest, null);
    assert.equal(first.res.body.levelXP, rec1.xpEarned);
    const shares1 = xpShares(first.res.body.breakdown.points, first.res.body.xpEarned);
    assert.equal(Object.values(shares1).reduce((a, b) => a + b, 0), first.res.body.xpEarned);
    const lower = await play({ status: 'healthy', request: q1.id, pinned: ['scope'] });
    assert.ok(lower.res.body.score < first.res.body.score);
    const rec2 = await ctx.models.MissionAttempt.findById(lower.res.body.attempt._id).lean();
    assert.equal(lower.res.body.xpEarned, 0);
    assert.equal(rec2.xpEarned, 0, 'nothing added to the account');
    assert.equal(lower.res.body.previousBest, first.res.body.score, 'the best score to beat');
    assert.equal(lower.res.body.levelXP, rec1.xpEarned, 'XP earned on this level so far');
    assert.ok(Object.values(xpShares(lower.res.body.breakdown.points, 0)).every((v) => v === 0));
    // The original review is used even after an instructor changes the scenario.
    await ctx.models.Mission.updateOne({ _id: mission._id }, { $set: { 'scenarioData.plants.0.name': 'Updated plant label' } });
    const again = await ctx.call('GET', `/missionAttempts/${lower.id}/clinic/result`, { token: fx.tokens.ana });
    assert.deepEqual([again.body.xpEarned, again.body.previousBest, again.body.levelXP, again.body.score], [0, first.res.body.score, rec1.xpEarned, lower.res.body.score]);
    assert.deepEqual(again.body.breakdown, lower.res.body.breakdown);
  });
});
