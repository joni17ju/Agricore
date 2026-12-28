// Module 2 Plant Clinic choices: every symptom, sign and disease comes from the
// Module 2 lessons (the source list in docs/mission-and-clinic-fixes.md), each
// level shows 5 to 7 symptom choices and 4 to 5 diseases, "Likely cause" is
// gone from the form and the score (older pages that hold a cause still load
// and score the same), the feedback names the cause in simple words, and the
// symptom boxes get a pencil tick that respects reduced motion.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CLINIC_POINTS, causeLine, publicClinic, reviewClinic, scoreClinic, submitClinicPage, validateClinicScenario } from '../utils/plantClinic.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND = fs.realpathSync.native(path.resolve(HERE, '../../frontend'));
const CLINIC = path.join(FRONTEND, 'src/components/missions/clinic');
const CONTENT = JSON.parse(fs.readFileSync(path.resolve(HERE, '../content/plant-clinic/module-2.json'), 'utf8'));

// The source list (Module 2 lessons, L2 Symptom types and Signs; L2, L3, L6 and the L1 figure for diseases).
const SOURCE_SYMPTOMS = {
  'leaf-spots': 'symptom', blight: 'symptom', wilting: 'symptom', chlorosis: 'symptom', mosaic: 'symptom', stunting: 'symptom', galls: 'symptom',
  powdery: 'sign', pustules: 'sign', fuzz: 'sign', ooze: 'sign', sclerotia: 'sign',
};
const SOURCE_DISEASES = new Set([
  'peanut-leaf-spot', 'bean-rust', 'corn-rust', 'powdery-mildew', 'rice-blast', 'late-blight', 'bacterial-wilt',
  'bacterial-leaf-blight', 'fusarium-wilt', 'root-knot', 'water-stress', 'zinc-deficiency', 'sunscald',
]);
const NOT_TAUGHT = ['vascular', 'leaf-curl', 'canker', 'mosaic-virus', 'nitrogen-deficiency', 'rice-brown-spot', 'anthracnose', 'sigatoka', 'citrus-canker'];

/** The right journal for a level from the key (no cause: the form no longer asks for one). */
const perfectPages = (level) => Object.fromEntries(level.requests.map((q) => {
  const p = level.plants.find((x) => x.id === q.answer.plantId);
  const marks = p.findings.map((f) => {
    const s = p.art.spots.find((x) => x.id === f.spot);
    return { x: s.x, y: s.y, zoom: s.minZoom ?? 1 };
  });
  return [p.id, { status: 'sick', disease: p.diagnosis.disease, symptoms: p.diagnosis.symptoms, request: q.id, marks }];
}));
const scopedRecord = (pages) => ({ uses: {}, seen: Object.fromEntries(Object.keys(pages).map((id) => [`${id}:scope`, true])), hints: 0 });

