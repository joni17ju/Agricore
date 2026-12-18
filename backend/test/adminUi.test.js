/**
 * The administrator on screen: the menu of each role in the same shell, the hidden
 * /admin/login page (no toggle, no register link, noindex), where each
 * kind of visitor lands, old instructor links, and the Manage instructors page.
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
  .find((candidate) => candidate && fs.existsSync(candidate));
const ENTRY = `import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../../../src/context/AuthContext.jsx';
import { NotificationProvider } from '../../../src/context/NotificationContext.jsx';
import { ToastProvider } from '../../../src/context/ToastContext.jsx';
import AppRouter from '../../../src/routes/AppRouter.jsx';
window.__mount = (at) => createRoot(document.getElementById('root')).render(
  <MemoryRouter initialEntries={[at]}><AuthProvider><ToastProvider><NotificationProvider><AppRouter /></NotificationProvider></ToastProvider></AuthProvider></MemoryRouter>,
);
`;

const ADMIN_ITEMS = ['Overview', 'Course Content', 'Game settings', 'School years', 'Manage instructors', 'All sections', 'Reports', 'Activity log', 'System settings', 'Profile'];
const INSTRUCTOR_ITEMS = ['Dashboard', 'Course Content', 'Roster and Enrollment', 'Account Requests', 'My sections', 'Student Performance', 'Leaderboard', 'Profile'];
const MOVED = ['School years', 'School Years', 'Game settings', 'Course access', 'Manage instructors', 'System settings', 'Reports', 'Activity log', 'All sections', 'Administrator'];

let browser;
let bundle;
let styles;

before(async () => {
  if (!CHROME) return;
  const { build } = await import(pathToFileURL(path.join(FRONTEND, 'node_modules/rolldown/dist/index.mjs')).href);
  const dir = path.join(FRONTEND, 'node_modules/.cache/agricore-tests');
  fs.mkdirSync(dir, { recursive: true });
  const entry = path.join(dir, 'admin-entry.jsx');
  fs.writeFileSync(entry, ENTRY);
  const out = path.join(os.tmpdir(), `agricore-admin-${process.pid}.js`);
  await build({
    input: entry,
    platform: 'browser',
    logLevel: 'silent',
    moduleTypes: { '.css': 'empty', '.png': 'empty', '.svg': 'empty', '.webp': 'empty', '.jpg': 'empty', '.mp3': 'empty', '.woff2': 'empty' },
    transform: { define: { 'import.meta.env.DEV': 'false', 'import.meta.env.VITE_API_URL': '"http://api.test/api"', 'process.env.NODE_ENV': '"production"' } },
    output: { file: out, format: 'iife', codeSplitting: false },
  });
  bundle = fs.readFileSync(out, 'utf8');
  fs.rmSync(out, { force: true });
  fs.rmSync(entry, { force: true });
  const main = fs.readFileSync(path.join(FRONTEND, 'src/main.jsx'), 'utf8');
  styles = [...main.matchAll(/import '\.\/([^']+\.css)'/g)].map((m) => fs.readFileSync(path.join(FRONTEND, 'src', m[1]), 'utf8').replace(/@import[^;]+;/g, '')).join('\n');
  const puppeteer = createRequire(path.join(FRONTEND, 'package.json'))('puppeteer-core');
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
});

after(async () => { await browser?.close(); });

const PEOPLE = [
  { _id: 'head-1', firstName: 'Ari', lastName: 'Head', email: 'ari@example.test', role: 'admin', status: 'active', sectionCount: 0 },
  { _id: 'teacher-2', firstName: 'Bina', lastName: 'Teacher', email: 'bina@example.test', role: 'instructor', status: 'active', sectionCount: 2 },
  { _id: 'teacher-3', firstName: 'Cora', lastName: 'Pending', email: 'cora@example.test', role: 'instructor', status: 'pending', sectionCount: 0 },
];

/** role null: signed out. */
async function open({ role = 'admin', at = '/admin', width = 1280, height = 900 } = {}) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (m) => { if (m.type() === 'error' && process.env.UI_DEBUG) console.log('CONSOLE', m.text().slice(0, 400)); });
  page.__pageErrors = errors;
  await page.setViewport({ width, height });
  await page.setRequestInterception(true);
  page.on('request', (request) => {
    if (request.url().startsWith('http://app.test/')) request.respond({ status: 200, contentType: 'text/html', body: '<!doctype html><html><head></head><body><div id="root"></div></body></html>' });
    else request.abort();
  });
  await page.goto('http://app.test/');
  await page.evaluate(({ accountRole, people }) => {
    localStorage.clear();
    sessionStorage.clear();
    if (accountRole) {
      const payload = btoa(JSON.stringify({ sub: 'head-1', role: accountRole })).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
      localStorage.setItem('agricore.token', `x.${payload}.x`);
    }
    window.__people = people.map((p) => ({ ...p }));
    window.__settings = { registrationOpen: true, autoApproveStudents: false, requireSectionPassword: true, requireInstructorApproval: true };
    window.__calls = [];
    window.fetch = async (url, options = {}) => {
      const parsed = new URL(url);
      const method = (options.method ?? 'GET').toUpperCase();
      const body = options.body ? JSON.parse(options.body) : null;
      const route = parsed.pathname.replace(/^\/api/, '');
      window.__calls.push({ method, route, body });
      let status = 200;
      let result = [];
      if (route === '/auth/me') result = { user: { _id: 'head-1', role: accountRole, status: 'active', firstName: 'Ari', lastName: 'Head', email: 'ari@example.test' } };
      else if (route === '/admin/instructors' && method === 'GET') result = window.__people;
      else if (route === '/admin/settings' && method === 'GET') result = window.__settings;
      else if (route === '/admin/settings' && method === 'PUT') { window.__settings = { ...window.__settings, ...body }; result = window.__settings; }
      else if (route.startsWith('/admin/users/') && route.endsWith('/role') && method === 'PATCH') {
        const id = route.split('/')[3];
        window.__people = window.__people.map((p) => (p._id === id ? { ...p, role: body.role } : p));
        result = window.__people.find((p) => p._id === id);
      } else if (route === '/admin/overview') result = { counts: { students: 3, instructors: 2, sections: 2, modules: 4, lessons: 12, activeThisWeek: 1 }, recent: [] };
      else if (route === '/notifications/unread-count') result = { count: 0 };
      else if (route === '/account-requests') result = { requests: [] };
      else if (route === '/health') result = { status: 'ok' };
      else if (method !== 'GET') { status = 404; result = { message: `not stubbed ${method} ${route}` }; }
      return new Response(JSON.stringify(result), { status, headers: { 'Content-Type': 'application/json' } });
    };
  }, { accountRole: role, people: PEOPLE });
  await page.addStyleTag({ content: styles });
  await page.addScriptTag({ content: bundle });
  await page.evaluate((to) => window.__mount(to), at);
  return { page, errors };
}

