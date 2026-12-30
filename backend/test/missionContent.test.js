/**
 * The mission content editor: the shared rules (utils/missionContent.js).
 *
 *   - golden plays: every built-in level shows and scores exactly as before
 *     the editor existed (test/fixtures/missionGolden.json was recorded with
 *     the code of commit a736000; since the decide route the student data of
 *     the four decision levels no longer holds points or feedback);
 *   - which fields can be edited, and that every rule of a game is locked;
 *   - text, photo, circle, pin, answer and XP checks;
 *   - what must be true before a level is published, per mission.
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { calculateXpAward, xpForScore } from '../utils/gamification.js';
import {
  XP_REWARD_RANGE, applyChanges, cleanChanges, contentProblems, describeContent, plantsThatFit, spotProblem, valueAt, xpProblem, xpTotals,
} from '../utils/missionContent.js';
import { missionForStudent } from '../utils/missionView.js';
import { scoreMission } from '../utils/scoring.js';
import { builtInLevels, playOf } from './missionLevels.js';

const here = (p) => path.resolve(path.dirname(fileURLToPath(import.meta.url)), p);
const GOLDEN = JSON.parse(fs.readFileSync(here('fixtures/missionGolden.json'), 'utf8'));
const LEVELS = builtInLevels();
const level = (module, position) => LEVELS.find((l) => l.module === module && l.position === position);
const sha = (v) => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 16);
const fieldsOf = (l, data = l.scenarioData) => describeContent(l.gameType, data).fields;
const edit = (l, changes) => {
  const r = cleanChanges(l.gameType, l.scenarioData, changes);
  assert.deepEqual(r.errors, []);
  return applyChanges(l.gameType, l.scenarioData, r.changes);
};
const problems = (l, changes, maxXP = l.maxXP) => contentProblems({ gameType: l.gameType, base: l.scenarioData, data: edit(l, changes), maxXP });
const UPLOADED = `/api/mission-pictures/${'a'.repeat(24)}`;
const photo = (extra = {}) => ({ src: UPLOADED, width: 1600, height: 1200, alt: 'A new photo', credit: null, ...extra });

describe('Shared files', () => {
  for (const f of ['missionContent.js', 'ipmFarmText.js', 'plantClinic.js', 'pestId.js', 'photoLabelling.js']) {
    test(`${f} is the same in the backend and the frontend`, { skip: !fs.existsSync(here(`../../frontend/src/utils/${f}`)) }, () => {
      assert.equal(fs.readFileSync(here(`../utils/${f}`), 'utf8'), fs.readFileSync(here(`../../frontend/src/utils/${f}`), 'utf8'));
    });
  }
});

describe('Golden plays: the built-in content is unchanged', () => {
  test('there are 25 levels: 5, 5, 6, 5 and 4', () => {
    assert.deepEqual([1, 2, 3, 4, 5].map((m) => LEVELS.filter((l) => l.module === m).length), [5, 5, 6, 5, 4]);
    assert.equal(GOLDEN.length, LEVELS.length);
  });
  LEVELS.forEach((l, i) => {
    test(`Module ${l.module}, level ${l.position}: same screen, answers, score and XP`, () => {
      const g = GOLDEN[i];
      assert.deepEqual([g.module, g.position, g.gameType, g.maxXP], [l.module, l.position, l.gameType, l.maxXP]);
      // With no changes (no version, or the seeded version 1) the level is the very same object.
      const data = applyChanges(l.gameType, l.scenarioData, []);
      assert.equal(data, l.scenarioData);
      assert.equal(sha(missionForStudent({ gameType: l.gameType, scenarioData: data }).scenarioData), g.student, 'what a student receives');
      for (const kind of ['good', 'weak']) {
        const s = scoreMission({ gameType: l.gameType, scenarioData: data, ...playOf(l, kind === 'good') });
        assert.equal(s.score, g[kind].score, `${kind} play: score`);
        assert.equal(sha(s.breakdown), g[kind].breakdown, `${kind} play: details`);
        assert.equal(calculateXpAward({ maxXP: l.maxXP, score: s.score, isPassed: s.score >= 70, previousAttempts: [] }), g[kind].xp, `${kind} play: XP`);
      }
    });
    test(`Module ${l.module}, level ${l.position}: the built-in content can be published as it is`, () => {
      assert.deepEqual(contentProblems({ gameType: l.gameType, data: l.scenarioData, maxXP: l.maxXP }), []);
      // Writing every value back as it is changes nothing.
      const all = fieldsOf(l).map((f) => ({ key: f.key, value: f.get(l.scenarioData) })).filter((c) => c.value !== undefined && c.value !== null);
      assert.deepEqual(cleanChanges(l.gameType, l.scenarioData, all), { changes: [], errors: [] });
    });
  });
  test('changed words do not change the score of a play', () => {
    for (const l of LEVELS) {
      const texts = fieldsOf(l).filter((f) => f.kind === 'text' || f.kind === 'long').map((f) => ({ key: f.key, value: `New ${f.key}`.slice(0, f.limit) }));
      const data = edit(l, texts);
      const before = scoreMission({ gameType: l.gameType, scenarioData: l.scenarioData, ...playOf(l, true) }).score;
      assert.equal(scoreMission({ gameType: l.gameType, scenarioData: data, ...playOf({ ...l, scenarioData: data }, true) }).score, before, `Module ${l.module}, level ${l.position}`);
    }
  });
});

/** Rules and flow of each game: none of these may ever be a field. */
const LOCKED = {
  'decision-making': ['scenarios', 'scenarios.s1', 'scenarios.s1.id', 'scenarios.s1.sceneKey', 'scenarios.s1.choices', 'scenarios.s1.choices.c1.points', 'scenarios.s1.choices.c1.icon', 'scenarios.s9.prompt'],
  'population-sim': ['sim', 'sim.et', 'sim.eil', 'sim.budget', 'sim.days', 'sim.spray.cost', 'field.scene', 'difficulty'],
  'plant-clinic': ['plants', 'requests', 'tools', 'toolPar', 'toolLimits', 'hintPenalty', 'hintsPerLevel', 'wrongMarkPenalty', 'symptomOptions', 'diseaseOptions', 'plants.p1.id', 'plants.p1.diagnosis.status', 'plants.p1.art', 'plants.p1.findings', 'plants.p1.tools.stem.visual', 'requests.q1.id', 'symptomOptions.99', 'plants.p99.tag'],
  'pest-identification': ['timeLimitSeconds', 'tryPenalty', 'triesPerSpecimen', 'freeReveals', 'revealPenalty', 'species', 'group', 'key', 'key.start', 'key.nodes', 'specimens', 'defense', 'retiredDex'],
  'photo-labelling': ['triesPerRound', 'hintsPerRound', 'rounds', 'rounds.goosegrass-whole-plant.labels', 'rounds.goosegrass-whole-plant.decoys', 'rounds.goosegrass-whole-plant.labels.stalk.id'],
  'ipm-farm': ['farm', 'farm.weeks', 'farm.budget', 'farm.tools', 'farm.options', 'farm.products', 'farm.objectives', 'farm.challenges', 'farm.events', 'farm.enemies', 'farm.plots', 'farm.words', 'farm.version'],
};