describe('Plant Clinic choices come from the Module 2 lessons', () => {
  CONTENT.levels.forEach((level, i) => {
    test(`Level ${i + 1}: 5 to 7 symptom and sign choices, all taught, each with a meaning and its kind`, () => {
      const opts = level.symptomOptions;
      assert.ok(opts.length >= 5 && opts.length <= 7, `${opts.length} choices`);
      for (const o of opts) {
        assert.ok(o.id in SOURCE_SYMPTOMS, `${o.id} is not in the source list`);
        assert.equal(o.kind, SOURCE_SYMPTOMS[o.id], `${o.id}: symptom or sign`);
        assert.ok(o.meaning && o.meaning.length <= 60, `${o.id}: a short plain meaning`);
      }
      for (const p of level.plants.filter((x) => x.diagnosis.status === 'sick')) {
        for (const s of p.diagnosis.symptoms) assert.ok(opts.some((o) => o.id === s), `${p.tag}: ${s} is not a choice`);
      }
      // A few wrong ones too: not every choice is a right answer somewhere in the level.
      const right = new Set(level.plants.flatMap((p) => p.diagnosis.symptoms ?? []));
      assert.ok(opts.filter((o) => !right.has(o.id)).length >= 2, 'at least two wrong choices');
    });

    test(`Level ${i + 1}: 4 to 5 diseases or problems, all named in the lessons`, () => {
      const opts = level.diseaseOptions;
      assert.ok(opts.length >= 4 && opts.length <= 5, `${opts.length} options`);
      for (const o of opts) assert.ok(SOURCE_DISEASES.has(o.id), `${o.id} is not in the source list`);
      for (const p of level.plants.filter((x) => x.diagnosis.status === 'sick')) assert.ok(opts.some((o) => o.id === p.diagnosis.disease), `${p.tag}: its disease is an option`);
      assert.deepEqual(validateClinicScenario(level).errors, []);
    });
  });

  test('nothing that is not taught is left anywhere in the content', () => {
    const text = JSON.stringify(CONTENT.levels.map((l) => ({ s: l.symptomOptions, d: l.diseaseOptions, dx: l.plants.map((p) => p.diagnosis) })));
    for (const id of NOT_TAUGHT) assert.ok(!text.includes(`"${id}"`), `${id} is still used`);
    assert.doesNotMatch(JSON.stringify(CONTENT), /sunscald \(|Sunscald|Mosaic virus|Rice brown spot|Sigatoka|Citrus canker/);
  });

  test('the browser gets each choice with its meaning and kind', () => {
    const pub = publicClinic(CONTENT.levels[0]);
    assert.deepEqual(pub.symptomOptions.find((o) => o.id === 'pustules'), { id: 'pustules', label: 'Pustules', meaning: 'small bumps full of spores', kind: 'sign' });
  });
});

describe('"Likely cause" is gone, the points are the same', () => {
  test('the points still add up to 100: the cause\'s 10 points moved to the disease or problem', () => {
    assert.ok(!('cause' in CLINIC_POINTS));
    assert.equal(CLINIC_POINTS.disease, 30);
    assert.equal(Object.values(CLINIC_POINTS).reduce((a, b) => a + b, 0), 100);
    CONTENT.levels.forEach((level, i) => {
      const pages = perfectPages(level);
      assert.equal(scoreClinic(level, { pages }, scopedRecord(pages)).score, 100, `level ${i + 1}`);
    });
  });

  test('no Likely cause in the form, the breakdown or the review', () => {
    const book = fs.readFileSync(path.join(CLINIC, 'Book.jsx'), 'utf8');
    assert.doesNotMatch(book, /Likely cause|data\.causes/);
    assert.match(book, /Disease or problem/);
    const level = CONTENT.levels[0];
    const pages = perfectPages(level);
    const { breakdown } = scoreClinic(level, { pages }, scopedRecord(pages));
    const text = JSON.stringify(breakdown);
    assert.doesNotMatch(text, /Likely cause/);
    for (const r of breakdown.points.rows) assert.ok(!r.items.some((x) => x.id === 'cause'));
    for (const r of breakdown.review) assert.ok(!r.fields.some((f) => f.id === 'cause'));
  });

  test('an older page that holds a cause still loads, is accepted and scores the same', () => {
    const level = CONTENT.levels[0];
    const pages = perfectPages(level);
    const old = Object.fromEntries(Object.entries(pages).map(([id, pg]) => [id, { ...pg, cause: 'virus' }]));
    assert.equal(scoreClinic(level, { pages: old }, scopedRecord(old)).score, scoreClinic(level, { pages }, scopedRecord(pages)).score, 'a (wrong) old cause changes nothing');
    const [pid, pg] = Object.entries(old)[0];
    const rec = { uses: {}, seen: { [`${pid}:scope`]: true }, hints: 0, pages: {} };
    const r = submitClinicPage(level, rec, pid, { ...pg, pinned: ['scope'] });
    assert.ok(r.ok, r.error);
    // The same page sent again without the cause is the same answer (no "page locked").
    const again = submitClinicPage(level, r.record, pid, { ...pages[pid], pinned: ['scope'] });
    assert.ok(again.ok && again.repeat, again.error);
    assert.equal(submitClinicPage(level, rec, pid, { ...pg, cause: 'aliens', pinned: ['scope'] }).ok, false, 'an unknown cause is still refused');
  });

  test('the feedback names the cause in simple words and what to look for', () => {
    assert.equal(causeLine('Bean rust', 'fungus'), 'Bean rust is caused by a fungus.');
    assert.equal(causeLine('Zinc deficiency', 'abiotic'), 'Zinc deficiency is an abiotic problem: no living thing causes it.');
    const level = CONTENT.levels[0];
    const rows = reviewClinic(level, { pages: perfectPages(level) });
    const bean = rows.find((r) => r.correct.disease === 'Bean rust');
    assert.equal(bean.correct.causeLine, 'Bean rust is caused by a fungus.');
    assert.match(bean.correct.lookFor, /^Look for /);
    for (const lv of CONTENT.levels) for (const p of lv.plants.filter((x) => x.diagnosis.status === 'sick')) assert.match(p.lookFor ?? '', /^Look for .+\.$/, `${p.tag}: a look-for line`);
  });
});

let vite;
let mods;
before(async () => {
  const require = createRequire(path.join(FRONTEND, 'package.json'));
  const { createServer } = await import(pathToFileURL(require.resolve('vite')).href);
  vite = await createServer({ root: FRONTEND, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false } });
  mods = {
    book: await vite.ssrLoadModule('/src/components/missions/clinic/Book.jsx'),
    react: await import(pathToFileURL(require.resolve('react')).href),
    server: await import(pathToFileURL(require.resolve('react-dom/server')).href),
  };
});
after(async () => {
  await vite?.close();
});

