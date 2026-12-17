/**
 * The section password screens, rendered for real in headless Chrome (the
 * React components built with the frontend's own bundler, the API stubbed):
 *
 * - student registration, option 1 (the "Section password" box under the
 *   section) and option 2 (the dialog when the box is empty or the password
 *   is wrong), with the same server answer; Esc and the focus trap;
 * - no open sections: a plain message and Register disabled;
 * - Account Requests per section: the first section with requests is shown,
 *   "All my sections" shows the section on every request, Approve all asks
 *   first and approves only the section shown;
 * - My sections: open or closed, Change password, Copy join instructions, and
 *   Create section refuses to send without a section password;
 * - the roster has no "Add student" and no "Edit" any more;
 * - every section in the register list ("(not open yet)" when closed), the
 *   claimable section names, the temporary password banner, Claim, and the
 *   section password Generate button (360 px and wider, icon only below).
 *
 * Skipped (not failed) on a machine without Chrome.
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

const ENTRY = `import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../../../src/context/AuthContext.jsx';
import { ToastProvider } from '../../../src/context/ToastContext.jsx';
import AuthPanel from '../../../src/components/auth/AuthPanel.jsx';
import AccountRequestsPage from '../../../src/pages/instructor/AccountRequestsPage.jsx';
import SectionsPage from '../../../src/pages/instructor/SectionsPage.jsx';

function Register() {
  const [view, setView] = useState('register');
  return <AuthPanel view={view} onChangeView={setView} />;
}
const VIEWS = { register: Register, requests: AccountRequestsPage, sections: SectionsPage };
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
  const entry = path.join(dir, 'section-passwords-entry.jsx');
  fs.writeFileSync(entry, ENTRY);
  const out = path.join(os.tmpdir(), `agricore-section-passwords-${process.pid}.js`);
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
const waitText = (page, text, timeout = 5000) => page.waitForFunction((t) => document.body.innerText.replace(/\s+/g, ' ').includes(t), { timeout }, text);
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

const SECTIONS = () => ({ status: 200, body: [{ _id: 'secA', sectionName: 'Test A', instructorName: 'Prof. Ana Reyes' }, { _id: 'secB', sectionName: 'Test B', instructorName: null }] });
const ME = () => ({ status: 200, body: { user: { _id: 'inst1', role: 'instructor', status: 'active', firstName: 'Ana', lastName: 'Reyes', email: 'ana@example.test', assignedSectionIds: ['secA', 'secB'] } } });

async function fillStudent(page) {
  await (await field(page, 'First name')).type('Rosa');
  await (await field(page, 'Last name')).type('Lim');
  await (await field(page, 'Email address')).type('rosa@example.test');
  await (await field(page, 'Account type')).select('student');
  await waitText(page, 'School ID number');
  await (await field(page, 'School ID number')).type('2025-1001');
  await (await field(page, 'Section')).select('secA');
  await (await field(page, 'Password')).type('my rice field 2026');
  await (await field(page, 'Confirm password')).type('my rice field 2026');
  await page.click('.terms-check input');
}

describe('student registration with a section password', { skip: !CHROME && 'Chrome not found' }, () => {
  test('option 1: the box appears under the chosen section; a wrong password opens the dialog; the right one sends the request', async () => {
    const { page, errors } = await open('register', [
      ['GET', '/sections/options', SECTIONS],
      ['POST', '/auth/register', (body) => (body.sectionPassword === 'Rice-field'
        ? { status: 201, body: { requiresApproval: true, token: null, user: { _id: 'u1', status: 'pending' } } }
        : { status: 400, body: { message: 'That section password is not correct.', code: 'section_password_wrong' } })],
    ]);
    await waitText(page, 'Select account type');
    await (await field(page, 'Account type')).select('student');
    await waitText(page, 'Select your section');
    assert.ok(!(await textOf(page)).includes('Section password'), 'no box before a section is chosen');
    const options = await page.evaluate(() => [...document.querySelectorAll('select option')].map((o) => o.textContent));
    assert.ok(options.includes('Test A (Prof. Ana Reyes)') && options.includes('Test B'), options.join('|'));
    await fillStudent(page);
    await waitText(page, 'Ask your instructor for this password.');
    const box = await field(page, 'Section password', 'form.login-form');
    assert.equal(await box.evaluate((el) => el.type), 'password');
    assert.ok(await page.evaluate(() => [...document.querySelectorAll('form.login-form label')].some((l) => /^Section password\s*\*$/.test(l.textContent.trim()))), 'label "Section password *"');
    assert.ok(await box.evaluate((el) => el.parentElement.querySelector('button[aria-label="Show password"]') !== null), 'show or hide eye button');

    await box.type('wrong-one');
    await clickButton(page, 'Create account');
    await waitText(page, 'Enter the password for Test A');
    const dialog = '[role="dialog"]';
    assert.ok((await textOf(page)).includes('That section password is not correct.'));
    const calls = await page.evaluate(() => window.__calls.filter((c) => c.path === '/auth/register'));
    assert.equal(calls.length, 1);
    assert.equal(calls[0].body.sectionPassword, 'wrong-one');
    assert.equal(calls[0].search, '', 'never in the address');

    await (await field(page, 'Section password', dialog)).type('Rice-field');
    await clickButton(page, 'Join', dialog);
    await waitText(page, 'Request sent. Your instructor for Test A will approve your account.');
    assert.ok(!(await page.evaluate(() => JSON.stringify(localStorage) + JSON.stringify(sessionStorage) + location.href)).includes('Rice-field'), 'not stored, not in the URL');
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('option 2: an empty box opens the dialog without sending; Esc closes it; Tab stays inside; Join with the right password works', async () => {
    const { page, errors } = await open('register', [
      ['GET', '/sections/options', SECTIONS],
      ['POST', '/auth/register', (body) => (body.sectionPassword === 'Rice-field'
        ? { status: 201, body: { requiresApproval: true, token: null, user: { _id: 'u1', status: 'pending' } } }
        : { status: 400, body: { message: 'That section password is not correct.', code: 'section_password_wrong' } })],
    ]);
    await fillStudent(page);
    await clickButton(page, 'Create account');
    await waitText(page, 'Enter the password for Test A');
    assert.equal(await page.evaluate(() => window.__calls.filter((c) => c.path === '/auth/register').length), 0, 'nothing sent yet');
    assert.ok((await textOf(page)).includes('Ask your instructor for this password.'));
    // Focus starts in the dialog's password box; Tab never leaves the dialog.
    await page.waitForFunction(() => document.activeElement?.closest('[role="dialog"]') && document.activeElement.type === 'password');
    for (let i = 0; i < 8; i += 1) {
      await page.keyboard.press('Tab');
      assert.ok(await page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]'))), `tab ${i} stays inside`);
    }
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
    assert.ok((await textOf(page)).includes('Create account'), 'the form is still there');

    await clickButton(page, 'Create account');
    await waitText(page, 'Enter the password for Test A');
    // A wrong password in the dialog: same server check, same text, the dialog stays.
    await (await field(page, 'Section password', '[role="dialog"]')).type('nope-nope');
    await clickButton(page, 'Join', '[role="dialog"]');
    await waitText(page, 'That section password is not correct.');
    await (await field(page, 'Section password', '[role="dialog"]')).type('Rice-field');
    await page.keyboard.press('Enter');
    await waitText(page, 'Request sent. Your instructor for Test A will approve your account.');
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('with no open section: a plain message and Register disabled', async () => {
    const { page } = await open('register', [['GET', '/sections/options', () => ({ status: 200, body: [] })]]);
    await waitText(page, 'Select account type');
    await fillStudent(page).catch(() => {});
    await waitText(page, 'No sections are open yet. Please ask your instructor.');
    assert.deepEqual(await buttonState(page, 'Create account'), { disabled: true });
    await page.close();
  });
});

const clearField = async (page, label) => {
  await (await field(page, label)).focus();
  await page.keyboard.down('Control');
  await page.keyboard.press('KeyA');
  await page.keyboard.up('Control');
  await page.keyboard.press('Backspace');
};

/** The labels shown in the register form, in screen order. */
const shownLabels = (page) => page.evaluate(() => [...document.querySelectorAll('form.login-form label')]
  .filter((l) => l.offsetParent !== null)
  .map((l) => l.textContent.replace(/\s*\*\s*$/, '').replace(/\s+/g, ' ').trim())
  .map((t) => (t.startsWith('I have read and agree') ? 'terms' : t)));

