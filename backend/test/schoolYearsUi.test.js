/**
 * School years on screen: its submenu is for Course access instructors and is called
 * "School Years", instructors who open the page go to their dashboard, the
 * page uses "school year" words with a Rename button, the student's batch
 * line, and no "semester" anywhere in the app.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { after, before, describe, test } from 'node:test';

const ROOT = path.resolve(new URL('../..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const FRONTEND = fs.realpathSync.native(path.join(ROOT, 'frontend'));
const CHROME = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium']
  .find((p) => p && fs.existsSync(p));

const ENTRY = `import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../../../src/context/AuthContext.jsx';
import { ToastProvider } from '../../../src/context/ToastContext.jsx';
import SchoolYearsPage from '../../../src/pages/admin/BatchesPage.jsx';
import BatchLine from '../../../src/components/student/BatchLine.jsx';

window.__mount = (name) => createRoot(document.getElementById('root')).render(
  <MemoryRouter initialEntries={[name === 'batch' ? '/student' : '/admin/batches']}>
    <AuthProvider>
      <ToastProvider>
        <Routes>
          <Route path="/instructor" element={<p id="dashboard">Dashboard</p>} />
          <Route path="/admin/batches" element={<SchoolYearsPage />} />
          <Route path="/student" element={<div id="header" style={{ width: '100%' }}><h1>Hello</h1><BatchLine className="batch-line--dashboard" /></div>} />
        </Routes>
      </ToastProvider>
    </AuthProvider>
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
  const entry = path.join(dir, 'school-years-entry.jsx');
  fs.writeFileSync(entry, ENTRY);
  const out = path.join(os.tmpdir(), `agricore-school-years-${process.pid}.js`);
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
  styles = ['src/styles/tokens.css', 'src/styles/base.css', 'src/components/common/common.css', 'src/components/history/history.css', 'src/components/student/batchLine.css', 'src/components/common/batchBadge.css']
    .map((f) => fs.readFileSync(path.join(FRONTEND, f), 'utf8')).join('\n');
  const puppeteer = createRequire(path.join(FRONTEND, 'package.json'))('puppeteer-core');
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
});
after(async () => { await browser?.close(); });

const USERS = {
  courseEditor: { _id: 'edit1', role: 'admin', status: 'active', firstName: 'Head', lastName: 'Teacher', email: 'x@example.test', assignedSectionIds: [] },
  instructor: { _id: 'ins1', role: 'instructor', status: 'active', firstName: 'Ana', lastName: 'Reyes', email: 'y@example.test', assignedSectionIds: [] },
  student: { _id: 'stu1', role: 'student', status: 'active', firstName: 'Rosa', lastName: 'Cruz', email: 'z@example.test', sectionId: 's1' },
};

async function open(width, who, view) {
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
  await page.evaluate((me) => {
    localStorage.setItem('agricore.token', 'test-token');
    const replies = {
      'GET /api/health': { ok: true },
      'GET /api/auth/me': { user: me },
      'GET /api/terms': [
        { _id: 't3', name: 'A.Y. 2027-2028', startedAt: '2026-12-01T00:00:00.000Z', endedAt: null, isCurrent: false, sections: 0, snapshot: null },
        { _id: 't2', name: 'A.Y. 2026-2027', startedAt: '2026-06-01T00:00:00.000Z', endedAt: null, isCurrent: true, sections: 3, snapshot: null },
        { _id: 't1', name: 'A.Y. 2025-2026', startedAt: '2025-06-01T00:00:00.000Z', endedAt: '2026-05-31T00:00:00.000Z', isCurrent: false, sections: 2, snapshot: { modules: 5, lessons: 24 } },
      ],
      'GET /api/users/me/batch': { schoolYear: 'A.Y. 2026-2027', sectionName: 'BSA 1-A', instructorName: 'Maria Concepcion Esperanza Dela Cruz Villanueva', enrolledAt: '2026-08-12T02:00:00.000Z' },
      'PATCH /api/terms/t2': { _id: 't2', name: 'A.Y. 2028-2029' },
      'POST /api/terms': { _id: 't4', name: 'A.Y. 2028-2029', isCurrent: false },
      'POST /api/terms/t3/current': { term: { _id: 't3', name: 'A.Y. 2027-2028' }, ended: { _id: 't2', name: 'A.Y. 2026-2027' }, modules: 5 },
      'GET /api/terms/t2/sections': { term: { _id: 't2', name: 'A.Y. 2026-2027' }, sections: [{ _id: 's1', sectionName: 'BSA 1-A', schoolYear: 'A.Y. 2026-2027', instructorName: 'Ana Reyes', students: 12 }] },
    };
    window.__calls = [];
    window.fetch = async (url, init = {}) => {
      const key = `${(init.method ?? 'GET').toUpperCase()} ${new URL(url).pathname}`;
      window.__calls.push({ key, body: init.body ?? null });
      const body = replies[key];
      return new Response(JSON.stringify(body ?? { message: 'not stubbed' }), { status: body ? 200 : 404, headers: { 'Content-Type': 'application/json' } });
    };
  }, USERS[who]);
  await page.addStyleTag({ content: styles });
  await page.addScriptTag({ content: bundle });
  await page.evaluate((v) => window.__mount(v), view);
  return { page, errors };
}

const text = (page, sel) => page.evaluate((s) => (() => { const el = document.querySelector(s)?.cloneNode(true); el?.querySelectorAll('.sr-only').forEach((x) => x.remove()); return el; })()?.textContent.replace(/\s*·\s*/g, ' · ').replace(/\s+/g, ' ').trim() ?? null, sel);

