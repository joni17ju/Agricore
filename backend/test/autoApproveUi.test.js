/**
 * "Approve students automatically" in the browser (headless Chrome, the API
 * stubbed): the switch on the instructor's section card with a visible On or
 * Off label and a 48px target, the state chip, and the student's "Your account
 * is ready." screen whose Log in button fills in the email. Nothing scrolls
 * sideways at 360px. Set AUTO_SHOTS to a folder to save screenshots (never
 * committed). Skipped (not failed) on a machine without Chrome.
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

let browser;
let bundle;

// Absolute paths: the cache folder may sit behind a node_modules link.
const SRC = FRONTEND.replace(/\\/g, '/') + '/src';
const ENTRY = `import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '${SRC}/context/AuthContext.jsx';
import { ToastProvider } from '${SRC}/context/ToastContext.jsx';
import AuthPanel from '${SRC}/components/auth/AuthPanel.jsx';
import SectionsPage from '${SRC}/pages/instructor/SectionsPage.jsx';

function Register() {
  const [view, setView] = useState('register');
  return <AuthPanel view={view} onChangeView={setView} />;
}
const VIEWS = { register: Register, sections: SectionsPage };
window.__mount = (name, path = '/') => {
  const View = VIEWS[name];
  createRoot(document.getElementById('root')).render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <ToastProvider>
          <Routes><Route path="*" element={<View />} /></Routes>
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
  const entry = path.join(dir, 'auto-approve-entry.jsx');
  fs.writeFileSync(entry, ENTRY);
  const out = path.join(os.tmpdir(), `agricore-auto-approve-${process.pid}.js`);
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
  const puppeteer = createRequire(path.join(FRONTEND, 'package.json'))('puppeteer-core');
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
});
after(async () => {
  await browser?.close();
});

/**
 * A page with the app mounted and the API answered by `routes`:
 * [method, path regex source, handler(body, calls) -> { status, body }].
 */
async function open(view, routes, { path: at = '/', token = null, width = 1024, height = 900 } = {}) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewport({ width, height });
  // A real origin (served from memory, nothing on the network), so storage works.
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
    window.__copied = [];
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__copied.push(t); } }, configurable: true });
    // eslint-disable-next-line no-new-func
    const routes = new Function(`return ${routesSource}`)();
    window.fetch = async (url, options = {}) => {
      const u = new URL(url);
      const method = (options.method ?? 'GET').toUpperCase();
      const body = options.body ? JSON.parse(options.body) : null;
      window.__calls.push({ method, path: u.pathname.replace(/^\/api/, ''), search: u.search, body });
      const route = routes.find(([m, re]) => m === method && new RegExp(`^${re}$`).test(u.pathname.replace(/^\/api/, '')));
      const answer = route ? route[2](body, window.__calls) : { status: 404, body: { message: 'not stubbed' } };
      return new Response(JSON.stringify(answer.body), { status: answer.status ?? 200, headers: { 'Content-Type': 'application/json' } });
    };
  }, `[${routes.map(([m, re, fn]) => `[${JSON.stringify(m)}, ${JSON.stringify(re)}, ${fn.toString()}]`).join(',')}]`, token);
  await page.addScriptTag({ content: bundle });
  await page.evaluate((v, p) => window.__mount(v, p), view, at);
  return { page, errors };
}

const textOf = (page) => page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
const waitText = async (page, text, timeout = 5000) => { try { await page.waitForFunction((t) => document.body.innerText.replace(/\s+/g, ' ').includes(t), { timeout }, text); } catch (e) { throw new Error(`no "${text}" in: ${(await textOf(page)).slice(0, 400)}`); } };
/** The form control whose label starts with `label` (within `scope`, default the page). */
async function field(page, label, scope = 'body') {
  const handle = await page.evaluateHandle((l, s) => {
    const root = document.querySelector(s);
    const found = [...root.querySelectorAll('label')].find((el) => el.textContent.replace(/\s*\*\s*$/, '').trim().startsWith(l));
    return found ? document.getElementById(found.htmlFor) : null;
  }, label, scope);
  const el = handle.asElement();
  assert.ok(el, `field "${label}"`);
  return el;
}
const clickButton = (page, name, scope = 'body') => page.evaluate((n, s) => {
  const b = [...document.querySelector(s).querySelectorAll('button')].find((x) => x.textContent.replace(/\s+/g, ' ').trim() === n || x.getAttribute('aria-label') === n);
  if (!b) throw new Error(`no button ${n}`);
  b.click();
}, name, scope);
const buttonState = (page, name) => page.evaluate((n) => {
  const b = [...document.querySelectorAll('button')].find((x) => x.textContent.replace(/\s+/g, ' ').trim() === n);
  return b ? { disabled: b.disabled } : null;
}, name);