describe('Locked rules', () => {
  test('every rule key of every game is refused as locked', () => {
    for (const l of LEVELS) {
      for (const key of [...LOCKED[l.gameType], 'levelNumber', 'maxXP', 'gameType', 'isPublished', 'passMark', '__proto__.x', 'constructor', '', 'title.x']) {
        const r = cleanChanges(l.gameType, l.scenarioData, [{ key, value: 1 }]);
        assert.equal(r.errors[0]?.code, 'locked', `Module ${l.module} level ${l.position}: ${key}`);
        assert.equal(r.changes.length, 0);
      }
    }
  });
  test('the numbers of things never change, whatever is edited', () => {
    const shape = (v) => (Array.isArray(v) ? v.map(shape) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)])) : typeof v === 'number' ? v : typeof v);
    for (const l of LEVELS) {
      const texts = fieldsOf(l).filter((f) => f.kind === 'text' || f.kind === 'long').map((f) => ({ key: f.key, value: 'Changed' }));
      const data = edit(l, texts);
      const strip = (d) => { const c = structuredClone(d); if (c.farm) delete c.farm.words; return shape(c); };
      assert.deepEqual(strip(data), strip(l.scenarioData), `Module ${l.module}, level ${l.position}`);
    }
  });
  test('the editor lists the locked rules with their reason', () => {
    for (const l of LEVELS) {
      const { locked } = describeContent(l.gameType, l.scenarioData);
      assert.ok(locked.length >= 7);
      assert.ok(locked.every((x) => x.reason === 'Set by the system' && x.label && x.value));
    }
  });
  test('a value may not hide a rule: extra parts of a circle or a pin are refused', () => {
    const l = level(3, 1);
    const key = fieldsOf(l).find((f) => f.kind === 'spot').key;
    assert.match(cleanChanges(l.gameType, l.scenarioData, [{ key, value: { x: 10, y: 10, r: 5, zoom: 8 } }]).errors[0].message, /cannot be changed/);
  });
});

