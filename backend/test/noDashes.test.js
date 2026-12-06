/**
 * No long dashes in user-visible text (docs/writing-style.md):
 * - the whole source and seed data scan clean, so a new long dash fails here;
 * - the scanner finds dashes in strings and JSX text but not in comments,
 *   regular expressions, CSS class names or console output;
 * - the database fix (scripts/lib/longDashes.js) changes only text, keeps
 *   lesson HTML valid for the sanitiser, leaves reference entries and code
 *   alone, is idempotent and restores exactly.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { findDashes, isProseLike, scanProject, sourceTexts } from '../scripts/lib/dashScan.js';
import { planDashFix, planDashRestore, rewriteHtml, rewriteText } from '../scripts/lib/longDashes.js';
import { DASH_PHRASES } from '../scripts/lib/longDashPhrases.js';
import { sanitizeLessonHtml } from '../utils/lessonHtml.js';

const EM = '—';
const EN = '–';

describe('no long dashes in the app', () => {
  test('the source, seed and content data have none', () => {
    const { hits, errors } = scanProject();
    assert.deepEqual(errors, []);
    assert.deepEqual(hits.map((h) => `${h.file}:${h.line ?? h.path} ${h.kind}: ${h.text.slice(0, 80)}`), []);
  });

  test('the scanner looks at text people read, not at code', () => {
    const code = [
      `// a comment ${EM} fine`,
      `const re = /[${EM}${EN}]/;`,
      `console.log('dev only ${EM} fine');`,
      `const cls = 'btn btn--primary';`,
      `const msg = 'Saved ${EM} done';`,
      `const el = <p className="card--wide">Hello ${EN} there</p>;`,
      'const t = `Wait--then go.`;',
    ].join('\n');
    const found = sourceTexts('x.jsx', code).texts.filter((t) => findDashes(t.text).length && isProseLike(t.text)).map((t) => t.text.trim());
    assert.deepEqual(found, [`Saved ${EM} done`, `Hello ${EN} there`, 'Wait--then go.']);
    assert.deepEqual(findDashes('decision-making, drag-and-drop, 2024-0001, -5 °C'), [], 'real hyphens and minus signs are fine');
    assert.equal(findDashes('one - two')[0].kind, 'spaced hyphen');
  });

  test('every phrase rule removes its dash and adds no new one', () => {
    for (const [before, after] of DASH_PHRASES) {
      assert.ok(findDashes(before.replace(/<[^>]+>/g, '')).length, before);
      assert.deepEqual(findDashes(after.replace(/<[^>]+>/g, '')), [], after);
      assert.doesNotMatch(after, / - /, 'never a spaced hyphen instead');
    }
  });
});

describe('database long-dash fix', () => {
  const html = [
    `<p>The range is 638${EN}720 million <a href="/x${EN}y">link</a>.</p>`,
    `<ul><li><strong>1969${EN}1972</strong>: accepted [7].</li>`,
    `<li><strong>[2]</strong> FAO. (n.d.). Integrated Pest Management ${EN} Principles. 29:81${EN}101. https://example.org</li></ul>`,
    `<pre><code>1${EN}2</code></pre>`,
  ].join('');

  test('lesson HTML: text only, references and code untouched, still valid for the sanitiser', () => {
    const out = rewriteHtml(html);
    assert.match(out, /638 to 720 million/);
    assert.match(out, /1969 to 1972/, 'an inline citation [7] is not a reference entry');
    assert.match(out, new RegExp(`href="/x${EN}y"`), 'attributes are never changed');
    assert.match(out, new RegExp(`Management ${EN} Principles\\. 29:81${EN}101`), 'the reference entry stays as cited');
    assert.match(out, new RegExp(`<code>1${EN}2</code>`), 'code stays');
    assert.equal(sanitizeLessonHtml(out), sanitizeLessonHtml(html).replace(`638${EN}720`, '638 to 720').replace(`1969${EN}1972`, '1969 to 1972'));
    assert.equal(rewriteHtml(out), out, 'idempotent');
  });

  test('changes only text fields, never ids, numbers or keys; reports what no rule covers', () => {
    const doc = { _id: 'm1', scenarioData: { title: 'T', url: `/a${EN}b`, maxXP: 100, scenarios: [{ id: `s${EN}1`, explanation: `Correct ${EM} mollusks that injure crops are pests and need management.` }, { explanation: `Odd ${EM} new text` }] } };
    const [row] = planDashFix('missions', [doc]);
    assert.deepEqual(row.changes.map((c) => c.path), ['scenarioData.scenarios.0.explanation']);
    assert.equal(row.changes[0].after, 'Correct. Mollusks that injure crops are pests and need management.');
    assert.deepEqual(row.unresolved.map((u) => u.path), ['scenarioData.scenarios.1.explanation']);
    assert.equal(rewriteText(`every 2${EN}4 seasons`), 'every 2 to 4 seasons');
  });

  test('a second run finds nothing, and restore puts back exactly what was changed', () => {
    const before = { _id: 'l1', title: 'Lesson', contentBody: html };
    const [row] = planDashFix('lessons', [before]);
    const after = { ...before, contentBody: row.changes[0].after };
    assert.equal(planDashFix('lessons', [after]).filter((r) => r.changes.length).length, 0);
    const backup = { changes: [{ collection: 'lessons', _id: 'l1', changes: row.changes }] };
    assert.deepEqual(planDashRestore([{ collection: 'lessons', _id: 'l1', doc: after }], backup).map((r) => r.action), ['restore']);
    assert.deepEqual(planDashRestore([{ collection: 'lessons', _id: 'l1', doc: before }], backup).map((r) => r.action), ['already']);
    assert.deepEqual(planDashRestore([{ collection: 'lessons', _id: 'l1', doc: { ...after, contentBody: 'edited later' } }], backup).map((r) => r.action), ['changed-since']);
  });
});
