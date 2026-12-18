/**
 * Bug Lab finding (Module 3): every body part the key needs has a visible
 * ring with a valid place and size, rings never overlap by more than half,
 * "Show me" and the nudge go to the next part in key order, a tap finds the
 * nearest ring (44 px tap area), and in the real game the rings show at 1x,
 * Show me rings the next part, and a find opens the question by itself with
 * no page scroll. Scoring is untouched (the server still scores).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { after, before, describe, test } from 'node:test';
import { keyPathCats, publicIds, publicPest } from '../utils/pestId.js';
import { checkPestLab, circleOverlap, MIN_SPOT_R } from '../scripts/lib/pestLabCheck.js';
import { PHOTO_DIR } from '../scripts/lib/entomologyPhotos.js';
import { nextSpot, spotAt, NUDGE_MS } from '../../frontend/src/components/missions/pest/lensSpots.js';
import { CHROME, FRONTEND, openPage } from './browserPage.js';

const content = JSON.parse(fs.readFileSync(new URL('../content/pest-id/module-3.json', import.meta.url), 'utf8'));

describe('Bug Lab rings: data', () => {
  test('every part the key needs has a ring, inside the photo and big enough, in all 6 levels', () => {
    let needed = 0;
    content.levels.forEach((level, i) => {
      for (const s of level.specimens) {
        for (const cat of keyPathCats(level.key, s.answer.kind)) {
          needed += 1;
          const f = s.features.find((x) => x.cat === cat && x.hotspot);
          assert.ok(f, `Level ${i + 1} ${s.id}: "${cat}" has a ring`);
          const h = f.hotspot;
          assert.ok(h.x >= 0 && h.x <= 100 && h.y >= 0 && h.y <= 100, `Level ${i + 1} ${s.id} ${f.id} inside the photo`);
          assert.ok(h.r >= MIN_SPOT_R, `Level ${i + 1} ${s.id} ${f.id} r ${h.r}`);
        }
      }
    });
    assert.ok(needed > 30, `${needed} needed parts checked`);
  });

  test('the lady beetle legs (no ring before) now has one', () => {
    const beetle = content.levels[5].specimens.find((s) => s.id === 'l6-lady-beetle');
    assert.ok(beetle.features.find((f) => f.id === 'legs').hotspot);
  });

  test('no two rings overlap by more than half; the checker passes', () => {
    for (const level of content.levels) for (const s of level.specimens) {
      const spots = s.features.filter((f) => f.hotspot);
      for (let a = 0; a < spots.length; a += 1) for (let b = a + 1; b < spots.length; b += 1) {
        assert.ok(circleOverlap(spots[a].hotspot, spots[b].hotspot) <= 0.5, `${s.id}: ${spots[a].id} and ${spots[b].id}`);
      }
    }
    assert.equal(circleOverlap({ x: 0, y: 0, r: 2 }, { x: 10, y: 0, r: 2 }), 0);
    assert.equal(circleOverlap({ x: 0, y: 0, r: 5 }, { x: 1, y: 0, r: 2 }), 1);
    const { errors } = checkPestLab({ content, photoDir: PHOTO_DIR });
    assert.deepEqual(errors, []);
  });

  test('the checker fails a needed part with no ring and two rings on top of each other', () => {
    const bad = structuredClone(content);
    const beetle = bad.levels[5].specimens.find((s) => s.id === 'l6-lady-beetle');
    delete beetle.features.find((f) => f.id === 'legs').hotspot;
    const spider = bad.levels[5].specimens.find((s) => s.id === 'l6-lynx-spider');
    spider.features.find((f) => f.id === 'mouthparts').hotspot = { ...spider.features.find((f) => f.id === 'antennae').hotspot };
    const { errors } = checkPestLab({ content: bad, photoDir: PHOTO_DIR });
    assert.ok(errors.some((e) => /l6-lady-beetle needs its "legs"/.test(e)), errors.join('\n'));
    assert.ok(errors.some((e) => /l6-lynx-spider hotspots .* overlap/.test(e)), errors.join('\n'));
  });

  test('public rings come in key order, so Show me and the nudge go to the next needed part', () => {
    for (const level of content.levels) {
      const view = publicPest(level);
      for (const s of level.specimens) {
        const ids = publicIds(s);
        const cats = [...new Set(keyPathCats(level.key, s.answer.kind))];
        const spots = view.specimens.find((x) => x.id === s.id).hotspots;
        const catOf = Object.fromEntries(s.features.map((f) => [ids[f.id], f.cat]));
        // The first rings follow the key path, one per needed part.
        const firstCats = [];
        for (const h of spots) if (cats.includes(catOf[h.id]) && !firstCats.includes(catOf[h.id])) firstCats.push(catOf[h.id]);
        assert.deepEqual(firstCats, cats, `${s.id} ring order`);
        assert.ok(cats.length === 0 || cats.includes(catOf[spots[0].id]), `${s.id}: the first ring is a needed part`);
        // nextSpot walks them in that order.
        const found = {};
        for (const h of spots) {
          assert.equal(nextSpot(spots, found)?.id, h.id);
          found[h.id] = { cat: catOf[h.id] };
        }
        assert.equal(nextSpot(spots, found), null);
        // No category leaks to the browser.
        for (const h of spots) assert.deepEqual(Object.keys(h).sort(), ['id', 'r', 'x', 'y', 'zoom']);
      }
    }
  });

  test('a tap finds the nearest ring, with at least a 44 px tap area', () => {
    const spots = [{ id: 'a', x: 50, y: 50, r: 1 }, { id: 'b', x: 70, y: 50, r: 10 }];
    // 400 px wide photo: ring a is 4 px across, but its tap area is 22 px around it.
    assert.equal(spotAt(spots, { x: 54, y: 50, pxW: 400, pxH: 300 })?.id, 'a');
    assert.equal(spotAt(spots, { x: 57, y: 50, pxW: 400, pxH: 300 }), null);
    assert.equal(spotAt(spots, { x: 66, y: 52, pxW: 400, pxH: 300 })?.id, 'b');
    assert.equal(spotAt(spots, { x: 5, y: 5, pxW: 400, pxH: 300 }), null);
    assert.equal(NUDGE_MS, 15000);
  });
});

// A level whose first question needs a part (so a find unlocks it).
const levelIndex = content.levels.findIndex((l) => l.key.nodes[l.key.start].needs);
const view = publicPest(content.levels[levelIndex]);
for (const s of view.specimens) s.photo = null;
const SRC = FRONTEND.replace(/\\/g, '/') + '/src';
const SOURCE = `import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '${SRC}/context/AuthContext.jsx';
import PestIdGame from '${SRC}/components/missions/pest/PestIdGame.jsx';
const data = ${JSON.stringify(view)};
const need = ${JSON.stringify(view.key.nodes[view.key.start].needs)};
window.__reveals = [];
const api = {
  reveal: async (sid, pid) => { window.__reveals.push(pid); return { cat: need, title: 'A part', text: 'Found.', free: true }; },
  key: async () => ({ correct: true, next: null, result: 'x', resultLabel: 'X' }),
  species: async () => ({ correct: true }),
  defend: async () => ({ correct: true }),
};
createRoot(document.getElementById('root')).render(
  <MemoryRouter>
    <AuthProvider>
      <div style={{ minHeight: '140vh' }}><div style={{ height: '100vh' }}>
        <PestIdGame mission={{ _id: 'm', levelNumber: ${levelIndex + 1}, scenarioData: data }} attempt={{ attemptId: 'a' }} api={api} onComplete={() => {}} seed={1} />
      </div></div>
    </AuthProvider>
  </MemoryRouter>,
);`;

describe('Bug Lab rings: in the game', { skip: !CHROME && 'no Chrome' }, () => {
  let page;
  before(async () => {
    page = await openPage('bug-lab-find', SOURCE, ['styles/tokens.css', 'styles/base.css', 'components/common/image-inspector.css', 'components/missions/pest/pest.css']);
  });
  after(async () => { await page?.browser.close(); });

  for (const [width, height] of [[360, 740], [1366, 768]]) {
    test(`${width} x ${height}: rings at 1x, Show me, a find opens the question with no scroll`, async () => {
      const tab = await page.tab({ width });
      await tab.setViewport({ width, height });
      await tab.waitForSelector('.pid-ii .ii__view', { timeout: 20000 });
      await tab.waitForFunction(() => document.querySelector('.ipm-coach') || document.querySelector('.pid-start__actions .pid-btn'), { timeout: 10000 });
      await tab.evaluate(() => [...document.querySelectorAll('.ipm-coach button')].find((b) => /Skip tutorial/.test(b.textContent))?.click());
      await tab.waitForFunction(() => !document.querySelector('.ipm-coach'), { timeout: 5000 });
      await tab.evaluate(() => document.querySelector('.pid-start__actions .pid-btn')?.click());
      await new Promise((r) => setTimeout(r, 500));
      const first = view.specimens[0];
      // Every ring is on screen at 1x and at least 44 px to tap.
      const rings = await tab.$$eval('.pid-ring', (list) => list.map((el) => { const r = el.getBoundingClientRect(); return { id: el.dataset.hot, w: r.width, h: r.height, shown: getComputedStyle(el).visibility !== 'hidden' }; }));
      assert.equal(rings.length, first.hotspots.length, 'one ring per part');
      for (const r of rings) assert.ok(r.w >= 43.5 && r.shown, `${r.id} ${r.w} px`);
      assert.match(await tab.$eval('[data-progress]', (el) => el.textContent), new RegExp(`^0 of ${first.hotspots.length} parts found`));
      const scrollBefore = await tab.evaluate(() => window.scrollY);
      // Show me rings the next part (the first in key order) and zooms in.
      await tab.$eval('[data-showme]', (b) => b.click());
      await new Promise((r) => setTimeout(r, 600));
      assert.equal(await tab.$eval('.pid-ring.is-nudge', (el) => el.dataset.hot), first.hotspots[0].id);
      assert.notEqual(await tab.$eval('.ii__zoom', (el) => el.textContent.trim()), '1x');
      // Tap that ring: it is found and the question opens by itself.
      const at = await tab.$eval('.pid-ring.is-nudge', (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      await tab.mouse.click(at.x, at.y);
      await tab.waitForSelector('.pid-sheet.is-ask', { timeout: 5000 });
      // Let the sheet finish sliding in (240 ms) before measuring it.
      await new Promise((r) => setTimeout(r, 500));
      assert.deepEqual(await tab.evaluate(() => window.__reveals), [first.hotspots[0].id]);
      const box = await tab.$eval('.pid-sheet.is-ask', (el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }; });
      assert.ok(box.top >= 0 && box.bottom <= height + 1 && box.left >= 0 && box.right <= width + 1, `question inside the screen ${JSON.stringify(box)}`);
      assert.equal(await tab.evaluate(() => window.scrollY), scrollBefore, 'the page did not scroll');
      assert.ok(await tab.evaluate(() => document.activeElement?.closest('.pid-sheet.is-ask') != null), 'focus moved into the question');
      // Answer: it closes and the part shows a check.
      await tab.$eval('.pid-sheet.is-ask .pid-sheet__body button:not([disabled])', (b) => b.click());
      await tab.waitForFunction(() => !document.querySelector('.pid-sheet.is-ask'), { timeout: 5000 });
      assert.ok(await tab.$(`.pid-ring.is-found[data-hot="${first.hotspots[0].id}"]`));
      assert.equal(await tab.evaluate(() => window.scrollY), scrollBefore);
      assert.equal(await tab.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'no sideways scroll');
      await tab.close();
    });
  }
});