describe('Texts', () => {
  const l = level(1, 1);
  const one = (value, key = 'title') => cleanChanges(l.gameType, l.scenarioData, [{ key, value }]);
  test('plain text only, within the limit', () => {
    for (const bad of ['<b>Hi</b>', '<script>alert(1)</script>', 'x <img src=x onerror=alert(1)>', '< /p >', '<!-- x -->']) assert.match(one(bad).errors[0].message, /plain text only/);
    assert.match(one('x'.repeat(161)).errors[0].message, /up to 160 characters/);
    assert.match(one(12).errors[0].message, /must be text/);
    assert.match(one({ $gt: '' }).errors[0].message, /must be text/);
    assert.deepEqual(one('Yield is 5 < 7 and 9 > 3').errors, []);
  });
  test('spaces are tidied and hidden characters removed', () => {
    assert.equal(one('  A   new\n title\u200B\u202E ').changes[0].value, 'A new title');
    assert.equal(one('Line 1  \r\n\r\n\r\n\r\nLine 2', 'instructions').changes[0].value, 'Line 1\n\nLine 2');
  });
  test('an empty text is kept in a draft but listed as a thing to fix', () => {
    assert.deepEqual(problems(l, [{ key: 'title', value: '  ' }]).map((p) => [p.key, p.view]), [['title', 'intro']]);
  });
  test('the same key two times is refused', () => {
    assert.equal(cleanChanges(l.gameType, l.scenarioData, [{ key: 'title', value: 'a' }, { key: 'title', value: 'b' }]).errors[0].code, 'invalid');
  });
});

