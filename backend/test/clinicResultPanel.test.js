/**
 * The Plant Clinic result panel (frontend/src/components/missions/clinic/ClinicResultPanel.jsx),
 * rendered on the server with React from a result scored by the real rules:
 * the one-screen summary (the score and status, three totals, one card per
 * diagnosis with its marks, points and XP from the server's result, a short
 * tip and ONE row of end buttons: Retry first when the level is not passed;
 * Next level closed with the reason), and the details of one diagnosis with
 * the same numbers. The browser flow (automatic completion, Retry after a failed
 * call, Results and Resume) is covered by the layout check and by
 * plantClinic.test.js on the server side.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { publicClinic, scoreClinic } from '../utils/plantClinic.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
// The real path (true drive letter case), so Vite and this file load the same copy of React.
const FRONTEND = fs.realpathSync.native(path.resolve(HERE, '../../frontend'));
const L1 = JSON.parse(fs.readFileSync(path.resolve(HERE, '../content/plant-clinic/module-2.json'), 'utf8')).levels[0];

/** The two clients' pages: the first right, the second with wrong symptoms and disease; a clue pinned on each. */
function journal({ wrong }) {
  const pages = {};
  for (const q of L1.requests) {
    const p = L1.plants.find((x) => x.id === q.answer.plantId);
    const bad = wrong && q === L1.requests[1];
    pages[p.id] = { status: 'sick', symptoms: bad ? ['wilting'] : p.diagnosis.symptoms, disease: bad ? 'powdery-mildew' : p.diagnosis.disease, request: q.id, marks: [], pinned: ['scope'] };
  }
  return pages;
}
// With wrong answers the second client's leaf was never looked at closely either.
const record = (pages, wrong = false) => ({ uses: { scope: 2 }, seen: Object.fromEntries(Object.keys(pages).filter((id) => !wrong || id !== L1.requests[1].answer.plantId).map((id) => [`${id}:scope`, true])), hints: 0, pages });
const levelEnd = (passed) => ({
  passed,
  levelPassed: passed,
  primary: passed ? 'next' : 'retry',
  next: { label: 'Next level: Who Is the Culprit?', enabled: passed, to: '/student/missions/next/play', reason: passed ? null : 'Score 70 or more to unlock level 2.' },
  secondary: { label: 'Back to module missions', to: '/student/modules/m2' },
});

let vite;
let mods;
before(async () => {
  const require = createRequire(path.join(FRONTEND, 'package.json'));
  const { createServer } = await import(pathToFileURL(require.resolve('vite')).href);
  vite = await createServer({ root: FRONTEND, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false } });
  mods = {
    panel: await vite.ssrLoadModule('/src/components/missions/clinic/ClinicResultPanel.jsx'),
    react: await import(pathToFileURL(require.resolve('react')).href),
    router: await import(pathToFileURL(require.resolve('react-router-dom')).href),
    statik: await import(pathToFileURL(require.resolve('react-dom/static')).href),
  };
});
after(async () => {
  await vite?.close();
});

async function render({ wrong, xp = 12, previousBest = null, levelXP = 12, detail = null }) {
  const pages = journal({ wrong });
  const scored = scoreClinic(L1, { pages }, record(pages, wrong));
  const passed = scored.score >= 70;
  const result = { score: scored.score, isPassed: passed, xpEarned: passed ? xp : 0, previousBest, levelXP, breakdown: scored.breakdown, levelEnd: levelEnd(passed) };
  const h = mods.react.createElement;
  const element = h(mods.router.MemoryRouter, null, h(mods.panel.default, {
    result, data: publicClinic(L1), pages, levelTitle: L1.title, bestScore: 40, onClose() {}, onReviewJournal() {}, onRetry() {}, initialDetail: detail,
  }));
  const { prelude } = await mods.statik.prerenderToNodeStream(element);
  let html = '';
  for await (const chunk of prelude) html += chunk;
  // React separates text parts with empty comments; drop them before matching.
  return { html: html.replace(/<!-- -->/g, ''), scored, passed, result };
}
const count = (html, re) => (html.match(re) ?? []).length;

const shareSum = (html) => [...html.matchAll(/<strong>\+(\d+)<\/strong> XP/g)].reduce((a, m) => a + Number(m[1]), 0);

