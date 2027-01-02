/**
 * A module's History button and drawer, in a real browser: the button only
 * for people who may see the history, the drawer opens and closes with focus
 * handled, the filters are pressed buttons, "View versions" opens the
 * versions in the same drawer and Back returns, and the old Activity log
 * route goes to Course Content.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { after, before, describe, test } from 'node:test';

const FRONTEND = fs.realpathSync.native(path.resolve(new URL('../../frontend', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')));
const CHROME = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium']
  .find((p) => p && fs.existsSync(p));

const ENTRY = `import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '../../../src/context/ToastContext.jsx';
import InstructorModuleCard from '../../../src/components/instructor/InstructorModuleCard.jsx';
import ModuleHistoryDrawer from '../../../src/components/history/ModuleHistoryDrawer.jsx';

const module = { _id: 'm1', moduleNumber: 1, title: 'Insect pests of rice', gameType: 'decision-making', createdAt: '2026-08-01T02:00:00Z', createdByName: 'System', updatedAt: new Date().toISOString(), updatedByName: 'Ana Reyes' };
function App({ canEdit }) {
  const [open, setOpen] = useState(null);
  return (
    <>
      <div id="card"><InstructorModuleCard module={module} lessonCount={1} missionCount={1} mediaCount={0} index={0} onHistory={canEdit ? (m) => setOpen(m) : undefined} /></div>
      {open && <ModuleHistoryDrawer isOpen onClose={() => setOpen(null)} module={open} />}
    </>
  );
}
window.__mount = (canEdit) => createRoot(document.getElementById('root')).render(<MemoryRouter><ToastProvider><App canEdit={canEdit} /></ToastProvider></MemoryRouter>);
`;

let browser;
let bundle;
let styles;

before(async () => {
  if (!CHROME) return;
  const { build } = await import(pathToFileURL(path.join(FRONTEND, 'node_modules/rolldown/dist/index.mjs')).href);
  const dir = path.join(FRONTEND, 'node_modules/.cache/agricore-tests');
  fs.mkdirSync(dir, { recursive: true });
  const entry = path.join(dir, 'module-history-entry.jsx');
  fs.writeFileSync(entry, ENTRY);
  const out = path.join(os.tmpdir(), `agricore-module-history-${process.pid}.js`);
  await build({
    input: entry,
    platform: 'browser',
    logLevel: 'silent',
    moduleTypes: { '.css': 'empty', '.png': 'empty', '.svg': 'empty', '.webp': 'empty', '.jpg': 'empty', '.mp3': 'empty' },
    transform: { define: { 'import.meta.env.DEV': 'false', 'import.meta.env.VITE_API_URL': '"http://api.test/api"', 'process.env.NODE_ENV': '"production"' } },
    output: { file: out, format: 'iife', codeSplitting: false },
  });
  bundle = fs.readFileSync(out, 'utf8');
  fs.rmSync(out, { force: true });
  fs.rmSync(entry, { force: true });
  styles = ['src/styles/tokens.css', 'src/styles/base.css', 'src/components/common/common.css', 'src/components/instructor/editorLine.css', 'src/components/history/history.css', 'src/components/history/moduleHistory.css']
    .map((f) => fs.readFileSync(path.join(FRONTEND, f), 'utf8')).join('\n');
  const puppeteer = createRequire(path.join(FRONTEND, 'package.json'))('puppeteer-core');
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
});
after(async () => { await browser?.close(); });

async function open(width, canEdit = true) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewport({ width, height: 800 });
  await page.setRequestInterception(true);
  page.on('request', (r) => {
    if (r.url().startsWith('http://app.test/')) r.respond({ status: 200, contentType: 'text/html', body: '<!doctype html><html><body><div id="root"></div></body></html>' });
    else r.abort();
  });
  await page.goto('http://app.test/');
  await page.evaluate(() => {
    localStorage.setItem('agricore.token', 'test-token');
    const now = Date.now();
    const entry = (i, extra) => ({ _id: `e${i}`, at: new Date(now - i * 3600e3).toISOString(), actorId: 'u1', actorName: 'Maria Concepcion Esperanza Dela Cruz Villanueva', role: 'instructor', changedFields: [], ...extra });
    const items = [
      entry(1, { type: 'edited', entityType: 'lesson', entityId: 'l1', entityTitle: 'Plant Disease Symptoms', lessonId: 'l1', sentence: 'edited the lesson Plant Disease Symptoms' }),
      entry(2, { type: 'settings', entityType: 'gameSettings', entityId: 'x1', entityTitle: 'BSA 1-A', sentence: 'changed the pass mark of Level 2 to 80 for BSA 1-A' }),
      entry(72, { type: 'original', entityType: 'module', entityId: 'm1', entityTitle: 'Insect pests of rice', actorId: null, actorName: 'System', role: 'system', sentence: 'saved the original module Insect pests of rice' }),
    ];
    window.__calls = [];
    window.fetch = async (url) => {
      const u = new URL(url);
      window.__calls.push(u.pathname + u.search);
      let body = null;
      if (u.pathname === '/api/health') body = { ok: true };
      if (u.pathname === '/api/modules/m1/activity') {
        const kind = u.searchParams.get('kind') ?? 'all';
        const list = items.filter((e) => kind === 'all' || (kind === 'lessons' && e.entityType === 'lesson') || (kind === 'settings' && e.entityType === 'gameSettings') || (kind === 'module' && e.entityType === 'module'));
        // Two pages when nothing is filtered: the rest comes with "Load more".
        const paged = kind === 'all' && window.__paged;
        const shown = !paged ? list : u.searchParams.get('before') || u.searchParams.get('cursor') ? list.slice(2) : list.slice(0, 2);
        body = { items: shown, total: list.length, nextCursor: paged && shown.length === 2 ? 'next' : null, lessons: [{ _id: 'l1', title: 'Plant Disease Symptoms', lessonNumber: 1 }], people: [{ id: 'u1', name: 'Maria Concepcion Esperanza Dela Cruz Villanueva' }] };
      }
      if (u.pathname === '/api/lessons/l1/versions') body = { versions: [{ versionNumber: 2, changeType: 'edited', editorName: 'Ana Reyes', role: 'instructor', editedAt: new Date().toISOString() }, { versionNumber: 1, changeType: 'baseline', isOriginal: true, editorName: 'System', role: 'system', editedAt: new Date().toISOString() }] };
      if (/^\/api\/lessons\/l1\/versions\/\d$/.test(u.pathname)) body = { versionNumber: 2, title: 'Plant Disease Symptoms', contentBody: '<p>Now</p>', mediaAssets: [] };
      return new Response(JSON.stringify(body ?? { message: 'not stubbed' }), { status: body ? 200 : 404, headers: { 'Content-Type': 'application/json' } });
    };
  });
  await page.addStyleTag({ content: styles });
  await page.addScriptTag({ content: bundle });
  await page.evaluate((c) => window.__mount(c), canEdit);
  await page.waitForSelector('#card .module-card');
  return { page, errors };
}

const settle = () => new Promise((r) => setTimeout(r, 350));

describe('a module History button and drawer', { skip: !CHROME && 'Chrome is not installed' }, () => {
  test('no History button for people who may not see the history', async () => {
    const { page } = await open(1366, false);
    assert.equal(await page.$('.module-card__history'), null);
    await page.close();
  });

  for (const width of [360, 1366]) {
    test(`opens, filters, shows versions and closes with focus handled at ${width} px`, async () => {
      const { page, errors } = await open(width);
      await page.focus('.module-card__history');
      await page.keyboard.press('Enter');
      await page.waitForSelector('.mh-entry');
      await settle();
      const first = await page.evaluate(() => {
        const d = document.querySelector('.modal--drawer');
        return {
          title: d.querySelector('.modal__title').textContent,
          list: d.querySelector('.mh-list')?.tagName,
          entries: [...d.querySelectorAll('.mh-entry')].map((e) => e.innerText.replace(/\s+/g, ' ').trim()),
          days: [...d.querySelectorAll('.mh-day__label')].map((x) => x.textContent),
          pressed: [...d.querySelectorAll('.mh-chip')].map((c) => `${c.textContent}:${c.getAttribute('aria-pressed')}`),
          live: d.querySelector('[aria-live="polite"]').textContent,
          avatar: d.querySelector('.mh-avatar').textContent,
          when: d.querySelector('.mh-entry time').getAttribute('title'),
          clipped: [...d.querySelectorAll('.mh-entry__name')].some((n) => n.scrollWidth > n.clientWidth + 1),
          over: [...d.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1).length,
          small: [...d.querySelectorAll('button, select')].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 43.5).length,
        };
      });
      const text = await page.evaluate(() => document.querySelector('.modal--drawer').innerText);
      assert.ok(!/CSV|Download/i.test(text), 'no download buttons');
      assert.equal(await page.$('.modal--drawer .modal__footer'), null, 'no empty footer bar');
      assert.match(text.replace(/\s+/g, ' '), /Created by System on .+ Last edited by Ana Reyes on/, 'who made it stays in the History panel');
      assert.equal(first.title, 'History of Insect pests of rice');
      assert.equal(first.list, 'UL');
      assert.equal(first.entries.length, 3);
      assert.match(first.entries[0], /Maria Concepcion Esperanza Dela Cruz Villanueva Instructor edited the lesson Plant Disease Symptoms Edited .+ View versions/);
      assert.match(first.entries[1], /changed the pass mark of Level 2 to 80 for BSA 1-A Setting changed/);
      assert.match(first.entries[2], /System saved the original module .+ Original/);
      assert.equal(first.days.at(-1) === 'Today' || first.days.at(-1) === 'Yesterday', false, 'older entries show their date');
      assert.deepEqual(first.pressed, ['All:true', 'Module:false', 'Lessons:false', 'Level settings:false']);
      assert.equal(first.live, '3 changes');
      assert.equal(first.avatar, 'MV');
      assert.match(first.when, /^[A-Z][a-z]{2} \d{1,2}, \d{4}, \d{1,2}:\d{2} [AP]M$/);
      assert.equal(first.over, 0, 'nothing sticks out');
      assert.equal(first.small, 0, '44 px targets');
      if (width === 360) assert.ok(first.clipped, 'a long name shortens with an ellipsis on a phone');

      // A filter updates the list in place.
      await page.click('.mh-chip:nth-child(3)');
      await page.waitForFunction(() => document.querySelectorAll('.mh-entry').length === 1);
      assert.ok(await page.$('.mh-select select'), 'Lessons shows the lesson dropdown');
      assert.equal(await page.evaluate(() => document.querySelector('.modal--drawer [aria-live="polite"]').textContent), '1 change');
      assert.ok((await page.evaluate(() => window.__calls)).some((c) => c.includes('kind=lessons')));

      // View versions, then Back to the timeline with focus on the same link.
      await page.click('.mh-link');
      await page.waitForSelector('.history-list__item');
      assert.match(await page.evaluate(() => document.querySelector('.mh-versions__bar').textContent), /Back.*Versions of Plant Disease Symptoms/);
      assert.equal(await page.evaluate(() => document.querySelectorAll('.modal--drawer').length), 1, 'the same drawer');
      await page.click('.mh-versions__bar .btn');
      await page.waitForSelector('.mh-entry');
      await settle();
      assert.equal(await page.evaluate(() => document.activeElement?.className), 'mh-link');

      // Esc closes, focus goes back to the History button.
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('.modal--drawer'));
      assert.equal(await page.evaluate(() => document.activeElement?.className), 'module-card__history');
      assert.deepEqual(errors, []);
      await page.close();
    });
  }

  test('Load more sits at the end of the list and brings the rest', async () => {
    const { page, errors } = await open(360);
    await page.evaluate(() => { window.__paged = true; });
    await page.click('.module-card__history');
    await page.waitForSelector('.mh-more .btn');
    await settle();
    assert.equal(await page.evaluate(() => document.querySelectorAll('.mh-entry').length), 2);
    await page.evaluate(() => document.querySelector('.mh-more .btn').click());
    await page.waitForFunction(() => document.querySelectorAll('.mh-entry').length === 3);
    assert.equal(await page.$('.mh-more'), null);
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('the old Activity log route goes to Course Content and the menu item is gone', () => {
    const router = fs.readFileSync(path.join(FRONTEND, 'src/routes/AppRouter.jsx'), 'utf8');
    assert.match(router, /<Route path="activity" element=\{<Navigate to="\/instructor\/course-content" replace \/>\} \/>/);
    assert.ok(!router.includes('ActivityLogPage'));
    assert.ok(!fs.existsSync(path.join(FRONTEND, 'src/pages/instructor/ActivityLogPage.jsx')));
    assert.ok(!fs.readFileSync(path.join(FRONTEND, 'src/layouts/InstructorLayout.jsx'), 'utf8').includes('Activity log'));
  });
});