const textOf = (page) => page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
const waitText = async (page, text) => {
  try {
    await page.waitForFunction((value) => document.body.innerText.replace(/\s+/g, ' ').includes(value), { timeout: 8000 }, text);
  } catch {
    throw new Error(`Timed out waiting for "${text}"; page text: ${await textOf(page)}; page errors: ${page.__pageErrors.join(' | ')}`);
  }
};
const navLabels = (page) => page.$$eval('.sidebar a, .sidebar button', (items) => items.map((el) => el.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean));
const clickText = (page, text, rootSelector = 'body') => page.evaluate(({ label, scope }) => {
  const root = document.querySelector(scope);
  const button = [...root.querySelectorAll('button')].find((item) => item.textContent.replace(/\s+/g, ' ').trim() === label);
  if (!button) throw new Error(`Button not found: ${label}`);
  button.click();
}, { label: text, scope: rootSelector });
const pathOf = (page) => page.evaluate(() => document.querySelector('[data-test-path]')?.dataset.testPath ?? '');

describe('the administrator on screen', { skip: !CHROME && 'Chrome not found' }, () => {
  test('Course Content: old addresses redirect, the tabs read right on both sides', async () => {
    for (const [role, from, to] of [['instructor', '/instructor/modules', '/instructor/course-content'], ['admin', '/admin/modules', '/admin/course-content']]) {
      const { page, errors } = await open({ role, at: from });
      await page.waitForFunction((target) => [...document.querySelectorAll('.sidebar a[aria-current="page"]')].some((a) => a.getAttribute('href') === target && a.textContent.includes('Course Content')), { timeout: 8000 }, to);
      await waitText(page, 'Course Content');
      const text = await textOf(page);
      for (const tab of ['Modules', 'Lessons', 'Missions']) assert.ok(text.includes(tab), `${role} has the ${tab} tab`);
      assert.equal(text.includes('Game rules'), role === 'admin', `${role}: Game rules tab is for the admin only`);
      assert.ok(!/Manage Modules/.test(text), 'the old heading is gone');
      assert.deepEqual(errors, []);
      await page.close();
    }
  });

  test('menu items per role, in the same shell', async () => {
    const admin = await open({ role: 'admin', at: '/admin' });
    await waitText(admin.page, 'The whole school at a glance');
    const adminLabels = (await navLabels(admin.page)).join('|');
    for (const item of ADMIN_ITEMS) assert.ok(adminLabels.includes(item), `admin menu has ${item}: ${adminLabels}`);
    for (const gone of ['Account Requests', 'Roster and Enrollment', 'Student Performance']) assert.ok(!adminLabels.includes(gone), `admin menu has no ${gone}`);
    const adminShell = await admin.page.evaluate(() => [...document.querySelector('.sidebar').classList].join(' ') + ' ' + [...document.querySelector('.sidebar').parentElement.classList].join(' '));

    const teacher = await open({ role: 'instructor', at: '/instructor' });
    await waitText(teacher.page, 'Instructor');
    await teacher.page.waitForSelector('.sidebar');
    const teacherLabels = (await navLabels(teacher.page)).join('|');
    for (const item of INSTRUCTOR_ITEMS) assert.ok(teacherLabels.includes(item), `instructor menu has ${item}: ${teacherLabels}`);
    for (const gone of MOVED) assert.ok(!teacherLabels.includes(gone), `instructor menu has no ${gone}`);
    const teacherShell = await teacher.page.evaluate(() => [...document.querySelector('.sidebar').classList].join(' ') + ' ' + [...document.querySelector('.sidebar').parentElement.classList].join(' '));
    assert.equal(adminShell, teacherShell, 'the same sidebar and shell classes');
    const order = (await navLabels(teacher.page)).filter((l) => ['Course Content', 'Roster and Enrollment', 'Account Requests', 'My sections'].includes(l));
    assert.deepEqual(order, ['Course Content', 'Roster and Enrollment', 'Account Requests', 'My sections'], 'menu order');
    assert.ok(!/view only/i.test(teacherLabels), 'no view only wording in the menu');
    assert.deepEqual([...admin.errors, ...teacher.errors], []);
    await admin.page.close();
    await teacher.page.close();
  });

  test('/admin/login: Administrator Login, no toggle, no register link, noindex', async () => {
    const { page, errors } = await open({ role: null, at: '/admin/login' });
    await waitText(page, 'Administrator Login');
    assert.equal(await page.$('.role-toggle'), null, 'no Student and Instructor toggle');
    const text = await textOf(page);
    assert.doesNotMatch(text, /Create Account|Register|Create your account|Don.t have an account/i);
    assert.ok(await page.$('input[type="password"]'), 'the same password field');
    assert.ok(await page.$('.auth-split'), 'the same card as the main login');
    assert.equal(await page.$eval('meta[name="robots"]', (m) => m.content), 'noindex, nofollow');
    assert.deepEqual(errors, []);
    await page.close();

    const main = await open({ role: null, at: '/login' });
    await waitText(main.page, 'Welcome back');
    assert.ok(await main.page.$('.role-toggle'), 'the main login keeps its toggle');
    assert.match(await textOf(main.page), /Create Account/);
    assert.doesNotMatch(await textOf(main.page), /admin/i, 'nothing on the main login names the administrator');
    await main.page.close();
  });

  test('forgot password on the admin page returns to the admin page and sends the admin portal', async () => {
    const { page } = await open({ role: null, at: '/admin/login' });
    await waitText(page, 'Administrator Login');
    await clickText(page, 'Forgot password?');
    await waitText(page, 'Reset password');
    await page.type('input', 'ari@example.test');
    await clickText(page, 'Send code');
    await page.waitForFunction(() => window.__calls.some((c) => c.route === '/auth/forgot-password'));
    assert.equal(await page.evaluate(() => window.__calls.find((c) => c.route === '/auth/forgot-password').body.portal), 'admin');
    await page.close();
  });

  test('where each visitor lands', async () => {
    const admin = await open({ role: 'admin', at: '/admin/login' });
    await waitText(admin.page, 'The whole school at a glance');
    await admin.page.close();

    const teacher = await open({ role: 'instructor', at: '/admin/login' });
    await teacher.page.waitForSelector('.sidebar');
    const teacherText = await textOf(teacher.page);
    assert.doesNotMatch(teacherText, /Administrator|Manage instructors|admin/i);
    await teacher.page.close();

    const teacher2 = await open({ role: 'instructor', at: '/admin/instructors' });
    await teacher2.page.waitForSelector('.sidebar');
    assert.doesNotMatch(await textOf(teacher2.page), /Administrator|Manage instructors/i);
    await teacher2.page.close();

    const student = await open({ role: 'student', at: '/admin/login' });
    await waitText(student.page, 'Student');
    assert.doesNotMatch(await textOf(student.page), /Administrator/i);
    await student.page.close();

    const out = await open({ role: null, at: '/admin/course-content' });
    await waitText(out.page, 'Administrator Login');
    await out.page.close();
  });

  test('old instructor links for moved features go to the instructor dashboard', async () => {
    for (const old of ['/instructor/school-years', '/instructor/course-access', '/instructor/game-settings']) {
      const { page } = await open({ role: 'instructor', at: old });
      await page.waitForSelector('.sidebar');
      await page.waitForFunction(() => [...document.querySelectorAll('.sidebar a[aria-current="page"]')].some((a) => a.textContent.includes('Dashboard')), { timeout: 8000 });
      await page.close();
    }
  });

  test('logout from the admin side returns to /admin/login', async () => {
    const { page } = await open({ role: 'admin', at: '/admin' });
    await waitText(page, 'The whole school at a glance');
    await page.$eval('.sidebar__logout', (b) => b.click());
    await waitText(page, 'Administrator Login');
    await page.close();
  });

  test('Manage instructors: confirmed promote, on a phone and a desktop', async () => {
    for (const width of [360, 1280]) {
      const { page, errors } = await open({ width, at: '/admin/instructors' });
      await waitText(page, 'Bina Teacher');
      assert.ok((await textOf(page)).includes('Waiting'));
      assert.ok((await textOf(page)).includes('Cora Pending'));
      const tooSmall = width > 480 ? [] : await page.$$eval('main button, main a', (els) => els.filter((el) => el.offsetParent && el.getBoundingClientRect().height < 44).map((el) => el.textContent.trim()));
      assert.deepEqual(tooSmall, [], `tap targets are at least 44 px at ${width}`);
      // Make administrator sits in the row's three dots menu.
      await page.evaluate(() => document.querySelector('[aria-label="More for Bina Teacher"]').click());
      await clickText(page, 'Make administrator', '.more-menu__list');
      await waitText(page, 'An administrator can change all course content');
      await clickText(page, 'Make administrator', '.modal__footer');
      await page.waitForFunction(() => window.__calls.some((c) => c.method === 'PATCH' && c.body.role === 'admin'));
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, `no sideways scroll at ${width}`);
      assert.deepEqual(errors, []);
      await page.close();
    }
  });
  test('System settings: the instructor approval switch and its warning when it is off', async () => {
    const { page, errors } = await open({ width: 360, at: '/admin/settings' });
    await waitText(page, 'Approve instructor accounts');
    const text = await textOf(page);
    assert.ok(text.includes('On: only accounts you approve can log in as instructors. Off: new instructor accounts are accepted right away.'));
    assert.ok(!text.includes('Anyone who registers as an instructor'), 'no warning while it is on');
    await page.evaluate(() => document.querySelector('[aria-describedby="set-approve-instructors-help"]').click());
    await waitText(page, 'Anyone who registers as an instructor will get instructor access. Turn this on again after the instructor sign up is done.');
    assert.ok(await page.evaluate(() => window.__calls.some((c) => c.method === 'PUT' && c.body.requireInstructorApproval === false)));
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('the menu shows how many instructor accounts wait for approval', async () => {
    const { page } = await open({ width: 1280, at: '/admin' });
    await page.waitForFunction(() => /Manage instructors \(\d+ waiting\)/.test(document.querySelector('.sidebar')?.innerHTML + [...document.querySelectorAll('.sidebar a')].map((a) => a.getAttribute('aria-label')).join('|')));
    await page.close();
  });
});
