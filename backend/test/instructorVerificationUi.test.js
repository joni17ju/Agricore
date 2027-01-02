/**
 * The instructor email check in the browser, with every API call answered by
 * the test (nothing on the network): the "Check your email" screen after
 * registering (six boxes, number keyboard, one-time-code, paste, Backspace
 * and arrows, the countdown, the one-line errors, the polite live region,
 * 44 px targets, 320 px wide), the screen after signing in with the right
 * password, and the course content controls hidden for a teacher who cannot
 * edit course content. Skipped when Chrome is not installed.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { after, before, describe, test } from 'node:test';

const FRONTEND = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../frontend');
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => fs.existsSync(p));
let browser;
let bundle;
let styles;

const ENTRY = `import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../../../src/context/AuthContext.jsx';
import { ToastProvider } from '../../../src/context/ToastContext.jsx';
import AuthPanel from '../../../src/components/auth/AuthPanel.jsx';
import ModulesOverviewPage from '../../../src/pages/instructor/ModulesOverviewPage.jsx';
import ModuleLessonsPage from '../../../src/pages/instructor/ModuleLessonsPage.jsx';
import LessonEditorPage from '../../../src/pages/instructor/LessonEditorPage.jsx';

function Panel({ start }) {
  const [view, setView] = useState(start);
  return <AuthPanel view={view} onChangeView={setView} />;
}
window.__mount = (name, at = '/') => {
  createRoot(document.getElementById('root')).render(
    <MemoryRouter initialEntries={[at]}>
      <AuthProvider>
        <ToastProvider>
          <Routes>
            <Route path="/instructor" element={<p>Instructor home</p>} />
            <Route path="/instructor/course-content" element={<ModulesOverviewPage />} />
            <Route path="/instructor/course-content/:moduleId" element={<ModuleLessonsPage />} />
            <Route path="/instructor/course-content/:moduleId/lessons/:lessonId" element={<LessonEditorPage />} />
            <Route path="*" element={<Panel start={name} />} />
          </Routes>
        </ToastProvider>
      </AuthProvider>
    </MemoryRouter>,
  );
};
`;

before(async () => {
  if (!CHROME) return;
  const { build } = await import(pathToFileURL(path.join(FRONTEND, 'node_modules/rolldown/dist/index.mjs')).href);
  const dir = path.join(FRONTEND, 'node_modules/.cache/agricore-tests');
  fs.mkdirSync(dir, { recursive: true });
  const entry = path.join(dir, 'instructor-verification-entry.jsx');
  fs.writeFileSync(entry, ENTRY);
  const out = path.join(os.tmpdir(), `agricore-instructor-verification-${process.pid}.js`);
  await build({
    input: entry,
    platform: 'browser',
    logLevel: 'silent',
    moduleTypes: { '.css': 'empty', '.png': 'empty', '.svg': 'empty', '.webp': 'empty', '.jpg': 'empty', '.mp3': 'empty' },
    transform: { define: { 'import.meta.env.DEV': 'false', 'import.meta.env.VITE_API_URL': '"http://api.test/api"', 'process.env.NODE_ENV': '"production"' } },
    output: { file: out, format: 'iife', codeSplitting: false },
  });
  bundle = fs.readFileSync(out, 'utf8');
  // The real stylesheets, so sizes and layout can be checked.
  styles = ['styles/tokens.css', 'styles/base.css', 'pages/landing.css', 'styles/touch.css'].map((f) => fs.readFileSync(path.join(FRONTEND, 'src', f), 'utf8')).join('\n');
  fs.rmSync(out, { force: true });
  fs.rmSync(entry, { force: true });
  const puppeteer = createRequire(path.join(FRONTEND, 'package.json'))('puppeteer-core');
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
});
after(async () => {
  await browser?.close();
});

/** A page with the app mounted and the API answered by `routes` ([method, path regex, handler]). */
async function open(view, given, { at = '/', token = null, width = 1024, height = 900 } = {}) {
  const routes = [['GET', '/health', () => ({ status: 200, body: { status: 'ok' } })], ...given];
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewport({ width, height });
  await page.setRequestInterception(true);
  page.on('request', (request) => {
    if (request.url().startsWith('http://app.test/')) request.respond({ status: 200, contentType: 'text/html', body: '<!doctype html><html><body><div id="root"></div></body></html>' });
    else request.abort();
  });
  await page.goto('http://app.test/');
  await page.evaluate((routesSource, tokenValue) => {
    if (tokenValue) localStorage.setItem('agricore.token', tokenValue);
    else localStorage.clear();
    window.__calls = [];
    // eslint-disable-next-line no-new-func
    const routes = new Function(`return ${routesSource}`)();
    window.fetch = async (url, options = {}) => {
      const u = new URL(url);
      const method = (options.method ?? 'GET').toUpperCase();
      const body = typeof options.body === 'string' ? JSON.parse(options.body) : options.body?.name ?? null;
      const p = u.pathname.replace(/^\/api/, '');
      window.__calls.push({ method, path: p, body, authenticated: Boolean(options.headers?.Authorization) });
      const route = routes.find(([m, re]) => m === method && new RegExp(`^${re}$`).test(p));
      const answer = route ? route[2](body, window.__calls) : { status: 404, body: { message: 'not stubbed' } };
      const contentType = answer.contentType ?? 'application/json';
      const responseBody = contentType === 'application/json' ? JSON.stringify(answer.body) : answer.body;
      return new Response(responseBody, { status: answer.status ?? 200, headers: { 'Content-Type': contentType } });
    };
  }, `[${routes.map(([m, re, fn]) => `[${JSON.stringify(m)}, ${JSON.stringify(re)}, ${fn.toString()}]`).join(',')}]`, token);
  await page.addStyleTag({ content: styles });
  await page.addScriptTag({ content: bundle });
  await page.evaluate((v, a) => window.__mount(v, a), view, at);
  return { page, errors };
}