const SHOTS = process.env.AUTO_SHOTS;
/** The app's real styles, so sizes and screenshots are true (the bundle leaves CSS out). */
const STYLES = ['styles/tokens.css', 'styles/base.css', 'components/common/common.css', 'components/instructor/instructor.css', 'pages/landing.css']
  .map((file) => path.join(FRONTEND, 'src', file)).filter((file) => fs.existsSync(file)).map((file) => fs.readFileSync(file, 'utf8')).join('\n');
const styled = async (page) => { await page.addStyleTag({ content: STYLES }); };
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: true }); };
const SECTIONS = () => ({ status: 200, body: [{ _id: 'secA', sectionName: 'BSA 1-A', instructorName: 'Prof. Ana Reyes' }] });
const ME = () => ({ status: 200, body: { user: { _id: 'inst1', role: 'instructor', status: 'active', firstName: 'Ana', lastName: 'Reyes', email: 'ana@example.test', assignedSectionIds: ['secA', 'secB'] } } });
const MINE = (_b, calls) => {
  const on = calls.filter((c) => c.path === '/sections/secA/auto-approve').map((c) => c.body.autoApproveStudents).pop() ?? false;
  return { status: 200, body: [
    { _id: 'secA', sectionName: 'BSA 1-A', isOpen: true, isTemporary: false, studentCount: 30, activeStudentCount: 30, pendingCount: 0, autoApproveStudents: on, schoolYear: { name: 'A.Y. 2026-2027', isCurrent: true } },
    { _id: 'secB', sectionName: 'BSA 1-B', isOpen: true, isTemporary: false, studentCount: 2, activeStudentCount: 2, pendingCount: 1, autoApproveStudents: true, requireSectionPassword: false, schoolYear: { name: 'A.Y. 2026-2027', isCurrent: true } },
  ] };
};

async function fillStudent(page) {
  await (await field(page, 'First name')).type('Rosa');
  await (await field(page, 'Last name')).type('Lim');
  await (await field(page, 'Email address')).type('rosa@dorsu.edu.ph');
  await (await field(page, 'Account type')).select('student');
  await waitText(page, 'School ID number');
  await (await field(page, 'School ID number')).type('2026-1001');
  await (await field(page, 'Section')).select('secA');
  await (await field(page, 'Password')).type('my rice field 2026');
  await (await field(page, 'Confirm password')).type('my rice field 2026');
  await page.click('.terms-check input');
  await waitText(page, 'Ask your instructor for this password.');
  await (await field(page, 'Section password', 'form.login-form')).type('Rice-field');
}

