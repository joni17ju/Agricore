/**
 * Bug Lab finding (Module 3): every body part the key needs has a hidden hit
 * area with a valid place and size, and "Show me" goes to the next part in key
 * order. In the real game the photo starts clean (no ring, no panel, nothing in
 * the page that says where a part is); a wrong tap says "Not here" and shows
 * nothing; Show me rings one part for 3 seconds; a find draws a still dashed
 * circle with a check, fills the Field Card and opens the question by itself;
 * the zoom stays; and the keyboard does the same. Scoring is untouched (the
 * server still scores).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { after, before, describe, test } from 'node:test';
import { keyPathCats, publicIds, publicPest } from '../utils/pestId.js';
import { checkPestLab, circleOverlap, MIN_SPOT_R } from '../scripts/lib/pestLabCheck.js';
import { PHOTO_DIR } from '../scripts/lib/entomologyPhotos.js';
import { nextSpot, spotAt, REACH_PX, SHOW_MS } from '../../frontend/src/components/missions/pest/lensSpots.js';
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

  test('public rings come in key order, so Show me goes to the next needed part', () => {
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

  test('a tap finds the nearest part, 44 px around it on screen at any zoom; a part still to find wins over a found one', () => {
    const spots = [{ id: 'a', x: 50, y: 50, r: 1 }, { id: 'b', x: 80, y: 50, r: 10 }];
    // 400 px wide photo: part a is 4 px across, but its tap area is 44 px around it.
    assert.equal(spotAt(spots, { x: 60, y: 50, pxW: 400, pxH: 300 })?.id, 'a');
    assert.equal(spotAt(spots, { x: 50, y: 66, pxW: 400, pxH: 300 }), null);
    assert.equal(spotAt(spots, { x: 72, y: 52, pxW: 400, pxH: 300 })?.id, 'b');
    assert.equal(spotAt(spots, { x: 5, y: 5, pxW: 400, pxH: 300 }), null);
    // Zoomed 4 times: 44 px on screen is a quarter of the distance on the photo, a big part keeps its own circle.
    assert.equal(spotAt(spots, { x: 52, y: 50, pxW: 1600, pxH: 1200 })?.id, 'a');
    assert.equal(spotAt(spots, { x: 54, y: 50, pxW: 1600, pxH: 1200 }), null);
    assert.equal(spotAt(spots, { x: 72, y: 50, pxW: 1600, pxH: 1200 })?.id, 'b');
    // Between two parts, the one not found yet; right on a found part, that part.
    const near = [{ id: 'x', x: 50, y: 50, r: 2 }, { id: 'y', x: 60, y: 50, r: 2 }];
    assert.equal(spotAt(near, { x: 54, y: 58, pxW: 400, pxH: 300 }, { x: {} })?.id, 'y');
    assert.equal(spotAt(near, { x: 50, y: 50, pxW: 400, pxH: 300 }, { x: {} })?.id, 'x');
    assert.equal(SHOW_MS, 3000);
    assert.equal(REACH_PX, 44);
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
  // The first part answers the first question; any other part is about something else.
  reveal: async (sid, pid) => { window.__reveals.push(pid); return { cat: pid === data.specimens[0].hotspots[0].id ? need : 'other', title: 'A part', text: 'Found.', free: true }; },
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

describe('Bug Lab: finding parts in the game', { skip: !CHROME && 'no Chrome' }, () => {
  let page;
  before(async () => {
    page = await openPage('bug-lab-find', SOURCE, ['styles/tokens.css', 'styles/base.css', 'components/common/image-inspector.css', 'components/missions/pest/pest.css']);
  });
  after(async () => { await page?.browser.close(); });
  const first = view.specimens[0];
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  /** The game with the tutorial skipped and the clock started. */
  const start = async (width, height, options) => {
    const tab = await page.tab({ width, ...options });
    await tab.setViewport({ width, height });
    await tab.waitForSelector('.pid-ii .ii__view', { timeout: 20000 });
    await tab.waitForFunction(() => document.querySelector('.ipm-coach') || document.querySelector('.pid-start__actions .pid-btn'), { timeout: 10000 });
    await tab.evaluate(() => [...document.querySelectorAll('.ipm-coach button')].find((b) => /Skip tutorial/.test(b.textContent))?.click());
    await tab.waitForFunction(() => !document.querySelector('.ipm-coach'), { timeout: 5000 });
    await tab.evaluate(() => document.querySelector('.pid-start__actions .pid-btn')?.click());
    await tab.waitForFunction(() => !document.querySelector('.pid-start'), { timeout: 5000 });
    await wait(300);
    return tab;
  };
  const at = (tab, x, y) => tab.$eval('.ii__layer', (el, px, py) => { const r = el.getBoundingClientRect(); return [r.left + (r.width * px) / 100, r.top + (r.height * py) / 100]; }, x, y);
  const zoom = (tab) => tab.$eval('.ii__zoom', (el) => el.textContent.trim());
  const marks = (tab) => tab.$$eval('.ii__over > *', (all) => all.map((el) => el.className));
  const panel = (compact) => (compact ? '.pid-sheet.is-ask' : '.pid-side [data-sec="key"]');
  /** A visible point far from every part. */
  const far = (tab) => tab.evaluate((spots) => {
    const r = document.querySelector('.ii__layer').getBoundingClientRect();
    const on = (x, y) => [r.left + (r.width * x) / 100, r.top + (r.height * y) / 100];
    let best = [0, 0, -1];
    for (let x = 4; x < 97; x += 3) for (let y = 4; y < 97; y += 3) {
      const [px, py] = on(x, y);
      const d = Math.min(...spots.map((h) => { const [hx, hy] = on(h.x, h.y); return Math.hypot(hx - px, hy - py); }));
      if (d > best[2] && document.elementFromPoint(px, py)?.closest('.ii__view')) best = [px, py, d];
    }
    return best;
  }, first.hotspots);

  for (const [width, height] of [[360, 740], [768, 1024], [1366, 768]]) {
    const compact = width < 1024;
    test(`${width} x ${height}: clean at the start, soft miss, a 3 second ring, a find opens the question`, async () => {
      const tab = await start(width, height);
      // C1 and C3: nothing on the photo, no panel, no button for it.
      assert.deepEqual(await marks(tab), [], 'nothing is drawn on the photo');
      assert.equal(await tab.evaluate(() => document.querySelectorAll('.pid-key, .is-ask, [data-tour="dock-key"], .pid-askbtn, [data-hot], .is-pulse').length), 0, 'the question panel is not in the page');
      assert.match(await tab.$eval('[data-progress]', (el) => el.textContent), new RegExp(`^0 of ${first.hotspots.length} parts found`));
      const scrollBefore = await tab.evaluate(() => window.scrollY);
      // A wrong tap: a cue, no server call, nothing revealed.
      const [fx, fy, d] = await far(tab);
      assert.ok(d > 44, `a free place ${d}`);
      await tab.mouse.click(fx, fy);
      await tab.waitForSelector('[data-miss]', { timeout: 3000 });
      assert.equal(await tab.$eval('[data-progress]', (el) => el.textContent), 'Not here. Keep looking.');
      assert.deepEqual(await tab.evaluate(() => window.__reveals), []);
      assert.deepEqual(await marks(tab), ['pid-miss']);
      await tab.waitForFunction(() => !document.querySelector('[data-miss]'), { timeout: 4000 });
      // C4: Show me rings the next part for 3 seconds; the zoom stays.
      await tab.$eval('[data-showme]', (b) => b.click());
      const shownAt = Date.now();
      await tab.waitForSelector('[data-hint]', { timeout: 1000 });
      assert.equal((await marks(tab)).length, 1);
      assert.equal(await zoom(tab), '1x');
      await tab.waitForFunction(() => !document.querySelector('[data-hint]'), { timeout: 5000 });
      const shown = Date.now() - shownAt;
      assert.ok(shown > 2500 && shown < 4500, `the ring stayed ${shown} ms`);
      assert.deepEqual(await marks(tab), []);
      // C2 and C5: zoom in on the part, tap near it.
      const [hx, hy] = await at(tab, first.hotspots[0].x, first.hotspots[0].y);
      await tab.mouse.move(hx, hy);
      await tab.mouse.wheel({ deltaY: -120 });
      await tab.mouse.wheel({ deltaY: -120 });
      await wait(300);
      const zoomed = await zoom(tab);
      assert.notEqual(zoomed, '1x');
      const [zx, zy] = await at(tab, first.hotspots[0].x, first.hotspots[0].y);
      await tab.mouse.click(zx, zy);
      await tab.waitForSelector(panel(compact), { timeout: 5000 });
      await wait(400);
      assert.deepEqual(await tab.evaluate(() => window.__reveals), [first.hotspots[0].id]);
      assert.equal(await zoom(tab), zoomed, 'the zoom stays when the question opens');
      const mark = await tab.$eval('.pid-mark', (el) => ({ id: el.dataset.found, style: getComputedStyle(el).borderTopStyle, still: getComputedStyle(el).animationName, check: Boolean(el.querySelector('svg')) }));
      assert.deepEqual(mark, { id: first.hotspots[0].id, style: 'dashed', still: 'none', check: true });
      const box = await tab.$eval(panel(compact), (el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, text: el.innerText }; });
      assert.ok(box.top >= 0 && box.left >= 0 && box.right <= width + 1 && (!compact || box.bottom <= height + 1), `question inside the screen ${JSON.stringify(box)}`);
      assert.match(box.text, /A part\. Found\./);
      assert.ok(await tab.evaluate((sel) => Boolean(document.activeElement?.matches('[data-question]') && document.activeElement.closest(sel)), panel(compact)), 'focus is on the question');
      assert.equal(await tab.evaluate(() => window.scrollY), scrollBefore, 'the page did not scroll');
      // Answer: back to the photo, at the same zoom, with the part marked.
      await tab.$eval(`${panel(compact)} .pid-keyopt`, (b) => b.click());
      await tab.waitForFunction(() => document.activeElement?.classList.contains('ii__view') && !document.querySelector('.is-ask'), { timeout: 5000 });
      assert.equal(await zoom(tab), zoomed, 'the zoom stays after the answer');
      assert.ok(await tab.$(`.pid-mark[data-found="${first.hotspots[0].id}"]`));
      assert.equal(await tab.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'no sideways scroll');
      await tab.close();
    });
  }

  test('a part the first question is not about: the panel opens, says what was found and hides the question', async () => {
    const tab = await start(1366, 768, { reduced: true });
    const h = first.hotspots[1];
    await tab.mouse.click(...await at(tab, h.x, h.y));
    await tab.waitForSelector('.pid-side [data-sec="key"]', { timeout: 5000 });
    const text = await tab.$eval('.pid-side [data-sec="key"]', (el) => el.innerText);
    assert.match(text, /A part\. Found\./);
    assert.match(text, /Next, find the /);
    assert.ok(!text.includes(view.key.nodes[view.key.start].q), 'the question of a part not found yet is hidden');
    // Another specimen and back: the zoom of the first one is kept.
    await tab.click('[aria-label="Zoom in"]');
    const z = await zoom(tab);
    await tab.evaluate(() => document.querySelectorAll('.pid-thumb')[1].click());
    await tab.waitForFunction(() => document.querySelector('.ii__zoom')?.textContent.trim() === '1x', { timeout: 3000 });
    await tab.evaluate(() => document.querySelectorAll('.pid-thumb')[0].click());
    await tab.waitForFunction((want) => document.querySelector('.ii__zoom')?.textContent.trim() === want, { timeout: 3000 }, z);
    await tab.click('.pid-ii .ii__btn--text');
    await tab.waitForFunction(() => document.querySelector('.ii__zoom')?.textContent.trim() === '1x', { timeout: 3000 });
    await tab.close();
  });

  test('keyboard only: arrows move a ring over the photo, Enter looks there', async () => {
    const tab = await start(1366, 768, { reduced: true });
    await tab.focus('.ii__view');
    await tab.keyboard.press('ArrowLeft');
    assert.ok(await tab.$('.ii__cursor'), 'the ring shows');
    const target = first.hotspots[0];
    for (let i = 0; i < 80; i += 1) {
      const [tx, ty] = await at(tab, target.x, target.y);
      const [cx, cy] = await tab.$eval('.ii__cursor', (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
      if (Math.hypot(tx - cx, ty - cy) < 24) break;
      await tab.keyboard.press(Math.abs(tx - cx) > Math.abs(ty - cy) ? (tx > cx ? 'ArrowRight' : 'ArrowLeft') : (ty > cy ? 'ArrowDown' : 'ArrowUp'));
    }
    await tab.keyboard.press('Enter');
    await tab.waitForSelector(`.pid-mark[data-found="${target.id}"]`, { timeout: 5000 });
    await tab.waitForFunction(() => document.activeElement?.matches('.pid-side [data-question]'), { timeout: 3000 });
    // Show me is a named button in the tab order.
    assert.match(await tab.$eval('[data-showme]', (b) => `${b.tabIndex} ${b.getAttribute('aria-label')}`), /^0 Show me: next part hint$/);
    await tab.close();
  });
});
