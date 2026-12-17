/**
 * ImageInspector (the photo you drag, zoom and tap) in a real browser:
 * drag moves the photo, pan limits keep it covering the view, a drag at 1x
 * gives a little and springs back, wheel and pinch zoom toward the pointer,
 * the +, - and Reset buttons, double tap (1x and 2.5x), keys, a hotspot stays
 * on its spot of the photo, a tap (6 px or less) is a tap and a drag is not,
 * the first-open hint goes after the first move, and touch-action is none on
 * the photo only. Skipped without Chrome.
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { CHROME, FRONTEND, openPage } from './browserPage.js';

const SRC = FRONTEND.replace(/\\/g, '/') + '/src';
const SOURCE = `import { createRoot } from 'react-dom/client';
import { useRef } from 'react';
import ImageInspector, { InspectorSpot } from '${SRC}/components/common/ImageInspector.jsx';
const c = document.createElement('canvas');
c.width = 800; c.height = 600;
const g = c.getContext('2d');
const grad = g.createLinearGradient(0, 0, 800, 600);
grad.addColorStop(0, '#2e7d32'); grad.addColorStop(1, '#c0ca33');
g.fillStyle = grad; g.fillRect(0, 0, 800, 600);
const src = c.toDataURL('image/png');
window.taps = [];
window.zooms = [];
function App() {
  const ref = useRef(null);
  window.inspector = ref;
  return (
    <div style={{ width: 400 }}>
      <ImageInspector ref={ref} src={src} width={800} height={600} alt="Test leaf" onTap={(t) => window.taps.push(t)} onZoom={(z) => window.zooms.push(z)}>
        <InspectorSpot x={25} y={25} r={3} className="test-spot" />
      </ImageInspector>
      <div style={{ height: 1200 }} />
    </div>
  );
}
createRoot(document.getElementById('root')).render(<App />);
`;
const SHEETS = ['styles/tokens.css', 'styles/base.css', 'components/common/image-inspector.css'];

const STATE = () => {
  const view = document.querySelector('.ii__view');
  const layer = document.querySelector('.ii__layer');
  const m = layer.style.transform.match(/translate3d\(([-\d.e]+)px, ([-\d.e]+)px, 0px?\) scale\(([-\d.e]+)\)/);
  const r = view.getBoundingClientRect();
  return { tx: +m[1], ty: +m[2], z: +m[3], vw: view.clientWidth, vh: view.clientHeight, bw: parseFloat(layer.style.width), bh: parseFloat(layer.style.height), left: r.left, top: r.top };
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

describe('ImageInspector', { skip: !CHROME }, () => {
  let page;
  before(async () => { page = await openPage('image-inspector', SOURCE, SHEETS); });
  after(async () => { await page?.browser.close(); });

  const fresh = async (opts = {}) => {
    const tab = await page.tab({ width: 1024, ...opts });
    await tab.waitForSelector('.ii__img');
    await wait(50);
    return tab;
  };
  const state = (tab) => tab.evaluate(STATE);
  const click = async (tab, sel) => { await tab.click(sel); await wait(320); };
  const drag = async (tab, from, to, steps = 8) => {
    const s = await state(tab);
    await tab.mouse.move(s.left + from[0], s.top + from[1]);
    await tab.mouse.down();
    await tab.mouse.move(s.left + to[0], s.top + to[1], { steps });
    const during = await state(tab);
    await tab.mouse.up();
    await wait(320);
    return during;
  };

  test('starts at 1x covering the view; touch-action none on the photo only; buttons at least 44 px', async () => {
    const tab = await fresh();
    const s = await state(tab);
    assert.equal(s.z, 1);
    assert.ok(Math.abs(s.bw - s.vw) < 1.5 && Math.abs(s.bh - s.vh) < 1.5, `the photo covers the view (${s.bw}x${s.bh} in ${s.vw}x${s.vh})`);
    const r = await tab.evaluate(() => ({
      view: getComputedStyle(document.querySelector('.ii__view')).touchAction,
      body: getComputedStyle(document.body).touchAction,
      bar: getComputedStyle(document.querySelector('.ii__bar')).touchAction,
      btns: [...document.querySelectorAll('.ii__btn')].map((b) => { const x = b.getBoundingClientRect(); return Math.min(x.width, x.height); }),
      cursor: getComputedStyle(document.querySelector('.ii__view')).cursor,
    }));
    assert.equal(r.view, 'none');
    assert.notEqual(r.body, 'none');
    assert.notEqual(r.bar, 'none');
    assert.equal(r.cursor, 'grab');
    for (const b of r.btns) assert.ok(b >= 44, `button ${b} px`);
    await tab.close();
  });

  test('the + and - buttons zoom, Reset goes back to 1x', async () => {
    const tab = await fresh();
    await click(tab, '.ii__btn[aria-label="Zoom in"]');
    const a = await state(tab);
    assert.ok(Math.abs(a.z - 1.5) < 0.01, `zoom ${a.z}`);
    await click(tab, '.ii__btn[aria-label="Zoom in"]');
    await click(tab, '.ii__btn[aria-label="Zoom in"]');
    await click(tab, '.ii__btn[aria-label="Zoom in"]');
    const b = await state(tab);
    assert.equal(b.z, 4, 'stops at 4x');
    assert.ok(await tab.$eval('.ii__btn[aria-label="Zoom in"]', (el) => el.disabled));
    await click(tab, '.ii__btn[aria-label="Zoom out"]');
    assert.ok(Math.abs((await state(tab)).z - 4 / 1.5) < 0.01);
    await click(tab, '.ii__btn--text');
    const c = await state(tab);
    assert.equal(c.z, 1);
    assert.equal(c.tx, 0);
    assert.equal(c.ty, 0);
    await tab.close();
  });

  test('a zoomed photo drags with the pointer and stays inside the pan limits', async () => {
    const tab = await fresh();
    await click(tab, '.ii__btn[aria-label="Zoom in"]');
    await click(tab, '.ii__btn[aria-label="Zoom in"]');
    const a = await state(tab);
    await drag(tab, [200, 150], [240, 170]);
    const b = await state(tab);
    assert.ok(Math.abs(b.tx - a.tx - 40) < 2 && Math.abs(b.ty - a.ty - 20) < 2, `moved by the drag (${b.tx - a.tx}, ${b.ty - a.ty})`);
    // Far past the edge: it springs back inside the limits (the photo still covers the view).
    await drag(tab, [100, 100], [390, 290], 12);
    const c = await state(tab);
    assert.equal(c.tx, 0);
    assert.equal(c.ty, 0);
    await drag(tab, [390, 290], [5, 5], 12);
    await drag(tab, [390, 290], [5, 5], 12);
    const d = await state(tab);
    assert.ok(Math.abs(d.tx - (d.vw - d.bw * d.z)) < 1, `right edge (${d.tx})`);
    assert.ok(Math.abs(d.ty - (d.vh - d.bh * d.z)) < 1, `bottom edge (${d.ty})`);
    assert.equal(await tab.evaluate(() => window.taps.length), 0, 'a drag is not a tap');
    await tab.close();
  });

  test('at 1x a drag gives a little and springs back', async () => {
    const tab = await fresh();
    const during = await drag(tab, [200, 150], [300, 150]);
    assert.ok(during.tx > 5 && during.tx <= 48, `elastic give ${during.tx}`);
    const after1 = await state(tab);
    assert.equal(after1.tx, 0);
    await tab.close();
  });

  test('wheel zoom goes toward the pointer (the spot under it stays put)', async () => {
    const tab = await fresh();
    const s = await state(tab);
    const px = 300;
    const py = 100;
    const before = { x: (px - s.tx) / (s.bw * s.z), y: (py - s.ty) / (s.bh * s.z) };
    await tab.mouse.move(s.left + px, s.top + py);
    for (let i = 0; i < 4; i++) { await tab.mouse.wheel({ deltaY: -100 }); await wait(30); }
    const a = await state(tab);
    assert.ok(a.z > 2, `zoomed in to ${a.z}`);
    const afterPt = { x: (px - a.tx) / (a.bw * a.z), y: (py - a.ty) / (a.bh * a.z) };
    assert.ok(Math.abs(afterPt.x - before.x) < 0.01 && Math.abs(afterPt.y - before.y) < 0.01, 'same photo point under the pointer');
    const scrolled = await tab.evaluate(() => window.scrollY);
    assert.equal(scrolled, 0, 'the page did not scroll');
    await tab.close();
  });

  test('pinch zooms toward the pinch centre', async () => {
    const tab = await fresh();
    const z = await tab.evaluate(async () => {
      const el = document.querySelector('.ii__view');
      const r = el.getBoundingClientRect();
      const ev = (type, id, x, y) => el.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: id === 1, clientX: r.left + x, clientY: r.top + y, bubbles: true, cancelable: true }));
      ev('pointerdown', 1, 150, 150);
      ev('pointerdown', 2, 250, 150);
      for (let i = 1; i <= 5; i++) { ev('pointermove', 2, 250 + i * 20, 150); ev('pointermove', 1, 150 - i * 20, 150); await new Promise((res) => setTimeout(res, 16)); }
      ev('pointerup', 2, 350, 150);
      ev('pointerup', 1, 50, 150);
      return null;
    });
    assert.equal(z, null);
    await wait(320);
    const s = await state(tab);
    assert.ok(Math.abs(s.z - 3) < 0.05, `pinch 100 px to 300 px gives 3x (${s.z})`);
    // The pinch centre (200, 150) stayed over the same photo point (the middle).
    assert.ok(Math.abs((200 - s.tx) / (s.bw * s.z) - 0.5) < 0.01);
    assert.equal(await tab.evaluate(() => window.taps.length), 0, 'a pinch is not a tap');
    await tab.close();
  });

  test('double tap toggles 1x and 2.5x and does not count as a tap', async () => {
    const tab = await fresh();
    const s = await state(tab);
    await tab.mouse.click(s.left + 200, s.top + 150);
    await wait(60);
    await tab.mouse.click(s.left + 200, s.top + 150);
    await wait(320);
    assert.equal((await state(tab)).z, 2.5);
    await tab.mouse.click(s.left + 200, s.top + 150);
    await wait(60);
    await tab.mouse.click(s.left + 200, s.top + 150);
    await wait(320);
    assert.equal((await state(tab)).z, 1);
    assert.equal(await tab.evaluate(() => window.taps.length), 0);
    await tab.close();
  });

  test('a tap (6 px or less) gives the photo point and zoom; 7 px or more is a drag', async () => {
    const tab = await fresh();
    await click(tab, '.ii__btn[aria-label="Zoom in"]');
    const s = await state(tab);
    await tab.mouse.move(s.left + 100, s.top + 100);
    await tab.mouse.down();
    await tab.mouse.move(s.left + 104, s.top + 103);
    await tab.mouse.up();
    await wait(400);
    const taps = await tab.evaluate(() => window.taps);
    assert.equal(taps.length, 1);
    const want = { x: ((100 - s.tx) / (s.bw * s.z)) * 100, y: ((100 - s.ty) / (s.bh * s.z)) * 100 };
    assert.ok(Math.abs(taps[0].x - want.x) < 0.2 && Math.abs(taps[0].y - want.y) < 0.2, `tap at ${taps[0].x},${taps[0].y}, want ${want.x},${want.y}`);
    assert.equal(taps[0].zoom, 1.5);
    await tab.mouse.move(s.left + 100, s.top + 100);
    await tab.mouse.down();
    await tab.mouse.move(s.left + 108, s.top + 100, { steps: 3 });
    await tab.mouse.up();
    await wait(400);
    assert.equal((await tab.evaluate(() => window.taps)).length, 1, 'the drag added no tap');
    await tab.close();
  });

  test('a hotspot stays on its photo point when zooming and dragging, with a 44 px hit area', async () => {
    const tab = await fresh();
    const check = async () => {
      const s = await state(tab);
      const spot = await tab.$eval('.test-spot', (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }; });
      const want = { x: s.left + s.tx + 0.25 * s.bw * s.z, y: s.top + s.ty + 0.25 * s.bh * s.z };
      assert.ok(Math.abs(spot.x - want.x) < 1.5 && Math.abs(spot.y - want.y) < 1.5, `spot at ${spot.x},${spot.y}, want ${want.x},${want.y}`);
      assert.ok(spot.w >= 43.5, `hit area ${spot.w} px`);
    };
    await check();
    await click(tab, '.ii__btn[aria-label="Zoom in"]');
    await click(tab, '.ii__btn[aria-label="Zoom in"]');
    await check();
    await drag(tab, [200, 150], [260, 190]);
    await check();
    await tab.close();
  });

  test('keys: arrows move, + and - zoom, 0 resets', async () => {
    const tab = await fresh();
    await tab.focus('.ii__view');
    await tab.keyboard.press('+');
    await wait(300);
    assert.equal((await state(tab)).z, 1.5);
    const a = await state(tab);
    await tab.keyboard.press('ArrowRight');
    await wait(300);
    const b = await state(tab);
    assert.ok(b.tx < a.tx, 'ArrowRight shows more of the right side');
    await tab.keyboard.press('-');
    await wait(300);
    assert.equal((await state(tab)).z, 1);
    await tab.keyboard.press('+');
    await tab.keyboard.press('0');
    await wait(300);
    assert.equal((await state(tab)).z, 1);
    await tab.close();
  });

  test('the first-open hint goes after the first move', async () => {
    const tab = await fresh();
    assert.equal(await tab.$eval('.ii__hint', (el) => el.textContent), 'Drag to move. Pinch or use + and − to zoom.');
    await drag(tab, [200, 150], [260, 150]);
    assert.equal(await tab.$('.ii__hint'), null);
    await click(tab, '.ii__btn[aria-label="Zoom in"]');
    assert.equal(await tab.$('.ii__hint'), null, 'not shown again');
    await tab.close();
  });
});
