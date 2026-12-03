/**
 * Module 3, Pest Identification: the shared rules (utils/pestId.js), the six
 * levels of content and their photos, the server's clue / check / hint
 * endpoints and submissions (answers never reach the browser; tampered,
 * unfinished and other-account submissions are refused), the Pest Dex, the
 * install mapping (unpublished extras), and the photo fetcher and checker
 * (with a mocked network and image tool).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ageSession, seedFixture, startTestServer } from './helpers.js';
import {
  PEST_CLUES, applyClue, checkPestAnswers, checkSpecimen, cluesOf, freeCluesOf, pestHint, publicPest, scorePest, validatePestScenario,
} from '../utils/pestId.js';
import { planPestInstall, prepareLevels } from '../scripts/lib/pestIdInstall.js';
import { PHOTO_DIR, allowedLicence, checkPhotos, fetchPhotos } from '../scripts/lib/entomologyPhotos.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CONTENT = JSON.parse(fs.readFileSync(path.join(HERE, '../content/pest-id/module-3.json'), 'utf8'));
const CREDITS = JSON.parse(fs.readFileSync(path.join(PHOTO_DIR, 'credits.json'), 'utf8')).photos;
const L1 = CONTENT.levels[0];
const L4 = CONTENT.levels[3];
const answersOf = (level, wrong = {}) => ({ specimens: Object.fromEntries(level.specimens.map((s) => [s.id, { ...s.answer, ...(wrong[s.id] ?? {}) }])) });

describe('Pest Identification rules and content', () => {
  test('the browser and the server use byte-identical copies of the rules', () => {
    const a = fs.readFileSync(path.join(HERE, '../utils/pestId.js'), 'utf8');
    const b = fs.readFileSync(path.join(HERE, '../../frontend/src/utils/pestId.js'), 'utf8');
    assert.equal(a, b);
  });

  test('six valid levels, one per lesson topic, with steps 2, 2, 3, 4, 4, 4 and 3 to 12 specimens', () => {
    assert.equal(CONTENT.levels.length, 6);
    assert.deepEqual(CONTENT.lessonNumbers, [1, 1, 4, 4, 5, 6]);
    assert.deepEqual(CONTENT.levels.map((l) => l.stepCount), [2, 2, 3, 4, 4, 4]);
    for (const [i, level] of CONTENT.levels.entries()) {
      assert.deepEqual(validatePestScenario(level), [], `level ${i + 1}`);
      assert.ok(level.specimens.length >= 6 && level.specimens.length <= 8, `level ${i + 1} specimens`);
    }
    assert.ok(CONTENT.levels[0].cluePenalty === 0 && CONTENT.levels[1].cluePenalty === 0, 'all clues are free in the first two levels');
  });

  test('every specimen has a credited photo with an allowed licence (no illustrations needed)', () => {
    const { levels, missing } = prepareLevels(CONTENT.levels, { photoDir: PHOTO_DIR, credits: CREDITS });
    assert.deepEqual(missing, []);
    for (const s of levels.flatMap((l) => l.specimens)) {
      assert.ok(s.photo?.credit?.author && allowedLicence(s.photo.credit.licence) && s.photo.credit.page, `${s.id} credit`);
    }
    assert.deepEqual(checkPhotos({ outDir: PHOTO_DIR, specimens: levels.flatMap((l) => l.specimens) }), []);
  });

  test('students receive photos, clue names and choices: no answers, clue texts, "why" or Pest Dex', () => {
    const pub = JSON.stringify(publicPest(L4));
    for (const s of L4.specimens) {
      for (const k of cluesOf(s)) assert.ok(!pub.includes(String(s.clues[k]).slice(0, 30)), `${s.id} ${k} clue text`);
      assert.ok(!pub.includes(s.why.slice(0, 30)), `${s.id} why`);
      assert.ok(!pub.includes(s.dex.scientific), `${s.id} scientific name`);
    }
    assert.doesNotMatch(pub, /"answer"|"why"|"tip"|"dex"|"keyClues"/);
    const one = publicPest(L4).specimens[0];
    assert.deepEqual(one.clues, cluesOf(L4.specimens[0]));
    assert.deepEqual(one.free, freeCluesOf(L4, L4.specimens[0]));
    assert.equal(one.free.length, 2, 'two free clues');
  });

  test('clues: the server gives the text, the first two are free, a repeat changes nothing, unknown clues are refused', () => {
    const s = L4.specimens[0];
    const [free1, , paid] = cluesOf(s);
    let r = applyClue(L4, {}, s.id, free1);
    assert.ok(r.ok && r.clue.free && r.clue.cost === 0 && r.clue.text.length > 10);
    r = applyClue(L4, r.record, s.id, paid);
    assert.ok(r.ok && !r.clue.free && r.clue.cost === L4.cluePenalty);
    const again = applyClue(L4, r.record, s.id, paid);
    assert.deepEqual(again.record.clues, r.record.clues);
    assert.equal(applyClue(L4, {}, s.id, 'smell').ok, false);
    assert.equal(applyClue(L4, {}, 'nope', 'wings').ok, false);
    assert.ok(PEST_CLUES.every((k) => !/colou?r/i.test(k)), 'no colour clue');
  });

  test('checks: right and wrong per step, limited tries, answers only after a correct check or the last try', () => {
    const s = L4.specimens[1];
    const wrong = { ...s.answer, action: 'calendar' };
    let rec = {};
    let r = checkSpecimen(L4, rec, s.id, wrong);
    assert.ok(r.ok && !r.solved && !r.revealed && r.results.action === false && r.results.group === true);
    assert.equal(r.answer, undefined, 'no answer shown yet');
    rec = r.record;
    rec = checkSpecimen(L4, rec, s.id, wrong).record;
    r = checkSpecimen(L4, rec, s.id, wrong);
    assert.ok(r.revealed && r.answer.action === s.answer.action && r.why, 'shown after the last try');
    assert.equal(checkSpecimen(L4, r.record, s.id, s.answer).code, 'specimen_done');
    const ok = checkSpecimen(L4, {}, s.id, s.answer);
    assert.ok(ok.solved && ok.dex?.common, 'a correct check returns the Pest Dex card');
    assert.equal(checkSpecimen(L4, {}, s.id, { group: s.answer.group }).code, 'answers_incomplete');
  });

  test('hints remove two wrong choices from a step that is not right yet (never the answer)', () => {
    const s = L4.specimens[2];
    const h = pestHint(L4, {}, s.id);
    assert.equal(h.remove.length, 2);
    assert.ok(!h.remove.includes(s.answer[h.step]));
  });

  test('scoring: 100 for a perfect level; paid clues, extra tries and hints cost points; a revealed specimen keeps its last check', () => {
    assert.equal(scorePest(L4, answersOf(L4), {}).score, 100);
    const s = L4.specimens[0];
    const paid = cluesOf(s).slice(2, 4);
    const rec = { clues: { [s.id]: [...cluesOf(s).slice(0, 2), ...paid] }, checks: {}, hints: 1, hinted: [] };
    const r = scorePest(L4, answersOf(L4), rec);
    assert.equal(r.score, 100 - paid.length * L4.cluePenalty - L4.hintPenalty);
    // Three wrong checks reveal the answer: changing the answer afterwards does not count.
    let record = {};
    for (let i = 0; i < 3; i += 1) record = checkSpecimen(L4, record, s.id, { ...s.answer, action: 'calendar' }).record;
    const after = scorePest(L4, answersOf(L4), record);
    assert.ok(after.breakdown.specimens[0].results.action === false, 'locked after the reveal');
    assert.ok(after.score < 100 - 2 * L4.tryPenalty + 1);
    assert.deepEqual(after.breakdown.discovered.includes(s.dex.id), L4.specimens.slice(1).some((x) => x.dex.id === s.dex.id));
    assert.ok(r.breakdown.review.length === L4.specimens.length && r.breakdown.review[0].why);
  });

  test('submissions must be complete and well formed', () => {
    assert.equal(checkPestAnswers(L1, answersOf(L1)).ok, true);
    assert.equal(checkPestAnswers(L1, {}).ok, false);
    const missing = answersOf(L1);
    delete missing.specimens[L1.specimens[0].id];
    assert.equal(checkPestAnswers(L1, missing).code, 'answers_incomplete');
    assert.equal(checkPestAnswers(L1, { specimens: { ...answersOf(L1).specimens, ghost: { group: 'insect', order: 'insecta' } } }).ok, false);
    assert.equal(checkPestAnswers(L1, answersOf(L1, { [L1.specimens[0].id]: { order: 'not-an-option' } })).ok, false);
  });
});

describe('Pest Identification install mapping', () => {
  const module = { _id: 'm3', gameType: 'matching' };
  const lessons = [1, 2, 3, 4, 5, 6].map((n) => ({ _id: `l${n}`, lessonNumber: n }));
  // As in the database: matching levels on lessons 1 (two), 4 (two), 5 (two) and 6; decision reviews on lessons 2 and 3.
  const live = () => [['x1', 'l1', 1], ['x2', 'l1', 2], ['x5', 'l4', 5], ['x6', 'l4', 6], ['x7', 'l5', 7], ['x8', 'l5', 8], ['x9', 'l6', 9]]
    .map(([_id, lessonId, levelNumber]) => ({ _id, lessonId, levelNumber, maxXP: 150, gameType: null, scenarioData: { title: _id } }))
    .concat([['r3', 'l2', 3], ['r4', 'l3', 4]].map(([_id, lessonId, levelNumber]) => ({ _id, lessonId, levelNumber, maxXP: 150, gameType: 'decision-making', scenarioData: { title: _id } })));
  const plan = (missions) => planPestInstall({ module, lessons, missions, levels: CONTENT.levels, lessonNumbers: CONTENT.lessonNumbers });

  test('six levels on the matching missions of their lessons; the extra one is unpublished; reviews untouched; max XP kept', () => {
    const p = plan(live());
    assert.deepEqual(p.rows.map((r) => [r.missionId, r.action]), [['x1', 'convert'], ['x2', 'convert'], ['x5', 'convert'], ['x6', 'convert'], ['x7', 'convert'], ['x9', 'convert']]);
    assert.deepEqual(p.extra.map((x) => [x.missionId, x.action]), [['x8', 'unpublish']]);
    assert.ok(p.rows.every((r) => r.maxXP === 150));
    assert.ok(![...p.rows, ...p.extra].some((r) => /^r/.test(r.missionId)));
  });

  test('a rerun changes nothing', () => {
    const missions = live();
    const first = plan(missions);
    for (const r of first.rows) Object.assign(missions.find((m) => m._id === r.missionId), { gameType: 'pest-identification', scenarioData: r.content, isPublished: true });
    for (const x of first.extra) missions.find((m) => m._id === x.missionId).isPublished = false;
    const again = plan(missions);
    assert.deepEqual(again.rows.map((r) => r.action), Array(6).fill('already'));
    assert.deepEqual(again.extra.map((x) => x.action), ['already hidden']);
  });
});

describe('Pest Identification photos: fetcher and checker (mocked network)', () => {
  const json = (body) => ({ ok: true, status: 200, json: async () => body, headers: { get: () => null } });
  const commons = (licence, w = 3000) => json({ query: { pages: [{ imageinfo: [{ url: 'https://upload.example/orig.jpg', thumburl: 'https://upload.example/2000.jpg', width: w, height: 2000, mime: 'image/jpeg', descriptionurl: 'https://commons.example/File:X.jpg', extmetadata: { LicenseShortName: { value: licence }, Artist: { value: '<a href="x">Ana &amp; Ben</a>' }, LicenseUrl: { value: 'https://cc.example' } } }] }] } });
  // A tiny JPEG header that reads as 3000 × 2000.
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x07, 0xd0, 0x0b, 0xb8, 0x03, 0x01, 0x22, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01, 0x00, 0x00]);
  const fakeSharp = () => {
    const chain = { rotate: () => chain, resize: () => chain, webp: () => chain, extract: () => chain, metadata: async () => ({ width: 3000, height: 2000 }), toBuffer: async () => Buffer.from('RIFFxxxxWEBPVP8X'.padEnd(40, '\0')) };
    return chain;
  };
  const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'pest-photos-'));

  test('allowed licences only: CC0, public domain, CC BY, CC BY-SA; NC, ND and unclear ones are refused', () => {
    for (const ok of ['CC0', 'CC BY 4.0', 'CC BY-SA 3.0', 'Public domain', 'CC BY 3.0 us']) assert.ok(allowedLicence(ok), ok);
    for (const no of ['CC BY-NC 4.0', 'CC BY-ND 2.0', 'CC BY-NC-SA 4.0', '', 'All rights reserved']) assert.equal(allowedLicence(no), null, no);
  });

  test('downloads, converts and credits an allowed photo; refuses an NC one; writes credits.json with decoded names', async () => {
    const out = tmp();
    const calls = [];
    const fetchImpl = async (url) => {
      calls.push(url);
      if (url.includes('api.php') && url.includes('Good')) return commons('CC BY-SA 4.0');
      if (url.includes('api.php')) return commons('CC BY-NC 4.0');
      return { ok: true, status: 200, arrayBuffer: async () => jpeg, headers: { get: () => null } };
    };
    const manifest = { photos: [
      { slug: 'good', file: 'good.webp', title: 'File:Good.jpg', species: 'Good bug' },
      { slug: 'bad', file: 'bad.webp', title: 'File:Bad.jpg', species: 'Bad bug' },
    ] };
    const r = await fetchPhotos({ manifest, outDir: out, cacheDir: tmp(), fetchImpl, sharp: fakeSharp, delayMs: 0, log: () => {} });
    assert.deepEqual(r.done, ['good']);
    assert.equal(r.failed[0].slug, 'bad');
    assert.match(r.failed[0].reason, /licence/);
    assert.ok(fs.existsSync(path.join(out, 'good.webp')) && fs.existsSync(path.join(out, 'thumbs', 'good.webp')));
    const credits = JSON.parse(fs.readFileSync(path.join(out, 'credits.json'), 'utf8')).photos;
    assert.equal(credits.length, 1);
    assert.equal(credits[0].author, 'Ana & Ben');
    assert.ok(!calls.some((u) => u.includes('Bad') && !u.includes('api.php')), 'nothing downloaded for a refused licence');
  });

  test('the checker reports a missing photo, a missing credit and a specimen without a photo', () => {
    const out = tmp();
    fs.writeFileSync(path.join(out, 'credits.json'), JSON.stringify({ photos: [{ file: 'gone.webp', licence: 'CC BY 4.0', author: 'A', page: 'p' }] }));
    const problems = checkPhotos({ outDir: out, specimens: [{ id: 's1', photo: { file: 'other.webp' } }, { id: 's2' }] });
    assert.ok(problems.some((p) => /gone.webp: the photo is missing/.test(p)));
    assert.ok(problems.some((p) => /s1.*other.webp/.test(p)));
    assert.ok(problems.some((p) => /s2.*neither/.test(p)));
  });
});

describe('Pest Identification on the server', () => {
  let ctx;
  let fx;
  let mission;
  let other;
  before(async () => {
    ctx = await startTestServer();
  });
  after(async () => {
    await ctx?.stop();
  });
  beforeEach(async () => {
    await Promise.all(Object.values(ctx.models).filter((m) => m?.deleteMany).map((m) => m.deleteMany({})));
    fx = await seedFixture(ctx);
    const { levels } = prepareLevels(CONTENT.levels, { photoDir: PHOTO_DIR, credits: CREDITS });
    mission = await ctx.models.Mission.create({ lessonId: fx.lesson._id, levelNumber: 2, maxXP: 150, gameType: 'pest-identification', scenarioData: levels[3] });
    other = await ctx.models.Mission.create({ lessonId: fx.lesson._id, levelNumber: 3, maxXP: 150, gameType: 'pest-identification', scenarioData: levels[0], isPublished: false });
  });
  const start = async (token = fx.tokens.ana) => (await ctx.call('POST', '/missionAttempts/start', { token, body: { missionId: mission._id } })).body;
  const post = (attemptId, what, body, token = fx.tokens.ana) => ctx.call('POST', `/missionAttempts/${attemptId}/pest/${what}`, { token, body });
  const submit = (attemptId, answers, token = fx.tokens.ana, studentId = fx.ana._id) => ctx.call('POST', '/missionAttempts', { token, body: { attemptId, studentId, missionId: mission._id, answers, timeSpentSeconds: 60 } });

  test('the mission a student receives has no answer key', async () => {
    const r = await ctx.call('GET', `/missions/${mission._id}`, { token: fx.tokens.ana });
    const body = JSON.stringify(r.body);
    assert.doesNotMatch(body, /"answer"|"why"|"dex"|"keyClues"/);
    assert.ok(!body.includes(L4.specimens[0].clues.habitat ?? L4.specimens[0].clues.lifecycle));
    assert.ok(r.body.scenarioData.specimens[0].photo.credit.author, 'credits are shown');
  });

  test('clues and checks are answered and recorded by the server; another account is refused', async () => {
    const s = await start();
    const sp = L4.specimens[0];
    const [free1, , paid] = cluesOf(sp);
    const c1 = await post(s.attemptId, 'clue', { specimenId: sp.id, clue: free1 });
    assert.equal(c1.status, 200);
    assert.equal(c1.body.free, true);
    const c2 = await post(s.attemptId, 'clue', { specimenId: sp.id, clue: paid });
    assert.equal(c2.body.cost, L4.cluePenalty);
    assert.equal((await post(s.attemptId, 'clue', { specimenId: sp.id, clue: 'smell' })).status, 400);
    assert.equal((await post(s.attemptId, 'clue', { specimenId: sp.id, clue: free1 }, fx.tokens.ben)).status, 403);
    const wrong = await post(s.attemptId, 'check', { specimenId: sp.id, answers: { ...sp.answer, action: 'calendar' } });
    assert.equal(wrong.status, 200);
    assert.equal(wrong.body.solved, false);
    assert.equal(wrong.body.answer, undefined, 'no answer before the last try');
    const right = await post(s.attemptId, 'check', { specimenId: sp.id, answers: sp.answer });
    assert.equal(right.body.solved, true);
    assert.equal(right.body.dex.common, sp.dex.common);
    const session = await ctx.models.MissionSession.findById(s.attemptId).lean();
    assert.equal(session.pest.checks[sp.id].tries, 2);
    assert.deepEqual(session.pest.clues[sp.id], [free1, paid]);
  });

  test('a full submission is scored on the server from its record; the Pest Dex fills in and saves', async () => {
    const s = await start();
    const sp = L4.specimens[0];
    await post(s.attemptId, 'clue', { specimenId: sp.id, clue: cluesOf(sp)[2] });
    await ageSession(ctx.models, s.attemptId);
    const r = await submit(s.attemptId, answersOf(L4));
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.score, 100 - L4.cluePenalty);
    assert.equal(r.body.isPassed, true);
    const dex = await ctx.call('GET', '/pestDex', { token: fx.tokens.ana });
    assert.equal(dex.status, 200);
    const found = dex.body.cards.filter((c) => c.discovered);
    assert.ok(found.length >= 3 && found.every((c) => c.common && c.order));
    assert.ok(!dex.body.cards.some((c) => c.missionId && String(c.missionId) === String(other._id)), 'unpublished levels are not in the Pest Dex');
    const unknown = dex.body.cards.find((c) => !c.discovered);
    if (unknown) assert.ok(!unknown.common && !unknown.photo, 'undiscovered cards are silhouettes');
    const benDex = await ctx.call('GET', '/pestDex', { token: fx.tokens.ben });
    assert.equal(benDex.body.discovered, 0, 'per student');
  });

  test('tampered, unfinished, repeated and other-account submissions are refused', async () => {
    const s = await start();
    await ageSession(ctx.models, s.attemptId);
    assert.equal((await submit(s.attemptId, { specimens: {} })).status, 400);
    assert.equal((await submit(s.attemptId, { specimens: { ...answersOf(L4).specimens, ghost: { group: 'insect' } } })).status, 400);
    assert.equal((await submit(s.attemptId, answersOf(L4, { [L4.specimens[0].id]: { action: 'hacked' } }))).status, 400);
    assert.equal((await submit(s.attemptId, answersOf(L4), fx.tokens.ben, fx.ben._id)).status, 403);
    assert.equal((await submit(s.attemptId, answersOf(L4))).status, 201);
    assert.equal((await submit(s.attemptId, answersOf(L4))).status, 409, 'no second submission');
    assert.equal((await post(s.attemptId, 'clue', { specimenId: L4.specimens[0].id, clue: 'wings' })).status, 409, 'no clues after submitting');
  });

  test('hints are limited and recorded', async () => {
    const s = await start();
    const id = L4.specimens[3].id;
    const h1 = await post(s.attemptId, 'hint', { specimenId: id });
    assert.equal(h1.status, 200);
    assert.equal(h1.body.remove.length, 2);
    await post(s.attemptId, 'hint', { specimenId: L4.specimens[4].id });
    assert.equal((await post(s.attemptId, 'hint', { specimenId: L4.specimens[5].id })).status, 409);
  });
});
