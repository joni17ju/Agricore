/**
 * The Module 2 Plant Clinic through the real API (in-memory MongoDB): the key
 * never reaches a student; tool clues come from the server one use at a
 * time, with limits; marks count only at the symptom's magnification; the
 * journal is scored from the server's record; tampered, unfinished, double
 * and cross-account submissions record nothing. Also the content of the 5
 * levels and the install mapping.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { after, before, beforeEach, describe, test } from 'node:test';
import { ageSession, seedFixture, startTestServer } from './helpers.js';
import { CLINIC_POINTS, publicClinic, scoreClinic, validateClinicScenario } from '../utils/plantClinic.js';
import { validateScenario } from '../utils/missionValidation.js';
import { planClinicInstall } from '../scripts/lib/plantClinicInstall.js';

const CONTENT = JSON.parse(fs.readFileSync(new URL('../content/plant-clinic/module-2.json', import.meta.url), 'utf8'));
const L1 = CONTENT.levels[0];

/** The right journal for a level, written from the key (marks at each spot, at its magnification). */
function perfectPages(level) {
  const pages = {};
  for (const q of level.requests) {
    const p = level.plants.find((x) => x.id === q.answer.plantId);
    pages[p.id] = {
      status: 'sick',
      cause: p.diagnosis.cause,
      disease: p.diagnosis.disease,
      symptoms: p.diagnosis.symptoms,
      request: q.id,
      marks: p.findings.map((f) => {
        const s = p.art.spots.find((x) => x.id === f.spot);
        return { x: s.x, y: s.y, zoom: s.minZoom };
      }),
    };
  }
  const healthy = level.plants.find((p) => p.diagnosis.status === 'healthy');
  pages[healthy.id] = { status: 'healthy', disease: 'none', symptoms: [], marks: [] };
  return pages;
}
const scopedRecord = (pages) => ({ uses: { scope: Object.keys(pages).length }, seen: Object.fromEntries(Object.keys(pages).map((id) => [`${id}:scope`, true])), hints: 0 });