describe('approve students automatically (browser)', { skip: !CHROME && 'Chrome not found' }, () => {
  for (const width of [360, 1366]) {
    test(`the section switch at ${width}px`, async () => {
      const { page, errors } = await open('sections', [
        ['GET', '/auth/me', ME],
        ['GET', '/sections/mine', MINE],
        ['PUT', '/sections/secA/auto-approve', (body) => ({ status: 200, body: { _id: 'secA', autoApproveStudents: body.autoApproveStudents } })],
        ['GET', '/sections/unassigned', () => ({ status: 200, body: [] })],
        ['GET', '/sections', () => ({ status: 200, body: [] })],
        ['GET', '/users', () => ({ status: 200, body: [] })],
      ], { token: 'test-token', width });
      await styled(page);
      await waitText(page, 'Approve students automatically');
      const read = () => page.evaluate(() => [...document.querySelectorAll('[role="switch"]')].map((b) => ({ checked: b.getAttribute('aria-checked'), text: b.innerText.replace(/\s+/g, ' ').trim(), h: b.getBoundingClientRect().height })));
      let state = (await read()).filter((x) => x.text.startsWith('Approve'));
      const all = await read();
      assert.deepEqual(all.filter((x) => x.text.startsWith('Require')).map((x) => [x.checked, x.text]), [['true', 'Require a section password On'], ['false', 'Require a section password Off']]);
      assert.ok(all.every((x) => x.h >= 48), 'every switch is a 48px target');
      assert.deepEqual(state.map((s) => [s.checked, s.text]), [['false', 'Approve students automatically Off'], ['true', 'Approve students automatically On']]);
      assert.ok(state.every((s) => s.h >= 48), 'a 48px target');
      const text = await textOf(page);
      assert.ok(text.includes('Students who enter the correct section password join right away. Turn this off to approve each student yourself.'));
      assert.ok(text.includes('You approve each student') && text.includes('Auto approve on'), 'the state chips');
      await page.click('[role="switch"][aria-checked="false"]');
      await page.waitForFunction(() => document.querySelectorAll('[role="switch"][aria-checked="true"]').length === 3);
      const calls = await page.evaluate(() => window.__calls.filter((c) => c.method === 'PUT'));
      assert.deepEqual(calls.map((c) => [c.path, c.body]), [['/sections/secA/auto-approve', { autoApproveStudents: true }]]);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, 'nothing scrolls sideways');
      await shot(page, `switch-${width}`);
      assert.deepEqual(errors, []);
      await page.close();
    });

    test(`"Your account is ready." and Log in with the email filled in at ${width}px`, async () => {
      const { page, errors } = await open('register', [
        ['GET', '/sections/options', SECTIONS],
        ['POST', '/auth/register', () => ({ status: 201, body: { requiresApproval: false, accountReady: true, token: null, user: { _id: 'u1', status: 'active', email: 'rosa@dorsu.edu.ph' } } })],
      ], { width });
      await waitText(page, 'Select account type');
      await fillStudent(page);
      await clickButton(page, 'Create account');
      await waitText(page, 'Your account is ready.');
      const text = await textOf(page);
      assert.ok(text.includes('You joined BSA 1-A'), text);
      assert.ok(!text.includes('Request sent'));
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, 'nothing scrolls sideways');
      await styled(page);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, 'nothing scrolls sideways (styled)');
      await shot(page, `ready-${width}`);
      await clickButton(page, 'Log in');
      await waitText(page, 'Forgot');
      const filled = await page.evaluate(() => [...document.querySelectorAll('input')].map((i) => i.value));
      assert.ok(filled.includes('rosa@dorsu.edu.ph'), filled.join('|'));
      assert.deepEqual(errors, []);
      await page.close();
    });
  }

  test('a section with no password needed: no box, nothing sent', async () => {
    const { page } = await open('register', [
      ['GET', '/sections/options', () => ({ status: 200, body: [{ _id: 'secA', sectionName: 'BSA 1-A', instructorName: 'Prof. Ana Reyes', requiresPassword: false }] })],
      ['POST', '/auth/register', () => ({ status: 201, body: { requiresApproval: true, token: null, user: { _id: 'u1', status: 'pending' } } })],
    ], { width: 360 });
    await waitText(page, 'Select account type');
    await (await field(page, 'First name')).type('Rosa');
    await (await field(page, 'Last name')).type('Lim');
    await (await field(page, 'Email address')).type('rosa@dorsu.edu.ph');
    await (await field(page, 'Account type')).select('student');
    await waitText(page, 'School ID number');
    await (await field(page, 'School ID number')).type('2026-1001');
    await (await field(page, 'Section')).select('secA');
    await (await field(page, 'Password')).type('my rice field 2026');
    await (await field(page, 'Confirm password')).type('my rice field 2026');
    await page.click('.terms-check input');
    assert.ok(!(await textOf(page)).includes('Ask your instructor for this password.'), 'no section password box');
    await clickButton(page, 'Create account');
    await waitText(page, 'Request sent');
    const sentBody = await page.evaluate(() => window.__calls.find((c) => c.path === '/auth/register').body);
    assert.ok(!sentBody.sectionPassword, 'no section password sent');
    await page.close();
  });

  test('the waiting screen stays when the section is not auto approved', async () => {
    const { page } = await open('register', [
      ['GET', '/sections/options', SECTIONS],
      ['POST', '/auth/register', () => ({ status: 201, body: { requiresApproval: true, token: null, user: { _id: 'u1', status: 'pending' } } })],
    ]);
    await waitText(page, 'Select account type');
    await fillStudent(page);
    await clickButton(page, 'Create account');
    await waitText(page, 'Request sent');
    assert.ok(!(await textOf(page)).includes('Your account is ready'));
    await page.close();
  });
});
