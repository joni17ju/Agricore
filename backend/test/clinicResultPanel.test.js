/**
 * The Plant Clinic result panel (frontend/src/components/missions/clinic/ClinicResultPanel.jsx),
 * rendered on the server with React from a result scored by the real rules:
 * the score and status, a row per submitted plant with its marks from the
 * server's verdicts, the clients, the tips, and ONE row of end buttons
 * (Retry first when the level is not passed; Next level closed with the
 * reason). The browser flow (automatic completion, Retry after a failed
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
const FRONTEND = path.resolve(HERE, '../../frontend');
const L1 = JSON.parse(fs.readFileSync(path.resolve(HERE, '../content/plant-clinic/module-2.json'), 'utf8')).levels[0];

/** The two clients' pages: the first right, the second with a wrong cause and disease; a clue pinned on each. */
function journal({ wrong }) {
  const pages = {};
  for (const q of L1.requests) {
    const p = L1.plants.find((x) => x.id === q.answer.plantId);
    const bad = wrong && q === L1.requests[1];
    pages[p.id] = { status: 'sick', symptoms: p.diagnosis.symptoms, cause: bad ? 'virus' : p.diagnosis.cause, disease: bad ? 'mosaic-virus' : p.diagnosis.disease, request: q.id, marks: [], pinned: ['scope'] };
  }
  return pages;
}
const record = (pages) => ({ uses: { scope: 2 }, seen: Object.fromEntries(Object.keys(pages).map((id) => [`${id}:scope`, true])), hints: 0, pages });
const levelEnd = (passed) => ({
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

async function render({ wrong }) {
  const pages = journal({ wrong });
  const scored = scoreClinic(L1, { pages }, record(pages));
  const passed = scored.score >= 70;
  const result = { score: scored.score, isPassed: passed, xpEarned: 12, breakdown: scored.breakdown, levelEnd: levelEnd(passed) };
  const h = mods.react.createElement;
  const element = h(mods.router.MemoryRouter, null, h(mods.panel.default, {
    result, data: publicClinic(L1), pages, levelTitle: L1.title, bestScore: 40, onClose() {}, onReviewJournal() {}, onRetry() {},
  }));
  const { prelude } = await mods.statik.prerenderToNodeStream(element);
  let html = '';
  for await (const chunk of prelude) html += chunk;
  // React separates text parts with empty comments; drop them before matching.
  return { html: html.replace(/<!-- -->/g, ''), scored, passed };
}
const count = (html, re) => (html.match(re) ?? []).length;

describe('Plant Clinic result panel', () => {
  test('a passed level: score, status, a row per plant with the server verdicts, one row of end buttons', async () => {
    const { html, scored, passed } = await render({ wrong: false });
    assert.ok(passed, `${scored.score}% passes`);
    assert.match(html, /role="dialog"/);
    assert.match(html, /aria-modal="true"/);
    assert.match(html, /Level complete/);
    assert.match(html, new RegExp(`>${scored.score}%<`));
    assert.match(html, /Passed/);
    assert.match(html, /pass mark 70%/);
    assert.match(html, /\+12 XP/);
    assert.match(html, new RegExp(`Best score: ${scored.score}%`), 'the best of this score and the earlier best (40)');
    const t = scored.breakdown.fields;
    for (const s of [`Correct: ${t.correct}`, `Wrong: ${t.wrong}`, `Guesses: ${t.guesses}`]) assert.ok(html.includes(s), s);
    assert.equal(count(html, /class="pcp-dx /g), 2, 'a row per submitted plant');
    assert.equal(count(html, /pcp-fchip is-right/g), 10, 'a check per right field');
    assert.equal(count(html, /pcp-fchip is-wrong/g), 0);
    assert.equal(count(html, /Solved correctly/g), 2);
    assert.equal(count(html, /class="lab-actions__row"/g), 1, 'one row of buttons');
    assert.equal(count(html, /data-result-panel/g), 1, 'one panel');
    for (const label of ['Review my journal', 'Next level: Who Is the Culprit?', 'Retry level', 'Back to module missions']) assert.ok(html.includes(label), label);
    const tips = count(html, /<li><svg/g);
    assert.ok(tips >= 2 && tips <= 3, `2 or 3 tips (${tips})`);
  });

  test('a level not passed: "Not yet", the wrong fields marked, Retry first, Next level closed with the reason', async () => {
    const { html, scored, passed } = await render({ wrong: true });
    assert.ok(!passed, `${scored.score}% does not pass`);
    assert.match(html, /Not yet/);
    const wrong = scored.breakdown.review.filter((r) => r.submitted).flatMap((r) => r.fields).filter((f) => !f.right).length;
    assert.ok(wrong >= 2);
    assert.equal(count(html, /pcp-fchip is-wrong/g), wrong, 'a cross per wrong field, from the server verdicts');
    assert.ok(html.includes('Needs another look'));
    assert.match(html, /class="lab-act is-primary"[^>]*style="order:-1"[^>]*>.*?Retry level/s, 'Retry level is the primary action');
    assert.match(html, /<button[^>]*disabled=""[^>]*>Next level/s, 'Next level is disabled');
    assert.ok(html.includes('Score 70 or more to unlock level 2.'));
    assert.equal(count(html, /class="lab-actions__row"/g), 1);
  });
});
