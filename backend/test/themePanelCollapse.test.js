/**
 * The lesson editor's Theme panel: the round chevron button that collapses it,
 * the choice remembered per instructor, the default by screen width, Escape,
 * and that the panel (even with every theme shown) never covers the editor
 * toolbar under it. The browser part runs in headless Chrome when it is
 * installed, with the real gallery component and its real CSS.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { after, before, describe, test } from 'node:test';

const FRONTEND = fs.realpathSync.native(path.resolve(new URL('../../frontend', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')));
const CHROME = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find((p) => p && fs.existsSync(p));

const state = await import(pathToFileURL(path.join(FRONTEND, 'src/components/instructor/themePanelState.js')).href);

/** A tiny localStorage stand-in. */
const memoryStorage = (initial = {}) => {
  const data = { ...initial };
  return { getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = String(v); }, data };
};
const throwingStorage = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };

describe('theme panel state (saved per instructor, default by width)', () => {
  test('with nothing saved: collapsed below 1024 px, open from 1024 px', () => {
    const storage = memoryStorage();
    assert.equal(state.readThemePanelOpen('u1', { storage, width: 360 }), false);
    assert.equal(state.readThemePanelOpen('u1', { storage, width: 768 }), false);
    assert.equal(state.readThemePanelOpen('u1', { storage, width: 1023 }), false);
    assert.equal(state.readThemePanelOpen('u1', { storage, width: 1024 }), true);
    assert.equal(state.readThemePanelOpen('u1', { storage, width: 1366 }), true);
  });

  test('a saved choice wins over the width, and is kept per instructor', () => {
    const storage = memoryStorage();
    state.saveThemePanelOpen('u1', true, { storage });
    state.saveThemePanelOpen('u2', false, { storage });
    assert.equal(storage.data['agricore.themePanel.u1'], 'open');
    assert.equal(state.readThemePanelOpen('u1', { storage, width: 360 }), true);
    assert.equal(state.readThemePanelOpen('u2', { storage, width: 1366 }), false);
    assert.equal(state.readThemePanelOpen('u3', { storage, width: 1366 }), true, 'another instructor still gets the default');
  });

  test('storage that throws never breaks anything', () => {
    assert.doesNotThrow(() => state.saveThemePanelOpen('u1', true, { storage: throwingStorage }));
    assert.equal(state.readThemePanelOpen('u1', { storage: throwingStorage, width: 360 }), false);
    assert.equal(state.readThemePanelOpen('u1', { storage: throwingStorage, width: 1366 }), true);
  });

  test('the full grid is in the page flow, not an overlay above the toolbar', () => {
    const css = fs.readFileSync(path.join(FRONTEND, 'src/components/instructor/lessonThemes.css'), 'utf8');
    const panel = css.match(/\.theme-ribbon__panel \{([^}]*)\}/)[1];
    assert.match(panel, /position: static;/);
    assert.doesNotMatch(panel, /z-index/);
    assert.match(css, /\.theme-ribbon\.has-grid \.theme-ribbon__group \{ display: none; \}/);
    assert.match(css, /transition: grid-template-rows 180ms ease;/);
    assert.match(css, /prefers-reduced-motion: reduce\)[^@]*\.theme-ribbon__body[^{]*\{ transition: none; \}/);
  });
});

let browser;
let bundle;
let styles;

const ENTRY = `import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import LessonThemeGallery from '../../../src/components/instructor/LessonThemeGallery.jsx';

function Harness() {
  const [theme, setTheme] = useState('classic');
  return (
    <div style={{ padding: 12 }}>
      <LessonThemeGallery value={theme} onChange={setTheme} onPreview={() => {}} userId="teach1" />
      <div className="rte__toolbar" role="toolbar" aria-label="Formatting" style={{ height: 45, background: '#eee', position: 'relative', zIndex: 5 }}>
        <button type="button" aria-label="Bold" style={{ width: 44, height: 44 }}>B</button>
      </div>
      <output id="theme">{theme}</output>
    </div>
  );
}
window.__mount = () => createRoot(document.getElementById('root')).render(<Harness />);
`;