describe('XP reward', () => {
  test('only whole numbers in the range', () => {
    assert.deepEqual([XP_REWARD_RANGE.min, XP_REWARD_RANGE.max], [0, 300]);
    for (const bad of [-1, 0.5, 301, 1e9, '100', null, undefined, NaN, Infinity, [100]]) assert.ok(xpProblem(bad), String(bad));
    for (const good of [0, 1, 100, 250, 300]) assert.equal(xpProblem(good), '');
  });
  test('all built-in rewards are inside the range', () => LEVELS.forEach((l) => assert.equal(xpProblem(l.maxXP), '')));
  test('the module total warns above 50 percent difference', () => {
    const rows = (a, b) => [{ maxXP: a, defaultXP: 100 }, { maxXP: b, defaultXP: 100 }];
    assert.deepEqual(xpTotals(rows(150, 150)), { total: 300, normal: 200, far: false });
    assert.equal(xpTotals(rows(151, 150)).far, true);
    assert.equal(xpTotals(rows(50, 49)).far, true);
    assert.equal(xpTotals(rows(50, 50)).far, false);
  });
  test('a raised reward is not paid again for a level already cleared', () => {
    const before = [{ score: 90, isPassed: true, levelXP: 100 }];
    assert.equal(calculateXpAward({ maxXP: 200, score: 90, isPassed: true, previousAttempts: before }), 0);
    assert.equal(calculateXpAward({ maxXP: 200, score: 100, isPassed: true, previousAttempts: before }), 20);
    // The Bug Lab stores what the run was worth: counted at the reward of now.
    const lab = [{ score: 100, isPassed: true, runXP: 150, levelXP: 150 }];
    assert.equal(calculateXpAward({ maxXP: 300, score: 100, isPassed: true, runXP: 300, previousAttempts: lab }), 0);
    assert.equal(calculateXpAward({ maxXP: 300, score: 100, isPassed: true, runXP: 300, previousAttempts: [{ ...lab[0], runXP: 120 }] }), 60);
    assert.equal(calculateXpAward({ maxXP: 150, score: 100, isPassed: true, runXP: 150, previousAttempts: [{ score: 80, isPassed: true, runXP: 0, levelXP: 0 }] }), 150 - xpForScore(150, 80));
  });
  test('without an XP change the replay rule is exactly as before', () => {
    const p = [{ score: 80, isPassed: true, runXP: 110, levelXP: 150 }, { score: 100, isPassed: false }];
    assert.equal(calculateXpAward({ maxXP: 150, score: 100, isPassed: true, runXP: 150, previousAttempts: p }), 40);
    assert.equal(calculateXpAward({ maxXP: 150, score: 60, isPassed: false, previousAttempts: p }), 0);
  });
});

describe('Photos', () => {
  const l = level(4, 1);
  const key = 'rounds.goosegrass-whole-plant.photo';
  const one = (value) => cleanChanges(l.gameType, l.scenarioData, [{ key, value }]);
  test('only uploaded photos or the photo that was there', () => {
    for (const src of ['https://example.com/a.jpg', 'javascript:alert(1)', '/images/other.jpg', `${UPLOADED}?size=small`, 'data:image/png;base64,AAAA', '/api/mission-pictures/xyz']) assert.match(one(photo({ src })).errors[0].message, /uploaded here/);
    assert.deepEqual(one(photo()).errors, []);
    assert.equal(one(photo()).changes[0].value.small, `${UPLOADED}?size=small`);
  });
  test('the description is required, small photos are refused', () => {
    assert.match(problems(l, [{ key, value: photo({ alt: ' ' }) }])[0].message, /description/);
    assert.match(problems(l, [{ key, value: photo({ width: 790, height: 600 }) }])[0].message, /too small.*800/);
    assert.deepEqual(problems(l, [{ key, value: photo({ width: 800, height: 600 }) }]), []);
  });
  test('the credit is optional plain text, its links must be web links', () => {
    assert.match(one(photo({ credit: { author: '<i>me</i>' } })).errors[0].message, /plain text/);
    assert.match(one(photo({ credit: { author: 'Me', source: 'javascript:alert(1)' } })).errors[0].message, /http/);
    const d = edit(l, [{ key, value: photo({ credit: { author: 'Me', licence: 'CC BY 4.0', licenceUrl: '', source: 'https://example.com/1' } }) }]);
    const r = valueAt(d, 'rounds.goosegrass-whole-plant');
    assert.deepEqual([r.image, r.width, r.height, r.alt, r.credit, r.license], [UPLOADED, 1600, 1200, 'A new photo', 'Me', 'CC BY 4.0']);
  });
  test('only the description of a built-in photo changes: the rest of the photo stays', () => {
    const c = level(2, 1);
    const f = fieldsOf(c).find((x) => x.key.endsWith('.photos.plant'));
    const now = f.get(c.scenarioData);
    const d = edit(c, [{ key: f.key, value: { ...now, alt: 'Another description', width: 5 } }]);
    const [before, after] = [c.scenarioData, d].map((x) => valueAt(x, f.key.replace('.plant', '')).plant);
    assert.deepEqual({ ...after, alt: undefined }, { ...before, alt: undefined });
  });
  test('a new plant photo gets its shelf copy, and the old credit goes away', () => {
    const c = level(2, 1);
    const f = fieldsOf(c).find((x) => x.key.endsWith('.photos.plant'));
    const d = edit(c, [{ key: f.key, value: photo() }]);
    const p = valueAt(d, f.key.replace('.plant', ''));
    assert.equal(p.plant.src, UPLOADED);
    assert.equal(p.thumb.src, `${UPLOADED}?size=small`);
    assert.ok(!p.credits.some((x) => x.view === 'plant' || x.view === 'thumb'));
    assert.ok(p.credits.some((x) => x.view === 'leaf'));
    const shown = missionForStudent({ gameType: c.gameType, scenarioData: d }).scenarioData.plants[0];
    assert.equal(shown.plantPhoto.src, UPLOADED);
    assert.equal(shown.plantPhoto.alt, 'A new photo');
  });
  test('a new Bug Lab photo reaches the student with its description', () => {
    const b = level(3, 1);
    const f = fieldsOf(b).find((x) => x.kind === 'photo');
    const shown = missionForStudent({ gameType: b.gameType, scenarioData: edit(b, [{ key: f.key, value: photo() }]) }).scenarioData.specimens[0].photo;
    assert.deepEqual([shown.src, shown.small, shown.alt, shown.file], [UPLOADED, `${UPLOADED}?size=small`, 'A new photo', undefined]);
  });
});