describe('Plant Clinic rules and content', () => {
  test('the browser and the server use identical copies of the rules', () => {
    const a = fs.readFileSync(new URL('../utils/plantClinic.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
    const b = fs.readFileSync(new URL('../../frontend/src/utils/plantClinic.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
    assert.equal(a, b);
  });

  test('5 levels, one per lesson topic, all valid: 5 to 10 plants, 2 to 4 requests, the microscope from level 3, a symptom only seen at 20× in each', () => {
    assert.equal(CONTENT.levels.length, 5);
    assert.deepEqual(CONTENT.lessonNumbers, [1, 3, 4, 5, 6]);
    for (const level of CONTENT.levels) {
      assert.ok(level.plants.some((p) => p.findings.some((f) => p.art.spots.find((x) => x.id === f.spot)?.minZoom === 20)), `${level.title}: a 20× symptom`);
      for (const p of level.plants) for (const t of Object.keys(p.tools ?? {})) assert.ok(['scope', 'underside', 'stem', 'microscope', 'notes'].includes(t), `${p.tag}: only the five tools (${t})`);
      for (const q of level.requests) assert.ok(q.history, `${q.id}: a field history`);
    }
    CONTENT.levels.forEach((level, i) => {
      assert.deepEqual(validateClinicScenario(level).errors, [], `level ${i + 1}`);
      assert.deepEqual(validateScenario('plant-clinic', level).errors, [], `level ${i + 1} (editor rules)`);
      assert.ok(level.plants.length >= 5 && level.plants.length <= 10, `level ${i + 1} plants`);
      assert.ok(level.requests.length >= 2 && level.requests.length <= 4, `level ${i + 1} requests`);
      assert.equal(level.tools.microscope, i >= 2, `level ${i + 1} microscope`);
      assert.ok(level.plants.some((p) => p.diagnosis.status === 'healthy'), `level ${i + 1} has healthy decoys`);
    });
  });

  test('a perfect journal scores 100; the points add up to 100', () => {
    assert.equal(Object.values(CONTENT.levels.length && CLINIC_POINTS).reduce((a, b) => a + b, 0), 100);
    CONTENT.levels.forEach((level, i) => {
      const pages = perfectPages(level);
      const { score } = scoreClinic(level, { pages }, scopedRecord(pages));
      assert.equal(score, 100, `level ${i + 1}`);
    });
  });

  test('the public view keeps the scene and drops every answer', () => {
    const pub = publicClinic(L1);
    const text = JSON.stringify(pub);
    // (Disease names are a public choice list; the instructions may say "diagnosis" as a word.)
    for (const secret of ['"diagnosis"', '"findings"', '"answer"', '"why"', '"tip"', 'Cercospora arachidicola', 'tiny dark tufts', '"pathogen"', '"tools":{']) {
      assert.ok(!text.includes(secret), `leaked ${secret}`);
    }
    assert.equal(pub.plants.length, L1.plants.length);
    assert.ok(pub.plants[0].art.spots.length > 0, 'the spots are drawn (not which ones are symptoms)');
    assert.ok(pub.diseaseOptions.length && pub.symptomOptions.length && pub.requests.every((q) => !('answer' in q)));
  });
});

describe('Plant Clinic install mapping', () => {
  const module = { _id: 'm2', gameType: 'identification' };
  const lessons = [1, 2, 3, 4, 5, 6].map((n) => ({ _id: `l${n}`, lessonNumber: n }));
  // As in the database: two main levels on lessons 3, 4 and 5, one on 1 and 6, a decision review on lesson 2.
  const live = () => [
    ['x1', 'l1', 1], ['x3', 'l3', 3], ['x4', 'l3', 4], ['x5', 'l4', 5], ['x6', 'l4', 6], ['x7', 'l5', 7], ['x8', 'l5', 8], ['x9', 'l6', 9],
  ].map(([_id, lessonId, levelNumber]) => ({ _id, lessonId, levelNumber, maxXP: 150, gameType: 'plant-clinic', scenarioData: { title: _id } }))
    .concat([{ _id: 'review', lessonId: 'l2', levelNumber: 2, gameType: 'decision-making', maxXP: 150, scenarioData: { title: 'Review' } }]);
  const plan = (missions) => planClinicInstall({ module, lessons, missions, levels: CONTENT.levels, lessonNumbers: CONTENT.lessonNumbers });

  test('one level per lesson topic, on that lesson\'s first main level; the others are unpublished, never deleted; max XP kept', () => {
    const p = plan(live());
    assert.deepEqual(p.rows.map((r) => [r.missionId, r.lessonNumber, r.action]), [['x1', 1, 'convert'], ['x3', 3, 'convert'], ['x5', 4, 'convert'], ['x7', 5, 'convert'], ['x9', 6, 'convert']]);
    assert.deepEqual(p.extra.map((x) => [x.missionId, x.action]), [['x4', 'unpublish'], ['x6', 'unpublish'], ['x8', 'unpublish']]);
    assert.ok(p.rows.every((r) => r.maxXP === 150));
    assert.ok(!p.rows.some((r) => r.missionId === 'review') && !p.extra.some((x) => x.missionId === 'review'));
  });
  test('a lesson without a main level gets a new one; a rerun changes nothing', () => {
    const fewer = plan(live().filter((m) => m.lessonId !== 'l6'));
    assert.equal(fewer.rows[4].action, 'add');
    assert.equal(fewer.rows[4].lessonId, 'l6');
    const installed = live();
    const first = plan(installed);
    for (const r of first.rows) Object.assign(installed.find((m) => m._id === r.missionId), { scenarioData: r.content, isPublished: true });
    for (const x of first.extra) installed.find((m) => m._id === x.missionId).isPublished = false;
    const again = plan(installed);
    assert.deepEqual(again.rows.map((r) => r.action), Array(5).fill('already'));
    assert.deepEqual(again.extra.map((x) => x.action), Array(3).fill('already hidden'));
  });
});

let ctx;
let fx;
let mission;

describe('Plant Clinic attempts', () => {
  before(async () => {
    ctx = await startTestServer();
  });
  after(async () => {
    await ctx?.stop();
  });
  beforeEach(async () => {
    await Promise.all(Object.values(ctx.models).filter((m) => m?.deleteMany).map((m) => m.deleteMany({})));
    fx = await seedFixture(ctx);
    mission = await ctx.models.Mission.create({ lessonId: fx.lesson._id, levelNumber: 2, maxXP: 150, gameType: 'plant-clinic', scenarioData: L1 });
  });

  const start = async (token = fx.tokens.ana) => {
    const r = await ctx.call('POST', '/missionAttempts/start', { token, body: { missionId: mission._id } });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    await ageSession(ctx.models, r.body.attemptId);
    return r.body;
  };
  const tool = (attemptId, plantId, t, token = fx.tokens.ana) => ctx.call('POST', `/missionAttempts/${attemptId}/clinic/tool`, { token, body: { plantId, tool: t } });
  const hint = (attemptId, token = fx.tokens.ana) => ctx.call('POST', `/missionAttempts/${attemptId}/clinic/hint`, { token, body: {} });
  const submit = (attemptId, answers, token = fx.tokens.ana, studentId = fx.ana._id, extra = {}) =>
    ctx.call('POST', '/missionAttempts', { token, body: { attemptId, studentId, missionId: mission._id, answers, timeSpentSeconds: 90, ...extra } });
  const attempts = () => ctx.models.MissionAttempt.find({ missionId: mission._id }).lean();
  const scopeAll = async (attemptId, pages) => {
    for (const id of Object.keys(pages)) assert.equal((await tool(attemptId, id, 'scope')).status, 200);
  };

  test('a student never receives the key: not in the mission, the list, the dashboard or the start', async () => {
    const got = await ctx.call('GET', `/missions/${mission._id}`, { token: fx.tokens.ana });
    const list = await ctx.call('GET', '/missions', { token: fx.tokens.ana });
    const dash = await ctx.call('GET', '/dashboard', { token: fx.tokens.ana });
    const started = await start();
    for (const body of [got.body, list.body, dash.body, started]) {
      const text = JSON.stringify(body);
      for (const secret of ['"diagnosis"', '"findings"', '"answer"', 'Cercospora arachidicola', 'tiny dark tufts', 'rusty powder rubs off']) assert.ok(!text.includes(secret), `leaked ${secret}`);
    }
    assert.ok(got.body.scenarioData.public);
    const teacher = await ctx.call('GET', `/missions/${mission._id}`, { token: fx.tokens.teachA });
    assert.ok(JSON.stringify(teacher.body).includes('Cercospora arachidicola'), 'instructors see the full mission');
  });

  test('tools: the server gives each clue, repeats are free, the limit holds, and only for the owner', async () => {
    const s = await start();
    const r1 = await tool(s.attemptId, 'p4', 'underside');
    assert.equal(r1.status, 200);
    assert.match(r1.body.text, /rusty powder rubs off/);
    assert.equal(r1.body.left.underside, L1.toolLimits.underside - 1);
    const again = await tool(s.attemptId, 'p4', 'underside');
    assert.equal(again.body.left.underside, L1.toolLimits.underside - 1, 'the same tool on the same plant is free');
    const neutral = await tool(s.attemptId, 'p2', 'underside');
    assert.match(neutral.body.text, /Nothing unusual/);
    assert.equal((await tool(s.attemptId, 'p3', 'underside')).status, 200);
    const over = await tool(s.attemptId, 'p5', 'underside');
    assert.equal(over.status, 409, 'the limit is enforced by the server');
    assert.equal(over.body.code, 'tool_limit');
    assert.equal((await tool(s.attemptId, 'p1', 'microscope')).status, 400, 'the microscope is not in level 1');
    for (const old of ['smell', 'touch', 'compare', 'roots']) assert.equal((await tool(s.attemptId, 'p1', old)).status, 400, `${old} is no longer a tool`);
    assert.equal((await tool(s.attemptId, 'nope', 'underside')).status, 400);
    const ben = await tool(s.attemptId, 'p1', 'notes', fx.tokens.ben);
    assert.equal(ben.status, 403, "another account cannot use this student's attempt");
    const notes = await tool(s.attemptId, 'p1', 'notes');
    assert.match(notes.body.text, /rain/i, 'Field Notes give the field history');
    assert.ok(!('notes' in notes.body.left) && !('scope' in notes.body.left), 'Field Notes and the zoom scope are unlimited');
    const stem = await tool(s.attemptId, 'p1', 'stem');
    assert.equal(stem.body.visual, 'healthy');
  });

  test('a perfect journal scores 100 on the server; XP is awarded once', async () => {
    const s = await start();
    const pages = perfectPages(L1);
    await scopeAll(s.attemptId, pages);
    const r = await submit(s.attemptId, { pages }, fx.tokens.ana, fx.ana._id, { score: 5, isPassed: false });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.score, 100, 'the body score is ignored');
    assert.equal(r.body.isPassed, true);
    assert.equal(r.body.xpEarned, 150);
    assert.ok(r.body.breakdown.review.length >= 2, 'the review comes with the result');
    const s2 = await start();
    await scopeAll(s2.attemptId, pages);
    const again = await submit(s2.attemptId, { pages });
    assert.equal(again.body.xpEarned, 0, 'no XP for repeating the same score');
  });

  test('the minZoom rule: a mark below the symptom\'s magnification is a mark on healthy tissue', async () => {
    const pages = perfectPages(L1);
    const record = scopedRecord(pages);
    const at = (zoom) => ({ ...pages, p1: { ...pages.p1, marks: pages.p1.marks.map((m) => ({ ...m, zoom })) } });
    const high = scoreClinic(L1, { pages: at(20) }, record).breakdown;
    const low = scoreClinic(L1, { pages: at(1) }, record).breakdown;
    assert.equal(high.marks.found, high.marks.required);
    assert.equal(low.marks.found, high.marks.found - 1, 'the spot that needs 3× does not count at 1×');
    assert.equal(low.marks.wrong, 1);
    // Marks on a plant never put under the scope do not count at all.
    const unscoped = scoreClinic(L1, { pages }, { uses: {}, seen: {}, hints: 0 }).breakdown;
    assert.equal(unscoped.marks.found, 0);
  });

  test('wrong answers, extra tool uses and hints lower the score', async () => {
    const pages = perfectPages(L1);
    const wrong = { ...pages, p4: { ...pages.p4, disease: 'powdery-mildew', cause: 'virus' } };
    const a = scoreClinic(L1, { pages: wrong }, scopedRecord(pages));
    assert.equal(a.score, 100 - (CLINIC_POINTS.cause + CLINIC_POINTS.disease) / 2);
    const busy = { ...scopedRecord(pages), uses: { scope: 3, notes: 6, underside: 6, stem: 4 } };
    assert.ok(scoreClinic(L1, { pages }, busy).score < 100, 'many tool uses cost efficiency points');
    const hinted = { ...scopedRecord(pages), hints: 2 };
    assert.equal(scoreClinic(L1, { pages }, hinted).score, 90);
    const noMatch = { ...pages, p1: { ...pages.p1, request: undefined }, p2: { status: 'sick', cause: 'fungus', disease: 'peanut-leaf-spot', request: 'q1', symptoms: [] } };
    const wrongPlant = scoreClinic(L1, { pages: noMatch }, scopedRecord(pages));
    assert.deepEqual(wrongPlant.breakdown.requests[0], { requestId: 'q1', plantId: 'p2', rightPlantId: 'p1', match: false, cause: false, disease: false }, 'a healthy plant diagnosed as the client plant earns nothing for that client');
    assert.ok(wrongPlant.score <= 75);
  });

  test('hints: the server names a plant to examine, counts them and stops at the limit', async () => {
    const s = await start();
    const h1 = await hint(s.attemptId);
    assert.equal(h1.status, 200);
    assert.ok(['p1', 'p4'].includes(h1.body.plantId));
    assert.equal(h1.body.hintsLeft, 2);
    const h2 = await hint(s.attemptId);
    assert.notEqual(h2.body.plantId, h1.body.plantId, 'each hint names another plant');
    // Level 1 has two sick plants: nothing is left to hint at after two hints.
    assert.equal((await hint(s.attemptId)).status, 409);
    const pages = perfectPages(L1);
    await scopeAll(s.attemptId, pages);
    const r = await submit(s.attemptId, { pages });
    assert.equal(r.body.score, 90, 'two hints cost 5 points each');
  });

  test('tampered, unfinished, double and cross-account submissions record nothing', async () => {
    const s = await start();
    const pages = perfectPages(L1);
    const bad = [
      { pages: { ...pages, ghost: { status: 'sick' } } },
      { pages: { ...pages, p1: { ...pages.p1, disease: 'made-up' } } },
      { pages: { ...pages, p1: { ...pages.p1, cause: 'aliens' } } },
      { pages: { ...pages, p1: { ...pages.p1, symptoms: ['glitter'] } } },
      { pages: { ...pages, p2: { status: 'sick', cause: 'fungus', disease: 'bean-rust', request: 'q1' } } },
      { pages: { p1: pages.p1 } },
      { pages: { ...pages, p4: { ...pages.p4, disease: undefined } } },
      { nope: true },
    ];
    for (const answers of bad) {
      const r = await submit(s.attemptId, answers);
      assert.equal(r.status, 400, JSON.stringify(answers).slice(0, 80));
    }
    const unfinished = await submit(s.attemptId, { pages: { p1: pages.p1 } });
    assert.equal(unfinished.body.code, 'unfinished');
    assert.equal((await attempts()).length, 0, 'nothing recorded');
    const other = await submit(s.attemptId, { pages }, fx.tokens.ben, fx.ben._id);
    assert.equal(other.status, 403);
    const ok = await submit(s.attemptId, { pages });
    assert.equal(ok.status, 201);
    const twice = await submit(s.attemptId, { pages });
    assert.equal(twice.status, 409);
    assert.equal(twice.body.code, 'attempt_already_submitted');
    assert.equal((await tool(s.attemptId, 'p1', 'underside')).status, 409, 'no tool use after submitting');
    assert.equal((await attempts()).length, 1);
  });

  test('a submission without a started attempt is refused', async () => {
    const r = await submit(undefined, { pages: perfectPages(L1) });
    assert.equal(r.status, 428);
  });
});

describe('Plant Clinic tutorial', async () => {
  const tour = await import('../../frontend/src/components/missions/clinic/clinicTour.js');
  test('the practice plant is in no level, and its clues are worked out without any record', () => {
    for (const level of CONTENT.levels) assert.ok(!level.plants.some((p) => p.id === tour.PRACTICE_ID));
    const c = tour.practiceTool('notes');
    assert.match(c.text, /Practice clue/);
    assert.equal(tour.practiceTool('stem').visual, 'healthy');
    assert.equal(tour.practiceTool('microscope').visual, 'conidia-chain');
    assert.ok(tour.practiceMarked([tour.practiceMark()]));
    assert.ok(!tour.practiceMarked([{ ...tour.practiceMark(), zoom: 1 }]), 'the practice spot needs 2× like a real one');
  });

  test('nothing from the tutorial stays in the journal, the order or the clues', () => {
    const out = tour.stripPractice({
      pages: { practice: { status: 'sick' }, p1: { status: 'healthy' } },
      order: ['practice', 'p1'],
      clues: { 'practice:stem': {}, 'p1:stem': {} },
    });
    assert.deepEqual(out, { pages: { p1: { status: 'healthy' } }, order: ['p1'], clues: { 'p1:stem': {} } });
  });

  test('every feature, in order; the microscope only where it exists; the "new in this level" tour', () => {
    const ids = (steps) => steps.map((s) => s.id);
    const full1 = tour.buildClinicTour({ level: 1, data: publicClinic(CONTENT.levels[0]), mode: 'full' });
    assert.deepEqual(ids(full1), ['goal', 'requests', 'shelf', 'stage', 'tools', 'scope', 'mark', 'underside', 'stem', 'notes', 'note', 'book', 'journal', 'hint', 'score']);
    const full3 = tour.buildClinicTour({ level: 3, data: publicClinic(CONTENT.levels[2]), mode: 'full' });
    assert.ok(ids(full3).includes('microscope'));
    assert.deepEqual(ids(tour.buildClinicTour({ level: 3, data: publicClinic(CONTENT.levels[2]), mode: 'new' })), ['new-intro', 'microscope']);
    assert.deepEqual(tour.buildClinicTour({ level: 2, data: publicClinic(CONTENT.levels[1]), mode: 'new' }), []);
    const handsOn = full1.filter((s) => s.wait).map((s) => s.id);
    assert.deepEqual(handsOn, ['shelf', 'scope', 'mark', 'stem', 'note', 'book', 'journal']);
    for (const s of full1) {
      assert.ok(s.title && s.text, s.id);
      if (s.wait) assert.ok(s.wait.prompt && typeof s.wait.done === 'function' && typeof s.wait.showMe === 'function', s.id);
    }
  });
});

describe('Plant Clinic tutorial and the server', () => {
  let c2;
  let f2;
  let m;
  before(async () => {
    c2 = await startTestServer();
  });
  after(async () => {
    await c2?.stop();
  });
  test('the practice plant cannot spend a tool use, a hint or reach a journal on the server', async () => {
    f2 = await seedFixture(c2);
    m = await c2.models.Mission.create({ lessonId: f2.lesson._id, levelNumber: 3, maxXP: 150, gameType: 'plant-clinic', scenarioData: L1 });
    const s = await c2.call('POST', '/missionAttempts/start', { token: f2.tokens.ana, body: { missionId: m._id } });
    await ageSession(c2.models, s.body.attemptId);
    const r = await c2.call('POST', `/missionAttempts/${s.body.attemptId}/clinic/tool`, { token: f2.tokens.ana, body: { plantId: 'practice', tool: 'stem' } });
    assert.equal(r.status, 400);
    const session = await c2.models.MissionSession.findById(s.body.attemptId).lean();
    assert.equal(Object.keys(session.clinic.uses ?? {}).length, 0, 'no use recorded');
    assert.equal(Object.keys(session.clinic.seen ?? {}).length, 0, 'no plant examined on the record');
    const pages = { ...perfectPages(L1), practice: { status: 'sick', cause: 'fungus', disease: 'peanut-leaf-spot' } };
    const sub = await c2.call('POST', '/missionAttempts', { token: f2.tokens.ana, body: { attemptId: s.body.attemptId, studentId: f2.ana._id, missionId: m._id, answers: { pages }, timeSpentSeconds: 60 } });
    assert.equal(sub.status, 400, 'a practice page in the journal is refused');
  });
});
