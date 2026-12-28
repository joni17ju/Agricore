/**
 * Bug Lab: after a found body part unlocks the key question, the question
 * opens in a layer that fits on screen with no page scroll: a bottom sheet on
 * phones, the side panel next to the photo on a laptop. Its answer buttons are
 * 48 px or more, the page does not move, the level clock keeps running, and
 * answering goes back to the photo.
 * Real game component, fake server answers, headless Chrome at 360 x 640,
 * 390 x 844 and 1366 x 768.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { after, before, describe, test } from 'node:test';
import { CHROME, FRONTEND, openPage } from './browserPage.js';
import { publicPest } from '../utils/pestId.js';

const full = JSON.parse(fs.readFileSync(new URL('../content/pest-id/module-3.json', import.meta.url), 'utf8')).levels[1];
const view = publicPest(full);
// No photo files in the test: the drawn illustration stands in.
for (const s of view.specimens) s.photo = null;
const SRC = FRONTEND.replace(/\\/g, '/') + '/src';

const SOURCE = `import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '${SRC}/context/AuthContext.jsx';
import PestIdGame from '${SRC}/components/missions/pest/PestIdGame.jsx';
const data = ${JSON.stringify(view)};
const need = ${JSON.stringify(view.key.nodes[view.key.start].needs)};
window.__answers = 0;
const api = {
  // Any part the student reads is the one the first question needs.
  reveal: async () => ({ cat: need, title: 'A part', text: 'Found.', free: true }),
  // The answer ends the key (a next question whose part is found already would stay open).
  key: async () => { window.__answers += 1; return { correct: true, next: null, result: 'r', resultLabel: 'R' }; },
  species: async () => ({ correct: true }),
  defend: async () => ({ correct: true }),
};
createRoot(document.getElementById('root')).render(
  <MemoryRouter>
    <AuthProvider>
      <div style={{ minHeight: '140vh' }}>
        <PestIdGame mission={{ _id: 'm', levelNumber: 2, scenarioData: data }} attempt={{ attemptId: 'a' }} api={api} onComplete={() => {}} seed={1} />
      </div>
    </AuthProvider>
  </MemoryRouter>,
);`;

describe('Bug Lab question layer', { skip: !CHROME && 'no Chrome' }, () => {
  let page;
  before(async () => {
    page = await openPage('bug-lab-question', SOURCE, ['styles/tokens.css', 'styles/base.css', 'components/common/image-inspector.css', 'components/missions/pest/pest.css']);
  });
  after(async () => { await page?.browser.close(); });

  for (const [width, height] of [[360, 640], [390, 844], [1366, 768]]) {
    test(`${width} x ${height}: the layer and its buttons fit, the page stays put, answering closes it`, async () => {
      const tab = await page.tab({ width });
      await tab.setViewport({ width, height });
      await tab.waitForSelector('.pid-lens, [aria-label^="Specimen photo"]', { timeout: 20000 });
      // Close any coach tour or tip that opened by itself.
      // Skip the first-use tutorial (it opens a practice specimen).
      await tab.waitForFunction(() => document.querySelector('.ipm-coach') || document.querySelector('.pid-chipbtn, [data-tour="dock-card"]'), { timeout: 10000 });
      await tab.evaluate(() => [...document.querySelectorAll('.ipm-coach button')].find((b) => /Skip tutorial/.test(b.textContent))?.click());
      await tab.waitForFunction(() => !document.querySelector('.ipm-coach'), { timeout: 5000 });
      await new Promise((r) => setTimeout(r, 300));
      const scrollBefore = await tab.evaluate(() => window.scrollY);
      // Start the level clock (the Ready card).
      await tab.evaluate(() => document.querySelector('.pid-start__actions .pid-btn')?.click());
      await new Promise((r) => setTimeout(r, 400));
      // Read a part from the Field Card (on phones it opens from the dock first).
      const dock = await tab.$('[data-tour="dock-card"]');
      if (dock) {
        await dock.click();
        await new Promise((r) => setTimeout(r, 500));
        await tab.waitForSelector('.pid-sheet .pid-chipbtn', { timeout: 5000 });
      }
      await tab.$eval('.pid-chipbtn', (b) => b.click());
      const phone = width < 700;
      const layer = phone ? '.pid-sheet.is-ask' : '.pid-side [data-sec="key"]';
      const inside = phone ? `${layer} .pid-sheet__body` : layer;
      await tab.waitForSelector(layer, { timeout: 5000 });
      await new Promise((r) => setTimeout(r, 400));
      if (process.env.DEBUG_LAB) await tab.screenshot({ path: process.env.DEBUG_LAB + '/ask-' + width + '.png' });
      const box = await tab.$eval(layer, (el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }; });
      const vw = width;
      const vh = height;
      assert.ok(box.top >= 0 && box.bottom <= vh + 1 && box.left >= 0 && box.right <= vw + 1, `layer inside the viewport ${JSON.stringify(box)}`);
      if (width < 700) assert.ok(box.bottom - box.top <= vh * 0.6 + 2, 'phone sheet is at most 60 percent high');
      const buttons = await tab.$$eval(`${inside} .pid-keyopt`, (list) => list.map((b) => { const r = b.getBoundingClientRect(); return { h: r.height, top: r.top, bottom: r.bottom, text: b.textContent.trim() }; }));
      assert.ok(buttons.length >= 2, 'answer buttons are shown');
      const body = await tab.$eval(phone ? inside : '.pid-side', (el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; });
      for (const b of buttons) assert.ok(b.h >= 47.5, `${b.text} is ${b.h} px high`);
      const answers = buttons.filter((b) => b.top >= body.top - 1 && b.bottom <= body.bottom + 1);
      assert.ok(answers.length >= 2, 'the answer buttons are visible inside the layer');
      assert.equal(await tab.evaluate(() => window.scrollY), scrollBefore, 'the page did not scroll');
      if (phone) assert.equal(await tab.evaluate(() => getComputedStyle(document.documentElement).overflow), 'hidden', 'page scroll is locked');
      const clockBefore = await tab.$eval('[class*="clock"]', (el) => el.textContent).catch(() => '');
      await new Promise((r) => setTimeout(r, 1500));
      const clockAfter = await tab.$eval('[class*="clock"]', (el) => el.textContent).catch(() => '');
      if (clockBefore) assert.notEqual(clockAfter, clockBefore, 'the clock keeps running');
      // Answer: the first option. The layer closes and the page is where it was.
      await tab.$eval(`${inside} .pid-keyopt`, (b) => b.click());
      await tab.waitForFunction(() => !document.querySelector('.pid-sheet.is-ask') && document.activeElement?.classList.contains('ii__view'), { timeout: 5000 });
      assert.equal(await tab.evaluate(() => window.__answers), 1);
      assert.equal(await tab.evaluate(() => window.scrollY), scrollBefore);
      await tab.close();
    });
  }
});