describe('Plant Clinic', () => {
  const l = level(2, 1);
  const d = l.scenarioData;
  const [q1, q2] = d.requests;
  test('each client fits exactly one plant', () => {
    for (const x of LEVELS.filter((y) => y.module === 2)) for (const q of x.scenarioData.requests) assert.deepEqual(plantsThatFit(x.scenarioData, q).map((p) => p.id), [q.answer.plantId]);
  });
  test('the answer plant sets the crop of the description', () => {
    const a = edit(l, [{ key: `requests.${q1.id}.@plant`, value: q2.answer.plantId }]);
    const r = valueAt(a, `requests.${q1.id}`);
    assert.equal(r.answer.plantId, q2.answer.plantId);
    assert.equal(r.requestMatch.plantId, q2.answer.plantId);
    assert.equal(r.requestMatch.crop, d.plants.find((p) => p.id === q2.answer.plantId).crop);
  });
  test('two clients with the same plant, a healthy plant, or wrong symptoms are listed', () => {
    assert.ok(problems(l, [{ key: `requests.${q1.id}.@plant`, value: q2.answer.plantId }]).some((p) => /same plant/.test(p.message)));
    const healthy = d.plants.find((p) => p.diagnosis.status === 'healthy');
    assert.ok(problems(l, [{ key: `requests.${q1.id}.@plant`, value: healthy.id }]).some((p) => /healthy/.test(p.message)));
    const other = d.symptomOptions.find((s) => !d.plants.find((p) => p.id === q1.answer.plantId).diagnosis.symptoms.includes(s.id));
    assert.ok(problems(l, [{ key: `requests.${q1.id}.requestMatch.symptoms`, value: [other.id] }]).some((p) => /does not have all/.test(p.message)));
  });
  test('two plants of one crop are refused', () => {
    assert.ok(problems(l, [{ key: `plants.${d.plants[1].id}.crop`, value: d.plants[0].crop }]).some((p) => /4 different crops/.test(p.message)));
  });
  test('terms come from the approved list, and an answer must be in the lists of the level', () => {
    const terms = { symptoms: [...d.symptomOptions, { id: 'new-spot', label: 'New spot', meaning: 'x', kind: 'symptom' }], diseases: [...d.diseaseOptions, { id: 'new-disease', name: 'New disease' }] };
    assert.equal(cleanChanges(l.gameType, d, [{ key: 'diseaseOptions.0', value: 'made-up' }], { terms }).errors[0].code, 'invalid');
    const used = d.plants.find((p) => p.id === q1.answer.plantId).diagnosis.disease;
    const at = d.diseaseOptions.findIndex((o) => o.id === used);
    const change = cleanChanges(l.gameType, d, [{ key: `diseaseOptions.${at}`, value: 'new-disease' }], { terms }).changes;
    const data = applyChanges(l.gameType, d, change, { terms });
    assert.equal(data.diseaseOptions[at].name, 'New disease');
    assert.ok(contentProblems({ gameType: l.gameType, base: d, data, maxXP: 150, ctx: { terms } }).some((p) => p.key.endsWith('diagnosis.disease')));
    // In one save: the new disease in the list, and the answer that uses it.
    const both = cleanChanges(l.gameType, d, [{ key: `diseaseOptions.${at}`, value: 'new-disease' }, { key: `plants.${q1.answer.plantId}.diagnosis.disease`, value: 'new-disease' }], { terms });
    assert.deepEqual(both.errors, []);
    assert.deepEqual(contentProblems({ gameType: l.gameType, base: d, data: applyChanges(l.gameType, d, both.changes, { terms }), maxXP: 150, ctx: { terms } }), []);
    assert.ok(problems(l, [{ key: 'symptomOptions.0', value: d.symptomOptions[1].id }]).some((p) => /two times/.test(p.message)));
  });
});

