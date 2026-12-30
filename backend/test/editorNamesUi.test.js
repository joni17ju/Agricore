/**
 * "Created by" and "Last edited by" on the instructor side, in a real browser:
 * the editor header line, the lesson list rows, the Manage modules cards and
 * "Published by" and "Settings changed by" on the module's Mission tab. Long names shorten with an
 * ellipsis (full name in the title), nothing overflows at 360 or 1366 px, and
 * only names are shown.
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

const LONG = 'Maria Concepcion Esperanza Dela Cruz Villanueva';
const ago = (days) => new Date(Date.now() - days * 86400e3).toISOString();
const module = { _id: 'm1', moduleNumber: 1, title: 'Insect pests of rice', gameType: 'decision-making', createdAt: ago(30), updatedAt: ago(2), createdByName: 'System', updatedByName: LONG };
const lesson = { _id: 'l1', moduleId: 'm1', lessonNumber: 1, title: 'Rice pests', contentBody: '<p>Sap suckers.</p>', mediaAssets: [], createdAt: '2026-12-01T00:15:00.000Z', updatedAt: ago(2), createdByName: 'System', updatedByName: LONG };

const ENTRY = `import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '../../../src/context/ToastContext.jsx';
import { EditorLineFull } from '../../../src/components/instructor/EditorLine.jsx';
import ReorderableLessonList from '../../../src/components/instructor/ReorderableLessonList.jsx';
import InstructorModuleCard from '../../../src/components/instructor/InstructorModuleCard.jsx';
import MissionTab from '../../../src/components/instructor/missionContent/MissionTab.jsx';

window.__mount = (data) => createRoot(document.getElementById('root')).render(
  <MemoryRouter>
    <ToastProvider>
      <div className="workspace-header" id="header"><h2>{data.lesson.title}</h2><EditorLineFull item={data.lesson} /></div>
      <div id="list"><ReorderableLessonList module={data.module} lessons={[{ lesson: data.lesson, missions: [] }]} onReorder={() => {}} readOnly /></div>
      <div id="card" style={{ maxWidth: 340 }}><InstructorModuleCard module={data.module} lessonCount={1} missionCount={1} mediaCount={0} index={0} /></div>
      <div id="settings"><MissionTab moduleId="m1" isAdmin /></div>
    </ToastProvider>
  </MemoryRouter>,
);
`;

let browser;
let bundle;
let styles;

before(async () => {
  if (!CHROME) return;
  const { build } = await import(pathToFileURL(path.join(FRONTEND, 'node_modules/rolldown/dist/index.mjs')).href);
  const dir = path.join(FRONTEND, 'node_modules/.cache/agricore-tests');
  fs.mkdirSync(dir, { recursive: true });
  const entry = path.join(dir, 'editor-names-entry.jsx');
  fs.writeFileSync(entry, ENTRY);
  const out = path.join(os.tmpdir(), `agricore-editor-names-${process.pid}.js`);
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
  styles = ['src/styles/tokens.css', 'src/styles/base.css', 'src/components/common/common.css', 'src/components/instructor/editorLine.css', 'src/components/settings/gameSettings.css']
    .map((f) => fs.readFileSync(path.join(FRONTEND, f), 'utf8')).join('\n');
  const puppeteer = createRequire(path.join(FRONTEND, 'package.json'))('puppeteer-core');
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
});
after(async () => { await browser?.close(); });

async function open(width) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewport({ width, height: 900 });
  await page.setRequestInterception(true);
  page.on('request', (r) => {
    if (r.url().startsWith('http://app.test/')) r.respond({ status: 200, contentType: 'text/html', body: '<!doctype html><html><body><div id="root"></div></body></html>' });
    else r.abort();
  });
  await page.goto('http://app.test/');
  await page.evaluate((longName) => {
    localStorage.setItem('agricore.token', 'test-token');
    const level = { missionId: 'x1', position: 1, title: 'Spray time', gameType: 'decision-making', keys: ['passMark', 'published'], defaults: { passMark: 70, published: true }, overrides: { passMark: 80 }, values: { passMark: 80, published: true }, lastChange: { name: longName, at: '2026-12-09T00:15:00.000Z' } };
    const replies = {
      '/api/health': { ok: true },
      '/api/modules/m1/mission-content': { canEdit: true, xp: { total: 100, normal: 100, far: false }, levels: [{ missionId: 'x1', position: 1, title: 'Spray time', gameType: 'decision-making', maxXP: 100, defaultXP: 100, status: 'published', hasDraft: false, canEdit: true, lastChange: { by: longName, at: '2026-12-10T00:15:00.000Z' } }] },
      '/api/game-settings/sections': [{ _id: 's1', sectionName: 'BSA 1-A' }],
      '/api/game-settings': { section: { _id: 's1', sectionName: 'BSA 1-A' }, modules: [{ _id: 'm1', moduleNumber: 1, title: 'Insect pests of rice', levels: [level] }] },
    };
    window.fetch = async (url) => {
      const u = new URL(url);
      const body = replies[u.pathname];
      return new Response(JSON.stringify(body ?? { message: 'not stubbed' }), { status: body ? 200 : 404, headers: { 'Content-Type': 'application/json' } });
    };
  }, LONG);
  await page.addStyleTag({ content: styles });
  await page.addScriptTag({ content: bundle });
  await page.evaluate((data) => window.__mount(data), { module, lesson });
  await page.waitForSelector('[aria-label="Section settings for Spray time"]');
  await page.click('[aria-label="Section settings for Spray time"]');
  await page.waitForSelector('.gs-form');
  return { page, errors };
}

describe('who created and last edited, on screen', { skip: !CHROME && 'Chrome is not installed' }, () => {
  for (const width of [360, 1366]) {
    test(`the four places show the names at ${width} px, quietly and without overflow`, async () => {
      const { page, errors } = await open(width);
      const info = await page.evaluate(() => {
        const text = (s) => document.querySelector(s)?.textContent.replace(/\s+/g, ' ').trim();
        const names = [...document.querySelectorAll('.editor-line__name')];
        return {
          header: text('#header .editor-line'),
          row: text('#list .lesson-row .editor-line'),
          rowTitle: document.querySelector('#list .editor-line').getAttribute('title'),
          card: text('#card .editor-line'),
          published: text('.mt-last'),
          settings: text('.gs-last-change:not(.mt-last)'),
          titles: names.map((n) => n.getAttribute('title')),
          clipped: names.filter((n) => n.scrollWidth > n.clientWidth + 1).length,
          over: [...document.querySelectorAll('.editor-line')].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1).length,
          sw: document.documentElement.scrollWidth,
          links: document.querySelectorAll('.editor-line a').length,
          font: parseFloat(getComputedStyle(document.querySelector('.editor-line')).fontSize),
        };
      });
      assert.match(info.header, /^Created by System on Dec 1, 2026, \d{1,2}:15 [AP]M/);
      assert.match(info.header, /Last edited by Maria Concepcion Esperanza Dela Cruz Villanueva on [A-Z][a-z]{2} \d{1,2}, \d{4}, \d{1,2}:\d{2} [AP]M$/);
      assert.match(info.row, /^Updated [A-Z][a-z]{2} \d{1,2}, \d{4} by Maria Concepcion Esperanza Dela Cruz Villanueva$/);
      assert.match(info.rowTitle, /^Updated [A-Z][a-z]{2} \d{1,2}, \d{4}, .+ by Maria/);
      assert.match(info.card, /^Updated [A-Z][a-z]{2} \d{1,2}, \d{4} by Maria/);
      assert.match(info.published, /^Published by Maria Concepcion Esperanza Dela Cruz Villanueva on Dec 10, 2026$/);
      assert.match(info.settings, /^Settings changed by Maria Concepcion Esperanza Dela Cruz Villanueva on Dec 9, 2026$/);
      assert.ok(info.titles.every((t) => t === 'System' || t === 'Maria Concepcion Esperanza Dela Cruz Villanueva'));
      assert.ok(info.clipped >= 1, 'the long name shortens with an ellipsis somewhere');
      assert.equal(info.over, 0);
      assert.ok(info.sw <= width, 'no sideways scroll');
      assert.equal(info.links, 0, 'names are plain text');
      // Quiet, at the 14px floor of the app (the responsive audit checks it).
      assert.ok(info.font <= 14, 'small text');
      assert.ok(!(await page.evaluate(() => document.body.textContent)).includes('@'), 'no email');
      assert.deepEqual(errors, []);
      await page.close();
    });
  }

  test('the lesson editor header uses the same line', () => {
    const src = fs.readFileSync(path.join(FRONTEND, 'src/pages/instructor/LessonEditorPage.jsx'), 'utf8');
    assert.match(src, /<EditorLineFull item=\{lesson\} \/>/);
  });
});
