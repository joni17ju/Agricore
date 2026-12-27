/**
 * The visual and game question cards in the browser: each works with taps
 * only, sends only the student's answer, shows the result after Check, keeps
 * 48px targets and nothing scrolls sideways at 360px. An old plain question
 * still renders. Skipped without Chrome.
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { CHROME, FRONTEND, openPage } from './browserPage.js';

const SRC = FRONTEND.replace(/\\/g, '/') + '/src';
const SVG = (color) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><rect width="300" height="200" fill="${color}"/></svg>`)}`;
const SOURCE = `import { createRoot } from 'react-dom/client';
import FourASteps from '${SRC}/components/common/lesson/FourASteps.jsx';
window.sent = [];
const assets = {
  'fig-1': { assetId: 'fig-1', url: ${JSON.stringify(SVG('#2f7d4a'))}, caption: 'Leaf with spots.', credit: 'Photo by Someone, CC BY' },
  'fig-2': { assetId: 'fig-2', url: ${JSON.stringify(SVG('#a3c94f'))}, caption: 'Healthy leaf.', credit: 'Photo by Someone, CC BY' },
};
const q = (id, extra) => ({ id, heading: '', type: 'choice', prompt: 'Question ' + id, options: [], ...extra });
const activity = [
  q('plain', { options: [{ id: 'a', text: 'Old answer A' }, { id: 'b', text: 'Old answer B' }] }),
  q('visual', { picture: { assetId: 'fig-1', ratio: 1.5 }, options: [{ id: 'a', text: 'Spots' }, { id: 'b', text: 'Holes' }] }),
  q('pic', { kind: 'picture-choice', options: [{ id: 'o1', text: 'Healthy', assetId: 'fig-2' }, { id: 'o2', text: 'Sick', assetId: 'fig-1' }] }),
];
const analysis = [
  q('match', { kind: 'match', left: [{ id: 'l1', text: 'Injury' }, { id: 'l2', text: 'Damage' }], right: [{ id: 'r1', text: 'Loss of yield' }, { id: 'r2', text: 'A chewed leaf' }] }),
  q('sort', { kind: 'sort', groups: [{ id: 'g1', label: 'Insects' }, { id: 'g2', label: 'Pathogens' }], cards: [{ id: 'c1', text: 'Corn borer' }, { id: 'c2', text: 'Rice blast' }, { id: 'c3', text: 'Pod borer' }] }),
  q('order', { kind: 'order', steps: [{ id: 's2', text: 'Penetration' }, { id: 's1', text: 'Inoculation' }, { id: 's3', text: 'Infection' }] }),
  q('spot', { kind: 'spot', picture: { assetId: 'fig-1', ratio: 1.5 } }),
];
const fourAs = { activity: { contentBody: '<p>A</p>', questions: activity }, analysis: { contentBody: '<p>B</p>', questions: analysis }, abstraction: { contentBody: '<p>C</p>', questions: [] }, application: { contentBody: '<p>D</p>', questions: [] } };
const onAnswer = async (stage, id, response) => {
  window.sent.push({ stage, id, response });
  const right = id !== 'pic' || response.optionId === 'o2';
  return { isCorrect: right, explanation: right ? 'Yes, from the lesson.' : 'Look at the spots again.' };
};
createRoot(document.getElementById('root')).render(<FourASteps fourAs={fourAs} progress={{ stages: [], correct: [], xp: 0 }} onAnswer={onAnswer} renderHtml={(h) => h} assets={assets} onZoom={() => { window.zoomed = true; }} />);
`;
const SHEETS = ['styles/tokens.css', 'styles/base.css', 'components/common/common.css', 'components/common/lesson/four-a-steps.css', 'components/common/lesson/question-kinds.css'];

describe('visual and game question cards', { skip: !CHROME }, () => {
  let page;
  before(async () => { page = await openPage('question-kinds', SOURCE, SHEETS); });
  after(async () => { await page?.browser.close(); });

  const current = (section) => `#${section} .four-a-pager__slide.is-current`;
  const tapText = (tab, scope, text) => tab.$$eval(`${scope} button`, (buttons, label) => {
    const hit = buttons.find((b) => b.innerText.trim().includes(label) && !b.disabled);
    if (!hit) throw new Error('no button ' + label);
    hit.click();
  }, text);
  const check = async (tab, section) => {
    await tapText(tab, current(section), 'Check');
    await tab.waitForSelector(`${current(section)} .four-a-feedback`);
  };
  const next = (tab, section) => tapText(tab, `${current(section)} .four-a-card__actions`, 'Next');

  test('every kind works with taps only and sends only the answer', async () => {
    const tab = await page.tab({ width: 360 });
    await tab.waitForSelector('#activity .four-a-card');
    // Old plain question renders as before.
    assert.ok(await tab.$eval(current('activity'), (n) => n.innerText.includes('Old answer A')));
    await tapText(tab, current('activity'), 'Old answer A');
    await check(tab, 'activity');
    await next(tab, 'activity');
    // Visual card: picture with caption, credit and zoom.
    const pic = await tab.$eval(`${current('activity')} .qk-picture`, (n) => ({ text: n.innerText, h: n.querySelector('.qk-picture__frame').getBoundingClientRect().height }));
    assert.match(pic.text, /Leaf with spots[\s\S]*Photo by Someone/);
    assert.ok(pic.h > 150, 'the picture reserves its height');
    await tapText(tab, current('activity'), 'Zoom');
    assert.equal(await tab.evaluate(() => window.zoomed), true);
    await tapText(tab, current('activity'), 'Spots');
    await check(tab, 'activity');
    await next(tab, 'activity');
    // Picture choice: wrong, try again, right.
    await tapText(tab, current('activity'), 'Healthy');
    await check(tab, 'activity');
    assert.match(await tab.$eval(`${current('activity')} .four-a-feedback`, (n) => n.innerText), /Not quite[\s\S]*spots again/);
    await tapText(tab, current('activity'), 'Try again');
    await tapText(tab, current('activity'), 'Sick');
    await check(tab, 'activity');
    assert.match(await tab.$eval(`${current('activity')} .four-a-feedback`, (n) => n.innerText), /Correct/);

    // Match: tap a term, then its partner.
    await tapText(tab, current('analysis'), 'Injury');
    await tapText(tab, current('analysis'), 'A chewed leaf');
    await tapText(tab, current('analysis'), 'Damage');
    await tapText(tab, current('analysis'), 'Loss of yield');
    await check(tab, 'analysis');
    await next(tab, 'analysis');
    // Sort: tap a card, then a group.
    for (const [card, group] of [['Corn borer', 'Insects'], ['Rice blast', 'Pathogens'], ['Pod borer', 'Insects']]) {
      await tapText(tab, current('analysis'), card);
      await tapText(tab, current('analysis'), group);
    }
    await check(tab, 'analysis');
    await next(tab, 'analysis');
    // Order: tap steps in order; each tap numbers the card.
    for (const step of ['Inoculation', 'Penetration', 'Infection']) await tapText(tab, current('analysis'), step);
    assert.deepEqual(await tab.$$eval(`${current('analysis')} .qk-number`, (n) => n.map((x) => x.textContent)), ['2', '1', '3']);
    await check(tab, 'analysis');
    await next(tab, 'analysis');
    // Spot it: one tap on the photo.
    const frame = await tab.$(`${current('analysis')} .qk-spot__frame`);
    const box = await frame.boundingBox();
    await tab.mouse.click(box.x + box.width * 0.3, box.y + box.height * 0.4);
    await check(tab, 'analysis');

    const sent = await tab.evaluate(() => window.sent);
    const by = Object.fromEntries(sent.map((s) => [s.id, s.response]));
    assert.deepEqual(by.plain, { optionId: 'a' });
    assert.deepEqual(by.match, { pairs: [{ left: 'l1', right: 'r2' }, { left: 'l2', right: 'r1' }] });
    assert.deepEqual(by.sort.placements.sort((a, b) => a.card.localeCompare(b.card)), [{ card: 'c1', group: 'g1' }, { card: 'c2', group: 'g2' }, { card: 'c3', group: 'g1' }]);
    assert.deepEqual(by.order, { order: ['s1', 's2', 's3'] });
    assert.ok(Math.abs(by.spot.x - 0.3) < 0.03 && Math.abs(by.spot.y - 0.4) < 0.03, JSON.stringify(by.spot));

    const small = await tab.$$eval('.qk-item, .qk-pic, .qk-group__head, .qk-picture__zoom', (n) => n.filter((x) => x.offsetParent && x.getBoundingClientRect().height < 48).length);
    assert.equal(small, 0, 'targets at least 48px');
    assert.equal(await tab.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
    assert.equal(await tab.$$eval('[draggable="true"]', (n) => n.length), 0, 'no drag needed');
    await tab.close();
  });
});