describe('Bug Lab', () => {
  const l = level(3, 5);
  const s = l.scenarioData.specimens[0];
  const spots = s.features.filter((f) => f.hotspot);
  const key = (f) => `specimens.${s.id}.features.${f.id}.hotspot`;
  test('a circle must be inside the photo and may not cover another', () => {
    assert.match(cleanChanges(l.gameType, l.scenarioData, [{ key: key(spots[0]), value: { x: 101, y: 10, r: 5 } }]).errors[0].message, /inside the photo/);
    assert.match(cleanChanges(l.gameType, l.scenarioData, [{ key: key(spots[0]), value: { x: 10, y: 10, r: 31 } }]).errors[0].message, /size from 1 to 30/);
    const { x, y } = spots[1].hotspot;
    const found = problems(l, [{ key: key(spots[0]), value: { x, y, r: 5 } }]);
    assert.ok(found.some((p) => /covers another/.test(p.message)), JSON.stringify(found));
    assert.match(spotProblem({ x: 1, y: 50, r: 20 }), /outside/);
    assert.equal(spotProblem({ x: 50, y: 50, r: 10 }, [{ x: 80, y: 50, r: 10 }]), '');
  });
  test('moving a circle keeps its zoom', () => {
    const d = edit(l, [{ key: key(spots[0]), value: { x: 12.34, y: 20, r: 6 } }]);
    assert.deepEqual(valueAt(d, key(spots[0])), { ...spots[0].hotspot, x: 12.3, y: 20, r: 6 });
  });
  test('the right answer must be reachable with the parts of the photo', () => {
    const [bird] = Object.keys(l.scenarioData.key.results).filter((r) => r === 'seed-bird');
    assert.deepEqual(problems(l, [{ key: `specimens.${s.id}.answer.kind`, value: bird }]), [], 'a bird needs covering and mouthparts, which this photo has');
    assert.equal(cleanChanges(l.gameType, l.scenarioData, [{ key: `specimens.${s.id}.answer.kind`, value: 'dragon' }]).errors[0].code, 'invalid');
  });
  test('the name cards are different and hold the right name', () => {
    assert.ok(problems(l, [{ key: `specimens.${s.id}.speciesChoices.1`, value: s.speciesChoices[0] }]).some((p) => /cards are the same/.test(p.message)));
    const at = s.speciesChoices.indexOf(s.answer.species);
    const other = l.scenarioData.speciesOptions.find((o) => !s.speciesChoices.includes(o.id));
    assert.ok(problems(l, [{ key: `specimens.${s.id}.speciesChoices.${at}`, value: other.id }]).some((p) => p.key === `specimens.${s.id}.answer.species`));
  });
  test('one card of the field must fit no pest', () => {
    const all = l.scenarioData.defense.tray.map((t) => t.id);
    assert.ok(problems(l, [{ key: `defense.pests.${l.scenarioData.defense.pests[0].id}.accept`, value: all }]).some((p) => /fit no pest/.test(p.message)));
  });
});