const textOf = (page) => page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
const waitText = (page, text, timeout = 5000) => page.waitForFunction((t) => document.body.innerText.replace(/\s+/g, ' ').includes(t), { timeout }, text);
const clickButton = (page, name) => page.evaluate((n) => {
  const b = [...document.querySelectorAll('button')].find((x) => x.textContent.replace(/\s+/g, ' ').trim() === n);
  if (!b) throw new Error(`no button ${n}`);
  b.click();
}, name);
const buttonLike = (page, re) => page.evaluate((source) => {
  const b = [...document.querySelectorAll('button')].find((x) => new RegExp(source).test(x.textContent.replace(/\s+/g, ' ').trim()));
  return b ? { text: b.textContent.replace(/\s+/g, ' ').trim(), disabled: b.disabled } : null;
}, re.source);
const boxValues = (page) => page.$$eval('.verify-email__box', (els) => els.map((e) => e.value).join(''));
const paste = (page, index, text) => page.evaluate((i, t) => {
  const el = document.querySelectorAll('.verify-email__box')[i];
  el.focus();
  const data = new DataTransfer();
  data.setData('text', t);
  el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
}, index, text);

const VERIFY = (body) => (body.code === '123456'
  ? { status: 200, body: { token: 'tok', welcome: 'Welcome to AgriCore!', user: { _id: 't1', role: 'instructor', status: 'active', firstName: 'Maria', lastName: 'Santos', emailVerified: true } } }
  : { status: 400, body: { message: 'That code is not correct.', code: 'code_wrong' } });
const RESEND = () => ({ status: 200, body: { message: 'ok', cooldownSeconds: 60 } });

async function registerTeacher(page) {
  await page.waitForFunction(() => document.body.innerText.includes('Select account type'));
  const type = async (label, value) => {
    const id = await page.evaluate((l) => [...document.querySelectorAll('label')].find((el) => el.textContent.trim().startsWith(l))?.htmlFor, label);
    await page.type(`[id="${id}"]`, value);
  };
  await type('First name', 'Maria');
  await type('Last name', 'Santos');
  await type('Email address', 'maria@example.test');
  const select = await page.evaluate(() => [...document.querySelectorAll('label')].find((el) => el.textContent.trim().startsWith('Account type'))?.htmlFor);
  await page.select(`[id="${select}"]`, 'instructor');
  await page.waitForFunction(() => document.body.innerText.includes('program head will review'));
  await type('Password', 'my rice field 2026');
  await type('Confirm password', 'my rice field 2026');
  await page.click('.terms-check input');
  await clickButton(page, 'Create account');
}

describe('the "Check your email" screen', { skip: !CHROME && 'Chrome not found' }, () => {
  const routes = [
    ['GET', '/sections/options', () => ({ status: 200, body: [] })],
    ['POST', '/auth/register', () => ({ status: 201, body: { verificationRequired: true, email: 'm***@example.test', cooldownSeconds: 60, token: null } })],
    ['POST', '/auth/verify-email', VERIFY],
    ['POST', '/auth/resend-verification', RESEND],
  ];

  test('after registering: six boxes, paste, keys, countdown, errors, then signed in', async () => {
    const { page, errors } = await open('register', routes);
    await registerTeacher(page);
    const formRequest = await page.evaluate(() => window.__calls.find((call) => call.path === '/auth/register'));
    assert.ok(!Object.keys(formRequest.body).some((key) => /code/i.test(key)), 'no code is sent');
    assert.equal(await page.$('[data-field="' + 'instructor' + 'Access' + 'Code"]'), null, 'no code field');
    await waitText(page, 'Enter the 6 digit code we sent to m***@example.test');
    assert.ok((await textOf(page)).includes('Check your email'));
    assert.ok(!(await textOf(page)).includes('approval'), 'no approval step');

    const boxes = await page.$$eval('.verify-email__box', (els) => els.map((e) => ({ mode: e.inputMode, auto: e.autocomplete, h: e.getBoundingClientRect().height, w: e.getBoundingClientRect().width })));
    assert.equal(boxes.length, 6);
    assert.ok(boxes.every((b) => b.mode === 'numeric'));
    assert.equal(boxes[0].auto, 'one-time-code');
    assert.ok(boxes.every((b) => b.h >= 44 && b.w >= 30), JSON.stringify(boxes[0]));
    assert.equal(await page.$eval('.verify-email__live', (e) => e.getAttribute('aria-live')), 'polite');

    // The countdown: the resend button waits and counts down.
    const first = await buttonLike(page, /^Resend code in \d+s$/);
    assert.ok(first?.disabled, JSON.stringify(first));
    await new Promise((r) => setTimeout(r, 1300));
    const later = await buttonLike(page, /^Resend code in \d+s$/);
    assert.ok(Number(later.text.match(/\d+/)[0]) < Number(first.text.match(/\d+/)[0]), `${first.text} then ${later.text}`);

    // Pasting the whole code into the first box fills every box.
    await paste(page, 0, ' 12-34 56 ');
    assert.equal(await boxValues(page), '123456');
    // Backspace clears, then moves back; arrows move.
    await page.focus('.verify-email__box:nth-child(7)');
    await page.keyboard.press('Backspace');
    assert.equal(await boxValues(page), '12345');
    await page.keyboard.press('Backspace');
    assert.equal(await boxValues(page), '1234');
    assert.equal(await page.evaluate(() => [...document.querySelectorAll('.verify-email__box')].indexOf(document.activeElement)), 4);
    await page.keyboard.press('ArrowLeft');
    assert.equal(await page.evaluate(() => [...document.querySelectorAll('.verify-email__box')].indexOf(document.activeElement)), 3);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.type('9');
    assert.equal(await boxValues(page), '12349');

    // A wrong code: one line in the live region.
    await paste(page, 0, '111111');
    await clickButton(page, 'Verify');
    await waitText(page, 'That code is not correct.');
    assert.equal(await boxValues(page), '', 'the boxes are cleared for another try');

    // The right code signs the teacher in.
    await paste(page, 0, '123456');
    await clickButton(page, 'Verify');
    await waitText(page, 'Instructor home');
    const call = await page.evaluate(() => window.__calls.find((c) => c.path === '/auth/verify-email' && c.body.code === '123456'));
    assert.deepEqual(call.body, { email: 'maria@example.test', code: '123456' });
    assert.equal(await page.evaluate(() => localStorage.getItem('agricore.token')), 'tok');
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('student registration sends no code', async () => {
    const studentRoutes = [
      ['GET', '/sections/options', () => ({ status: 200, body: [{ _id: 's1', sectionName: 'BSA 1-A', instructorName: 'Ana Reyes', isOpen: true, claimable: false }] })],
      ['POST', '/auth/register', () => ({ status: 201, body: { requiresApproval: true, token: null, user: { role: 'student' } } })],
    ];
    const { page } = await open('register', studentRoutes);
    await page.waitForFunction(() => document.body.innerText.includes('Select account type'));
    const type = async (label, value) => {
      const id = await page.evaluate((l) => [...document.querySelectorAll('label')].find((el) => el.textContent.trim().startsWith(l))?.htmlFor, label);
      await page.type(`[id="${id}"]`, value);
    };
    await type('First name', 'Rosa');
    await type('Last name', 'Lim');
    await type('Email address', 'rosa@example.test');
    const accountType = await page.evaluate(() => [...document.querySelectorAll('label')].find((el) => el.textContent.trim().startsWith('Account type'))?.htmlFor);
    await page.select(`[id="${accountType}"]`, 'student');
    await page.waitForFunction(() => document.body.innerText.includes('School ID number'));
    await type('School ID number', '2025-1001');
    const section = await page.evaluate(() => [...document.querySelectorAll('label')].find((el) => el.textContent.trim().startsWith('Section'))?.htmlFor);
    await page.select(`[id="${section}"]`, 's1');
    await page.waitForSelector('[data-field="sectionPassword"]');
    await type('Section password', 'Corn field 44');
    await type('Password', 'my rice field 2026');
    await type('Confirm password', 'my rice field 2026');
    await page.click('.terms-check input');
    await clickButton(page, 'Create account');
    const request = await page.evaluate(() => window.__calls.find((call) => call.path === '/auth/register'));
    assert.equal(request.body.role, 'student');
    assert.ok(!Object.keys(request.body).some((key) => /code/i.test(key)));
  });

  test('fits a 320 px screen with nothing cut off; "Use a different email" goes back to the form', async () => {
    const { page, errors } = await open('register', routes, { width: 320, height: 720 });
    await registerTeacher(page);
    await waitText(page, 'Enter the 6 digit code');
    const fit = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth > window.innerWidth,
      boxes: [...document.querySelectorAll('.verify-email__box')].every((b) => b.getBoundingClientRect().right <= window.innerWidth && b.getBoundingClientRect().height >= 44),
    }));
    assert.deepEqual(fit, { overflow: false, boxes: true });
    await clickButton(page, 'Use a different email');
    await waitText(page, 'Create account');
    assert.ok(await page.$('.verify-email') === null);
    assert.deepEqual(errors, []);
    await page.close();
  });
});