before(async () => {
  if (!CHROME) return;
  const { build } = await import(pathToFileURL(path.join(FRONTEND, 'node_modules/rolldown/dist/index.mjs')).href);
  const dir = path.join(FRONTEND, 'node_modules/.cache/agricore-tests');
  fs.mkdirSync(dir, { recursive: true });
  const entry = path.join(dir, 'theme-panel-entry.jsx');
  fs.writeFileSync(entry, ENTRY);
  const out = path.join(os.tmpdir(), `agricore-theme-panel-${process.pid}.js`);
  await build({
    input: entry,
    platform: 'browser',
    logLevel: 'silent',
    moduleTypes: { '.css': 'empty', '.png': 'empty', '.svg': 'empty', '.webp': 'empty', '.jpg': 'empty' },
    transform: { define: { 'import.meta.env.DEV': 'false', 'process.env.NODE_ENV': '"production"' } },
    output: { file: out, format: 'iife', codeSplitting: false },
  });
  bundle = fs.readFileSync(out, 'utf8');
  fs.rmSync(out, { force: true });
  fs.rmSync(entry, { force: true });
  // The real styles the panel depends on: tokens and the gallery's own CSS.
  styles = ['src/styles/tokens.css', 'src/components/instructor/lessonThemes.css'].map((f) => fs.readFileSync(path.join(FRONTEND, f), 'utf8')).join('\n');
  const puppeteer = createRequire(path.join(FRONTEND, 'package.json'))('puppeteer-core');
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
});
after(async () => {
  await browser?.close();
});

async function open({ width, saved = null }) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewport({ width, height: 800 });
  await page.setRequestInterception(true);
  page.on('request', (request) => {
    if (request.url().startsWith('http://app.test/')) request.respond({ status: 200, contentType: 'text/html', body: '<!doctype html><html><body><div id="root"></div></body></html>' });
    else request.abort();
  });
  await page.goto('http://app.test/');
  await page.evaluate((value) => {
    localStorage.clear();
    if (value) localStorage.setItem('agricore.themePanel.teach1', value);
  }, saved);
  await page.addStyleTag({ content: styles });
  await page.addScriptTag({ content: bundle });
  await page.evaluate(() => window.__mount());
  await page.waitForSelector('.theme-ribbon__toggle');
  return { page, errors };
}

const toggleInfo = (page) => page.evaluate(() => {
  const t = document.querySelector('.theme-ribbon__toggle');
  const body = document.getElementById(t.getAttribute('aria-controls'));
  const r = t.getBoundingClientRect();
  return { label: t.getAttribute('aria-label'), expanded: t.getAttribute('aria-expanded'), controlsBody: Boolean(body?.classList.contains('theme-ribbon__body')), inert: body?.inert ?? null, w: Math.round(r.width), h: Math.round(r.height) };
});
const saved = (page) => page.evaluate(() => localStorage.getItem('agricore.themePanel.teach1'));
const settle = (page) => page.evaluate(() => new Promise((r) => setTimeout(r, 260)));
/** Is the toolbar's Bold button the topmost element at its own centre (so nothing covers it)? */
const boldUncovered = (page) => page.evaluate(() => {
  const b = document.querySelector('[aria-label="Bold"]').getBoundingClientRect();
  return document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)?.getAttribute('aria-label') === 'Bold';
});