describe('school years on screen', { skip: !CHROME && 'Chrome is not installed' }, () => {
  test('an instructor who opens the page goes to the dashboard', async () => {
    const { page, errors } = await open(1366, 'instructor', 'page');
    await page.waitForSelector('#dashboard');
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('a Course access instructor sees "Batches", creates a batch, makes one current, sees its sections and renames one', async () => {
    const { page, errors } = await open(1366, 'courseEditor', 'page');
    await page.waitForSelector('.terms-list__item');
    const body = await page.evaluate(() => document.body.innerText);
    assert.match(body, /Batches/);
    assert.match(body, /A batch is one school year \(for example A\.Y\. 2026-2027\)\. Sections belong to a batch\./);
    assert.match(body, /Create batch/);
    assert.match(body, /All batches/);
    assert.match(body, /Not started/);
    assert.match(body, /The snapshot is saved when this batch ends\./);
    assert.match(body, /3 sections/);
    assert.ok(!/\bterms?\b/i.test(body), `no "term" words: ${body.match(/.{0,30}\bterms?\b.{0,30}/i)?.[0]}`);
    assert.ok(!/semester/i.test(body));
    assert.equal(await page.$eval('input', (i) => i.value), 'A.Y. 2028-2029', 'the next batch after the latest one is filled in');
    // The field and its button share one row; the snapshot note sits under the details; the long story is behind "Learn more".
    assert.ok(await page.$('.terms-start .field-row > input + button[type="submit"]'), 'the input and Create batch share one row');
    assert.ok(await page.$('.terms-start .field-row + .field__hint'), 'the hint sits under the row');
    assert.equal(await text(page, '.terms-more summary'), 'Learn more: how batches work');
    assert.equal(await page.$eval('.terms-more', (d) => d.open), false);
    assert.ok(await page.$('.terms-list__main .terms-list__note'), 'the snapshot note is under the batch details');
    assert.deepEqual(await page.$$eval('.terms-list__item:first-child .terms-list__actions > *', (els) => els.map((e) => e.tagName)).then((t) => [...new Set(t)]), ['BUTTON'], 'only buttons on the right');
    await page.click('.terms-start button[type="submit"]');
    await page.waitForFunction(() => window.__calls.some((c) => c.key === 'POST /api/terms'));
    assert.deepEqual(JSON.parse((await page.evaluate(() => window.__calls.find((c) => c.key === 'POST /api/terms'))).body), { name: 'A.Y. 2028-2029' });

    // A wrong format cannot be sent.
    const create = await page.$('.terms-start input');
    await create.click({ clickCount: 3 });
    await create.type('A.Y. 2028-2030');
    assert.equal(await page.$eval('.terms-start button[type="submit"]', (b) => b.disabled), true);

    // The sections of the current batch, each with its batch chip.
    const [sectionsBtn] = await page.$$('xpath/.//button[@aria-label="Sections in A.Y. 2026-2027"]');
    await sectionsBtn.click();
    await page.waitForSelector('.batch-sections li');
    assert.equal(await text(page, '.batch-sections .section-label'), 'BSA 1-A A.Y. 2026-2027');
    assert.match(await text(page, '.batch-sections li'), /Instructor: Ana Reyes · 12 students/);

    // Make the created batch current, after a confirmation.
    const [makeCurrent] = await page.$$('xpath/.//button[normalize-space()="Make current"]');
    await makeCurrent.click();
    await page.waitForSelector('[role="dialog"]');
    const buttons = await page.$$('xpath/.//*[@role="dialog"]//button[normalize-space()="Make current"]');
    await buttons[buttons.length - 1].click();
    await page.waitForFunction(() => window.__calls.some((c) => c.key === 'POST /api/terms/t3/current'));
    assert.deepEqual(JSON.parse((await page.evaluate(() => window.__calls.find((c) => c.key === 'POST /api/terms/t3/current'))).body), { currentTermId: 't2', confirm: true });

    await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
    const [rename] = await page.$$('xpath/.//button[@aria-label="Rename A.Y. 2026-2027"]');
    await rename.click();
    const field = await page.waitForSelector('.school-year-rename input');
    await field.click();
    await page.keyboard.down('Control');
    await page.keyboard.press('KeyA');
    await page.keyboard.up('Control');
    await page.keyboard.press('Backspace');
    await field.type('2028-2029');
    await page.click('.school-year-rename button[type="submit"]');
    await page.waitForFunction(() => window.__calls.some((c) => c.key === 'PATCH /api/terms/t2'));
    const call = await page.evaluate(() => window.__calls.find((c) => c.key === 'PATCH /api/terms/t2'));
    assert.deepEqual(JSON.parse(call.body), { name: 'A.Y. 2028-2029' }, 'written out in full');
    assert.deepEqual(errors, []);
    await page.close();
  });

  for (const width of [360, 1366]) {
    test(`the student's batch line at ${width} px`, async () => {
      const { page, errors } = await open(width, 'student', 'batch');
      await page.waitForSelector('.batch-line');
      assert.equal(await text(page, '.batch-line'), 'A.Y. 2026-2027 · BSA 1-A · Instructor: Maria Concepcion Esperanza Dela Cruz Villanueva · Enrolled Aug 12, 2026');
      const box = await page.evaluate(() => {
        const line = document.querySelector('.batch-line');
        const r = line.getBoundingClientRect();
        return { right: r.right, height: r.height, font: parseFloat(getComputedStyle(line).fontSize), sw: document.documentElement.scrollWidth, lineHeight: parseFloat(getComputedStyle(line).lineHeight) };
      });
      assert.ok(box.right <= width + 1 && box.sw <= width, 'no overflow');
      assert.ok(box.font <= 14.5, 'quiet text');
      if (width === 360) assert.ok(box.height > box.lineHeight * 1.5, 'wraps on a phone');
      else assert.ok(box.height < box.lineHeight * 1.5, 'one line on a computer');
      assert.ok(!(await page.evaluate(() => document.body.textContent)).includes('@'));
      assert.equal(await page.evaluate(() => document.querySelector('.batch-line .sr-only')?.textContent), 'Your batch: ', 'screen readers hear what the line is');
      assert.deepEqual(errors, []);
      await page.close();
    });
  }
});

describe('menu, routes and words', () => {
  test('Batches is in the administrator menu only, not the instructor menu', () => {
    const layout = fs.readFileSync(path.join(FRONTEND, 'src/layouts/InstructorLayout.jsx'), 'utf8');
    assert.ok(!/school-years|School Years|Batches/.test(layout), 'the instructor menu has no Batches');
    const admin = fs.readFileSync(path.join(FRONTEND, 'src/layouts/AdminLayout.jsx'), 'utf8');
    assert.match(admin, /to: '\/admin\/batches', label: 'Batches'/);
    assert.ok(!/School years/.test(admin), 'the old menu text is gone');
    assert.ok(!/label: 'Terms'/.test(layout + admin));
    const router = fs.readFileSync(path.join(FRONTEND, 'src/routes/AppRouter.jsx'), 'utf8');
    assert.match(router, /<Route path="terms" element=\{<Navigate to="\/admin\/batches" replace \/>\} \/>/);
    assert.match(router, /<Route path="batches" element=\{<BatchesPage \/>\} \/>/);
    assert.match(router, /<Route path="school-years" element=\{<Navigate to="\/admin\/batches" replace \/>\} \/>/, 'the old admin link redirects');
    assert.match(router, /<Route path="school-years" element=\{<Navigate to="\/instructor" replace \/>\} \/>/, 'the old instructor link goes to the dashboard');
  });

  test('no "semester" anywhere in the app, its scripts or the school year docs', () => {
    const roots = ['frontend/src', 'backend/controllers', 'backend/utils', 'backend/models', 'backend/routes', 'backend/scripts', 'backend/constants', 'backend/middleware'];
    const hits = [];
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) { if (entry.name !== 'node_modules') walk(full); continue; }
        if (!/\.(jsx?|mjs|cjs|css|html|json|md)$/.test(entry.name)) continue;
        if (/semester/i.test(fs.readFileSync(full, 'utf8'))) hits.push(path.relative(ROOT, full));
      }
    };
    for (const r of roots) if (fs.existsSync(path.join(ROOT, r))) walk(path.join(ROOT, r));
    for (const f of ['docs/terms-and-snapshots.md', 'frontend/index.html']) if (fs.existsSync(path.join(ROOT, f)) && /semester/i.test(fs.readFileSync(path.join(ROOT, f), 'utf8'))) hits.push(f);
    assert.deepEqual(hits, []);
  });
});