describe('signing in before the code is typed', { skip: !CHROME && 'Chrome not found' }, () => {
  test('the right password shows the same screen with "Send a new code"; a wrong one just says so', async () => {
    const { page, errors } = await open('login', [
      ['POST', '/auth/login', (body) => (body.password === 'my rice field 2026'
        ? { status: 403, body: { message: 'Please verify your email first.', code: 'email_unverified', email: 'm***@example.test', cooldownSeconds: 0 } }
        : { status: 401, body: { message: 'Invalid email or password.' } })],
      ['POST', '/auth/resend-verification', RESEND],
      ['POST', '/auth/verify-email', VERIFY],
    ]);
    await page.waitForSelector('input[type="password"]');
    await page.type('input[autocomplete="username"]', 'maria@example.test');
    await page.type('input[type="password"]', 'wrong password');
    await page.click('button[type="submit"]');
    await waitText(page, 'Invalid email or password.');
    assert.ok(await page.$('.verify-email') === null, 'nothing revealed for a wrong password');

    await page.$eval('input[type="password"]', (el) => { el.value = ''; });
    await page.click('input[type="password"]', { clickCount: 3 });
    await page.keyboard.press('Backspace');
    await page.type('input[type="password"]', 'my rice field 2026');
    await page.click('button[type="submit"]');
    await waitText(page, 'Please verify your email first.');
    await clickButton(page, 'Send a new code');
    await waitText(page, 'Check your email');
    const send = await buttonLike(page, /^Send a new code$/);
    assert.deepEqual(send, { text: 'Send a new code', disabled: false });
    assert.equal(await page.evaluate(() => window.__calls.filter((c) => c.path === '/auth/resend-verification').length), 0, 'no code is sent by itself');
    await clickButton(page, 'Send a new code');
    await waitText(page, 'We sent a new code to m***@example.test.');
    assert.ok((await buttonLike(page, /^Send a new code in \d+s$/))?.disabled);
    const call = await page.evaluate(() => window.__calls.find((c) => c.path === '/auth/resend-verification'));
    assert.deepEqual(call.body, { email: 'maria@example.test' });
    assert.deepEqual(errors, []);
    await page.close();
  });
});

