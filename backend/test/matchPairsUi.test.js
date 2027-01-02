/**
 * The match card in the browser, drawn like a line matching worksheet: tap a
 * term then its match (either order) or drag from one to the other, and a
 * colored curved line joins them; replace and undo (tap the pair or its line);
 * the Check button waits with a clear label; after Check right pairs turn
 * green with a tick and wrong ones red with a cross until changed; keyboard and aria-live;
 * lines follow resizes and sit on the card edges at phone, tablet and desktop
 * sizes; reduced motion draws at once. Skipped without Chrome.
 * Set MATCH_SHOTS to a folder to save screenshots (never committed).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { CHROME, FRONTEND, openPage } from './browserPage.js';
import { publicKindFields } from '../utils/questionKinds.js';

const SRC = FRONTEND.replace(/\\/g, '/') + '/src';
const SVG = (color) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="${color}"/></svg>`)}`;
const LONG = 'A very long answer that keeps going so that it must wrap onto several lines on a small phone screen without dots';
const PALETTE = ['#008c80', '#c2410c', '#1d5fd1'];

// The question as stored on the server (with its key) and as a student gets it.
const stored = {
  kind: 'match',
  left: [{ id: 'l1', text: 'Injury' }, { id: 'l2', text: 'Damage' }, { id: 'l3', text: 'Pest' }],
  right: [{ id: 'r3', text: 'Leaf photo', assetId: 'fig-1' }, { id: 'r1', text: LONG }, { id: 'r2', text: 'Loss of yield' }],
  matchKey: [{ left: 'l1', right: 'r1' }, { left: 'l2', right: 'r2' }, { left: 'l3', right: 'r3' }],
};
const shown = publicKindFields(stored);

const SOURCE = `import { createRoot } from 'react-dom/client';
import FourASteps from '${SRC}/components/common/lesson/FourASteps.jsx';
window.sent = [];
const assets = { 'fig-1': { assetId: 'fig-1', url: ${JSON.stringify(SVG('#2f7d4a'))}, caption: 'Leaf with spots.' } };
const shown = ${JSON.stringify(shown)};
// Test stand in for the server: it grades each pair (the key lives only here, never in the card).
const key = { l1: 'r1', l2: 'r2', l3: 'r3' };
const onAnswer = async (stage, id, response) => {
  window.sent.push(response);
  const pairResults = response.pairs.map((p) => ({ left: p.left, right: p.right, correct: key[p.left] === p.right }));
  const isCorrect = pairResults.every((p) => p.correct);
  return { isCorrect, pairResults, explanation: isCorrect ? 'Injury is the harm; damage is the loss.' : '' };
};
const question = { id: 'm', heading: '', type: 'choice', prompt: 'Tap a term, then tap the meaning it goes with.', options: [], ...shown };
window.questionProps = question;
const fourAs = { activity: { contentBody: '<p>A</p>', questions: [question] }, analysis: { contentBody: '<p>B</p>', questions: [] }, abstraction: { contentBody: '<p>C</p>', questions: [] }, application: { contentBody: '<p>D</p>', questions: [] } };
createRoot(document.getElementById('root')).render(<FourASteps fourAs={fourAs} progress={{ stages: [], correct: [], xp: 0 }} onAnswer={onAnswer} renderHtml={(h) => h} assets={assets} onZoom={() => {}} />);
`;
const SHEETS = ['styles/tokens.css', 'styles/base.css', 'components/common/common.css', 'components/common/lesson/four-a-steps.css', 'components/common/lesson/question-kinds.css'];
const PENCIL = '#33453a';
const SHOTS = process.env.MATCH_SHOTS;

const hex = (rgb) => '#' + rgb.match(/\d+/g).slice(0, 3).map((n) => Number(n).toString(16).padStart(2, '0')).join('');

describe('match pairs: the answer key stays on the server', () => {
  test('the card gets only ids and texts, and no frontend file reads a key', () => {
    assert.deepEqual(Object.keys(shown).sort(), ['kind', 'left', 'right']);
    assert.doesNotMatch(JSON.stringify(shown), /matchKey|correct/);
    const files = [];
    const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).forEach((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : /\.(jsx?|ts)$/.test(e.name) && files.push(path.join(dir, e.name))));
    walk(path.join(FRONTEND, 'src'));
    for (const file of files) assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /matchKey/, file);
  });
});

describe('match pairs card', { skip: !CHROME }, () => {
  let page;
  before(async () => { page = await openPage('match-pairs', SOURCE, SHEETS); });
  after(async () => { await page?.browser.close(); });

  const card = '#activity .four-a-card';
  const tap = (tab, label) => tab.$$eval(`${card} button`, (buttons, start) => {
    const hit = buttons.find((b) => (b.getAttribute('aria-label') || b.innerText.trim()).startsWith(start));
    if (!hit) throw new Error('no button ' + start);
    hit.click();
  }, label);
  const state = (tab) => tab.evaluate((sel) => {
    const root = document.querySelector(sel);
    const checkBtn = root.querySelector('.four-a-check');
    return {
      help: root.querySelector('.qk-mp__help').textContent,
      prompt: root.querySelector('[id$="-prompt"]').className,
      labels: [...root.querySelectorAll('.qk-mp__card')].map((b) => b.getAttribute('aria-label')),
      check: checkBtn ? { disabled: checkBtn.disabled, text: checkBtn.innerText.trim(), opacity: getComputedStyle(checkBtn).opacity } : null,
      live: root.querySelector('.qk-mp [aria-live]').textContent,
      lines: [...root.querySelectorAll('.qk-mp__line')].map((g) => ({
        left: g.dataset.left,
        right: g.dataset.right,
        state: g.getAttribute('class').replace('qk-mp__line ', ''),
        color: getComputedStyle(g.querySelector('.qk-mp__stroke')).stroke,
        dash: getComputedStyle(g.querySelector('.qk-mp__stroke')).strokeDasharray,
        tick: Boolean(root.querySelector(`.qk-mp__tick[data-sign="${g.dataset.left}"]`)),
        cross: Boolean(root.querySelector(`.qk-mp__cross[data-sign="${g.dataset.left}"]`)),
        path: g.querySelector('.qk-mp__stroke').getAttribute('d'),
      })),
    };
  }, card);
  // Every line end must sit on its card edge (within 2px), lines in the gutter.
  const geometry = (tab) => tab.evaluate((sel) => {
    const root = document.querySelector(sel);
    const board = root.querySelector('.qk-mp__board').getBoundingClientRect();
    const out = [];
    for (const g of root.querySelectorAll('.qk-mp__line')) {
      const [a, b] = [...g.querySelectorAll('.qk-mp__end')].map((c) => ({ x: board.left + Number(c.getAttribute('cx')), y: board.top + Number(c.getAttribute('cy')) }));
      const l = root.querySelector(`[data-mp-side="left"][data-mp-id="${g.dataset.left}"]`).getBoundingClientRect();
      const r = root.querySelector(`[data-mp-side="right"][data-mp-id="${g.dataset.right}"]`).getBoundingClientRect();
      out.push({ dx1: Math.abs(a.x - l.right), dy1: Math.abs(a.y - (l.top + l.height / 2)), dx2: Math.abs(b.x - r.left), dy2: Math.abs(b.y - (r.top + r.height / 2)) });
    }
    const texts = [...root.querySelectorAll('.qk-mp__card')].map((n) => n.getBoundingClientRect());
    let overlap = 0;
    texts.forEach((p, i) => texts.slice(i + 1).forEach((q) => { if (p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1) overlap += 1; }));
    const cardBox = root.getBoundingClientRect();
    const svg = root.querySelector('.qk-mp__lines')?.getBoundingClientRect();
    return { ends: out, overlap, over: document.documentElement.scrollWidth - innerWidth, svgInside: !svg || (svg.left >= cardBox.left - 1 && svg.right <= cardBox.right + 1) };
  }, card);
  const center = (tab, side, id) => tab.$eval(`${card} [data-mp-side="${side}"][data-mp-id="${id}"]`, (n) => { const r = n.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  const dragFrom = async (tab, from, to) => {
    await tab.mouse.move(from.x, from.y);
    await tab.mouse.down();
    for (let i = 1; i <= 6; i += 1) await tab.mouse.move(from.x + ((to.x - from.x) * i) / 6, from.y + ((to.y - from.y) * i) / 6);
    await tab.mouse.up();
  };
  const shot = async (tab, name) => { if (SHOTS) await tab.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true }); };

  test('tap to connect, pencil line, replace, undo by pair and by line, Check states, results', async () => {
    const tab = await page.tab({ width: 360 });
    await tab.waitForSelector(`${card} .qk-mp__card`);
    let s = await state(tab);
    assert.equal(s.help, 'Tap a term on the left, then tap its match on the right. Tap a matched pair again to undo.');
    assert.equal(s.prompt, 'visually-hidden', 'the tap instruction is not shown twice');
    assert.equal(await tab.$$eval(`${card} .qk-help, ${card} .four-a-card__prompt`, (n) => n.length), 1);
    assert.match(s.labels[0], /^Term: Injury, not matched$/);
    assert.match(s.labels[3], /^Match: Leaf photo, not matched$/);
    assert.deepEqual(s.check, { disabled: true, text: 'Match all pairs to check', opacity: '1' });
    assert.equal(s.lines.length, 0);

    // Tap Injury, then the long text: one pencil line that keeps its shape.
    await tap(tab, 'Term: Injury');
    assert.equal(await tab.$eval(`${card} [data-mp-id="l1"]`, (n) => n.getAttribute('aria-pressed')), 'true');
    await tap(tab, 'Match: A very long');
    s = await state(tab);
    assert.deepEqual(s.lines.map((l) => [l.left, l.right, hex(l.color)]), [['l1', 'r1', PENCIL]]);
    const drawn = s.lines[0].path;
    assert.ok(drawn.split('C').length > 5, 'a hand drawn path, not one smooth curve');
    await tap(tab, 'Term: Pest');
    assert.equal((await state(tab)).lines[0].path, drawn, 'the wobble stays the same on a new render');
    await tap(tab, 'Term: Pest');
    await tap(tab, 'Term: Injury'); await tap(tab, 'Term: Injury'); await tap(tab, 'Match: A very long');
    s = await state(tab);
    assert.equal(s.lines[0].path, drawn, 'and the same when the pair is drawn again');
    assert.match(s.labels[0], /^Term: Injury, matched with A very long/);
    assert.match(s.labels[4], /^Match: A very long.*matched with Injury$/);
    assert.equal(s.live, `Injury matched with ${LONG}`);
    assert.equal(await tab.$eval(`${card} [data-mp-id="l1"] .qk-mp__dot`, (n) => n.textContent), '1');

    // Right side first works too; then Damage takes the same match: the old line goes.
    await tap(tab, 'Match: Loss of yield'); await tap(tab, 'Term: Pest');
    await tap(tab, 'Term: Damage'); await tap(tab, 'Match: Loss of yield');
    s = await state(tab);
    assert.deepEqual(s.lines.map((l) => [l.left, l.right, hex(l.color)]).sort(), [['l1', 'r1', PENCIL], ['l2', 'r2', PENCIL]]);
    assert.match(s.labels[2], /^Term: Pest, not matched$/);

    // Undo by tapping a matched card, then by tapping its line.
    await tap(tab, 'Term: Damage');
    s = await state(tab);
    assert.deepEqual(s.lines.map((l) => l.left), ['l1']);
    assert.match(s.live, /^Pair removed: Damage and Loss of yield$/);
    await tab.$eval(`${card} .qk-mp__line[data-left="l1"] .qk-mp__hit`, (n) => n.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    assert.equal((await state(tab)).lines.length, 0);

    // One wrong set: Injury and Damage swapped.
    await tap(tab, 'Term: Injury'); await tap(tab, 'Match: Loss of yield');
    await tap(tab, 'Term: Damage'); await tap(tab, 'Match: A very long');
    assert.equal((await state(tab)).check.text, 'Match all pairs to check');
    await tap(tab, 'Term: Pest'); await tap(tab, 'Match: Leaf photo');
    s = await state(tab);
    assert.deepEqual(s.check, { disabled: false, text: 'Check 3 of 3', opacity: '1' });
    await shot(tab, '360-matched');
    await tap(tab, 'Check 3 of 3');
    await tab.waitForSelector(`${card} .qk-mp__line.is-wrong`);
    s = await state(tab);
    const byLeft = Object.fromEntries(s.lines.map((l) => [l.left, l]));
    assert.equal(byLeft.l3.state, 'is-right');
    assert.equal(byLeft.l3.tick, true, 'a check icon on a right line');
    assert.equal(byLeft.l3.cross, false);
    assert.equal(hex(byLeft.l3.color), '#0f7a3a');
    for (const id of ['l1', 'l2']) {
      assert.equal(byLeft[id].state, 'is-wrong');
      assert.equal(hex(byLeft[id].color), '#b42a26');
      assert.equal(byLeft[id].tick, false);
      assert.equal(byLeft[id].cross, true, 'a cross on a wrong line');
    }
    assert.deepEqual(await tab.$$eval(`${card} .qk-mp__mark`, (n) => n.map((x) => x.textContent)), ['Try again', 'Try again', 'Right']);
    await shot(tab, '360-checked');

    // The card opens again: right pair locked, red pairs stay until changed.
    await tab.waitForFunction((sel) => document.querySelector(sel + ' .four-a-check'), {}, card);
    s = await state(tab);
    assert.deepEqual(s.check, { disabled: true, text: 'Fix the red pairs to check', opacity: '1' });
    assert.match(s.help, /^Change the red pairs/);
    assert.match(s.labels[0], /matched with Loss of yield, not right yet, try again$/);
    assert.match(s.labels[2], /matched with Leaf photo, right$/);
    await tap(tab, 'Term: Pest'); // locked: nothing happens
    assert.match((await state(tab)).labels[2], /matched with Leaf photo, right$/);
    // Tapping a red pair undoes it; connecting onto the other red pair replaces it.
    await tap(tab, 'Term: Injury');
    s = await state(tab);
    assert.match(s.labels[0], /^Term: Injury, not matched$/);
    assert.equal(s.check.text, 'Fix the red pairs to check');
    await tap(tab, 'Term: Injury'); await tap(tab, 'Match: A very long');
    s = await state(tab);
    assert.match(s.labels[1], /^Term: Damage, not matched$/);
    assert.equal(s.check.text, 'Match all pairs to check');
    await tap(tab, 'Term: Damage'); await tap(tab, 'Match: Loss of yield');
    s = await state(tab);
    assert.equal(s.check.text, 'Check 3 of 3');
    assert.deepEqual(s.lines.map((l) => l.state).sort(), ['is-open', 'is-open', 'is-right']);
    await tap(tab, 'Check 3 of 3');
    await tab.waitForFunction((sel) => document.querySelector(sel + ' .four-a-feedback.is-correct'), {}, card);
    assert.match(await tab.$eval(`${card} .four-a-feedback`, (n) => n.innerText), /Correct[\s\S]*Injury is the harm/);
    assert.deepEqual((await state(tab)).lines.map((l) => l.state), ['is-right', 'is-right', 'is-right']);

    const sent = await tab.evaluate(() => window.sent);
    assert.equal(sent.length, 2);
    for (const answer of sent) {
      assert.deepEqual(Object.keys(answer), ['pairs']);
      for (const pair of answer.pairs) assert.deepEqual(Object.keys(pair).sort(), ['left', 'right']);
    }
    assert.doesNotMatch(JSON.stringify(await tab.evaluate(() => window.questionProps)), /matchKey|correct/);
    await tab.close();
  });

  test('drag connects, a drop on empty space cancels, a drag from the right works', async () => {
    const tab = await page.tab({ width: 412 });
    await tab.waitForSelector(`${card} .qk-mp__card`);
    await dragFrom(tab, await center(tab, 'left', 'l1'), await center(tab, 'right', 'r1'));
    let s = await state(tab);
    assert.deepEqual(s.lines.map((l) => [l.left, l.right]), [['l1', 'r1']]);
    assert.match(s.live, /^Injury matched with/);
    // Released on empty space (the help line): nothing changes and no drag line stays.
    const from = await center(tab, 'left', 'l2');
    const empty = await tab.$eval(`${card} .qk-mp__help`, (n) => { const r = n.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await dragFrom(tab, from, empty);
    s = await state(tab);
    assert.equal(s.lines.length, 1);
    assert.equal(s.live, 'Drag cancelled.');
    assert.equal(await tab.$$eval(`${card} .qk-mp__drag`, (n) => n.length), 0);
    assert.equal(await tab.$eval(`${card} [data-mp-id="l2"]`, (n) => n.getAttribute('aria-pressed')), 'false');
    // From a right card to a left card; dragging onto a matched card replaces its pair.
    await dragFrom(tab, await center(tab, 'right', 'r2'), await center(tab, 'left', 'l2'));
    await dragFrom(tab, await center(tab, 'left', 'l3'), await center(tab, 'right', 'r1'));
    s = await state(tab);
    assert.deepEqual(s.lines.map((l) => [l.left, l.right]).sort(), [['l2', 'r2'], ['l3', 'r1']]);
    await tab.close();
  });

  test('keyboard: Enter selects, arrows move, Enter connects, Delete removes, all announced', async () => {
    const tab = await page.tab({ width: 1366 });
    await tab.waitForSelector(`${card} .qk-mp__card`);
    await tab.focus(`${card} [data-mp-id="l2"]`);
    await tab.keyboard.press('Enter');
    assert.match((await state(tab)).live, /^Damage selected/);
    await tab.keyboard.press('ArrowRight'); // to the match in the same row (Leaf photo, r1 is row 2)
    assert.equal(await tab.evaluate(() => document.activeElement.dataset.mpId), 'r1');
    await tab.keyboard.press('ArrowDown');
    assert.equal(await tab.evaluate(() => document.activeElement.dataset.mpId), 'r2');
    await tab.keyboard.press('Enter');
    let s = await state(tab);
    assert.deepEqual(s.lines.map((l) => [l.left, l.right]), [['l2', 'r2']]);
    assert.equal(s.live, 'Damage matched with Loss of yield');
    await tab.keyboard.press('Delete');
    s = await state(tab);
    assert.equal(s.lines.length, 0);
    assert.equal(s.live, 'Pair removed: Damage and Loss of yield');
    // Focus ring is visible.
    assert.notEqual(await tab.evaluate(() => getComputedStyle(document.activeElement).outlineStyle), 'none');
    assert.equal(await tab.$eval(`${card} .qk-mp__lines`, (n) => n.getAttribute('aria-hidden')).catch(() => 'true'), 'true');
    await tab.close();
  });

  test('lines sit on the card edges at 5 sizes, follow a resize and a turned phone, no sideways scroll, no overlap', async () => {
    const tab = await page.tab({ width: 360 });
    await tab.waitForSelector(`${card} .qk-mp__card`);
    await tap(tab, 'Term: Injury'); await tap(tab, 'Match: Leaf photo');
    await tap(tab, 'Term: Damage'); await tap(tab, 'Match: A very long');
    await tap(tab, 'Term: Pest'); await tap(tab, 'Match: Loss of yield');
    for (const [width, height] of [[360, 740], [740, 360], [412, 915], [768, 1024], [1366, 768]]) {
      await tab.setViewport({ width, height });
      await tab.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
      const g = await geometry(tab);
      assert.equal(g.ends.length, 3, `${width}: three lines`);
      for (const e of g.ends) for (const k of ['dx1', 'dy1', 'dx2', 'dy2']) assert.ok(e[k] <= 2, `${width}px ${k} ${e[k]}`);
      assert.equal(g.over, 0, `${width}px: nothing scrolls sideways`);
      assert.equal(g.overlap, 0, `${width}px: cards do not overlap`);
      assert.ok(g.svgInside, `${width}px: lines stay inside the card`);
      const gutter = await tab.$eval(`${card} .qk-mp__board`, (n) => getComputedStyle(n).gridTemplateColumns.split(' ')[1]);
      assert.equal(gutter, width >= 768 ? '56px' : '28px');
      await shot(tab, `${width}-lines`);
    }
    await tab.close();
  });

  test('phones: equal rows of 56px or more, long text wraps without dots, text 14px or more', async () => {
    const tab = await page.tab({ width: 360 });
    await tab.waitForSelector(`${card} .qk-mp__card`);
    const g = await tab.evaluate((sel) => {
      const cards = [...document.querySelectorAll(sel + ' .qk-mp__card')].map((b) => b.getBoundingClientRect());
      const long = document.querySelectorAll(sel + ' .qk-mp__card--right .qk-item__text')[1];
      const img = document.querySelector(sel + ' .qk-mp__card--right img').getBoundingClientRect();
      const sizes = [...document.querySelectorAll(sel + ' .qk-mp__card, ' + sel + ' .qk-mp__help')].map((n) => parseFloat(getComputedStyle(n).fontSize));
      return { cards: cards.map((r) => ({ x: Math.round(r.x), y: Math.round(r.y), h: Math.round(r.height) })), ellipsis: getComputedStyle(long).textOverflow, lines: Math.round(long.getBoundingClientRect().height / parseFloat(getComputedStyle(long).lineHeight)), img: [Math.round(img.width), Math.round(img.height)], minFont: Math.min(...sizes) };
    }, card);
    for (let i = 0; i < 3; i += 1) {
      assert.ok(g.cards[i + 3].x > g.cards[i].x, 'right card sits beside its row');
      assert.equal(g.cards[i].y, g.cards[i + 3].y);
      assert.equal(g.cards[i].h, g.cards[i + 3].h, 'equal row heights');
      assert.ok(g.cards[i].h >= 56);
    }
    assert.notEqual(g.ellipsis, 'ellipsis');
    assert.ok(g.lines >= 2, 'long text wraps');
    assert.ok(g.minFont >= 14, `text ${g.minFont}px`);
    assert.deepEqual(g.img, [56, 56]);
    await tab.close();
  });

  test('a new line draws in about 250ms, and at once with reduced motion; the dot pops', async () => {
    for (const reduced of [false, true]) {
      const tab = await page.tab({ width: 412, reduced });
      await tab.waitForSelector(`${card} .qk-mp__card`);
      await tap(tab, 'Term: Injury'); await tap(tab, 'Match: Leaf photo');
      const a = await tab.$eval(`${card} .qk-mp__stroke`, (n) => ({ name: getComputedStyle(n).animationName, ms: parseFloat(getComputedStyle(n).animationDuration) * 1000 }));
      const pop = await tab.$eval(`${card} .qk-mp__dot.is-on`, (n) => getComputedStyle(n).animationName);
      if (reduced) {
        assert.equal(a.name, 'none');
        assert.equal(pop, 'none');
      } else {
        assert.equal(a.name, 'qk-mp-draw');
        assert.ok(a.ms >= 200 && a.ms <= 300, `${a.ms}ms`);
        assert.equal(pop, 'qk-mp-pop');
      }
      await tab.close();
    }
  });
});