describe('the collapse button in a real browser', { skip: !CHROME && 'Chrome is not installed' }, () => {
  test('default by width: collapsed at 360 and 768 px, open at 1366 px; a 44 px round button with the right labels', async () => {
    for (const [width, expanded] of [[360, 'false'], [768, 'false'], [1366, 'true']]) {
      const { page, errors } = await open({ width });
      const info = await toggleInfo(page);
      assert.equal(info.expanded, expanded, `at ${width} px`);
      assert.equal(info.label, expanded === 'true' ? 'Hide themes' : 'Show themes');
      assert.ok(info.controlsBody, 'aria-controls points at the panel body');
      assert.equal(info.inert, expanded === 'false', 'a collapsed body is out of the tab order');
      assert.ok(info.w >= 44 && info.h >= 44, `44 px target (got ${info.w}x${info.h})`);
      assert.equal(await page.$eval('.theme-ribbon__current', (e) => e.innerText), 'Classic', 'the current theme stays visible in the header');
      assert.deepEqual(errors, []);
      await page.close();
    }
  });

  test('clicking, Enter and Space toggle it, and the choice is saved', async () => {
    const { page } = await open({ width: 1366 });
    await page.click('.theme-ribbon__toggle');
    await settle(page);
    assert.deepEqual([(await toggleInfo(page)).expanded, (await toggleInfo(page)).label, await saved(page)], ['false', 'Show themes', 'closed']);
    await page.focus('.theme-ribbon__toggle');
    await page.keyboard.press('Enter');
    await settle(page);
    assert.deepEqual([(await toggleInfo(page)).expanded, await saved(page)], ['true', 'open']);
    await page.keyboard.press('Space');
    await settle(page);
    assert.equal((await toggleInfo(page)).expanded, 'false');
    // A visible focus ring on the button.
    assert.notEqual(await page.$eval('.theme-ribbon__toggle', (e) => getComputedStyle(e).outlineStyle), 'none');
    // Collapsed: only the slim header is left.
    assert.ok((await page.$eval('.theme-ribbon', (e) => e.getBoundingClientRect().height)) < 70);
    await page.close();
  });

  test('a saved choice wins over the width default', async () => {
    const wide = await open({ width: 1366, saved: 'closed' });
    assert.equal((await toggleInfo(wide.page)).expanded, 'false');
    await wide.page.close();
    const narrow = await open({ width: 360, saved: 'open' });
    assert.equal((await toggleInfo(narrow.page)).expanded, 'true');
    await narrow.page.close();
  });

  test('picking a theme still works while open, and Escape inside the panel collapses it', async () => {
    const { page } = await open({ width: 1366 });
    await page.click('.theme-ribbon__row .theme-option[data-key="meadow"]');
    assert.equal(await page.$eval('#theme', (e) => e.textContent), 'meadow');
    assert.equal(await page.$eval('.theme-ribbon__current', (e) => e.innerText), 'Meadow');
    await page.focus('.theme-ribbon__row .theme-option.is-selected');
    await page.keyboard.press('Escape');
    await settle(page);
    assert.equal((await toggleInfo(page)).expanded, 'false');
    assert.equal(await page.evaluate(() => document.activeElement.className), 'theme-ribbon__toggle', 'focus goes back to the button');
    await page.close();
  });

  test('the toolbar is never covered: collapsed, open, and with every theme shown', async () => {
    for (const width of [360, 768, 1366]) {
      const { page } = await open({ width, saved: 'closed' });
      assert.ok(await boldUncovered(page), `collapsed at ${width}`);
      await page.click('.theme-ribbon__toggle');
      await settle(page);
      assert.ok(await boldUncovered(page), `open at ${width}`);
      await page.click('[aria-label="Show all themes"]');
      await settle(page);
      assert.ok(await page.$('.theme-ribbon.has-grid'), 'the grid is shown');
      assert.ok(await boldUncovered(page), `every theme shown at ${width}`);
      const tb = await page.$eval('.rte__toolbar', (e) => e.getBoundingClientRect().bottom);
      assert.ok(tb <= 800, `the toolbar stays on screen at ${width} (bottom ${tb})`);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0, 'no sideways scroll');
      await page.close();
    }
  });
});