describe('the register form, step by step by account type', { skip: !CHROME && 'Chrome not found' }, () => {
  const routes = (onRegister) => [
    ['GET', '/sections/options', SECTIONS],
    ['POST', '/auth/register', onRegister ?? (() => ({ status: 201, body: { verificationRequired: true, email: 'm***@example.test', cooldownSeconds: 60, token: null } }))],
  ];

  test('at first only the name, email and account type; Create account disabled with a hint', async () => {
    const { page, errors } = await open('register', routes());
    await waitText(page, 'Select account type');
    assert.deepEqual(await shownLabels(page), ['First name', 'Last name', 'Email address', 'Account type']);
    assert.deepEqual(await buttonState(page, 'Create account'), { disabled: true });
    assert.ok((await textOf(page)).includes('Choose an account type to continue.'));
    const select = await field(page, 'Account type');
    const info = await select.evaluate((el) => ({
      tag: el.tagName,
      value: el.value,
      options: [...el.options].map((o) => o.textContent),
      expanded: el.getAttribute('aria-expanded'),
      controls: el.getAttribute('aria-controls'),
      placeholderColor: getComputedStyle(el).color,
    }));
    assert.equal(info.tag, 'SELECT', 'a real select');
    assert.equal(info.value, '');
    assert.deepEqual(info.options, ['Select account type', 'Student', 'Instructor']);
    assert.equal(info.expanded, 'false');
    assert.ok(await page.evaluate((id) => document.getElementById(id)?.hidden === true, info.controls), 'the area exists and is hidden');
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('student: school ID, section, then the section password only after a section, then password, confirm, terms', async () => {
    const { page, errors } = await open('register', routes());
    await waitText(page, 'Select account type');
    await (await field(page, 'Account type')).select('student');
    await waitText(page, 'Student fields shown');
    assert.deepEqual(await shownLabels(page), ['First name', 'Last name', 'Email address', 'Account type', 'School ID number', 'Section', 'Password', 'Confirm password', 'terms']);
    assert.equal(await (await field(page, 'Account type')).evaluate((el) => el.getAttribute('aria-expanded')), 'true');
    assert.ok((await textOf(page)).includes('Format: YYYY-NNNN'));
    await (await field(page, 'Section')).select('secB');
    await waitText(page, 'Ask your instructor for this password.');
    assert.deepEqual(await shownLabels(page), ['First name', 'Last name', 'Email address', 'Account type', 'School ID number', 'Section', 'Section password', 'Password', 'Confirm password', 'terms']);
    assert.deepEqual(await buttonState(page, 'Create account'), { disabled: false });
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('instructor: "Your first section" with name and two section passwords, then password, confirm, terms; then the email code screen', async () => {
    const { page, errors } = await open('register', routes());
    await waitText(page, 'Select account type');
    await (await field(page, 'First name')).type('Maria');
    await (await field(page, 'Last name')).type('Santos');
    await (await field(page, 'Email address')).type('maria@example.test');
    await (await field(page, 'Account type')).select('instructor');
    await waitText(page, 'Instructor fields shown');
    assert.deepEqual(await shownLabels(page), ['First name', 'Last name', 'Email address', 'Account type', 'Section name', 'Section password', 'Confirm section password', 'Instructor access code', 'Password', 'Confirm password', 'terms']);
    const text = await textOf(page);
    assert.ok(text.includes('Your first section'));
    assert.ok(text.includes('Students will type this to join your section. Share it only with your class.'));
    assert.ok(!text.includes('School ID number'));
    await (await field(page, 'Section name')).type('BSA 4-A');
    await (await field(page, 'Section password')).type('Corn field 44');
    await (await field(page, 'Confirm section password')).type('Corn field 44');
    await (await field(page, 'Instructor access code')).type('ABCDEFGH');
    await (await field(page, 'Password')).type('my rice field 2026');
    await (await field(page, 'Confirm password')).type('my rice field 2026');
    await page.click('.terms-check input');
    await clickButton(page, 'Create account');
    await waitText(page, 'We sent a 6-digit code to m***@example.test');
    assert.ok(!(await textOf(page)).includes('approval by the school'));
    const [call] = await page.evaluate(() => window.__calls.filter((c) => c.path === '/auth/register'));
    assert.equal(call.body.role, 'instructor');
    assert.equal(call.body.sectionName, 'BSA 4-A');
    assert.equal(call.body.instructorAccessCode, 'ABCDEFGH');
    assert.equal(call.body.sectionPassword, 'Corn field 44');
    assert.equal(call.body.confirmSectionPassword, 'Corn field 44');
    assert.equal(call.body.sectionId, null);
    assert.equal(call.body.schoolId, null);
    assert.ok(!(await page.evaluate(() => JSON.stringify(localStorage) + JSON.stringify(sessionStorage) + location.href)).includes('Corn field 44'));
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('switching the type keeps name, email and passwords, and clears the section fields', async () => {
    const { page, errors } = await open('register', routes());
    await fillStudent(page);
    await (await field(page, 'Section password', 'form.login-form')).type('Rice-field');
    await (await field(page, 'Account type')).select('instructor');
    await waitText(page, 'Your first section');
    await (await field(page, 'Section name')).type('BSA 4-B');
    await (await field(page, 'Section password')).type('Corn field 44');
    await (await field(page, 'Account type')).select('student');
    await waitText(page, 'School ID number');
    const values = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('form.login-form label')]
      .filter((l) => l.offsetParent !== null && l.htmlFor)
      .map((l) => [l.textContent.replace(/\s*\*\s*$/, '').trim(), document.getElementById(l.htmlFor).value])));
    assert.equal(values['First name'], 'Rosa');
    assert.equal(values['Last name'], 'Lim');
    assert.equal(values['Email address'], 'rosa@example.test');
    assert.equal(values.Password, 'my rice field 2026');
    assert.equal(values['Confirm password'], 'my rice field 2026');
    assert.equal(values['School ID number'], '', 'student-only field cleared');
    assert.equal(values.Section, '', 'section cleared');
    assert.ok(!('Section password' in values), 'no section password box until a section is chosen again');
    await (await field(page, 'Section')).select('secA');
    assert.equal(await (await field(page, 'Section password', 'form.login-form')).evaluate((el) => el.value), '', 'section password cleared');
    await (await field(page, 'Account type')).select('instructor');
    await waitText(page, 'Your first section');
    assert.equal(await (await field(page, 'Section name')).evaluate((el) => el.value), '');
    assert.equal(await (await field(page, 'Section password')).evaluate((el) => el.value), '');
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('Enter before a type is chosen does not send: "Choose an account type." under the select, with focus there', async () => {
    const { page, errors } = await open('register', routes());
    await waitText(page, 'Select account type');
    await (await field(page, 'First name')).type('Rosa');
    await page.keyboard.press('Enter');
    await waitText(page, 'Choose an account type.');
    const state = await page.evaluate(() => {
      const select = document.activeElement;
      const described = (select.getAttribute('aria-describedby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent);
      return { focused: select.tagName, invalid: select.getAttribute('aria-invalid'), described };
    });
    assert.equal(state.focused, 'SELECT');
    assert.equal(state.invalid, 'true');
    assert.ok(state.described.includes('Choose an account type.'), 'the error is linked with aria-describedby');
    assert.equal(await page.evaluate(() => window.__calls.filter((c) => c.path === '/auth/register').length), 0);
    // The keyboard alone: choose the type with the arrow keys, then Tab into the new fields.
    await page.keyboard.press('ArrowDown');
    await waitText(page, 'Student fields shown');
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.closest('.field')?.querySelector('label')?.textContent.replace(/\s*\*$/, '').trim()), 'School ID number');
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('the first problem is shown under its field, focused and scrolled into view; nothing is sent', async () => {
    const { page, errors } = await open('register', routes(), { width: 390, height: 640 });
    await fillStudent(page);
    await clearField(page, 'School ID number');
    await (await field(page, 'School ID number')).type('2025-1');
    await clickButton(page, 'Create account');
    await waitText(page, 'School ID number must be in the format');
    const state = await page.evaluate(() => {
      const el = document.activeElement;
      const r = el.getBoundingClientRect();
      return { label: el.closest('.field')?.querySelector('label')?.textContent.replace(/\s*\*$/, '').trim(), inView: r.top >= 0 && r.bottom <= window.innerHeight };
    });
    assert.deepEqual(state, { label: 'School ID number', inView: true });
    assert.equal(await page.evaluate(() => window.__calls.filter((c) => c.path === '/auth/register').length), 0);
    // Terms not ticked: the terms message, on the checkbox.
    await clearField(page, 'School ID number');
    await (await field(page, 'School ID number')).type('2025-1001');
    await page.click('.terms-check input');
    await clickButton(page, 'Create account');
    await waitText(page, 'Please agree to the Terms and Conditions');
    assert.equal(await page.evaluate(() => document.activeElement.type), 'checkbox');
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('the server refusing the account type shows the message under the select', async () => {
    const { page } = await open('register', routes(() => ({ status: 400, body: { message: 'Choose an account type.', code: 'account_type_required' } })));
    await fillStudent(page);
    await (await field(page, 'Section password', 'form.login-form')).type('Rice-field');
    await clickButton(page, 'Create account');
    await waitText(page, 'Choose an account type.');
    assert.equal(await page.evaluate(() => document.activeElement.tagName), 'SELECT');
    await page.close();
  });
});

describe('account requests by section', { skip: !CHROME && 'Chrome not found' }, () => {
  const DATA = () => ({
    status: 200,
    body: {
      sections: [{ _id: 'secA', sectionName: 'Test A', pendingCount: 0 }, { _id: 'secB', sectionName: 'Test B', pendingCount: 2 }],
      unassigned: { pendingCount: 1 },
      requests: [
        { _id: 'r1', firstName: 'Rosa', lastName: 'Lim', email: 'rosa@example.test', schoolId: '2025-1001', sectionId: 'secB', sectionName: 'Test B', unassigned: false, createdAt: '2026-12-01T00:00:00Z' },
        { _id: 'r2', firstName: 'Leo', lastName: 'Cruz', email: 'leo@example.test', schoolId: '2025-1002', sectionId: 'secB', sectionName: 'Test B', unassigned: false, createdAt: '2026-12-02T00:00:00Z' },
        { _id: 'r3', firstName: 'Mia', lastName: 'Tan', email: 'mia@example.test', schoolId: '2025-1003', sectionId: 'secX', sectionName: 'Old C', unassigned: true, createdAt: '2026-12-03T00:00:00Z' },
      ],
    },
  });

  test('opens on the first section with requests; All my sections shows each section; Approve all confirms and approves only that section', async () => {
    const { page, errors } = await open('requests', [
      ['GET', '/auth/me', ME],
      ['GET', '/account-requests', DATA],
      ['GET', '/sections/mine', () => ({ status: 200, body: [] })],
      ['POST', '/account-requests/approve-all', () => ({ status: 200, body: { approved: 2 } })],
    ], { token: 'test-token' });
    await waitText(page, 'Approve all (2)');
    const pressed = await page.evaluate(() => [...document.querySelectorAll('.request-view')].map((b) => [b.textContent.replace(/\s+/g, ' ').trim(), b.getAttribute('aria-pressed')]));
    assert.deepEqual(pressed, [['Test A0', 'false'], ['Test B2', 'true'], ['Unassigned1', 'false'], ['All my sections3', 'false']]);
    let text = await textOf(page);
    assert.ok(text.includes('Rosa Lim') && text.includes('Leo Cruz') && !text.includes('Mia Tan'));

    await clickButton(page, 'All my sections3');
    await waitText(page, 'Mia Tan');
    text = await textOf(page);
    assert.ok(text.includes('Old C (unassigned)') && text.includes('Test B'));
    assert.ok(!text.includes('Approve all'), 'Approve all is for one section at a time');

    await clickButton(page, 'Test B2');
    await clickButton(page, 'Approve all (2)');
    await waitText(page, 'Approve all requests for Test B?');
    assert.equal(await page.evaluate(() => window.__calls.filter((c) => c.method === 'POST').length), 0, 'asks first');
    await clickButton(page, 'Approve all', '[role="dialog"]');
    await page.waitForFunction(() => window.__calls.some((c) => c.path === '/account-requests/approve-all'));
    const call = await page.evaluate(() => window.__calls.find((c) => c.path === '/account-requests/approve-all'));
    assert.deepEqual(call.body, { sectionId: 'secB' });
    assert.deepEqual(errors, []);
    await page.close();
  });
});

describe('My sections', { skip: !CHROME && 'Chrome not found' }, () => {
  const MINE = () => ({ status: 200, body: [
    { _id: 'secA', sectionName: 'Test A', isOpen: true, studentCount: 12, activeStudentCount: 12, pendingCount: 1 },
    { _id: 'secB', sectionName: 'Test B', isOpen: false, studentCount: 3, activeStudentCount: 3, pendingCount: 0 },
  ] });
  const routes = [
    ['GET', '/auth/me', ME],
    ['GET', '/sections/mine', MINE],
    ['GET', '/sections', () => ({ status: 200, body: [{ _id: 'secA', sectionName: 'Test A', instructorId: 'inst1', joinPasswordSetAt: '2026-12-01' }, { _id: 'secB', sectionName: 'Test B', instructorId: 'inst1', joinPasswordSetAt: null }] })],
    ['GET', '/users', () => ({ status: 200, body: [] })],
    ['POST', '/sections', () => ({ status: 201, body: { _id: 'secC', sectionName: 'Test C' } })],
  ];

  test('open or closed, the closed reminder, copy join instructions, and the password is never shown', async () => {
    const { page, errors } = await open('sections', routes, { token: 'test-token' });
    await waitText(page, 'My sections');
    const text = await textOf(page);
    assert.ok(text.includes('Set a section password so students can join: Test B'));
    assert.ok(text.includes('12 students · 1 waiting') && text.includes('Open') && text.includes('Closed: set a password'));
    assert.ok(text.includes('Change password') && text.includes('Set password'));
    await clickButton(page, 'Copy join instructions');
    await page.waitForFunction(() => window.__copied.length === 1);
    const copied = await page.evaluate(() => window.__copied[0]);
    assert.match(copied, /^Join Test A on AgriCore: go to .*\/register, choose Test A, then type the section password I gave you\.$/);
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('Change password asks for the account password and the new one twice', async () => {
    const { page } = await open('sections', [...routes, ['PUT', '/sections/secA/password', () => ({ status: 200, body: { updated: true } })]], { token: 'test-token' });
    await waitText(page, 'My sections');
    await clickButton(page, 'Change password');
    await waitText(page, 'Change section password');
    const d = '[role="dialog"]';
    await (await field(page, 'Your account password', d)).type('Teacher pass 2026');
    await (await field(page, 'New section password', d)).type('Field-day');
    await (await field(page, 'Type the new section password again', d)).type('Field-day');
    await clickButton(page, 'Save password', d);
    await page.waitForFunction(() => window.__calls.some((c) => c.method === 'PUT'));
    const call = await page.evaluate(() => window.__calls.find((c) => c.method === 'PUT'));
    assert.deepEqual(call.body, { currentPassword: 'Teacher pass 2026', joinPassword: 'Field-day' });
    await page.close();
  });

  test('an instructor has no Create section button; the administrator does', async () => {
    const { page } = await open('sections', routes, { token: 'test-token' });
    await waitText(page, 'My sections');
    assert.equal(await page.evaluate(() => [...document.querySelectorAll('button')].some((b) => b.textContent.trim() === 'Create section')), false);
    await page.close();
  });

  test('Create section (administrator) refuses to send without a section password', async () => {
    const adminRoutes = routes.map((r) => (r[1] === '/auth/me' ? ['GET', '/auth/me', () => ({ status: 200, body: { user: { _id: 'inst1', role: 'admin', status: 'active', firstName: 'Ana', lastName: 'Reyes', email: 'ana@example.test', assignedSectionIds: [] } } })] : r));
    const { page } = await open('sections', adminRoutes, { token: 'test-token' });
    await waitText(page, 'All sections').catch(async (e) => { throw new Error(await page.evaluate(() => document.body.innerText.slice(0, 400))); });
    await clickButton(page, 'Create section');
    await waitText(page, 'Students will type this to join your section. Share it only with your class.');
    const d = '[role="dialog"]';
    await (await field(page, 'Section name', d)).type('Test C');
    await page.evaluate(() => [...document.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent.trim() === 'Create section').click());
    await waitText(page, 'Section password: Type a section password.');
    assert.equal(await page.evaluate(() => window.__calls.filter((c) => c.method === 'POST').length), 0);
    await (await field(page, 'Section password', d)).type('Field-day');
    await (await field(page, 'Type the section password again', d)).type('Field-day');
    await page.evaluate(() => [...document.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent.trim() === 'Create section').click());
    await page.waitForFunction(() => window.__calls.some((c) => c.method === 'POST' && c.path === '/sections'));
    const call = await page.evaluate(() => window.__calls.find((c) => c.method === 'POST' && c.path === '/sections'));
    assert.deepEqual(call.body, { sectionName: 'Test C', joinPassword: 'Field-day' });
    await page.close();
  });
});

describe('the roster', () => {
  test('has no "Add student" button, dialog or form any more', () => {
    const src = fs.readFileSync(path.join(FRONTEND, 'src/pages/instructor/RosterPage.jsx'), 'utf8');
    assert.doesNotMatch(src, /Add student|createStudent|StudentFormModal|isAdding|temporaryPassword/);
    const modals = fs.readFileSync(path.join(FRONTEND, 'src/components/instructor/ManagementModals.jsx'), 'utf8');
    assert.doesNotMatch(modals, /StudentFormModal/);
    const service = fs.readFileSync(path.join(FRONTEND, 'src/services/userService.js'), 'utf8');
    assert.doesNotMatch(service, /createStudent|api\.post\('\/users'/);
  });

  test('has no "Edit" action, dialog or form any more; Deactivate, Reactivate and Delete stay', () => {
    const src = fs.readFileSync(path.join(FRONTEND, 'src/pages/instructor/RosterPage.jsx'), 'utf8');
    assert.doesNotMatch(src, /EditStudentModal|setEditing|icon="edit"|Edit student|updateRosterStudent/);
    assert.match(src, /Deactivate \$\{s\.firstName\}/);
    assert.match(src, /Reactivate \$\{s\.firstName\}/);
    assert.match(src, /Delete \$\{s\.firstName\}/);
    const service = fs.readFileSync(path.join(FRONTEND, 'src/services/userService.js'), 'utf8');
    assert.doesNotMatch(service, /updateRosterStudent|enrollStudent/);
  });
});

describe('BSA sections, claiming, the temporary password and Generate', { skip: !CHROME && 'Chrome not found' }, () => {
  const OPTIONS = () => ({ status: 200, body: [
    { _id: 'bsaA', sectionName: 'BSA 1-A', instructorName: null, isOpen: true, claimable: true },
    { _id: 'bsaB', sectionName: 'BSA 1-B', instructorName: 'Prof. Ana Reyes', isOpen: true, claimable: false },
    { _id: 'shut', sectionName: 'Old Section', instructorName: null, isOpen: false, claimable: true },
  ] });
  const registerRoutes = [['GET', '/sections/options', OPTIONS], ['POST', '/auth/register', () => ({ status: 201, body: { verificationRequired: true, email: 'm***@example.test', cooldownSeconds: 60, token: null } })]];
  const startInstructor = async (page) => {
    await waitText(page, 'Select account type');
    await (await field(page, 'First name')).type('Maria');
    await (await field(page, 'Last name')).type('Santos');
    await (await field(page, 'Email address')).type('maria@example.test');
    await (await field(page, 'Account type')).select('instructor');
    await waitText(page, 'Your first section');
  };

  test('every section is listed; one without a password says "(not open yet)" and cannot be chosen', async () => {
    const { page, errors } = await open('register', registerRoutes);
    await waitText(page, 'Select account type');
    await (await field(page, 'Account type')).select('student');
    await waitText(page, 'School ID number');
    const opts = await page.evaluate(() => [...document.querySelectorAll('select option')].filter((o) => o.value && o.value !== 'student' && o.value !== 'instructor').map((o) => ({ label: o.textContent, disabled: o.disabled })));
    assert.deepEqual(opts, [
      { label: 'BSA 1-A', disabled: false },
      { label: 'BSA 1-B (Prof. Ana Reyes)', disabled: false },
      { label: 'Old Section (not open yet)', disabled: true },
    ]);
    assert.ok(!(await textOf(page)).includes('No sections are open yet'));
    // No Generate anywhere on the student's side.
    await (await field(page, 'Section')).select('bsaA');
    await waitText(page, 'Ask your instructor for this password.');
    assert.equal(await page.$('.input-generate'), null);
    assert.deepEqual(errors, []);
    await page.close();
  });

  for (const width of [1366, 360, 340]) {
    test(`Generate on the instructor's first section at ${width} px: fills and shows both fields, says to save it, copies it`, async () => {
      const { page, errors } = await open('register', registerRoutes, { width, height: 900 });
      for (const css of ['styles/tokens.css', 'styles/base.css', 'components/common/common.css', 'components/layout/layout.css']) await page.addStyleTag({ content: fs.readFileSync(path.join(FRONTEND, 'src', css), 'utf8') });
      await startInstructor(page);
      await (await field(page, 'Section name')).type('BSA 1-D');
      const gen = await page.$('.input-generate');
      const info = await gen.evaluate((b) => {
        const r = b.getBoundingClientRect();
        const text = b.querySelector('.input-generate__text');
        return { type: b.type, label: b.getAttribute('aria-label'), w: r.width, h: r.height, right: r.right, textShown: Boolean(text && text.offsetParent), page: document.documentElement.scrollWidth };
      });
      assert.equal(info.type, 'button');
      assert.equal(info.label, 'Generate a password');
      assert.ok(info.w >= 44 && info.h >= 44, `${info.w}x${info.h}`);
      assert.ok(info.right <= width, 'inside the window');
      assert.ok(info.page <= width, 'no sideways scroll');
      assert.equal(info.textShown, width >= 360, 'icon only below 360 px');
      // Let entrance animations finish first, so the click lands on the button and not where it was a moment ago.
      await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))));
      await gen.click();
      await waitText(page, 'Save it now. You will not see it again later.');
      const state = await page.evaluate(() => {
        const get = (l) => document.getElementById([...document.querySelectorAll('label')].find((x) => x.textContent.replace(/\s*\*\s*$/, '').trim() === l).htmlFor);
        const a = get('Section password');
        const b = get('Confirm section password');
        return { a: a.value, b: b.value, types: [a.type, b.type], live: [...document.querySelectorAll('[aria-live="polite"]')].map((n) => n.textContent).join('|') };
      });
      assert.match(state.a, /^[a-z]+-[a-z]+-\d{3}$/);
      assert.equal(state.b, state.a);
      assert.deepEqual(state.types, ['text', 'text']);
      await page.waitForFunction(() => [...document.querySelectorAll('[aria-live="polite"]')].some((n) => n.textContent === 'Password generated'));
      assert.ok(!(await page.evaluate(() => [...document.querySelectorAll('[aria-live], [role="status"]')].map((n) => n.textContent).join(' '))).includes(state.a), 'the password is never announced');
      await clickButton(page, 'Copy');
      await page.waitForFunction(() => window.__copied.length === 1);
      assert.equal(await page.evaluate(() => window.__copied[0]), state.a);
      assert.ok(!(await page.evaluate(() => location.href)).includes(state.a), 'not in the address');
      assert.ok(!(await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }))).includes(state.a), 'not stored');
      assert.deepEqual(errors, []);
      await page.close();
    });
  }

  test('the instructor\'s first section suggests sections with no instructor and says it will be theirs', async () => {
    const { page } = await open('register', registerRoutes);
    await startInstructor(page);
    const list = await page.evaluate(() => [...document.querySelectorAll('#register-claimable-sections option')].map((o) => o.value));
    assert.deepEqual(list, ['BSA 1-A', 'Old Section']);
    await (await field(page, 'Section name')).type('bsa 1-a');
    await waitText(page, 'BSA 1-A has no instructor yet. Once you confirm your email, it becomes yours with the section password you choose here.');
    await page.close();
  });

  test('My sections: the temporary password banner and label, and Claim with Generate', async () => {
    const MINE = () => ({ status: 200, body: [
      { _id: 'bsaA', sectionName: 'BSA 1-A', isOpen: true, isTemporary: true, studentCount: 0, activeStudentCount: 0, pendingCount: 0 },
      { _id: 'secA', sectionName: 'Test A', isOpen: true, isTemporary: false, studentCount: 2, activeStudentCount: 2, pendingCount: 0 },
    ] });
    const routes = [
      ['GET', '/auth/me', ME],
      ['GET', '/sections/mine', MINE],
      ['GET', '/sections/unassigned', () => ({ status: 200, body: [{ _id: 'bsaC', sectionName: 'BSA 1-C', isOpen: true }] })],
      ['GET', '/sections', () => ({ status: 200, body: [] })],
      ['GET', '/users', () => ({ status: 200, body: [] })],
      ['POST', '/sections/bsaC/claim', () => ({ status: 200, body: { claimed: true } })],
    ];
    const { page, errors } = await open('sections', routes, { token: 'test-token' });
    await waitText(page, 'Your section BSA 1-A uses the temporary password 1234. Change it before sharing it with students.');
    const text = await textOf(page);
    assert.ok(!text.includes('Your section Test A uses'), 'only the temporary one');
    assert.equal(await page.evaluate(() => document.querySelectorAll('[data-temporary-banner] .temporary-label').length), 1);
    assert.ok(await page.evaluate(() => [...document.querySelectorAll('.my-sections__row')].some((r) => r.textContent.includes('BSA 1-A') && r.textContent.includes('Temporary'))));
    await page.evaluate(() => document.querySelector('[data-temporary-banner] button').click());
    await waitText(page, 'Change section password');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
    await waitText(page, 'Sections with no instructor');
    await clickButton(page, 'Claim BSA 1-C');
    await waitText(page, 'Claim this section');
    await page.evaluate(() => document.querySelector('[role="dialog"] .input-generate').click());
    await waitText(page, 'Save it now. You will not see it again later.');
    await clickButton(page, 'Claim section', '[role="dialog"]');
    await page.waitForFunction(() => window.__calls.some((c) => c.method === 'POST' && c.path === '/sections/bsaC/claim'));
    const call = await page.evaluate(() => window.__calls.find((c) => c.path === '/sections/bsaC/claim'));
    assert.match(call.body.joinPassword, /^[a-z]+-[a-z]+-\d{3}$/);
    assert.equal(call.body.confirmJoinPassword, call.body.joinPassword);
    assert.deepEqual(errors, []);
    await page.close();
  });
});

describe('the section password generator', () => {
  test('farm words from crypto.getRandomValues, passes the rules, never the section name', async () => {
    const { FARM_WORDS, generateSectionPassword, randomBelow } = await import(pathToFileURL(path.join(FRONTEND, 'src/utils/sectionPasswordGenerator.js')).href);
    const { sectionPasswordProblems } = await import('../utils/sectionPassword.js');
    assert.ok(FARM_WORDS.length >= 40 && new Set(FARM_WORDS).size === FARM_WORDS.length);
    const seen = new Set();
    for (let i = 0; i < 300; i += 1) {
      const pw = generateSectionPassword('BSA 1-A');
      assert.match(pw, /^([a-z]+)-([a-z]+)-([1-9]\d{2})$/);
      const [a, b] = pw.split('-');
      assert.notEqual(a, b);
      assert.ok(FARM_WORDS.includes(a) && FARM_WORDS.includes(b));
      assert.deepEqual(sectionPasswordProblems(pw, 'BSA 1-A'), [], 'passes the server rules');
      seen.add(pw);
    }
    assert.ok(seen.size > 250, 'varied');
    // A random source that would give the section name first is skipped.
    let n = 0;
    const fixed = (box) => { box[0] = n++; return box; };
    assert.equal(randomBelow(10, fixed), 0);
    const src = fs.readFileSync(path.join(FRONTEND, 'src/utils/sectionPasswordGenerator.js'), 'utf8');
    assert.ok(src.includes('getRandomValues') && !/Math\.random\(/.test(src));
  });
});