describe('The pencil tick', () => {
  test('an SVG tick with round ends, drawn in 200 ms, no motion with reduced motion', () => {
    const svg = mods.server.renderToStaticMarkup(mods.react.createElement(mods.book.PencilTick));
    assert.match(svg, /<svg class="pc-tick"[^>]*aria-hidden="true"/);
    assert.equal((svg.match(/<path /g) ?? []).length, 2, 'a lead line and a lighter grain line');
    const css = fs.readFileSync(path.join(CLINIC, 'clinic.css'), 'utf8');
    assert.match(css, /\.pc-tick path \{[^}]*stroke-linecap: round[^}]*stroke-dasharray: 1; stroke-dashoffset: 1;/);
    assert.match(css, /\.pc-check__input:checked \+ \.pc-check__box \.pc-tick path \{ stroke-dashoffset: 0; transition: stroke-dashoffset 200ms/);
    assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \.pc-check__input:checked \+ \.pc-check__box \.pc-tick path \{ transition: none; \} \}/);
    assert.doesNotMatch(css, /\.pc-tick[^{]*\{[^}]*filter:/, 'no heavy filters');
  });

  test('the real checkbox stays in the label (keyboard, "checked" for screen readers), 44 px rows, a focus ring', () => {
    const book = fs.readFileSync(path.join(CLINIC, 'Book.jsx'), 'utf8');
    assert.match(book, /<label key=\{o\.id\} className=\{`pc-check[\s\S]*?<input type="checkbox" className="pc-check__input"[\s\S]*?<PencilTick \/>/);
    assert.match(book, /Symptoms \(changes in the plant\)/);
    assert.match(book, /Signs \(the pathogen itself\)/);
    const css = fs.readFileSync(path.join(CLINIC, 'clinic.css'), 'utf8');
    assert.match(css, /\.pc-check__input:focus-visible \+ \.pc-check__box \{ outline: 3px solid/);
    assert.match(css, /\.pc-seg__opt, \.pc-check, \.pc-reqopt \{[^}]*min-height: 44px/);
  });
});
