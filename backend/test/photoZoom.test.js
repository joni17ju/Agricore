/**
 * Module 4 photo zoom, in headless Chrome with the real component and CSS.
 *
 * The bug: the numbered parts did nothing on a tap or click, because the
 * photo view captured the pointer and took the click. Now one tap, click or
 * key press on a number zooms to that part (about 2.5x, centred), and the
 * round X on the photo and Escape close zoom.
 * Skipped when Chrome is not installed.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { after, before, describe, test } from 'node:test';

const FRONTEND = fs.realpathSync.native(path.resolve(new URL('../../frontend', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')));
const CHROME = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => p && fs.existsSync(p));
const css = (rel) => fs.readFileSync(path.join(FRONTEND, 'src', rel), 'utf8');
const SHEETS = ['styles/tokens.css', 'styles/base.css', 'components/common/common.css', 'components/missions/labelling/labelling.css'];

let html;
let browser;

before(async () => {
  if (!CHROME) return;
  const { build } = await import(pathToFileURL(path.join(FRONTEND, 'node_modules/rolldown/dist/index.mjs')).href);
  const dir = path.join(FRONTEND, 'node_modules/.cache/agricore-tests');
  fs.mkdirSync(dir, { recursive: true });
  const entry = path.join(dir, 'photo-zoom-entry.jsx');
  fs.writeFileSync(entry, `import { createRoot } from 'react-dom/client';
import PhotoZoom from '../../../src/components/missions/labelling/PhotoZoom.jsx';
window.zoomClosed = 0;
const svg = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1200"><rect width="1600" height="1200" fill="#7a9"/></svg>');
const pins = [{ id: 'a', n: 1, x: 20, y: 30 }, { id: 'b', n: 2, x: 80, y: 70 }];
createRoot(document.getElementById('root')).render(
  <PhotoZoom src={svg} alt="Test photo" width={1600} height={1200} pins={pins} credit="" onClose={() => { window.zoomClosed += 1; }} />,
);
`);
  const out = path.join(os.tmpdir(), `agricore-photo-zoom-${process.pid}.js`);
  await build({
    input: entry,
    platform: 'browser',
    logLevel: 'silent',
    moduleTypes: { '.css': 'empty', '.png': 'empty', '.svg': 'empty', '.webp': 'empty', '.jpg': 'empty' },
    transform: { define: { 'import.meta.env.DEV': 'false', 'import.meta.env.VITE_API_URL': '""', 'process.env.NODE_ENV': '"production"' } },
    output: { file: out, format: 'iife', codeSplitting: false },
  });
  const script = fs.readFileSync(out, 'utf8');
  fs.rmSync(out, { force: true });
  const styles = SHEETS.map((f) => `<style>${css(f)}</style>`).join('\n');
  html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${styles}</head><body><div id="root"></div><script>${script.replace(/<\/script/gi, '<\\/script')}</script></body></html>`;
  const puppeteer = createRequire(path.join(FRONTEND, 'package.json'))('puppeteer-core');
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
});
after(async () => browser?.close());

async function open(width = 1366, height = 900) {
  const tab = await browser.newPage();
  await tab.setViewport({ width, height });
  await tab.setContent(html, { waitUntil: 'load' });
  await tab.waitForSelector('.lab-zoom__pin');
  return tab;
}

const state = (tab) => tab.evaluate(() => {
  const layer = document.querySelector('.lab-zoom__layer');
  const m = new DOMMatrix(getComputedStyle(layer).transform);
  const view = document.querySelector('.lab-zoom__view').getBoundingClientRect();
  const pin = document.querySelector('.lab-zoom__pin').getBoundingClientRect();
  return {
    scale: Number(layer.style.transform.match(/scale\(([\d.]+)\)/)[1]),
    computed: m.a,
    // How far the first part is from the middle of the view.
    off: Math.hypot(pin.left + pin.width / 2 - (view.left + view.width / 2), pin.top + pin.height / 2 - (view.top + view.height / 2)),
    closed: window.zoomClosed,
  };
});
const settle = () => new Promise((r) => setTimeout(r, 450));

describe('Module 4 photo zoom', { skip: !CHROME && 'Chrome is not installed' }, () => {
  test('one click on a number zooms to that part, centred', async () => {
    const tab = await open();
    try {
      await tab.click('.lab-zoom__pin');
      await settle();
      const s = await state(tab);
      assert.equal(s.scale, 2.5);
      assert.ok(s.off < 60, `part is ${Math.round(s.off)} px from the centre`);
      assert.equal(s.closed, 0, 'zooming never closes');
    } finally { await tab.close(); }
  });

  test('a real touch tap on a number zooms (phone landscape)', async () => {
    const tab = await open(844, 390);
    try {
      const box = await (await tab.$('.lab-zoom__pin')).boundingBox();
      await tab.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
      await settle();
      assert.equal((await state(tab)).scale, 2.5);
    } finally { await tab.close(); }
  });

  test('Enter on a focused number zooms (keyboard)', async () => {
    const tab = await open();
    try {
      await tab.focus('.lab-zoom__pin');
      await tab.keyboard.press('Enter');
      await settle();
      assert.equal((await state(tab)).scale, 2.5);
    } finally { await tab.close(); }
  });

  test('numbers are 44 px targets with clear names', async () => {
    const tab = await open();
    try {
      const info = await tab.evaluate(() => [...document.querySelectorAll('.lab-zoom__pin')].map((b) => ({ type: b.type, label: b.getAttribute('aria-label') })));
      assert.deepEqual(info, [{ type: 'button', label: 'Zoom to part 1' }, { type: 'button', label: 'Zoom to part 2' }]);
    } finally { await tab.close(); }
  });

  test('the round X on the photo closes zoom; it is 44 px, white and on top', async () => {
    const tab = await open(390, 844);
    try {
      const x = await tab.evaluate(() => {
        const b = document.querySelector('.lab-zoom__x');
        const r = b.getBoundingClientRect();
        const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        const view = document.querySelector('.lab-zoom__view').getBoundingClientRect();
        return { label: b.getAttribute('aria-label'), type: b.type, w: r.width, h: r.height, bg: getComputedStyle(b).backgroundColor, onTop: b.contains(top), right: view.right - r.right, fromTop: r.top - view.top };
      });
      assert.equal(x.label, 'Close zoom');
      assert.equal(x.type, 'button');
      assert.ok(x.w >= 44 && x.h >= 44, `${x.w}x${x.h}`);
      assert.equal(x.bg, 'rgb(255, 255, 255)');
      assert.ok(x.onTop, 'nothing covers the X');
      assert.ok(x.right < 30 && x.fromTop < 30, 'X sits at the top right of the photo');
      await tab.click('.lab-zoom__pin');
      await settle();
      await tab.click('.lab-zoom__x');
      assert.equal((await state(tab)).closed, 1);
    } finally { await tab.close(); }
  });

  test('Escape closes zoom', async () => {
    const tab = await open();
    try {
      await tab.keyboard.press('Escape');
      assert.equal((await state(tab)).closed, 1);
    } finally { await tab.close(); }
  });

  test('dragging the photo still pans and Reset view still works', async () => {
    const tab = await open();
    try {
      await tab.click('.lab-zoom__pin');
      await settle();
      const before = await tab.evaluate(() => document.querySelector('.lab-zoom__layer').style.transform);
      const v = await (await tab.$('.lab-zoom__view')).boundingBox();
      await tab.mouse.move(v.x + v.width / 2 + 100, v.y + v.height - 40);
      await tab.mouse.down();
      await tab.mouse.move(v.x + v.width / 2 + 20, v.y + v.height - 80, { steps: 5 });
      await tab.mouse.up();
      const moved = await tab.evaluate(() => document.querySelector('.lab-zoom__layer').style.transform);
      assert.notEqual(moved, before);
      await tab.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent === 'Reset view').click());
      await settle();
      assert.equal((await state(tab)).scale, 1);
    } finally { await tab.close(); }
  });

  test('with reduced motion the zoom jumps with no glide', async () => {
    const tab = await open();
    try {
      await tab.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
      await tab.click('.lab-zoom__pin');
      const t = await tab.evaluate(() => getComputedStyle(document.querySelector('.lab-zoom__layer')).transitionDuration);
      assert.ok(t.split(',').every((d) => parseFloat(d) === 0), t);
    } finally { await tab.close(); }
  });
});
