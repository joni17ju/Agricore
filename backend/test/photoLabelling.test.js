/**
 * Photo labelling: the shared rules (dealing, checking, revealing, scoring,
 * validation) and the content files. Pure functions; no database.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as L from '../utils/photoLabelling.js';
import { STATES, buildLabellingMission, loadLabellingModule } from '../utils/labellingContent.js';
import { validateScenario } from '../utils/missionValidation.js';
import { SAMPLE, rightPlacements } from './labellingSample.js';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const BROWSER = here('../../frontend/src/utils/photoLabelling.js');

let n = 0;
const newId = () => `card${(n += 1)}`;

describe('photo-labelling rules', () => {
  test('the browser copy is identical to the server copy', { skip: !fs.existsSync(BROWSER) && 'no frontend' }, () => {
    assert.equal(fs.readFileSync(BROWSER, 'utf8'), fs.readFileSync(here('../utils/photoLabelling.js'), 'utf8'));
  });

  test('what students receive has no answer key: no label text, no facts, no card ids', () => {
    const pub = L.publicScenario(SAMPLE);
    const text = JSON.stringify(pub);
    for (const r of SAMPLE.rounds) for (const l of r.labels) {
      assert.ok(!text.includes(l.text), `"${l.text}" leaked`);
      assert.ok(!text.includes(l.fact), 'a fact leaked');
    }
    assert.deepEqual(pub.rounds[0].boxes.map((b) => b.id), ['b1', 'b2', 'b3']);
    assert.equal(pub.rounds[0].boxes[2].side, 'right', 'auto side follows the point (x ≥ 50 → right)');
  });

  test('dealing: every label and decoy is a card with an opaque id; same seed, same order', () => {
    const a = L.dealCards(SAMPLE, 42, newId);
    assert.equal(a.cards.one.length, 4);
    assert.ok(a.cards.one.every((c) => /^card\d+$/.test(c.id)));
    assert.equal(Object.values(a.key.one).filter((v) => v.startsWith('~')).length, 1);
    const b = L.dealCards(SAMPLE, 42, newId);
    assert.deepEqual(a.cards.one.map((c) => c.text), b.cards.one.map((c) => c.text));
  });

  test('checking marks each box; the decoy is never right; bad placements are refused', () => {
    const { key } = L.dealCards(SAMPLE, 7, newId);
    const right = rightPlacements(SAMPLE, 'one', key);
    const all = L.checkRound(SAMPLE, 'one', right, key);
    assert.equal(all.correct, 3);
    assert.equal(all.complete, true);
    const decoy = Object.entries(key.one).find(([, v]) => v.startsWith('~'))[0];
    const wrong = { ...right, b1: decoy };
    const r = L.checkRound(SAMPLE, 'one', wrong, key);
    assert.equal(r.correct, 2);
    assert.equal(r.results.b1, false);
    assert.equal(L.checkRound(SAMPLE, 'one', { b1: right.b1, b2: right.b1 }, key).ok, false, 'one card in two boxes');
    assert.equal(L.checkRound(SAMPLE, 'one', { b9: right.b1 }, key).ok, false, 'unknown box');
    assert.equal(L.checkRound(SAMPLE, 'one', { b1: 'forged' }, key).ok, false, 'a card from nowhere');
    const { key: other } = L.dealCards(SAMPLE, 8, newId);
    assert.equal(L.checkRound(SAMPLE, 'one', rightPlacements(SAMPLE, 'one', other), key).ok, false, 'cards from another attempt');
  });

  test('round scores: tries and hints cost points; revealed rounds earn at most 60', () => {
    assert.equal(L.scoreRound({ tries: 1, hints: 0, solved: true }), 100);
    assert.equal(L.scoreRound({ tries: 2, hints: 1, solved: true }), 70);
    assert.equal(L.scoreRound({ tries: 3, hints: 0, solved: false, correct: 2, total: 4 }), 30);
    assert.equal(L.scoreRound({ tries: 0 }), 0);
    assert.deepEqual([95, 75, 45, 10].map(L.starsFor), [3, 2, 1, 0]);
  });

  test('the mission score comes from the record; unfinished or mismatched rounds are refused', () => {
    const { key } = L.dealCards(SAMPLE, 1, newId);
    const rounds = {};
    const answers = { rounds: {} };
    for (const r of SAMPLE.rounds) {
      const last = rightPlacements(SAMPLE, r.id, key);
      rounds[r.id] = { tries: 1, hints: 0, solved: true, correct: 3, total: 3, last };
      answers.rounds[r.id] = last;
    }
    const ok = L.scoreLabelling(SAMPLE, answers, { key, rounds });
    assert.equal(ok.score, 100);
    assert.equal(ok.breakdown.rounds.length, 3);
    assert.ok(ok.breakdown.rounds[0].boxes.every((b) => b.right && b.fact));
    const unfinished = L.scoreLabelling(SAMPLE, answers, { key, rounds: { ...rounds, two: { tries: 1, solved: false } } });
    assert.ok(unfinished.breakdown.invalid);
    const tampered = L.scoreLabelling(SAMPLE, { rounds: { ...answers.rounds, one: { ...answers.rounds.one, b1: answers.rounds.one.b2, b2: answers.rounds.one.b1 } } }, { key, rounds });
    assert.ok(tampered.breakdown.invalid);
    assert.ok(L.scoreLabelling(SAMPLE, answers, null).breakdown.invalid, 'no record');
  });

  test('the editor validation', () => {
    assert.deepEqual(validateScenario('photo-labelling', SAMPLE).errors, []);
    const bad = structuredClone(SAMPLE);
    bad.rounds[0].labels[0].x = 140;
    bad.rounds[1].labels[1].id = 'a';
    bad.rounds[2].image = 'http://elsewhere/x.png';
    assert.equal(validateScenario('photo-labelling', bad).errors.length, 3);
    assert.ok(validateScenario('photo-labelling', { title: 'x' }).errors.length > 0, 'no rounds');
  });
});

describe('photo-labelling content (frontend/public/images/labelling)', () => {
  const mod = loadLabellingModule('module-4');

  test('every Module 4 round file is valid; none is ready without its photo', () => {
    assert.deepEqual(mod.problems, []);
    for (const r of Object.values(mod.rounds)) {
      assert.deepEqual(r.problems, [], r.file);
      if (!r.image) assert.equal(r.state, STATES.PENDING, r.file);
    }
  });

  test('missions.json lists existing rounds, and no mission is built without 3 ready rounds', () => {
    for (const entry of mod.manifest.missions) {
      for (const id of entry.rounds) assert.ok(mod.rounds[id], `${id} listed but missing`);
      const built = buildLabellingMission(mod, entry);
      if (built.ready.length < 3) assert.equal(built.scenarioData, null);
    }
  });
});
