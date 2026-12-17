/**
 * The match card in the browser: numbered items on the left, lettered choices
 * on the right; pairs made in either order, replaced and cleared; Check waits
 * for every item; after Check the right pairs lock and the wrong ones open
 * again; keyboard works; long text wraps at 360px. Skipped without Chrome.
 * Set MATCH_SHOTS to a folder to save screenshots (never committed).
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { CHROME, FRONTEND, openPage } from './browserPage.js';

const SRC = FRONTEND.replace(/\\/g, '/') + '/src';
const SVG = (color) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="${color}"/></svg>`)}`;
const LONG = 'A very long answer that keeps going so that it must wrap onto several lines on a small phone screen without dots';
const SOURCE = `import { createRoot } from 'react-dom/client';
import FourASteps from '${SRC}/components/common/lesson/FourASteps.jsx';
window.sent = [];
const assets = { 'fig-1': { assetId: 'fig-1', url: ${JSON.stringify(SVG('#2f7d4a'))}, caption: 'Leaf with spots.' } };
const left = [{ id: 'l1', text: 'Injury' }, { id: 'l2', text: 'Damage' }, { id: 'l3', text: 'Pest' }];
const right = [{ id: 'r3', text: 'Leaf photo', assetId: 'fig-1' }, { id: 'r1', text: ${JSON.stringify(LONG)} }, { id: 'r2', text: 'Loss of yield' }];
// Test stand in for the server: it grades each pair.
const key = { l1: 'r1', l2: 'r2', l3: 'r3' };
const onAnswer = async (stage, id, response) => {
  window.sent.push(response);
  const pairResults = response.pairs.map((p) => ({ left: p.left, right: p.right, correct: key[p.left] === p.right }));
  const isCorrect = pairResults.every((p) => p.correct);
  return { isCorrect, pairResults, explanation: isCorrect ? 'Injury is the harm; damage is the loss.' : '' };
};
const fourAs = { activity: { contentBody: '<p>A</p>', questions: [{ id: 'm', heading: '', type: 'choice', prompt: 'Match each word to its meaning.', options: [], kind: 'match', left, right }] }, analysis: { contentBody: '<p>B</p>', questions: [] }, abstraction: { contentBody: '<p>C</p>', questions: [] }, application: { contentBody: '<p>D</p>', questions: [] } };
createRoot(document.getElementById('root')).render(<FourASteps fourAs={fourAs} progress={{ stages: [], correct: [], xp: 0 }} onAnswer={onAnswer} renderHtml={(h) => h} assets={assets} onZoom={() => {}} />);
`;
const SHEETS = ['styles/tokens.css', 'styles/base.css', 'components/common/common.css', 'components/common/lesson/four-a-steps.css', 'components/common/lesson/question-kinds.css'];
const SHOTS = process.env.MATCH_SHOTS;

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
    const checkBtn = [...root.querySelectorAll('button')].find((b) => b.innerText.trim() === 'Check');
    return {
      help: root.querySelector('.qk-mp__help').textContent,
      labels: [...root.querySelectorAll('.qk-mp__card')].map((b) => b.getAttribute('aria-label')),
      checkDisabled: checkBtn ? checkBtn.disabled : null,
      live: root.querySelector('[aria-live]').textContent,
    };
  }, card);
  const shot = async (tab, name) => { if (SHOTS) await tab.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true }); };

  test('pairs in both orders, replace, clear, then check with one wrong pair', async () => {
    const tab = await page.tab({ width: 360 });
    await tab.waitForSelector(`${card} .qk-mp__card`);
    let s = await state(tab);
    assert.equal(s.help, 'Tap an item on the left, then tap its match on the right.');
    assert.deepEqual(s.labels.slice(0, 3).map((l) => l.split(',')[0]), ['Item 1', 'Item 2', 'Item 3']);
    assert.deepEqual(s.labels.slice(3).map((l) => l.split(',')[0]), ['Choice A', 'Choice B', 'Choice C']);
    assert.equal(s.checkDisabled, true);
    await shot(tab, '360-empty');

    // Left first.
    await tap(tab, 'Item 1');
    assert.equal((await state(tab)).help, 'Now tap its match on the right.');
    await tap(tab, 'Choice C');
    s = await state(tab);
    assert.match(s.labels[0], /Item 1, Injury, matched with choice C/);
    assert.match(s.labels[5], /Choice C, Loss of yield, matched with item 1/);
    assert.equal(s.live, '1 matched with C');
    // Right first.
    await tap(tab, 'Choice A');
    assert.equal((await state(tab)).help, 'Now tap its match on the left.');
    await tap(tab, 'Item 3');
    assert.match((await state(tab)).labels[2], /matched with choice A/);
    await shot(tab, '360-half');
    // Replace: Item 2 takes choice C from Item 1.
    await tap(tab, 'Item 2');
    await tap(tab, 'Choice C');
    s = await state(tab);
    assert.doesNotMatch(s.labels[0], /matched/);
    assert.match(s.labels[1], /matched with choice C/);
    // Clear: tap a paired card.
    await tap(tab, 'Item 2');
    assert.doesNotMatch((await state(tab)).labels[1], /matched/);
    assert.equal((await state(tab)).checkDisabled, true);

    // All right first, then swap two: 1 to B stays right, 2 and 3 become wrong.
    await tap(tab, 'Item 1'); await tap(tab, 'Choice B');
    await tap(tab, 'Item 2'); await tap(tab, 'Choice C');
    await tap(tab, 'Item 3'); await tap(tab, 'Choice A');
    await tap(tab, 'Choice A'); // clears 3 and A
    await tap(tab, 'Item 3'); await tap(tab, 'Choice C'); // takes C from item 2
    await tap(tab, 'Item 2'); await tap(tab, 'Choice A');
    assert.equal((await state(tab)).checkDisabled, false);
    await tap(tab, 'Check');
    await tab.waitForSelector(`${card} .qk-mp__mark`);
    const marks = await tab.$$eval(`${card} .qk-mp__mark`, (n) => n.map((x) => x.textContent));
    assert.deepEqual(marks, ['Right', 'Try again', 'Try again']);
    await shot(tab, '360-checked');
    // Wrong pairs open again after a pause; the right one stays locked.
    await tab.waitForFunction((sel) => document.querySelector(sel + ' .qk-mp__help').textContent.startsWith('Try again'), {}, card);
    s = await state(tab);
    assert.match(s.labels[0], /matched with choice B, right/);
    assert.doesNotMatch(s.labels[1], /matched/);
    assert.equal(s.checkDisabled, true);
    await tap(tab, 'Item 1'); // locked: nothing happens
    assert.match((await state(tab)).labels[0], /matched with choice B/);

    // Keyboard: Tab to Item 2, Enter, Tab to choice C, Space.
    await tab.focus(`${card} .qk-mp__card--left:not(.is-locked)`);
    await tab.keyboard.press('Enter');
    await tab.evaluate((sel) => document.querySelectorAll(sel + ' .qk-mp__card--right')[2].focus(), card);
    await tab.keyboard.press('Space');
    assert.match((await state(tab)).labels[1], /matched with choice C/);
    await tap(tab, 'Item 3'); await tap(tab, 'Choice A');
    await tap(tab, 'Check');
    await tab.waitForFunction((sel) => document.querySelector(sel + ' .four-a-feedback.is-correct'), {}, card);
    assert.match(await tab.$eval(`${card} .four-a-feedback`, (n) => n.innerText), /Correct[\s\S]*Injury is the harm/);

    const sent = await tab.evaluate(() => window.sent);
    assert.deepEqual(sent[0].pairs.sort((a, b) => a.left.localeCompare(b.left)), [{ left: 'l1', right: 'r1' }, { left: 'l2', right: 'r3' }, { left: 'l3', right: 'r2' }]);
    assert.deepEqual(Object.keys(sent[1].pairs[0]).sort(), ['left', 'right']);
    await tab.close();
  });

  test('two columns at 360px, long text wraps, equal rows, photo card', async () => {
    const tab = await page.tab({ width: 360 });
    await tab.waitForSelector(`${card} .qk-mp__card`);
    const g = await tab.evaluate((sel) => {
      const cards = [...document.querySelectorAll(sel + ' .qk-mp__card')].map((b) => b.getBoundingClientRect());
      const long = document.querySelectorAll(sel + ' .qk-mp__card--right .qk-item__text')[1];
      const img = document.querySelector(sel + ' .qk-mp__card--right img').getBoundingClientRect();
      return { cards: cards.map((r) => ({ x: Math.round(r.x), y: Math.round(r.y), h: Math.round(r.height) })), ellipsis: getComputedStyle(long).textOverflow, longH: long.getBoundingClientRect().height, img: [Math.round(img.width), Math.round(img.height)], over: document.documentElement.scrollWidth - innerWidth };
    }, card);
    for (let i = 0; i < 3; i += 1) {
      assert.ok(g.cards[i + 3].x > g.cards[i].x, 'right card sits beside its row');
      assert.equal(g.cards[i].y, g.cards[i + 3].y);
      assert.equal(g.cards[i].h, g.cards[i + 3].h, 'equal row heights');
      assert.ok(g.cards[i].h >= 56);
    }
    assert.notEqual(g.ellipsis, 'ellipsis');
    assert.ok(g.longH > 60, 'long text wraps');
    assert.deepEqual(g.img, [56, 56]);
    assert.equal(g.over, 0, 'nothing scrolls sideways');
    await tab.close();
  });

  test('screenshots at 1366px', { skip: !SHOTS }, async () => {
    const tab = await page.tab({ width: 1366 });
    await tab.waitForSelector(`${card} .qk-mp__card`);
    await shot(tab, '1366-empty');
    await tap(tab, 'Item 1'); await tap(tab, 'Choice B');
    await shot(tab, '1366-half');
    await tap(tab, 'Item 2'); await tap(tab, 'Choice A');
    await tap(tab, 'Item 3'); await tap(tab, 'Choice C');
    await tap(tab, 'Check');
    await tab.waitForSelector(`${card} .qk-mp__mark`);
    await shot(tab, '1366-checked');
    await tab.close();
  });
});
