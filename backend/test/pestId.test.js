/**
 * Bug Lab (Module 3): the shared rules (utils/pestId.js) and the server.
 *
 *   - rules: the byte-identical copies, the six levels, what students
 *     receive (no answer key; in a mixed level the same card for every
 *     specimen), reveal limits and free reveals, the key flow (arthropod or
 *     vertebrate first in level 1), locked key questions until the needed
 *     feature is found (no hints of any kind since lab 4), key and species
 *     scoring, field defence matching, scoring and penalties, old-version
 *     records, the labels, the Pest Dex cards kept (retired ones too);
 *   - the content checker (npm run check:pest-lab) and the install mapping;
 *   - the photo fetcher and checker (mocked network);
 *   - the static background: no animation or transition anywhere in it;
 *   - on the server: answers hidden from the browser (network responses),
 *     actions answered and recorded, full play scored from the record, the
 *     Pest Dex, and tampered, unfinished, repeated and other-account
 *     submissions refused.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ageSession, seedFixture, startTestServer } from './helpers.js';
import {
  CAT_LABELS, LAB_VERSION, applyDefend, applyKey, applyReveal, applySpecies, catLabel, keyPath, keySlots, levelGroup, pestFinished, publicIds, retiredDexEntries, publicPest, recOf, scorePest, validatePestScenario,
} from '../utils/pestId.js';
import * as pestModule from '../utils/pestId.js';
import { planPestInstall, prepareLevels } from '../scripts/lib/pestIdInstall.js';
import { PHOTO_DIR, allowedLicence, checkPhotos, fetchPhotos } from '../scripts/lib/entomologyPhotos.js';
import { MAX_WORDS, checkPestLab, longSentences } from '../scripts/lib/pestLabCheck.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CONTENT = JSON.parse(fs.readFileSync(path.join(HERE, '../content/pest-id/module-3.json'), 'utf8'));
const CREDITS = JSON.parse(fs.readFileSync(path.join(PHOTO_DIR, 'credits.json'), 'utf8')).photos;
const [L1, L2, L3, L4, L5, L6] = CONTENT.levels;
const spec = (level, id) => level.specimens.find((s) => s.id === id);
const FRONT = path.join(HERE, '../../frontend/src');
const hasFrontend = fs.existsSync(FRONT);

/** Applies an action and returns [record, result]; fails the test on a refusal. */
const ok = (r) => {
  assert.ok(r.ok, r.error);
  return r;
};
const pidOf = (s, cat) => publicIds(s)[s.features.find((f) => f.cat === cat).id];
/** Plays a level perfectly with the rules: every feature, the key, the species, the defence. */
function playPerfect(level, { reveal = 'all' } = {}) {
  let rec = recOf(null);
  for (const s of level.specimens) {
    const feats = reveal === 'all' ? s.features : s.features.filter((f) => keyPath(level, s.answer.kind).some((p) => level.key.nodes[p.node].needs === f.cat));
    for (const f of feats) rec = ok(applyReveal(level, rec, s.id, publicIds(s)[f.id])).record;
    for (const p of keyPath(level, s.answer.kind)) rec = ok(applyKey(level, rec, s.id, p.node, p.option)).record;
    if (level.species) rec = ok(applySpecies(level, rec, s.id, s.answer.species)).record;
  }
  for (const p of level.defense?.pests ?? []) rec = ok(applyDefend(level, rec, p.id, p.accept[0])).record;
  return rec;
}