describe('Label levels', () => {
  const l = level(4, 1);
  const r = l.scenarioData.rounds[0];
  const at = (i, part) => `rounds.${r.id}.labels.${r.labels[i].id}.${part}`;
  test('labels are different and not empty', () => {
    assert.ok(problems(l, [{ key: at(0, 'text'), value: r.labels[1].text.toUpperCase() }]).some((p) => /two times/.test(p.message)));
    assert.ok(problems(l, [{ key: at(0, 'text'), value: r.decoys[0].text }]).some((p) => /two times/.test(p.message)));
    assert.deepEqual(problems(l, [{ key: at(0, 'text'), value: '' }]).map((p) => p.key), [at(0, 'text')]);
  });
  test('pins stay inside the photo and apart', () => {
    assert.match(cleanChanges(l.gameType, l.scenarioData, [{ key: at(0, 'pin'), value: { x: -1, y: 5 } }]).errors[0].message, /inside the photo/);
    assert.ok(problems(l, [{ key: at(0, 'pin'), value: { x: r.labels[1].x, y: r.labels[1].y } }]).some((p) => /same place/.test(p.message)));
    const d = edit(l, [{ key: at(0, 'pin'), value: { x: 40, y: 45.04 } }]);
    assert.deepEqual([valueAt(d, `rounds.${r.id}.labels.${r.labels[0].id}`).x, valueAt(d, `rounds.${r.id}.labels.${r.labels[0].id}`).y], [40, 45]);
  });
});

describe('Decision game', () => {
  const l = level(1, 1);
  const s = l.scenarioData.scenarios[0];
  test('another best card swaps the points, so scoring keeps its steps', () => {
    const before = s.choices.map((c) => c.points);
    const worst = s.choices.reduce((a, b) => (b.points < a.points ? b : a));
    const d = edit(l, [{ key: `scenarios.${s.id}.@best`, value: worst.id }]);
    const after = valueAt(d, `scenarios.${s.id}.choices`);
    assert.equal(after.find((c) => c.id === worst.id).points, 100);
    assert.deepEqual(after.map((c) => c.points).sort(), [...before].sort());
    assert.equal(scoreMission({ gameType: l.gameType, scenarioData: d, ...playOf({ ...l, scenarioData: d }, true) }).score, 100);
  });
  test('every card needs feedback', () => {
    const key = `scenarios.${s.id}.choices.${s.choices[2].id}.outcome`;
    assert.deepEqual(problems(l, [{ key, value: '' }]).map((p) => p.key), [key]);
  });
});

describe('IPM farm and the season game', () => {
  test('the words of a control and a pest can be changed for one level', () => {
    const l = level(5, 1);
    const d = edit(l, [{ key: 'farm.words.controls.bt.does', value: 'New words' }, { key: 'farm.words.pests.stemBorer.signs', value: 'New signs' }, { key: 'farm.plots.rice-a.name', value: 'My paddy' }]);
    assert.deepEqual(d.farm.words, { controls: { bt: { does: 'New words' } }, pests: { stemBorer: { signs: 'New signs' } } });
    assert.equal(d.farm.plots[0].name, 'My paddy');
    const { words, ...rest } = d.farm;
    assert.ok(words);
    assert.deepEqual({ ...rest, plots: l.scenarioData.farm.plots }, l.scenarioData.farm);
  });
  test('a control that is not in the level has no field', () => {
    assert.equal(cleanChanges('ipm-farm', level(5, 1).scenarioData, [{ key: 'farm.words.controls.ducks.does', value: 'x' }]).errors[0].code, 'locked');
  });
});

describe('Old versions stay safe', () => {
  test('a key that no longer exists is skipped when a level is built', () => {
    const l = level(1, 1);
    assert.deepEqual(applyChanges(l.gameType, l.scenarioData, [{ key: 'scenarios.gone.prompt', value: 'x' }, { key: 'farm.weeks', value: 99 }]), l.scenarioData);
  });
});