describe('course content controls', { skip: !CHROME && 'Chrome not found' }, () => {
  const course = (canEdit) => [
    ['GET', '/auth/me', canEdit
      ? () => ({ status: 200, body: { user: { _id: 'i1', role: 'admin', status: 'active', firstName: 'Ana', lastName: 'Reyes', assignedSectionIds: [] } } })
      : () => ({ status: 200, body: { user: { _id: 'i1', role: 'instructor', status: 'active', firstName: 'Ana', lastName: 'Reyes', assignedSectionIds: [] } } })],
    ['GET', '/modules', () => ({ status: 200, body: [{ _id: 'm1', moduleNumber: 1, title: 'Insects', description: 'About insects', gameType: 'scenario', isPublished: true }] })],
    ['GET', '/lessons', () => ({ status: 200, body: [
      { _id: 'l1', moduleId: 'm1', lessonNumber: 1, title: 'First lesson', contentBody: '<p>One</p>', mediaAssets: [], isPublished: true },
      { _id: 'l2', moduleId: 'm1', lessonNumber: 2, title: 'Second lesson', contentBody: '<p>Two</p>', mediaAssets: [], isPublished: true },
    ] })],
    ['GET', '/missions', () => ({ status: 200, body: [] })],
    ['GET', '/syllabus/overview', () => ({ body: { syllabus: null } })],
  ];

  test('an instructor manages Course Content: Add Lesson and reorder show, syllabus tools and delete for good do not', async () => {
    const { page, errors } = await open('login', course(false), { at: '/instructor/course-content/m1', token: 'tok' });
    await waitText(page, 'First lesson');
    let text = await textOf(page);
    assert.ok(!/view only/i.test(text.replace(/preview only/gi, '')), 'no view only wording');
    assert.ok(await buttonLike(page, /^Add Lesson$/), 'instructor can add a lesson');
    assert.ok(await page.$('.lesson-row__grip'), 'instructor can reorder');
    await page.close();

    const overview = await open('login', course(false), { at: '/instructor/course-content', token: 'tok' });
    await waitText(overview.page, 'Course Content');
    await waitText(overview.page, 'No syllabus has been published yet.');
    text = await textOf(overview.page);
    assert.ok(await overview.page.$('[aria-label="Add module"]'), 'Add Module tile');
    const tabs = await overview.page.$$eval('[aria-label="Course Content sections"] [role="tab"]', (els) => els.map((e) => e.textContent.replace(/\d+/g, '').trim()));
    assert.deepEqual(tabs, ['Modules', 'Lessons'], 'the tabs: a mission is edited in its module, the rules are for the administrator');
    assert.ok(!/Game rules/.test(text), 'Game rules tab is admin only');
    assert.equal(await buttonLike(overview.page, /^(View Syllabus|Edit Curriculum|Version History|Batch Assignments|New Version)$/), null);
    assert.deepEqual([...errors, ...overview.errors], []);
    await overview.page.close();
  });

  test('the administrator keeps every control', async () => {
    const { page, errors } = await open('login', [
      ['GET', '/syllabus-versions', () => ({ body: [] })],
      ...course(true),
    ], { at: '/instructor/course-content/m1', token: 'tok' });
    await waitText(page, 'First lesson');
    assert.ok(!(await textOf(page)).includes('Only an instructor or the administrator can change course content.'));
    assert.ok(await buttonLike(page, /^Add Lesson$/));
    assert.ok(await page.$('.lesson-row__grip'));
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('published syllabus learning content edits retain the selected version and show affected batches', async () => {
    const routes = [
      ['GET', '/syllabus/overview', () => ({ body: { syllabus: { versionNumber: 2 }, versions: [
        { _id: 'v2', versionNumber: 2, title: 'Current syllabus', status: 'current', mapping: [{ moduleId: 'm1', lessonIds: ['l1', 'l2'] }] },
        { _id: 'v1', versionNumber: 1, title: 'Original syllabus', status: 'archived', mapping: [{ moduleId: 'm1', lessonIds: ['l1'] }] },
      ] } })],
      ['GET', '/syllabus-versions', () => ({ body: [
        { _id: 'v2', versionNumber: 2, title: 'Current syllabus', status: 'current', mapping: [{ moduleId: 'm1', lessonIds: ['l1', 'l2'] }], assignedBatches: [{ name: 'Batch B' }] },
        { _id: 'v1', versionNumber: 1, title: 'Original syllabus', status: 'archived', mapping: [{ moduleId: 'm1', lessonIds: ['l1'] }], assignedBatches: [{ name: 'Batch A' }] },
      ] })],
      ['GET', '/lessons/l1', () => ({ body: { _id: 'l1', moduleId: 'm1', lessonNumber: 1, title: 'First lesson', contentBody: '<p>One</p>', mediaAssets: [], isPublished: true, currentVersion: 1 } })],
      ['PATCH', '/lessons/l1', (body) => ({ body: { ...body, mediaAssets: [], currentVersion: 2 } })],
      ...course(true),
    ];
    const { page, errors } = await open('login', routes, { at: '/instructor/course-content?syllabus=v1', token: 'tok' });
    page.on('dialog', (dialog) => dialog.accept()); // the leave warning, when the mock leaves the lesson unsaved
    try {
      await waitText(page, 'Original syllabus');
      await page.waitForSelector('.module-card__history');
      await page.click('.module-grid a.module-card');
      await waitText(page, 'Edit Learning Content');
      assert.equal(await buttonLike(page, /^Add Lesson$/), null);
      assert.equal(await page.$('.lesson-row__grip'), null);
      assert.equal(await buttonLike(page, /Archive module/), null);
      assert.ok(!(await textOf(page)).includes('Second lesson'));
      await page.click('.lesson-rows a');
      await page.waitForSelector('[aria-label="Lesson title"]');
      const impact = await page.$eval('[aria-label="Learning content and syllabus versions"]', (notice) => notice.textContent);
      assert.match(impact, /v1\.0 Original syllabus.*Batch A/);
      assert.match(impact, /v2\.0 Current syllabus.*Batch B/);
      assert.equal(await buttonLike(page, /^Archive$/), null);
      await page.$eval('[aria-label="Lesson title"]', (input) => { input.focus(); input.select(); });
      await page.type('[aria-label="Lesson title"]', 'Improved lesson');
      assert.equal(await page.$eval('[aria-label="Lesson title"]', (input) => input.value), 'Improved lesson');
      await clickButton(page, 'Save');
      await waitText(page, 'Lesson saved.');
      const update = await page.evaluate(() => window.__calls.find((call) => call.method === 'PATCH' && call.path === '/lessons/l1'));
      assert.equal(update?.body.title, 'Improved lesson');
      assert.ok(await page.evaluate(() => window.__calls.filter((call) => call.method !== 'GET').every((call) => call.path === '/lessons/l1')));
      await page.click('a[href="/instructor/course-content/m1?syllabus=v1"]');
      await waitText(page, 'Edit Learning Content');
      await page.click('a[href="/instructor/course-content?syllabus=v1"]');
      await page.waitForFunction(() => document.querySelector('.course-syllabus select')?.value === 'v1');
      assert.deepEqual(errors, []);
    } finally {
      await page.close();
    }
  });

  test('legacy syllabus grids use shared module and lesson numbers while marked versions keep their order', async () => {
    const routes = [
      ['GET', '/syllabus/overview', () => {
        const mapping = [{ moduleId: 'other', lessonIds: ['only'] }, { moduleId: 'home', lessonIds: ['second', 'first'] }];
        return { body: {
          syllabus: { versionNumber: 1, title: 'Legacy syllabus', status: 'current', moduleCount: 2, lessonCount: 3 },
          versions: [
            { _id: 'legacy', versionNumber: 1, title: 'Legacy syllabus', status: 'current', mapping },
            { _id: 'custom', versionNumber: 2, title: 'Custom syllabus', status: 'archived', mapping, mappingOrder: 'custom' },
          ],
        } };
      }],
      ['GET', '/modules', () => ({ body: [
        { _id: 'other', moduleNumber: 9, title: 'Later module', gameType: 'scenario' },
        { _id: 'home', moduleNumber: 3, title: 'Earlier module', gameType: 'scenario' },
      ] })],
      ['GET', '/lessons', () => ({ body: [
        { _id: 'second', moduleId: 'home', lessonNumber: 8, title: 'Later lesson', mediaAssets: [] },
        { _id: 'only', moduleId: 'other', lessonNumber: 4, title: 'Other lesson', mediaAssets: [] },
        { _id: 'first', moduleId: 'home', lessonNumber: 2, title: 'Earlier lesson', mediaAssets: [] },
      ] })],
      ...course(false),
    ];
    const { page, errors } = await open('login', routes, { at: '/instructor/course-content', token: 'tok' });
    try {
      await page.waitForSelector('.syllabus-card-lessons');
      const cards = () => page.$$eval('.module-grid article', (items) => items.map((card) => [
        card.querySelector('h3').textContent,
        ...[...card.querySelectorAll('li')].map((row) => row.textContent),
      ]));
      assert.deepEqual(await cards(), [['Earlier module', 'Earlier lesson', 'Later lesson'], ['Later module', 'Other lesson']]);
      await page.select('.course-syllabus select', 'custom');
      await page.waitForFunction(() => document.querySelector('.module-grid article h3').textContent === 'Later module');
      assert.deepEqual(await cards(), [['Later module', 'Other lesson'], ['Earlier module', 'Later lesson', 'Earlier lesson']]);
      assert.deepEqual(errors, []);
    } finally {
      await page.close();
    }
  });

  test('syllabus toolbar has identical bounds across Shared Course, published and draft selections', async () => {
    const routes = [
      ['GET', '/syllabus/overview', () => ({ body: {
        syllabus: { versionNumber: 1 },
        versions: [
          { _id: 'p1', versionNumber: 1, title: 'Official Crop Protection Curriculum and Instructional Framework for an Extended Academic Year', status: 'current', mapping: [{ moduleId: 'm1', lessonIds: ['l1'] }] },
          { _id: 'd2', versionNumber: 2, title: 'Draft for review', status: 'draft', mapping: [] },
        ],
      } })],
      ...course(true),
      ['GET', '/modules/archived', () => ({ body: [] })],
    ];
    const { page, errors } = await open('login', routes, { at: '/instructor/course-content', token: 'tok' });
    try {
      const css = ['components/common/common.css', 'components/common/syllabus.css'];
      await page.addStyleTag({ content: css.map((file) => fs.readFileSync(path.join(FRONTEND, 'src', file), 'utf8')).join('\n') });
      await page.addStyleTag({ content: `
        #root { margin-left: var(--sidebar-width); padding: var(--space-6); }
        @media (max-width: 1024px) { #root { margin-left: var(--sidebar-rail); } }
        @media (max-width: 768px) { #root { margin-left: 0; padding: var(--space-4) var(--space-3); } }
      ` });
      await page.waitForFunction(() => document.querySelector('.course-syllabus select')?.value === 'p1');
      const selections = [
        { name: 'shared', id: '', status: 'Unversioned', counts: '1 module · 2 lessons', action: 'View Syllabus' },
        { name: 'published', id: 'p1', status: 'Published', counts: '1 module · 1 lesson', action: 'View Syllabus' },
        { name: 'draft', id: 'd2', status: 'Draft', counts: '0 modules · 0 lessons', action: 'Edit Curriculum' },
      ];
      for (const width of [1440, 820, 360, 320]) {
        await page.setViewport({ width, height: 900 });
        let baseline;
        for (const selection of selections) {
          await page.select('.course-syllabus select', selection.id);
          const details = await page.$eval('.course-syllabus', (card) => {
            const width = card.getBoundingClientRect().width;
            const controls = [...card.querySelectorAll('.course-syllabus__actions .btn, .course-syllabus__picker select, .course-syllabus__new')];
            const view = card.querySelector('.course-syllabus__view button');
            const bounds = (el) => {
              const { x, y, width, height } = el.getBoundingClientRect();
              return [x, y, width, height].map((value) => Math.round(value * 100) / 100);
            };
            return {
              layout: [bounds(card), ...controls.map(bounds)],
              // The select and New Version share top and bottom edges; the three outline buttons share one row when there is room.
              pickRow: (() => { const a = card.querySelector('.course-syllabus__picker select').getBoundingClientRect(); const b = card.querySelector('.course-syllabus__new').getBoundingClientRect(); return Math.abs(a.top - b.top) < 1 && Math.abs(a.bottom - b.bottom) < 1; })(),
              actionTops: [...card.querySelectorAll('.course-syllabus__actions .btn')].map((b) => Math.round(b.getBoundingClientRect().top)),
              fits: card.scrollWidth <= Math.ceil(width),
              title: card.querySelector('.course-syllabus__title').title,
              status: card.querySelector('.course-syllabus__status .pill').innerText,
              counts: card.querySelector('.course-syllabus__meta > span').innerText,
              action: view.innerText,
              disabled: view.disabled,
            };
          });
          baseline ??= details.layout;
          assert.deepEqual(details.layout, baseline, `${selection.name} layout at ${width}px`);
          assert.ok(details.fits, `${selection.name} fits the card at ${width}px`);
          assert.equal(details.status, selection.status);
          assert.equal(details.counts, selection.counts);
          assert.equal(details.action, selection.action);
          assert.equal(details.disabled, selection.name === 'shared');
          assert.ok(details.layout.slice(1).every((control) => control[3] === 48), 'every control is 48 px tall');
          if (width >= 820) {
            assert.ok(details.pickRow, `the select and New Version line up at ${width}px`);
            assert.equal(new Set(details.actionTops).size, 1, `the three buttons share one row at ${width}px`);
          } else assert.ok(new Set(details.actionTops).size === 1 || new Set(details.actionTops).size === 3, `one row or one per row at ${width}px, never one alone`);
          if (selection.name === 'published') assert.match(details.title, /Extended Academic Year$/);
          if (process.env.AGRICORE_SYLLABUS_SCREENSHOTS && width !== 320) {
            const card = await page.$('.course-syllabus');
            await card.screenshot({ path: path.join(process.env.AGRICORE_SYLLABUS_SCREENSHOTS, `${width}-${selection.name}.png`) });
          }
        }
      }
      await page.select('.course-syllabus select', '');
      await page.focus('.course-syllabus__view');
      assert.equal(await page.$eval('.course-syllabus__view [role="tooltip"]', (tooltip) => getComputedStyle(tooltip).visibility), 'visible');
      assert.deepEqual(errors, []);
    } finally {
      await page.close();
    }
  });

  test('dedicated syllabus dialogs preserve mapped cards, editing, publication and assignment', async () => {
    const routes = [
      ['GET', '/syllabus/overview', () => ({ body: { versions: [
        ...(window.__newVersion ? [window.__newVersion] : []),
        window.__publishedSyllabus ?? { _id: 'v4', versionNumber: 4, title: 'Next syllabus', status: 'draft', mapping: [] },
        { _id: 'v3', versionNumber: 3, title: 'Official syllabus', status: window.__publishedSyllabus ? 'archived' : 'current', mapping: [{ moduleId: 'm1', lessonIds: ['l1'] }] },
        { _id: 'v2', versionNumber: 2, title: 'Earlier syllabus', status: 'archived', mapping: [] },
      ], syllabus: window.__publishedSyllabus
        ? { versionNumber: 4, title: 'Next syllabus', status: 'current', moduleCount: 1, lessonCount: 2 }
        : { versionNumber: 3, title: 'Official syllabus', status: 'current', moduleCount: 1, lessonCount: 1 } } })],
      ...course(true),
      ['GET', '/modules/archived', () => ({ body: [] })],
      ['GET', '/syllabus-versions', () => ({ body: [
        ...(window.__newVersion ? [window.__newVersion] : []),
        window.__publishedSyllabus ?? { _id: 'v4', versionNumber: 4, title: 'Next syllabus', status: 'draft', hasPdf: Boolean(window.__uploadedPdf), mapping: [], assignedBatches: [] },
        { _id: 'v3', versionNumber: 3, title: 'Official syllabus', status: window.__publishedSyllabus ? 'archived' : 'current', mapping: [{ moduleId: 'm1', lessonIds: ['l1'] }], assignedBatches: [] },
        { _id: 'v2', versionNumber: 2, title: 'Earlier syllabus', status: 'archived', hasPdf: true, pdfOriginalName: 'earlier.pdf', pdfSize: 2048, mapping: [], assignedBatches: [{ name: 'A.Y. 2026-2027' }] },
      ] })],
      ['POST', '/syllabus-versions', (body) => {
        window.__newVersion = { _id: 'v5', versionNumber: 5, title: body.title, status: 'draft', mapping: body.copyFromVersionId === 'v3' ? [{ moduleId: 'm1', lessonIds: ['l1'] }] : [] };
        return { body: window.__newVersion };
      }],
      ['GET', '/syllabus-versions/v5', () => ({ body: window.__newVersion })],
      ['GET', '/syllabus-versions/v4', () => ({ body: window.__publishedSyllabus ?? { _id: 'v4', versionNumber: 4, title: 'Next syllabus', status: 'draft', hasPdf: Boolean(window.__uploadedPdf), mapping: [] } })],
      ['POST', '/syllabus-versions/v4/pdf', (filename) => {
        window.__uploadedPdf = filename;
        return { body: { _id: 'v4', hasPdf: true, pdfOriginalName: filename, pdfSize: 20 } };
      }],
      ['POST', '/syllabus-versions/v4/review', (body) => ({ body: { title: body.title, missionCoverage: { excludedMissionLevels: 0, affectedModules: [] } } })],
      ['POST', '/syllabus-versions/v4/publish', (body) => {
        window.__publishedSyllabus = { ...body, _id: 'v4', versionNumber: 4, status: 'current', hasPdf: true };
        return { body: window.__publishedSyllabus };
      }],
      ['GET', '/syllabus-versions/v3', () => ({ body: { _id: 'v3', versionNumber: 3, title: 'Official syllabus', status: 'current', mapping: [{ moduleId: 'm1', lessonIds: ['l1'] }] } })],
      ['GET', '/syllabus-versions/v3/pdf', () => ({ status: 404, body: { message: 'PDF not found' } })],
      ['GET', '/syllabus-versions/v2/pdf', (_body, calls) => {
        if (calls.filter((call) => call.path === '/syllabus-versions/v2/pdf').length === 1) {
          return { status: 500, body: { message: 'PDF temporarily unavailable' } };
        }
        const objects = [
          '<< /Type /Catalog /Pages 2 0 R >>',
          '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>',
          '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 240 240] /Resources << >> >>',
          '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 240 240] /Resources << >> >>',
        ];
        let pdf = '%PDF-1.4\n';
        const offsets = objects.map((object, index) => {
          const offset = pdf.length;
          pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
          return String(offset).padStart(10, '0') + ' 00000 n \n';
        });
        const xref = pdf.length;
        pdf += 'xref\n0 5\n0000000000 65535 f \n' + offsets.join('') + `trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
        window.__originalFixture = pdf;
        return { contentType: 'application/pdf', body: pdf };
      }],
      ['GET', '/terms', () => ({ body: [{
        _id: 't1', name: 'A.Y. 2026-2027', isCurrent: true,
        syllabus: window.__assignedSyllabus ?? { _id: 'v2', versionNumber: 2, title: 'Earlier syllabus' },
      }] })],
      ['PUT', '/terms/t1/syllabus', (body) => {
        if (body.syllabusVersionId !== 'v4') return { status: 400, body: {} };
        window.__assignedSyllabus = { _id: 'v4', versionNumber: 4, title: 'Next syllabus' };
        return { body: {} };
      }],
    ];
    const { page, errors } = await open('login', routes, { at: '/instructor/course-content', token: 'tok', width: 360 });
    try {
      const closeDialog = async () => {
        await page.click('[role="dialog"] button[aria-label="Close"]');
        await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
      };
      const css = ['components/common/common.css', 'components/common/syllabus.css', 'components/history/history.css'];
      await page.addStyleTag({ content: css.map((file) => fs.readFileSync(path.join(FRONTEND, 'src', file), 'utf8')).join('\n') });
      await waitText(page, 'v3.0 · Official syllabus');
      assert.match(await page.$eval('.course-syllabus', (card) => card.innerText), /1 module · 1 lesson/);
      assert.match(await page.$eval('.course-syllabus__meta [role="tooltip"]', (tooltip) => tooltip.textContent), /Historical lesson content is unavailable here/);
      assert.ok(await page.$('.module-grid .module-card__cover'));
      assert.deepEqual(await page.$$eval('.module-grid .syllabus-card-lessons li', (items) => items.map((item) => item.textContent)), ['First lesson']);
      await clickButton(page, 'View Syllabus');
      await waitText(page, 'No PDF available');
      assert.equal(await page.$('[role="dialog"] .syllabus-mapping'), null);
      await closeDialog();
      const selector = await page.$eval('.course-syllabus select', (element) => `#${CSS.escape(element.id)}`);
      await page.select(selector, '');
      assert.ok(await page.$('.module-grid .module-card__history'));
      assert.ok(await page.$('.module-grid [aria-label="Add module"]'));
      await clickButton(page, 'New Version');
      await page.waitForSelector('[role="dialog"] input');
      await page.type('[role="dialog"] input', 'Copied syllabus');
      await page.select('[role="dialog"] select', 'v3');
      await clickButton(page, 'Create draft');
      await page.waitForFunction(() => document.querySelector('.course-syllabus select').value === 'v5');
      await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
      assert.deepEqual(await page.$$eval('.module-grid .syllabus-card-lessons li', (items) => items.map((item) => item.textContent)), ['First lesson']);
      await clickButton(page, 'Version History');
      await waitText(page, 'v4.0 · Next syllabus');
      assert.equal(await page.$eval('[role="dialog"] h2', (heading) => heading.innerText), 'Version History');
      assert.equal(await page.$('[role="dialog"] [role="tablist"]'), null);
      await waitText(page, 'earlier.pdf');
      await page.evaluate(() => {
        const create = URL.createObjectURL;
        URL.createObjectURL = (blob) => { window.__viewerBlob = blob; return create(blob); };
      });
      await clickButton(page, 'View PDF');
      await waitText(page, 'PDF temporarily unavailable');
      await clickButton(page, 'Try again');
      await page.waitForSelector('iframe.syllabus-pdf__frame');
      assert.match(await page.$eval('iframe.syllabus-pdf__frame', (frame) => frame.getAttribute('src')), /^blob:.*#toolbar=1$/);
      assert.equal(await page.evaluate(async () => (await window.__viewerBlob.text()) === window.__originalFixture), true);
      assert.equal(await page.$eval('a[download]', (link) => link.download), 'AgriCore-Syllabus-v2.0.pdf');
      assert.ok(await page.evaluate(() => window.__calls.some((call) => call.path === '/syllabus-versions/v2/pdf' && call.authenticated)));
      if (await page.evaluate(() => document.fullscreenEnabled)) {
        await page.click('.syllabus-pdf button');
        await page.waitForFunction(() => document.fullscreenElement?.classList.contains('syllabus-pdf'));
        await page.click('.syllabus-pdf button');
        await page.waitForFunction(() => !document.fullscreenElement);
      }
      await closeDialog();
      await clickButton(page, 'Batch Assignments');
      await waitText(page, 'Assigned v2.0 · Earlier syllabus');
      await waitText(page, 'Assign v3.0');
      assert.equal(await page.$eval('[role="dialog"] h2', (heading) => heading.innerText), 'Batch Assignments');
      assert.equal(await page.$('[role="dialog"] [role="tablist"]'), null);
      assert.equal(await page.evaluate(() => document.querySelector('[role="dialog"]').scrollWidth <= document.querySelector('[role="dialog"]').clientWidth), true);
      await closeDialog();
      await clickButton(page, 'Version History');
      await waitText(page, 'v4.0 · Next syllabus');
      await page.evaluate(() => [...document.querySelectorAll('[role="dialog"] .terms-list__item')]
        .find((item) => item.innerText.includes('v4.0')).querySelector('button').click());
      await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
      assert.equal(await page.$eval('.course-syllabus select', (select) => select.value), 'v4');
      await clickButton(page, 'Edit Curriculum');
      await waitText(page, 'Course content mapping');
      await page.$eval('.syllabus-mapping legend input', (input) => input.click());
      assert.equal((await buttonLike(page, /^Review & Publish$/)).disabled, true);
      await page.click('[aria-label="Move Second lesson up"]');
      await page.$eval('input[type="file"]', (input) => {
        const picker = new DataTransfer();
        picker.items.add(new File(['%PDF-1.4 fixture'], 'official.pdf', { type: 'application/pdf' }));
        input.files = picker.files;
        input.dispatchEvent(new Event('change', { bubbles: true }));
      });
      await page.waitForFunction(() => [...document.querySelectorAll('button')].some((button) => button.textContent.trim() === 'Review & Publish' && !button.disabled));
      await clickButton(page, 'Review & Publish');
      await waitText(page, 'Publishing locks this curriculum mapping.');
      await clickButton(page, 'Publish version');
      await page.waitForFunction(() => document.querySelector('.course-syllabus__status .pill').innerText === 'Published');
      await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
      await clickButton(page, 'Batch Assignments');
      await waitText(page, 'Assign v4.0');
      await waitText(page, 'Assigned v2.0 · Earlier syllabus');
      const calls = await page.evaluate(() => window.__calls);
      assert.equal(calls.find((call) => call.path === '/syllabus-versions/v4/pdf').body, 'official.pdf');
      assert.deepEqual(calls.find((call) => call.path === '/syllabus-versions/v4/publish').body.mapping, [{ moduleId: 'm1', lessonIds: ['l2', 'l1'] }]);
      assert.equal(calls.find((call) => call.path === '/syllabus-versions/v4/publish').body.mappingOrder, 'custom');
      assert.ok(!calls.some((call) => call.method === 'PUT' && call.path === '/terms/t1/syllabus'));
      await clickButton(page, 'Assign v4.0');
      await waitText(page, 'Assigned v4.0 · Next syllabus');
      assert.deepEqual(errors, []);
    } finally {
      await page.close();
    }
  });
});

describe('instructor sign up messages', { skip: !CHROME && 'Chrome not found' }, () => {
  const answers = [];
  const routes = [
    ['GET', '/sections/options', () => ({ status: 200, body: [] })],
    ['POST', '/auth/register', (body) => (body.email === 'taken@gmail.com'
      ? { status: 409, body: { message: 'An account with this email already exists. Try logging in or use Forgot password.', code: 'email_taken' } }
      : body.email === 'many@gmail.com'
        ? { status: 429, body: { message: 'slow down', code: 'rate_limited' } }
        : { status: 502, body: { message: 'The email could not be sent. Please try again shortly.' } })],
  ];

  test('each problem under its own field, focus on the first, cleared once fixed; server answers in plain words', async () => {
    const { page, errors } = await open('register', routes);
    await page.waitForFunction(() => document.body.innerText.includes('Select account type'));
    const type = (field, text) => page.type(`[data-field="${field}"]`, text);
    const retype = async (field, text) => {
      await page.focus(`[data-field="${field}"]`);
      await page.keyboard.down('Control');
      await page.keyboard.press('KeyA');
      await page.keyboard.up('Control');
      await page.keyboard.press('Backspace');
      await type(field, text);
    };
    /** The message under one field, or ''. */
    const under = (field) => page.$eval(`[data-field="${field}"]`, (el) => el.closest('.field').querySelector('.field__error')?.textContent.trim() ?? '');
    await page.select('[data-field="accountType"]', 'instructor');
    await page.waitForFunction(() => document.body.innerText.includes('program head will review'));
    await type('email', 'maria@');
    await type('password', 'abc');
    await type('confirmPassword', 'abd');
    await clickButton(page, 'Create account');
    await page.waitForSelector('.field__error');
    assert.equal(await under('firstName'), 'Please enter your full name.');
    assert.equal(await under('lastName'), 'Please enter your full name.');
    assert.equal(await under('email'), 'Please enter a valid email, for example name@gmail.com.');
    assert.match(await under('password'), /Use at least 8 characters\. Add at least one number\./);
    assert.equal(await under('confirmPassword'), 'The passwords do not match.');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.field), 'firstName');
    assert.ok(await page.$('.field__error svg'), 'a mark, not color alone');
    assert.equal(await page.evaluate(() => window.__calls.filter((c) => c.path === '/auth/register').length), 0);

    // Each message goes away as soon as its field is fixed, and what was typed stays.
    await type('firstName', 'Maria');
    assert.equal(await under('firstName'), '');
    assert.equal(await under('lastName'), 'Please enter your full name.');
    await type('lastName', 'Santos');
    await type('email', 'gmail.com');
    assert.equal(await under('email'), '');
    await retype('password', 'my rice field 2026');
    assert.equal(await under('password'), '');
    await retype('confirmPassword', 'my rice field 2026');
    assert.equal(await under('confirmPassword'), '');
    await page.click('.terms-check input');

    await retype('email', 'taken@gmail.com');
    await clickButton(page, 'Create account');
    await waitText(page, 'An account with this email already exists.');
    assert.match(await under('email'), /^An account with this email already exists\. Try logging in or use Forgot password\.$/);
    assert.equal(await page.$eval('[data-field="firstName"]', (el) => el.value), 'Maria', 'kept');

    // The form is cleared only after success, so the same values are used again.
    await retype('email', 'many@gmail.com');
    assert.equal(await under('email'), '');
    await clickButton(page, 'Create account');
    await waitText(page, 'Too many tries. Please wait a few minutes and try again.');
    await retype('email', 'broken@gmail.com');
    await clickButton(page, 'Create account');
    await waitText(page, 'Something went wrong. Please try again.');
    assert.deepEqual(errors.filter((e) => !/409|429|502/.test(String(e))), []);
    await page.close();
  });
});