describe('Bug Lab rules and content', () => {
  test('the browser and the server use byte-identical copies of the rules', { skip: !hasFrontend && 'no frontend checkout' }, () => {
    assert.equal(fs.readFileSync(path.join(FRONT, 'utils/pestId.js'), 'utf8'), fs.readFileSync(path.join(HERE, '../utils/pestId.js'), 'utf8'));
  });

  test('six valid levels of exactly 3 specimens; examine and identify, species from level 3, field defence from level 4', () => {
    assert.equal(LAB_VERSION, 5);
    assert.equal(CONTENT.levels.length, 6);
    CONTENT.levels.forEach((l, i) => {
      assert.deepEqual(validatePestScenario(l), [], l.title);
      assert.equal(l.lab, LAB_VERSION);
      assert.equal(l.specimens.length, 3, `level ${i + 1} has 3 specimens`);
      assert.equal(Boolean(l.species), i >= 2, `species in level ${i + 1}`);
      assert.deepEqual(publicPest(l).steps, i >= 3 ? ['examine', 'identify', 'defend'] : ['examine', 'identify']);
      for (const s of l.specimens) assert.ok(s.features.some((f) => f.hotspot), `${s.id} has hotspots`);
      for (const p of l.defense?.pests ?? []) if (p.specimen) assert.ok(l.specimens.some((s) => s.id === p.specimen), `${p.id} has its specimen`);
    });
    assert.deepEqual(validatePestScenario({ ...L2, specimens: [...L2.specimens, L3.specimens[0]] }).some((e) => /exactly 3 specimens/.test(e)), true);
  });

  test('the 3 specimens of a level still reach every key question they reached before; level 1 has a vertebrate and an arthropod', () => {
    // The questions each level's specimens reached before lab 4 (level 4 never reached "mouth", level 6 never "vert").
    const before = [['group', 'vert', 'legs'], ['pairs', 'front', 'mouth'], ['winged', 'pairs', 'front', 'mouth', 'larva'], ['winged', 'pairs', 'front', 'larva'], ['cover', 'teeth', 'beak'], ['group', 'legs', 'front', 'rest']];
    CONTENT.levels.forEach((l, i) => {
      const reached = new Set(l.specimens.flatMap((s) => keyPath(l, s.answer.kind).map((p) => p.node)));
      assert.deepEqual([...reached].sort(), [...before[i]].sort(), `level ${i + 1}`);
    });
    const kinds = L1.specimens.map((s) => s.card);
    assert.ok(kinds.includes('vertebrate') && kinds.some((k) => k !== 'vertebrate'), 'level 1: one vertebrate and arthropods');
  });

  test('no hints: the rules have no hint, guide or look, and nothing costs hint points', () => {
    for (const name of ['applyGuide', 'applyLook', 'pestHint']) assert.equal(pestModule[name], undefined, name);
    for (const l of CONTENT.levels) {
      const pub = publicPest(l);
      for (const k of ['hintPenalty', 'hintsPerLevel', 'lookPenalty', 'looksPerLevel']) {
        assert.equal(pub[k], undefined, `${l.title}: ${k}`);
        assert.equal(l[k], undefined, `${l.title} content: ${k}`);
      }
      const r = scorePest(l, {}, playPerfect(l, { reveal: 'needed' }));
      assert.deepEqual(Object.keys(r.breakdown.penalties).sort(), ['defense', 'reveals', 'tries']);
      const w = r.breakdown.weights;
      assert.equal(w.features + w.kind + w.species + w.defense, 100, `${l.title}: weights add up to 100`);
    }
    // A record holding old hint fields scores the same as without them.
    const rec = playPerfect(L1);
    assert.equal(scorePest(L1, {}, { ...rec, looks: [{ specimenId: 'x' }], hints: 2 }).score, 100);
  });

  test('every specimen and defence photo has a credit with an allowed licence', () => {
    const { levels, missing } = prepareLevels(CONTENT.levels, { photoDir: PHOTO_DIR, credits: CREDITS });
    assert.deepEqual(missing, []);
    for (const l of levels) {
      for (const s of l.specimens) assert.ok(allowedLicence(s.photo.credit.licence), s.id);
      for (const p of l.defense?.pests ?? []) assert.ok(p.photo.credit.author, p.id);
    }
  });

  test('students receive photos, hotspot places, the key questions and cards: no feature text, answer, match or reason', () => {
    for (const l of CONTENT.levels) {
      const txt = JSON.stringify(publicPest(l));
      assert.doesNotMatch(txt, /"answer"|"accept"|"whyNot"|"why"|"tip"|"dex"|"text"|"how"|"title":"[^"]*"\s*,\s*"text"/);
      for (const s of l.specimens) for (const f of s.features) assert.ok(!txt.includes(f.text), `${s.id} ${f.cat}`);
      for (const s of publicPest(l).specimens) for (const h of s.hotspots) assert.match(h.id, /^h\d+$/, 'hotspot ids say nothing about the body part');
    }
  });

  test('reveals: the text comes from the server; all free in levels 1–2; in level 3 the first 4 of a specimen are free; repeats count once', () => {
    const s = L1.specimens[0];
    const r = ok(applyReveal(L1, null, s.id, 'h1'));
    assert.equal(r.feature.title, s.features[0].title);
    assert.equal(r.feature.free, true);
    assert.equal(applyReveal(L1, null, s.id, 'h99').ok, false);
    assert.equal(applyReveal(L1, null, 'ghost', 'h1').ok, false);
    const t = L3.specimens[0];
    let rec = recOf(null);
    const ids = Object.values(publicIds(t));
    const costs = ids.map((id) => {
      const x = ok(applyReveal(L3, rec, t.id, id));
      rec = x.record;
      return x.feature.cost;
    });
    assert.deepEqual(costs, ids.map((_, i) => (i < 4 ? 0 : L3.revealPenalty)));
    const again = ok(applyReveal(L3, rec, t.id, ids[0]));
    assert.equal(again.feature.again, true);
    assert.equal(again.record.reveals[t.id].length, ids.length);
  });

  test('a key question is locked until the feature it needs is found; a stale question is refused', () => {
    const s = spec(L1, 'l1-grasshopper');
    const locked = applyKey(L1, null, s.id, 'group', 'shell');
    assert.equal(locked.ok, false);
    assert.equal(locked.code, 'locked');
    assert.match(locked.error, /body covering/i);
    let rec = ok(applyReveal(L1, null, s.id, pidOf(s, 'covering'))).record;
    assert.equal(applyKey(L1, rec, s.id, 'legs', 'six').code, 'key_stale', 'the legs question comes second');
    const first = ok(applyKey(L1, rec, s.id, 'group', 'shell'));
    assert.equal(first.correct, true);
    assert.equal(first.next, 'legs');
    assert.equal(first.result, undefined);
    assert.equal(applyKey(L1, first.record, s.id, 'legs', 'six').code, 'locked', 'the legs question is locked until the legs are found');
    rec = ok(applyReveal(L1, first.record, s.id, pidOf(s, 'legs'))).record;
    const done = ok(applyKey(L1, rec, s.id, 'legs', 'six'));
    assert.equal(done.result, 'insect');
    assert.equal(done.resultLabel, 'Arthropod: insect');
    assert.ok(done.why && done.dex, 'level 1 has no species step: the why and the Pest Dex card come with the key');
  });

  test('level 1 starts with arthropod or vertebrate: vertebrates and arthropods both key out, in plain words', () => {
    assert.equal(L1.key.start, 'group');
    assert.equal(L1.key.nodes.group.q, 'Does it have fur or feathers, or a hard outer shell with jointed legs?');
    assert.equal(L1.key.nodes.group.needs, 'covering');
    const expect = {
      'l1-field-rat': ['rodent', 'Vertebrate pest: rodent', ['group', 'vert']],
      'l1-grasshopper': ['insect', 'Arthropod: insect', ['group', 'legs']],
      'l1-wolf-spider': ['spider-mite', 'Arthropod: spider or mite', ['group', 'legs']],
    };
    assert.deepEqual(L1.specimens.map((s) => s.id).sort(), Object.keys(expect).sort());
    for (const [id, [kind, label, nodes]] of Object.entries(expect)) {
      const s = spec(L1, id);
      assert.equal(s.answer.kind, kind, id);
      let rec = recOf(null);
      let last = null;
      for (const p of keyPath(L1, kind)) {
        const need = L1.key.nodes[p.node].needs;
        rec = ok(applyReveal(L1, rec, s.id, pidOf(s, need))).record;
        last = ok(applyKey(L1, rec, s.id, p.node, p.option));
        assert.equal(last.correct, true, `${id} at ${p.node}`);
        rec = last.record;
      }
      assert.deepEqual(keyPath(L1, kind).map((p) => p.node), nodes, id);
      assert.equal(last.resultLabel, label, id);
      assert.equal(scorePest(L1, {}, rec).breakdown.specimens.find((x) => x.id === id).correct, true);
    }
    // The wrong group is a counted try, with the reason in easy words.
    const rat = spec(L1, 'l1-field-rat');
    const rec = ok(applyReveal(L1, null, rat.id, pidOf(rat, 'covering'))).record;
    const wrong = ok(applyKey(L1, rec, rat.id, 'group', 'shell'));
    assert.equal(wrong.correct, false);
    assert.match(wrong.whyNot, /fur or feathers/);
    assert.equal(wrong.triesLeft, 2);
  });

  test('later levels: insects start at the insect questions with a note; level 5 asks body covering then teeth or beak; level 6 starts with the group question', () => {
    for (const l of [L2, L3, L4]) {
      assert.equal(l.key.note, 'These are all insects.');
      assert.equal(levelGroup(l), 'arthropod');
      assert.notEqual(l.key.nodes[l.key.start].needs, 'covering');
      assert.equal(publicPest(l).key.note, 'These are all insects.');
    }
    assert.equal(levelGroup(L5), 'vertebrate');
    assert.equal(L5.key.nodes[L5.key.start].needs, 'covering');
    assert.deepEqual(Object.values(L5.key.nodes).map((n) => n.needs), ['covering', 'mouthparts', 'mouthparts']);
    assert.equal(levelGroup(L6), 'mixed');
    assert.equal(L6.key.start, 'group');
    assert.equal(L6.key.nodes.group.q, L1.key.nodes.group.q);
    for (const l of [L4, L5, L6]) assert.ok(publicPest(l).steps.includes('defend'), 'the Defend steps stay');
    assert.deepEqual(keySlots(L1), ['covering', 'mouthparts', 'legs']);
  });

  test('a mixed level shows every specimen the same card: nothing public tells a vertebrate from an arthropod', () => {
    for (const l of [L1, L6]) {
      const pub = publicPest(l);
      assert.equal(pub.group, 'mixed');
      assert.deepEqual(pub.slots, keySlots(l));
      for (const s of pub.specimens) {
        assert.equal(s.card, 'mixed', s.id);
        assert.equal(s.rows, undefined, 'no per-specimen Field Card rows');
        assert.doesNotMatch(JSON.stringify(s), /vertebrate|arthropod|rodent|bird|insect/, s.id);
      }
      // Option pictures show the options only: the same for every specimen.
      for (const n of Object.values(pub.key.nodes)) for (const o of n.options) assert.doesNotMatch(o.pic ?? '', /rat|sparrow|grasshopper|spider|millipede|centipede/);
    }
  });

  test('labels: the Field Card slots and key words are easy', () => {
    assert.equal(CAT_LABELS.covering, 'Body covering');
    assert.equal(CAT_LABELS.mouthparts, 'Mouth');
    assert.equal(catLabel('mouthparts', 'vertebrate'), 'Beak or teeth');
    assert.equal(catLabel('mouthparts', 'mixed'), 'Mouth, beak or teeth');
    assert.equal(catLabel('legs', 'mixed'), 'Legs');
    for (const l of CONTENT.levels) {
      const texts = [l.key.note, ...Object.values(l.key.nodes).flatMap((n) => [n.q, ...n.options.flatMap((o) => [o.label, o.whyNot])]), ...Object.values(l.key.results).map((r) => r.label)];
      for (const t of texts) assert.deepEqual(longSentences(t), [], `at most ${MAX_WORDS} words: ${t}`);
    }
    assert.deepEqual(longSentences('One two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen.'), ['One two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen']);
  });


  test('a record from an older game (lab 2 or 3, with hints) is never used: the level starts again, nothing throws', () => {
    for (const lab of [2, 3]) {
      const old = { lab, reveals: { 'l1-grasshopper': ['legs'] }, key: { 'l1-grasshopper': { at: 'body', path: [{ node: 'legs', option: 'many' }] } }, species: {}, tries: { 'l1-grasshopper': 2 }, defense: {}, looks: [], hints: 1, hinted: [], guided: [] };
      const rec = recOf(old);
      assert.equal(rec.lab, LAB_VERSION);
      assert.deepEqual([rec.reveals, rec.key, rec.tries, rec.hints, rec.looks], [{}, {}, {}, undefined, undefined]);
      assert.equal(pestFinished(L1, old), false);
      assert.equal(scorePest(L1, {}, old).score, 0);
      assert.equal(applyKey(L1, old, 'l1-grasshopper', 'body', 'two-pairs').code, 'key_stale');
    }
  });

  test('every Pest Dex card of the earlier content is still in a level, or kept as a retired card for students who earned it', () => {
    const before = ['grasshopper', 'wolf-spider', 'millipede', 'centipede', 'rice-bug', 'rice-weevil', 'diamondback-moth', 'oriental-fruit-fly', 'brown-planthopper', 'yellow-stem-borer', 'fall-armyworm', 'rhinoceros-beetle', 'thrips', 'rice-field-rat', 'house-mouse', 'tree-sparrow', 'munia', 'lady-beetle', 'lacewing', 'lynx-spider', 'dragonfly'];
    const now = new Set(CONTENT.levels.flatMap((l) => l.specimens.map((s) => s.dex.id)));
    const retired = CONTENT.levels.flatMap((l) => retiredDexEntries(l).map((d) => d.id));
    assert.deepEqual(retired.sort(), ['centipede', 'diamondback-moth', 'dragonfly', 'millipede', 'munia']);
    for (const id of before) assert.ok(now.has(id) || retired.includes(id), id);
    for (const id of retired) assert.ok(!now.has(id), `${id} is retired only when no level has it`);
    for (const d of CONTENT.levels.flatMap(retiredDexEntries)) assert.ok(d.common && d.order && d.features.length, d.id);
  });

  test('key scoring: a wrong branch says why and costs a try; after the last try the path is shown and the specimen earns no kind points', () => {
    const s = spec(L1, 'l1-wolf-spider');
    const at = L1.specimens.indexOf(s);
    let rec = recOf(null);
    for (const f of s.features) rec = ok(applyReveal(L1, rec, s.id, publicIds(s)[f.id])).record;
    rec = ok(applyKey(L1, rec, s.id, 'group', 'shell')).record;
    let r = ok(applyKey(L1, rec, s.id, 'legs', 'six'));
    assert.equal(r.correct, false);
    assert.match(r.whyNot, /Insects/);
    assert.equal(r.triesLeft, 2);
    assert.equal(r.shown, undefined, 'nothing shown before the last try');
    rec = ok(applyKey(L1, r.record, s.id, 'legs', 'many')).record;
    r = ok(applyKey(L1, rec, s.id, 'legs', 'six'));
    assert.ok(r.shown);
    assert.deepEqual(r.shown.path, keyPath(L1, 'spider-mite'));
    assert.equal(r.shown.resultLabel, 'Arthropod: spider or mite');
    assert.equal(r.dex, undefined);
    const score = scorePest(L1, {}, r.record);
    assert.equal(score.breakdown.specimens[at].kind, false);
    assert.equal(score.breakdown.penalties.tries, 3 * L1.tryPenalty);
  });

  test('species: only after the key; right or a counted try', () => {
    const s = L3.specimens[0];
    assert.equal(applySpecies(L3, null, s.id, s.answer.species).code, 'locked');
    let rec = recOf(null);
    for (const f of s.features) rec = ok(applyReveal(L3, rec, s.id, publicIds(s)[f.id])).record;
    for (const p of keyPath(L3, s.answer.kind)) rec = ok(applyKey(L3, rec, s.id, p.node, p.option)).record;
    const wrong = ok(applySpecies(L3, rec, s.id, s.speciesChoices.find((c) => c !== s.answer.species)));
    assert.equal(wrong.correct, false);
    assert.ok(wrong.whyNot);
    const right = ok(applySpecies(L3, wrong.record, s.id, s.answer.species));
    assert.equal(right.correct, true);
    assert.equal(right.dex.id, s.dex.id);
    assert.equal(applySpecies(L3, right.record, s.id, s.answer.species).code, 'species_done');
  });

  test('field defence: locked until every specimen is identified; right matches, decoys and the reason; answer shown after 3 wrong', () => {
    const p = L4.defense.pests[0];
    assert.equal(applyDefend(L4, null, p.id, p.accept[0]).code, 'locked');
    let rec = recOf(null);
    for (const s of L4.specimens) {
      for (const f of s.features) rec = ok(applyReveal(L4, rec, s.id, publicIds(s)[f.id])).record;
      for (const k of keyPath(L4, s.answer.kind)) rec = ok(applyKey(L4, rec, s.id, k.node, k.option)).record;
      rec = ok(applySpecies(L4, rec, s.id, s.answer.species)).record;
    }
    const decoy = L4.defense.tray.find((t) => !L4.defense.pests.some((x) => x.accept.includes(t.id)));
    let r = ok(applyDefend(L4, rec, p.id, decoy.id));
    assert.equal(r.correct, false);
    assert.ok(r.whyNot.length > 10);
    r = ok(applyDefend(L4, r.record, p.id, decoy.id));
    r = ok(applyDefend(L4, r.record, p.id, decoy.id));
    assert.deepEqual(r.shown.by, p.accept[0]);
    const q = L4.defense.pests[1];
    const good = ok(applyDefend(L4, r.record, q.id, q.accept[0]));
    assert.equal(good.correct, true);
    assert.ok(good.how);
    assert.equal(applyDefend(L4, good.record, q.id, q.accept[0]).code, 'defense_done');
    assert.equal(applyDefend(L4, good.record, q.id, 'laser').ok, false);
  });


  test('scoring: a perfect level is 100 on every level, only finished levels count; extra reveals and wrong tries cost points', () => {
    for (const l of CONTENT.levels) {
      const rec = playPerfect(l);
      assert.equal(pestFinished(l, rec), true, l.title);
      const r = scorePest(l, {}, rec);
      const extra = l.revealPenalty ? Math.min(l.maxRevealPenalty, l.specimens.reduce((n, s) => n + Math.max(0, s.features.length - l.freeReveals), 0) * l.revealPenalty) : 0;
      assert.equal(r.score, 100 - extra, l.title);
      assert.equal(r.breakdown.discovered.length, l.specimens.length);
      const lean = scorePest(l, {}, playPerfect(l, { reveal: 'needed' }));
      assert.equal(lean.score, 100, `${l.title}: revealing only what the key needs scores 100`);
    }
    assert.equal(pestFinished(L4, recOf(null)), false);
  });

  test('the content checker passes the real content and catches broken data', () => {
    const real = checkPestLab({ content: CONTENT, photoDir: PHOTO_DIR });
    assert.deepEqual(real.errors, []);
    const broken = JSON.parse(JSON.stringify(CONTENT));
    broken.levels[0].specimens[0].photo.file = 'nope.webp';
    broken.levels[0].specimens[1].features[0].hotspot.x = 140;
    broken.levels[1].key.nodes.front.options[0] = { id: 'hard', label: 'Hard' };
    broken.levels[1].specimens[0].features = broken.levels[1].specimens[0].features.filter((f) => f.cat !== 'mouthparts');
    broken.levels[3].defense.tray = broken.levels[3].defense.tray.filter((t) => L4.defense.pests.some((p) => p.accept.includes(t.id)));
    broken.levels[5].key.start = 'legs';
    broken.levels[4].key.nodes.cover.options[0].whyNot = 'This is a very long reason with far too many words in one single sentence for students.';
    const e = checkPestLab({ content: broken, photoDir: PHOTO_DIR }).errors.join('\n');
    assert.match(e, /Level 6: a mixed level must start with the body covering question/);
    assert.match(e, /Level 5: the key sentence .* has more than 14 words/);
    assert.match(e, /nope\.webp is missing/);
    assert.match(e, /x must be 0 to 100/);
    assert.match(e, /leads nowhere/);
    assert.match(e, /asks about "mouthparts"/);
    assert.match(e, /decoy/);
  });

  test('the background never moves: no animation, transition or timer in the green field, and no animated background rule', { skip: !hasFrontend && 'no frontend checkout' }, () => {
    const field = fs.readFileSync(path.join(FRONT, 'components/missions/pest/GreenField.jsx'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').replace(/^\s*\*.*$/gm, '');
    assert.doesNotMatch(field, /<animate|animation|transition|requestAnimationFrame|setInterval|setTimeout|className="[^"]*sway/);
    const css = fs.readFileSync(path.join(FRONT, 'components/missions/pest/pest.css'), 'utf8');
    for (const rule of css.split('}')) {
      const [sel, body = ''] = rule.split('{');
      if (/pid-greenfield|pid-bg\b|pid-defense__bg/.test(sel ?? '')) assert.doesNotMatch(body.replace(/animation:\s*none|transition:\s*none/g, ''), /animation|transition/, sel.trim());
    }
    assert.doesNotMatch(css, /pid-sway/);
  });
});

describe('Bug Lab install mapping', () => {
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

describe('Bug Lab photos: fetcher and checker (mocked network)', () => {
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


describe('Bug Lab on the server', () => {
  let ctx;
  let fx;
  let mission;
  let other;
  let level;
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
    [, , , level] = levels;
    mission = await ctx.models.Mission.create({ lessonId: fx.lesson._id, levelNumber: 2, maxXP: 150, gameType: 'pest-identification', scenarioData: level });
    other = await ctx.models.Mission.create({ lessonId: fx.lesson._id, levelNumber: 3, maxXP: 150, gameType: 'pest-identification', scenarioData: levels[0], isPublished: false });
  });
  const timer = (attemptId, body = {}, token = fx.tokens.ana) => ctx.call('POST', `/missionAttempts/${attemptId}/pest/timer`, { token, body });
  /** Starts a try and presses Start (the clock), as the page does after the tutorial. */
  const start = async (token = fx.tokens.ana, { press = true } = {}) => {
    const body = (await ctx.call('POST', '/missionAttempts/start', { token, body: { missionId: mission._id } })).body;
    if (press) assert.equal((await timer(body.attemptId, { start: true }, token)).status, 200);
    return body;
  };
  const act = (attemptId, body, token = fx.tokens.ana) => ctx.call('POST', `/missionAttempts/${attemptId}/pest/act`, { token, body: { lab: LAB_VERSION, ...body } });
  const submit = (attemptId, answers, token = fx.tokens.ana, studentId = fx.ana._id) => ctx.call('POST', '/missionAttempts', { token, body: { attemptId, studentId, missionId: mission._id, answers, timeSpentSeconds: 60 } });
  const ids = () => ({ specimens: level.specimens.map((s) => s.id) });
  /** Plays the whole level through the API (every response is collected to check nothing leaks). */
  async function playAll(attemptId, responses = []) {
    for (const s of level.specimens) {
      for (const f of s.features) responses.push((await act(attemptId, { type: 'reveal', specimenId: s.id, feature: publicIds(s)[f.id] })).body);
      for (const p of keyPath(level, s.answer.kind)) responses.push((await act(attemptId, { type: 'key', specimenId: s.id, node: p.node, option: p.option })).body);
      responses.push((await act(attemptId, { type: 'species', specimenId: s.id, pick: s.answer.species })).body);
    }
    for (const p of level.defense.pests) responses.push((await act(attemptId, { type: 'defend', pest: p.id, card: p.accept[0] })).body);
    return responses;
  }

  test('the mission a student receives has no answer key', async () => {
    const r = await ctx.call('GET', `/missions/${mission._id}`, { token: fx.tokens.ana });
    const body = JSON.stringify(r.body);
    assert.doesNotMatch(body, /"answer"|"why"|"dex"|"accept"|"whyNot"|"how"/);
    for (const s of level.specimens) for (const f of s.features) assert.ok(!body.includes(f.text));
    assert.ok(r.body.scenarioData.specimens[0].photo.credit.author, 'credits are shown');
    assert.equal(r.body.scenarioData.lab, LAB_VERSION);
    assert.equal(r.body.scenarioData.group, 'arthropod');
  });

  test('network responses only carry what was just done: a reveal is one feature, a key answer no future path', async () => {
    const s = await start();
    const sp = level.specimens[0];
    const legs = sp.features.find((f) => f.cat === 'legs');
    const r = await act(s.attemptId, { type: 'reveal', specimenId: sp.id, feature: publicIds(sp)[legs.id] });
    assert.equal(r.status, 200);
    assert.equal(r.body.title, legs.title);
    const others = sp.features.filter((f) => f !== legs).map((f) => f.text);
    assert.ok(!others.some((t) => JSON.stringify(r.body).includes(t)));
    const locked = await act(s.attemptId, { type: 'key', specimenId: sp.id, node: 'winged', option: 'yes' });
    assert.equal(locked.status, 400);
    assert.equal(locked.body.code, 'locked');
    await act(s.attemptId, { type: 'reveal', specimenId: sp.id, feature: publicIds(sp)[sp.features.find((f) => f.cat === 'wings').id] });
    const wrong = await act(s.attemptId, { type: 'key', specimenId: sp.id, node: 'winged', option: 'yes' });
    assert.equal(wrong.body.correct, false, 'the grub has no wings');
    assert.equal(wrong.body.shown, undefined);
    assert.doesNotMatch(JSON.stringify(wrong.body), /"next"|"result"|"species"/);
    assert.equal((await act(s.attemptId, { type: 'reveal', specimenId: sp.id, feature: 'h1' }, fx.tokens.ben)).status, 403);
    const session = await ctx.models.MissionSession.findById(s.attemptId).lean();
    assert.equal(session.pest.tries[sp.id], 1);
    assert.equal(session.pest.reveals[sp.id].length, 2);
  });

  test('a full level is scored on the server from its record; the Pest Dex fills in and saves', async () => {
    const s = await start();
    const responses = await playAll(s.attemptId);
    assert.ok(responses.every((b) => !b.code), JSON.stringify(responses.find((b) => b.code)));
    await ageSession(ctx.models, s.attemptId);
    const r = await submit(s.attemptId, ids());
    assert.equal(r.status, 201, JSON.stringify(r.body));
    const extra = Math.min(level.maxRevealPenalty, level.specimens.reduce((n, sp) => n + Math.max(0, sp.features.length - level.freeReveals), 0) * level.revealPenalty);
    assert.equal(r.body.score, 100 - extra);
    assert.equal(r.body.isPassed, true);
    assert.equal(r.body.breakdown.review.length, level.specimens.length);
    const dex = await ctx.call('GET', '/pestDex', { token: fx.tokens.ana });
    const found = dex.body.cards.filter((c) => c.discovered);
    assert.equal(found.length, level.specimens.length);
    assert.ok(found.every((c) => c.common && c.order && c.features.length));
    assert.ok(!dex.body.cards.some((c) => String(c.missionId) === String(other._id)), 'unpublished levels are not in the Pest Dex');
    assert.equal((await ctx.call('GET', '/pestDex', { token: fx.tokens.ben })).body.discovered, 0, 'per student');
  });

  test('tampered, unfinished, repeated and other-account submissions are refused', async () => {
    const s = await start();
    await ageSession(ctx.models, s.attemptId);
    assert.equal((await submit(s.attemptId, ids())).status, 400, 'unfinished');
    assert.equal((await ctx.models.MissionSession.findById(s.attemptId).lean()).status, 'in_progress', 'an unfinished level stays open');
    await playAll(s.attemptId);
    assert.equal((await submit(s.attemptId, { specimens: ['ghost'] })).status, 400, 'a changed specimen list');
    assert.equal((await submit(s.attemptId, { ...ids(), score: 100 })).status, 400, 'extra fields');
    assert.equal((await submit(s.attemptId, ids(), fx.tokens.ben, fx.ben._id)).status, 403);
    assert.equal((await submit(s.attemptId, ids())).status, 201);
    assert.equal((await submit(s.attemptId, ids())).status, 409, 'no second submission');
    assert.equal((await act(s.attemptId, { type: 'reveal', specimenId: level.specimens[0].id, feature: 'h1' })).status, 409, 'no actions after submitting');
  });

  test('hint requests from old pages get a clear answer (410 hints_removed), change nothing and cost nothing; unknown actions are refused', async () => {
    const s = await start();
    for (const type of ['hint', 'look', 'guide']) {
      const r = await act(s.attemptId, { type, specimenId: level.specimens[0].id });
      assert.equal(r.status, 410, type);
      assert.equal(r.body.code, 'hints_removed');
      assert.match(r.body.message, /no hints/);
    }
    assert.equal((await act(s.attemptId, { type: 'teleport' })).status, 400);
    const session = await ctx.models.MissionSession.findById(s.attemptId).lean();
    assert.equal(session.pest?.hints, undefined);
    assert.equal(session.pest?.looks, undefined);
    await playAll(s.attemptId);
    await ageSession(ctx.models, s.attemptId);
    const r = await submit(s.attemptId, ids());
    const extra = Math.min(level.maxRevealPenalty, level.specimens.reduce((n, sp) => n + Math.max(0, sp.features.length - level.freeReveals), 0) * level.revealPenalty);
    assert.equal(r.body.score, 100 - extra, 'the refused hints cost nothing');
  });

  test('the Pest Dex keeps a retired card for a student who earned it and hides it from everyone else', async () => {
    const retired = retiredDexEntries(CONTENT.levels[0])[0];
    await ctx.models.Mission.updateOne({ _id: mission._id }, { $set: { 'scenarioData.retiredDex': [retired] } });
    const s = await start();
    await playAll(s.attemptId);
    await ageSession(ctx.models, s.attemptId);
    await submit(s.attemptId, ids());
    await ctx.models.MissionAttempt.updateOne({ studentId: fx.ana._id }, { $push: { discovered: retired.id } });
    const ana = (await ctx.call('GET', '/pestDex', { token: fx.tokens.ana })).body;
    const card = ana.cards.find((c) => c.id === retired.id);
    assert.ok(card?.discovered && card.common === retired.common, 'earned: kept');
    assert.equal(ana.total, level.specimens.length + 1);
    const ben = (await ctx.call('GET', '/pestDex', { token: fx.tokens.ben })).body;
    assert.ok(!ben.cards.some((c) => c.id === retired.id), 'not earned: hidden');
    assert.equal(ben.total, level.specimens.length);
  });


  /** Puts the clock's start a number of seconds in the past (a long play without waiting). */
  const clockAgo = (attemptId, seconds) => ctx.models.MissionSession.updateOne({ _id: attemptId }, { $set: { timerStartedAt: new Date(Date.now() - seconds * 1000) } });

  test('the clock: nothing counts before Start, Start is recorded once, and a reload shows the same clock', async () => {
    const s = await start(fx.tokens.ana, { press: false });
    const sp = level.specimens[0];
    const early = await act(s.attemptId, { type: 'reveal', specimenId: sp.id, feature: publicIds(sp)[sp.features[0].id] });
    assert.equal(early.status, 409);
    assert.equal(early.body.code, 'timer_not_started');
    const before = (await timer(s.attemptId)).body;
    assert.equal(before.startedAt, null, 'only looking does not start it');
    assert.equal(before.limitSeconds, 270, '90 seconds a specimen');
    assert.equal(before.remainingSeconds, 270);
    const first = (await timer(s.attemptId, { start: true })).body;
    assert.ok(first.startedAt);
    const again = (await timer(s.attemptId, { start: true })).body;
    assert.equal(again.startedAt, first.startedAt, 'pressing Start again never restarts it');
    await clockAgo(s.attemptId, 100);
    const reload = (await timer(s.attemptId)).body;
    assert.ok(Math.abs(reload.elapsedSeconds - 100) < 3, 'a reload keeps the clock running');
    assert.ok(Math.abs(reload.remainingSeconds - 170) < 3);
    assert.equal(reload.speedFactor, 1);
    await clockAgo(s.attemptId, 400);
    const over = (await timer(s.attemptId)).body;
    assert.equal(over.remainingSeconds, 0);
    assert.equal(over.speedFactor, 0);
    const late = await act(s.attemptId, { type: 'reveal', specimenId: sp.id, feature: publicIds(sp)[sp.features[0].id] });
    assert.equal(late.status, 200, 'time up does not cut the level off');
    assert.doesNotMatch(JSON.stringify([before, first, reload, over]), /"answer"|"accept"|"why"|"species"/, 'the clock carries no answers');
  });

  test('the server measures the time, the speed bonus only changes XP, and replays pay only the improvement on the total', async () => {
    const run = async (secondsAgo) => {
      const s = await start();
      await playAll(s.attemptId);
      await ageSession(ctx.models, s.attemptId, 600);
      await clockAgo(s.attemptId, secondsAgo);
      const r = await submit(s.attemptId, ids());
      assert.equal(r.status, 201, JSON.stringify(r.body));
      return { r, stored: await ctx.models.MissionAttempt.findOne({ sessionId: s.attemptId }).lean() };
    };
    // Slow: past the limit. Still a pass with the same score; 80% of the accuracy XP.
    const slow = await run(400);
    assert.ok(slow.stored.isPassed);
    assert.ok(Math.abs(slow.stored.timeSpentSeconds - 400) <= 3, 'time spent is the server clock, not the 60 the page claimed');
    assert.equal(slow.stored.timer.speedFactor, 0);
    const full = (150 * slow.stored.score) / 100;
    assert.equal(slow.stored.timer.totalXP, Math.round(full * 0.8));
    assert.equal(slow.stored.timer.speedBonusXP, 0);
    assert.equal(slow.stored.xpEarned, Math.round(full * 0.8));
    assert.equal(slow.r.body.timer.limitSeconds, 270);
    // Fast: under 40% of the limit. Same score, full XP; only the improvement is paid.
    const fast = await run(60);
    assert.equal(fast.stored.score, slow.stored.score, 'speed never changes the score');
    assert.equal(fast.stored.timer.speedFactor, 1);
    assert.equal(fast.stored.timer.totalXP, Math.round(full));
    assert.equal(fast.stored.timer.accuracyXP + fast.stored.timer.speedBonusXP, fast.stored.timer.totalXP);
    assert.equal(fast.stored.xpEarned, Math.round(full) - Math.round(full * 0.8));
    // Half way between 40% and the limit, a third slower run earns nothing new.
    const mid = await run(189);
    assert.ok(Math.abs(mid.stored.timer.speedFactor - 0.5) < 0.03);
    assert.equal(mid.stored.xpEarned, 0, 'no new best total, no XP');
  });

  test('an old attempt without a clock still counts as the best so far by its accuracy XP', async () => {
    await ctx.models.MissionAttempt.create({ studentId: fx.ana._id, missionId: mission._id, score: 100, xpEarned: 150, timeSpentSeconds: 500, isPassed: true });
    const s = await start();
    await playAll(s.attemptId);
    await ageSession(ctx.models, s.attemptId, 600);
    await clockAgo(s.attemptId, 30);
    const r = await submit(s.attemptId, ids());
    assert.equal(r.status, 201);
    assert.equal(r.body.xpEarned ?? (await ctx.models.MissionAttempt.findOne({ sessionId: s.attemptId })).xpEarned, 0, 'a full old run is already the most a run can earn');
    const old = await ctx.models.MissionAttempt.findOne({ timer: { $exists: false } }).lean();
    assert.equal(old.xpEarned, 150, 'old attempts are unchanged');
  });

  test('a page from before the update is refused with a clear message (409 lab_stale), and an old session without a clock is refused the same way, never a 500', async () => {
    const s = await start();
    const sp = level.specimens[0];
    for (const body of [{ type: 'reveal', specimenId: sp.id, feature: 'h1' }, { type: 'reveal', specimenId: sp.id, feature: 'h1', lab: 3 }]) {
      const r = await ctx.call('POST', `/missionAttempts/${s.attemptId}/pest/act`, { token: fx.tokens.ana, body });
      assert.equal(r.status, 409);
      assert.equal(r.body.code, 'lab_stale');
      assert.match(r.body.message, /start this level again/);
    }
    // A session saved by the older game (lab 3, no clock): every route says "start this level again", nothing is changed.
    await ctx.models.MissionSession.updateOne({ _id: s.attemptId }, { $set: { pest: { v: 3, lab: 3, reveals: { [sp.id]: ['legs', 'wings'] }, key: { [sp.id]: { at: 'mouth', path: [] } }, species: {}, tries: { [sp.id]: 2 }, defense: {}, looks: [{ specimenId: sp.id }], hints: 2, hinted: [], guided: [] } } });
    const legs = sp.features.find((f) => f.cat === 'legs');
    const r = await act(s.attemptId, { type: 'reveal', specimenId: sp.id, feature: publicIds(sp)[legs.id] });
    const t = await timer(s.attemptId, { start: true });
    await ageSession(ctx.models, s.attemptId);
    const sub = await submit(s.attemptId, ids());
    for (const res of [r, t, sub]) {
      assert.equal(res.status, 409);
      assert.equal(res.body.code, 'lab_stale');
      assert.match(res.body.message, /start this level again/);
    }
    const kept = await ctx.models.MissionSession.findById(s.attemptId).lean();
    assert.equal(kept.pest.lab, 3, 'the old record is left as it was');
    assert.equal(await ctx.models.MissionAttempt.countDocuments({}), 0, 'nothing is saved');
  });
});