describe('Plant Clinic result panel', () => {
  test('the summary: score, status, three totals, one card per diagnosis with the server numbers, a short tip, one row of buttons', async () => {
    const { html, scored, passed } = await render({ wrong: false });
    assert.ok(passed, `${scored.score}% passes`);
    assert.match(html, /role="dialog"/);
    assert.match(html, /aria-modal="true"/);
    assert.match(html, /Level complete/);
    assert.ok(html.includes(`>${scored.score}%</strong>`), 'the big percentage');
    assert.match(html, /Passed/);
    assert.match(html, /pass mark 70%/);
    assert.match(html, /XP earned: \+12/);
    assert.ok(html.includes(`Best score: ${scored.score}%`), 'the best of this score and the earlier best (40)');
    const t = scored.breakdown.fields;
    for (const s of [`aria-label="Correct: ${t.correct}"`, `aria-label="Wrong: ${t.wrong}"`, `aria-label="Guesses: ${t.guesses}"`]) assert.ok(html.includes(s), s);
    const rows = scored.breakdown.review.filter((r) => r.submitted);
    assert.equal(count(html, /<li class="pcp-card">/g), rows.length, 'one card per diagnosis');
    for (const r of rows) {
      const p = scored.breakdown.points.rows.find((x) => x.plantId === r.plantId);
      assert.ok(html.includes(`aria-label="${r.tag}, ${r.rightCount} of ${r.fields.length} correct, ${p.earned} of ${p.possible} points, open details"`), `${r.tag}: a button with its name`);
      assert.ok(html.includes(`<strong>${p.earned}</strong> of ${p.possible} pts`), `${r.tag}: its points as scored`);
    }
    assert.equal(count(html, /pcp-dot is-right/g), 8, 'a check per right field (status, symptoms, disease or problem, client on each page)');
    assert.equal(shareSum(html), 12, 'the XP shares on the cards add up to the XP earned');
    assert.match(html, /What to improve:/);
    assert.ok(/Great diagnosing|Good diagnosing/.test(html), 'feedback for a passed level');
    assert.equal(count(html, /class="lab-actions__row"/g), 1, 'one row of buttons');
    assert.equal(count(html, /data-result-panel/g), 1, 'one panel');
    for (const label of ['Review my journal', 'Next level: Who Is the Culprit?', 'Play again', 'Back to module missions']) assert.ok(html.includes(label), label);
    // The end-of-level summary shows the leaf photos of the pages that were all right.
    const rightLeaves = rows.filter((r) => r.fields.every((f) => f.right) && r.photos?.leaf?.src);
    assert.ok(rightLeaves.length > 0, 'some pages were all right');
    assert.match(html, /Leaves you got right/);
    assert.equal(count(html, /<li><img src="\/images\/inspection\/module-2\/c\/[a-f0-9]{8}(-s)?\.webp"/g), rightLeaves.length, 'one leaf photo per page that was all right');
    for (const r of rightLeaves) assert.ok(html.includes(`alt="Leaf of ${r.tag}"`), r.tag);
    // Nothing repeated in the summary: no points table, no answers table, no separate clients section, no details.
    for (const gone of ['pcp-points__list', 'pcp-table', 'Your clients</h3>', 'pcp-drawer', 'What to fix']) assert.ok(!html.includes(gone), `not in the summary: ${gone}`);
  });

  test('a level not passed: "Not yet", the wrong fields marked, Retry first, Next level closed with the reason', async () => {
    const { html, scored, passed } = await render({ wrong: true });
    assert.ok(!passed, `${scored.score}% does not pass`);
    assert.match(html, /Not yet/);
    const wrong = scored.breakdown.review.filter((r) => r.submitted).flatMap((r) => r.fields).filter((f) => !f.right).length;
    assert.ok(wrong >= 2);
    assert.equal(count(html, /pcp-dot is-wrong/g), wrong, 'a cross per wrong field, from the server verdicts');
    assert.ok(html.includes('Needs another look'));
    assert.match(html, /class="lab-act lab-act--retry is-primary"[^>]*style="order:-1"[^>]*>.*?Retry level/s, 'Retry level is the primary action');
    assert.match(html, /<button[^>]*disabled=""[^>]*>Next level/s, 'Next level is disabled');
    assert.ok(html.includes('Score 70 or more to unlock level 2.'));
    assert.equal(count(html, /class="lab-actions__row"/g), 1);
    assert.ok(html.includes('No XP this time: score 70% or more to earn XP.'));
    assert.ok(html.includes('Good start. Use Closer Inspection and the Microscope to catch hidden signs, then try again.'));
  });

  test('a replay that does not beat the best score: 0 XP, the reason, the points still shown', async () => {
    const { html, scored } = await render({ wrong: false, xp: 0, previousBest: 84, levelXP: 126 });
    assert.match(html, /XP earned: \+0/);
    assert.ok(html.includes('No new XP this time: beat your best score of 84% to earn more.'));
    assert.ok(html.includes('XP on this level so far: 126.'));
    assert.ok(html.includes(`score <strong>${scored.score} of 100</strong>`), 'the points are still shown');
    assert.equal(shareSum(html), 0);
  });

  test('the details of one diagnosis (one tap away): the same points, what to fix, Why?, the XP share', async () => {
    const { html, scored } = await render({ wrong: true, detail: L1.requests[1].answer.plantId });
    const r = scored.breakdown.review.find((x) => x.plantId === L1.requests[1].answer.plantId);
    const p = scored.breakdown.points.rows.find((x) => x.plantId === r.plantId);
    assert.match(html, /class="pcp-drawer"/);
    assert.match(html, /Back to summary/);
    assert.match(html, /2 of 2/);
    for (const it of p.items) assert.match(html, new RegExp(`${it.label}</span><span class="pc-pts[^"]*">${it.earned > 0 ? '\\+' : ''}${it.earned} of ${it.possible} pts`), `${it.label}: the same points`);
    const wrong = r.fields.filter((f) => !f.right);
    assert.match(html, /What to fix/);
    assert.equal(count(html, /class="pcp-fix__you"/g), wrong.length, 'only the wrong fields, your answer and the correct one');
    for (const f of wrong) assert.ok(html.includes(`Correct: ${f.correct}`), f.label);
    if (r.why) assert.ok(html.includes('Why?'));
    assert.match(html, /XP share: \+0 of the \+0 XP earned/);
    assert.equal(count(html, /class="pcp-drawer"/g), 1, 'one detail view');
  });
});
