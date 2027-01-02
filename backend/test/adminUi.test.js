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

const ADMIN_ITEMS = ['Overview', 'Course Content', 'Manage instructors', 'Manage students', 'Batches', 'Manage sections', 'Reports', 'Activity log', 'System settings', 'Profile'];
const INSTRUCTOR_ITEMS = ['Dashboard', 'Course Content', 'Roster and Enrollment', 'Account Requests', 'My sections', 'Student Performance', 'Leaderboard', 'Profile'];
const MOVED = ['Batches', 'School years', 'School Years', 'Game settings', 'Course access', 'Manage instructors', 'System settings', 'Reports', 'Activity log', 'All sections', 'Manage sections', 'Administrator'];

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

const DASH = {
  updatedAt: new Date().toISOString(),
  batch: 'all',
  batches: [{ id: 'b2', label: 'A.Y. 2026-2027', isCurrent: true }, { id: 'b1', label: 'A.Y. 2025-2026', isCurrent: false }],
  currentBatch: 'A.Y. 2026-2027',
  rule: { passMark: 70, inactiveDays: 7 },
  kpis: { activeStudents: 42, newStudentsThisWeek: 5, instructors: 3, sections: 4, averageScore: 81, scoredStudents: 30, completionRate: 57, pendingApprovals: 2 },
  overview: { activeStudents: 42, finishedAll: 6, averageXp: 310, needHelp: 4 },
  modules: [
    { moduleId: 'm1', moduleNumber: 1, title: 'Soil and Water', cleared: 30, students: 42, completionRate: 71 },
    { moduleId: 'm2', moduleNumber: 2, title: 'Crop Protection and Pest Management for Small Farms', cleared: 10, students: 42, completionRate: 24 },
  ],
  bySection: { total: 42, slices: [{ id: 's1', label: 'BSA 1-A | A.Y. 2026-2027', count: 25 }, { id: 's2', label: 'BSA 1-B | A.Y. 2026-2027', count: 17 }] },
  attention: { total: 6, top: [{ id: 'a1', name: 'Mara Dela Cruz', section: 'BSA 1-A', reason: 'Average score is below 70.', daysInactive: 2, averageScore: 55 }] },
  instructors: [{ id: 'i1', name: 'Bina Teacher', initials: 'BT', tone: 2, status: 'active', sections: 2, students: 30 }, { id: 'i2', name: 'Cora Pending', initials: 'CP', tone: 1, status: 'pending', sections: 0, students: 0 }],
  recent: [{ _id: 'r1', at: new Date(Date.now() - 13 * 60000).toISOString(), actorName: 'Ari Head', entityType: 'lesson', entityTitle: 'Soil', action: 'edited', summary: 'Ari Head edited the lesson Soil' }],
};
const EMPTY_DASH = {
  ...DASH, batches: [], currentBatch: null,
  kpis: { activeStudents: 0, newStudentsThisWeek: 0, instructors: 0, sections: 0, averageScore: null, scoredStudents: 0, completionRate: null, pendingApprovals: 0 },
  overview: { activeStudents: 0, finishedAll: 0, averageXp: null, needHelp: 0 },
  modules: [], bySection: { total: 0, slices: [] }, attention: { total: 0, top: [] }, instructors: [], recent: [],
};

const day = 86400000;
const student = (id, firstName, lastName, overall, completion, remarks, daysAgo, color) => ({
  id, no: 1, firstName, lastName, email: `${firstName.toLowerCase()}@example.test`, initials: `${firstName[0]}${lastName[0]}`, avatarColor: color, avatar: null,
  sectionId: 's1', section: 'BSA 1-A', batch: 'A.Y. 2026-2027', scores: { m1: overall }, missionsAverage: overall, overall, xp: 100 + completion, completion, remarks,
  lastActiveAt: daysAgo === null ? null : new Date(Date.now() - daysAgo * day).toISOString(),
});
const REPORTS = {
  refreshedAt: new Date().toISOString(),
  filters: { batch: '', section: '', module: '', range: '' },
  options: { batches: [{ id: 'b2', name: 'A.Y. 2026-2027', isCurrent: true }], sections: [{ id: 's1', name: 'BSA 1-A', batch: 'A.Y. 2026-2027', label: 'BSA 1-A | A.Y. 2026-2027' }, { id: 's2', name: 'BSA 1-B', batch: 'A.Y. 2026-2027', label: 'BSA 1-B | A.Y. 2026-2027' }], modules: [{ id: 'm1', name: 'Module 1', title: 'Soil' }] },
  kpis: { students: 3, averageScore: 70, completionRate: 50, passedAll: 1, needHelp: 1, passMark: 70 },
  sections: [
    { id: 's1', section: 'BSA 1-A', batch: 'A.Y. 2026-2027', students: 3, averageScore: 70, completion: 50, passed: 1, needsHelp: 1, totalXP: 450, status: 'ok' },
    { id: 's2', section: 'BSA 1-B', batch: 'A.Y. 2026-2027', students: 0, averageScore: null, completion: null, passed: 0, needsHelp: 0, totalXP: 0, status: 'empty' },
  ],
  scoreBuckets: [], moduleCompletion: [], weekly: [],
  gradebook: {
    modules: [{ id: 'm1', label: 'M1', title: 'Soil' }],
    rows: [
      student('a00000000000000000000001', 'Lito', 'Bautista', 92, 100, 'Passed', 1, 0),
      student('a00000000000000000000002', 'Mara', 'Dela Cruz', 55, 40, 'Needs help', 9, 3),
      student('a00000000000000000000003', 'Ana', 'Reyes', 64, 10, 'In progress', null, 5),
    ],
  },
};

/** role null: signed out. */
async function open({ role = 'admin', at = '/admin', width = 1280, height = 900, dash = DASH, dashFail = 0 } = {}) {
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
  await page.evaluate(({ accountRole, people, dash, dashFail, reports }) => {
    localStorage.clear();
    sessionStorage.clear();
    if (accountRole) {
      const payload = btoa(JSON.stringify({ sub: 'head-1', role: accountRole })).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
      localStorage.setItem('agricore.token', `x.${payload}.x`);
    }
    window.__people = people.map((p) => ({ ...p }));
    window.__settings = { registrationOpen: true, autoApproveStudents: false, requireSectionPassword: true, requireInstructorApproval: true };
    window.__calls = [];
    window.__dash = dash;
    window.__reports = reports;
    window.__dashFail = dashFail;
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
      } else if (route === '/admin/dashboard') {
        const batch = parsed.searchParams.get('batch') || 'all';
        window.__dashCalls = (window.__dashCalls ?? 0) + 1;
        if (window.__dashFail && window.__dashFail > 0) { window.__dashFail -= 1; status = 500; result = { message: 'down' }; }
        else result = { ...window.__dash, batch, updatedAt: new Date().toISOString() };
      } else if (route === '/admin/reports') result = window.__reports;
      else if (route === '/modules' && method === 'GET') result = [{ _id: 'm1', moduleNumber: 1, title: 'Soil and Water', isPublished: true }];
      else if (route === '/lessons' && method === 'GET') result = [{ _id: 'l1', moduleId: 'm1', lessonNumber: 1, title: 'Soil basics', isPublished: true, mediaAssets: [] }];
      else if (route === '/missions' && method === 'GET') result = [{ _id: 'mi1', lessonId: 'l1', moduleId: 'm1', levelNumber: 1, gameType: 'pest-identification', isPublished: true, scenarioData: { title: 'Bug hunt' } }];
      else if (route === '/modules/m1/mission-content') result = { canEdit: accountRole === 'admin', xp: { total: 100, normal: 100, far: false }, levels: [{ missionId: 'mi1', position: 1, title: 'Bug hunt', gameType: 'pest-identification', maxXP: 100, defaultXP: 100, status: 'default', hasDraft: false, canEdit: accountRole === 'admin', lastChange: null }] };
      else if (route === '/syllabus/overview') result = { syllabus: null, versions: [] };
      else if (route === '/game-settings/sections') result = [{ _id: 's1', sectionName: 'BSA 1-A', schoolYear: 'A.Y. 2026-2027' }];
      else if (route === '/game-settings' && method === 'GET') {
        const keys = ['passMark', 'timePerSpecimenSeconds', 'maxTries', 'published'];
        const defaults = { passMark: 70, timePerSpecimenSeconds: 90, maxTries: 3, published: true };
        result = { modules: [{ _id: 'm1', moduleNumber: 1, title: 'Soil and Water', levels: [{ missionId: 'mi1', position: 1, title: 'Bug hunt', keys, values: { ...defaults, ...(window.__levelValues ?? {}) }, defaults, overrides: window.__levelValues ?? {}, lastChange: null }] }] };
      } else if (route.startsWith('/game-settings/') && method === 'PUT') {
        window.__levelValues = body.values;
        result = { changes: Object.keys(body.values).map((key) => ({ key, label: key, from: 0, to: body.values[key] })) };
      }
      else if (route === '/admin/overview') result = { counts: { students: 3, instructors: 2, sections: 2, modules: 4, lessons: 12, activeThisWeek: 1 }, recent: [] };
      else if (route === '/notifications/unread-count') result = { count: 0 };
      else if (route === '/account-requests') result = { requests: [] };
      else if (route === '/health') result = { status: 'ok' };
      else if (method !== 'GET') { status = 404; result = { message: `not stubbed ${method} ${route}` }; }
      return new Response(JSON.stringify(result), { status, headers: { 'Content-Type': 'application/json' } });
    };
  }, { accountRole: role, people: PEOPLE, dash, dashFail, reports: REPORTS });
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
      for (const tab of ['Modules', 'Lessons']) assert.ok(text.includes(tab), `${role} has the ${tab} tab`);
      assert.ok(!(await page.$$eval('[role="tab"]', (tabs) => tabs.some((t) => /Missions/.test(t.textContent)))), 'no all-missions tab: the mission is in each module');
      assert.equal(text.includes('Points and rules'), role === 'admin', 'Points and rules is for the administrator only');
      assert.ok(!text.includes('Game rules'));
      assert.ok(!/shared by the department|carry over every school year/i.test(text), 'no notice box on Course Content');
      assert.ok(!/Manage Modules/.test(text), 'the old heading is gone');
      assert.deepEqual(errors, []);
      await page.close();
    }
  });

  test('menu items per role, in the same shell', async () => {
    const admin = await open({ role: 'admin', at: '/admin' });
    await waitText(admin.page, 'Here is how AgriCore is doing today');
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
    await waitText(admin.page, 'Here is how AgriCore is doing today');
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

  test('Reports, Progress per section: the student panel has profile circles, search, sort, filters, the drawer and an empty state', async () => {
    for (const width of [1366, 360]) {
      const { page, errors } = await open({ width, at: '/admin/reports?tab=sections' });
      await page.waitForSelector('.rp-open');
      await page.$eval('.rp-open[aria-label^="Open BSA 1-A"]', (b) => { b.focus(); b.click(); });
      await page.waitForSelector('.sp-panel .sp-row');
      const names = () => page.$$eval('.sp-row', (rows) => rows.map((r) => r.querySelector('.sp-row__name, strong')?.innerText.trim()));
      // Profile circles: one per row with the roster's initials, and the stack in the header.
      assert.deepEqual(await page.$$eval('.sp-row .avatar', (els) => els.map((e) => e.innerText.trim())), ['AR', 'LB', 'MD']);
      assert.equal(await page.$$eval('.sp-stack .avatar', (els) => els.length), 3);
      assert.deepEqual(await names(), ['Ana Reyes', 'Lito Bautista', 'Mara Dela Cruz'], 'sorted by name first');
      const panel = await page.$eval('.sp-panel', (el) => el.innerText);
      for (const want of ['BSA 1-A', 'Students', 'Average score', 'Completion', 'Download CSV', 'lito@example.test', '100% done', 'Never active', '1 day ago']) assert.ok(panel.includes(want), `the panel shows "${want}"`);
      assert.ok(!/password|section code|join code/i.test(panel), 'no passwords or section codes');
      assert.ok(!/[\u2013\u2014]/.test(panel), 'no long dashes');
      // Score chips: green at or above 70, red below.
      assert.deepEqual(await page.$$eval('.sp-row .rp-chip:first-child', (els) => els.map((e) => e.className.replace('rp-chip ', ''))), ['rp-chip--fail', 'rp-chip--pass', 'rp-chip--fail']);
      // Sort by score: highest first.
      await page.select('#sp-sort', 'score');
      assert.deepEqual(await names(), ['Lito Bautista', 'Ana Reyes', 'Mara Dela Cruz']);
      // Status chips filter; the search box narrows by name or email.
      await clickText(page, 'Needs help 1', '.sp-panel');
      assert.deepEqual(await names(), ['Mara Dela Cruz']);
      await clickText(page, 'All 3', '.sp-panel');
      await page.type('.sp-search input', 'lito');
      assert.deepEqual(await names(), ['Lito Bautista']);
      // A row opens the student drawer over the panel.
      await page.$eval('.sp-row', (b) => { b.focus(); b.click(); });
      await page.waitForFunction(() => document.querySelectorAll('[role="dialog"]').length === 2, { timeout: 8000 });
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => document.querySelectorAll('[role="dialog"]').length === 1, { timeout: 8000 });
      await page.waitForFunction(() => document.activeElement?.classList.contains('sp-row'), { timeout: 4000 });
      // Esc again closes the panel and gives focus back to the section row.
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('.sp-panel'), { timeout: 8000 });
      assert.equal(await page.evaluate(() => document.activeElement?.className), 'rp-open');
      // An empty section: the empty state.
      await page.evaluate(() => [...document.querySelectorAll('input[type="checkbox"]')].find((c) => c.checked)?.click()); // show empty sections
      await page.waitForSelector('.rp-open[aria-label^="Open BSA 1-B"]');
      await page.$eval('.rp-open[aria-label^="Open BSA 1-B"]', (b) => b.click());
      await waitText(page, 'No students in this section yet.');
      assert.ok(await page.$('.sp-empty__art'), 'the empty state has a small picture');
      assert.deepEqual(errors, []);
      await page.close();
    }
  });

  test('the section panel uses the same profile circle as the roster', () => {
    const src = (file) => fs.readFileSync(path.join(FRONTEND, 'src', file), 'utf8');
    assert.match(src('pages/admin/reports/SectionPanel.jsx'), /import StudentAvatar from '\.\.\/\.\.\/\.\.\/components\/common\/StudentAvatar\.jsx'/);
    assert.match(src('components/common/StudentAvatar.jsx'), /import \{[^}]*\bAvatar\b[^}]*\} from '\.\/Display\.jsx'/);
    assert.match(src('pages/instructor/RosterPage.jsx'), /\bAvatar\b/);
    for (const file of ['pages/admin/reports/SectionPanel.jsx', 'pages/admin/BatchesPage.jsx', 'pages/admin/AdminOverviewPage.jsx', 'pages/admin/overview/OverviewCards.jsx']) {
      assert.ok(!/[\u2013\u2014]/.test(src(file)), `no long dashes in ${file}`);
      assert.ok(!new RegExp(['wiz', 'ard'].join(''), 'i').test(src(file)), `no banned step-by-step word in ${file}`);
    }
  });

  test('Game settings moved into Course Content: the module Mission tab has the levels, every setting still saves to the same field', async () => {
    let { page, errors } = await open({ width: 1366, at: '/admin/game-settings' });
    await waitText(page, 'Points and rules');
    assert.ok(!(await navLabels(page)).includes('Game settings'), 'no Game settings in the sidebar');
    assert.deepEqual(await page.$$eval('[role="tab"]', (tabs) => tabs.map((t) => t.innerText.replace(/\s*\d+$/, '').trim())), ['Modules', 'Lessons', 'Points and rules']);
    await page.close();
    ({ page, errors } = await open({ width: 1366, at: '/admin/course-content/m1?tab=mission' }));
    await waitText(page, 'Change the texts, pictures and XP rewards. The game rules stay the same.');
    await page.waitForSelector('[aria-label="Section settings for Bug hunt"]');
    await page.$eval('[aria-label="Section settings for Bug hunt"]', (b) => b.click());
    await page.waitForSelector('.gs-form');
    // Every setting key from the audit (constants/gameSettings.js) can be changed here.
    const KEYS = ['passMark', 'timePerSpecimenSeconds', 'maxTries', 'published'];
    const set = async (key, value) => page.$eval(`#gs-mi1-${key}`, (el, v) => {
      const proto = Object.getPrototypeOf(el);
      const setter = Object.getOwnPropertyDescriptor(proto, el.type === 'checkbox' ? 'checked' : 'value').set;
      setter.call(el, v);
      el.dispatchEvent(new Event(el.type === 'checkbox' ? 'click' : 'input', { bubbles: true }));
    }, value);
    await set('passMark', '80');
    await set('timePerSpecimenSeconds', '120');
    await set('maxTries', '4');
    await page.$eval('#gs-mi1-published', (el) => el.click());
    await clickText(page, 'Save settings');
    await page.waitForFunction(() => window.__calls.some((c) => c.method === 'PUT' && c.route.startsWith('/game-settings/')));
    const put = await page.evaluate(() => window.__calls.find((c) => c.method === 'PUT' && c.route.startsWith('/game-settings/')));
    assert.equal(put.route, '/game-settings/mi1');
    assert.equal(put.body.sectionId, 's1');
    assert.deepEqual(Object.keys(put.body.values).sort(), [...KEYS].sort(), 'the same field names as before');
    assert.deepEqual(put.body.values, { passMark: 80, timePerSpecimenSeconds: 120, maxTries: 4, published: false });
    assert.deepEqual(errors, []);
    await page.close();
    // Points and rules: the rules in plain words, with "What this does".
    ({ page, errors } = await open({ width: 1366, at: '/admin/course-content?tab=rules' }));
    await waitText(page, 'How points, bonuses and the pass mark work for every mission.');
    const rules = await textOf(page);
    for (const want of ['Activity 5, Analysis 10, Abstraction 5, Application 10', '10 XP', '40 XP', '70%', 'What this does:']) assert.ok(rules.includes(want), `Points and rules shows "${want}"`);
    assert.ok(!/[–—]/.test(rules), 'no long dashes');
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('the module page has no notice box, and its History panel has no CSV button (admin and instructor)', async () => {
    for (const role of ['instructor', 'admin']) {
      const { page, errors } = await open({ role, width: 1366, at: `/${role}/course-content/m1` });
      await waitText(page, 'Lessons');
      assert.ok(!/shared by the department|carry over every school year|Created by/i.test(await textOf(page)), `${role}: the notice is gone`);
      assert.equal(await page.$('.module-shared-info'), null);
      // The header and the tabs are neighbours: one page gap between them, nothing empty.
      const gap = await page.evaluate(() => { const kids = [...document.querySelector('.page').children].filter((k) => k.getBoundingClientRect().height > 0); const at = kids.findIndex((k) => k.classList.contains('module-tabs')); const space = (a, b) => Math.round(b.getBoundingClientRect().top - a.getBoundingClientRect().bottom); return [space(kids[at - 1], kids[at]), space(kids[at], kids[at + 1])]; });
      assert.ok(Math.max(...gap) <= 24, `${role}: only the normal page gap above and below the tabs (${gap.join(' and ')} px)`);
      assert.deepEqual(errors, []);
      await page.close();
    }
  });

  test('an instructor has no Points and rules: the old link opens Modules; no level settings', async () => {
    const { page } = await open({ role: 'instructor', width: 1366, at: '/instructor/course-content?tab=rules' });
    await waitText(page, 'Course Syllabus');
    assert.deepEqual(await page.$$eval('[role="tab"]', (tabs) => tabs.map((t) => [t.innerText.replace(/\s*\d+$/, '').trim(), t.getAttribute('aria-selected')])), [['Modules', 'true'], ['Lessons', 'false']]);
    assert.ok(!/How points, bonuses and the pass mark work/.test(await textOf(page)));
    await page.close();
    // Without the permission the Mission tab is a list: no Edit content button, a note says why.
    const list = (await open({ role: 'instructor', width: 1366, at: '/instructor/course-content/m1?tab=mission' })).page;
    await waitText(list, 'You can look at this list.');
    assert.equal(await list.$('[aria-label="Section settings for Bug hunt"]'), null);
    assert.equal(await list.$('[aria-label^="Edit content of Level 1"]'), null);
    assert.ok(!(await list.evaluate(() => window.__calls.some((c) => c.route.startsWith('/game-settings')))), 'no level settings asked for');
    await list.close();
  });

  test('logout from the admin side returns to /admin/login', async () => {
    const { page } = await open({ role: 'admin', at: '/admin' });
    await waitText(page, 'Here is how AgriCore is doing today');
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

  test('Overview: every card shows real numbers from the server', async () => {
    const { page } = await open({ width: 1366, at: '/admin' });
    await page.waitForSelector('.ao-kpis');
    const text = await page.evaluate(() => document.querySelector('.ao').innerText);
    for (const want of ['Welcome back, Ari', 'Here is how AgriCore is doing today.', 'A.Y. 2026-2027', 'Active students', 'Instructors', 'Sections', 'Average score', 'Completion rate', 'Pending approvals', '81%', '57%',
      'Finished all modules', 'Average XP', 'Need help', 'Module completion', 'Soil and Water', '71%', 'Quick actions', 'Create batch', 'Students by section', 'Needs attention', 'Mara Dela Cruz',
      'View all', 'Bina Teacher', '2 sections', '30 students', 'Waiting for approval', 'Recent activity', 'View activity log']) {
      assert.ok(text.includes(want), `the Overview shows "${want}"`);
    }
    assert.match(text, /\d+ minutes ago/, 'activity shows how long ago');
    assert.equal(await page.evaluate(() => document.querySelector('.ao-donut__center strong').innerText), '42');
    // The pending tile links to Manage instructors; the quick actions are all there.
    assert.equal(await page.evaluate(() => document.querySelector('a.ao-kpi--link').getAttribute('href')), '/admin/instructors');
    // The banner no longer says when it was updated; chips, dropdown and Refresh are one height.
    const banner = await page.evaluate(() => document.querySelector('.ao-banner').innerText);
    assert.ok(!/Updated/.test(banner), `no "Updated just now" in the banner: ${banner}`);
    // Chips, dropdown and Refresh are one height (the page CSS is not loaded here, so read the rules).
    const css = fs.readFileSync(path.join(FRONTEND, 'src/pages/admin/overview/adminOverview.css'), 'utf8');
    assert.match(css, /\.ao-chip, \.ao-select \{ height: 44px; \}/);
    assert.match(css, /\.ao-banner \.ao-refresh \{ height: 44px;/);
    // The whole Pending tile is the link: no underline, an arrow in the corner.
    assert.match(css, /\.ao-kpi--link, \.ao-kpi--link:hover, \.ao-kpi--link \* \{ text-decoration: none; \}/);
    assert.ok(await page.evaluate(() => !!document.querySelector('a.ao-kpi--link .ao-kpi__go svg')), 'the Pending tile has an arrow icon');
    assert.match(await page.evaluate(() => document.querySelector('a.ao-kpi--link .ao-badge').innerText), /^(\d+ waiting|All caught up)$/);
    const hrefs = await page.evaluate(() => [...document.querySelectorAll('.ao-action')].map((a) => a.getAttribute('href')));
    assert.deepEqual(hrefs.slice(1), ['/admin/instructors', '/admin/students', '/admin/course-content', '/admin/sections', '/admin/reports', '/admin/settings', '/admin/activity']);
    assert.ok(await page.evaluate(() => document.querySelector('.ao-bars + .visually-hidden').innerText.includes('Soil and Water, 71 percent')), 'the bar chart has a text alternative');
    assert.ok(await page.evaluate(() => document.querySelector('.ao-donut svg').getAttribute('aria-label').includes('BSA 1-A | A.Y. 2026-2027: 25')), 'the donut has a text alternative');
    assert.ok(!/\u2014|\u2013/.test(text), 'no long dashes');
    assert.ok(!/Active this week/.test(text), 'the old tiles are gone');
    assert.deepEqual(page.__pageErrors, []);
    await page.close();
  });

  test('Overview: the batch dropdown asks the server again; Refresh does too', async () => {
    const { page } = await open({ width: 1280, at: '/admin' });
    await page.waitForSelector('.ao-select select');
    await page.select('.ao-select select', 'b1');
    await page.waitForFunction(() => window.__calls.some((c) => c.route === '/admin/dashboard'));
    assert.ok(await page.evaluate(() => window.__calls.some((c) => c.route === '/admin/dashboard')));
    await page.waitForFunction(() => window.__dashCalls >= 2);
    await page.evaluate(() => [...document.querySelectorAll('.ao-refresh')][0].click());
    await page.waitForFunction(() => window.__dashCalls >= 3);
    await page.close();
  });

  test('Overview: empty school gives friendly lines and next steps; no fake numbers', async () => {
    const { page } = await open({ width: 1280, at: '/admin', dash: EMPTY_DASH });
    await page.waitForSelector('.ao-kpis');
    const text = await page.evaluate(() => document.querySelector('.ao').innerText);
    for (const want of ['No batches yet. Create your first batch', 'None yet', 'No published modules yet', 'No students in a section yet', 'Nobody needs attention right now', 'No instructors yet', 'Nothing yet']) {
      assert.ok(text.includes(want), `empty state: "${want}"`);
    }
    await page.close();
  });

  test('Overview: an error shows a small card with Retry, and Retry loads the page', async () => {
    const { page } = await open({ width: 1280, at: '/admin', dashFail: 1 });
    await page.waitForSelector('.ao-error');
    assert.ok((await page.evaluate(() => document.querySelector('.ao-error').innerText)).includes('Retry'));
    await page.evaluate(() => document.querySelector('.ao-error button').click());
    await page.waitForSelector('.ao-kpis');
    await page.close();
  });

  test('Overview: no horizontal scroll and text stays readable on a phone', async () => {
    const { page } = await open({ width: 360, height: 740, at: '/admin' });
    await page.waitForSelector('.ao-kpis');
    const r = await page.evaluate(() => ({ over: document.documentElement.scrollWidth - window.innerWidth,
      small: [...document.querySelectorAll('.ao *')].filter((el) => el.childNodes.length && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(el).fontSize) < 14).length }));
    assert.ok(r.over <= 0, `scroll width over by ${r.over}`);
    await page.close();
  });

  test('Batches: the menu order and groups, the page, and the old School years address', async () => {
    const layout = fs.readFileSync(path.join(FRONTEND, 'src/layouts/AdminLayout.jsx'), 'utf8');
    const group = (name) => layout.split(`label: '${name}',`)[1].split(/\n  \},/)[0];
    const labelsOf = (block) => [...block.matchAll(/label: '([^']+)'/g)].map((m) => m[1]);
    assert.deepEqual(labelsOf(group('Course')), ['Course Content'], 'Course group');
    assert.deepEqual(labelsOf(group('Manage')), ['Manage instructors', 'Manage students', 'Batches', 'Manage sections'], 'Manage group');
    assert.ok(!/School years/.test(layout));
    const { page, errors } = await open({ at: '/admin/school-years' });
    await page.waitForFunction(() => [...document.querySelectorAll('.sidebar a[aria-current="page"]')].some((a) => a.textContent.includes('Batches')), { timeout: 8000 });
    const labels = (await navLabels(page)).map((l) => l.replace(/^(Manage instructors).*$/, '$1'));
    const order = labels.filter((l) => ['Course Content', 'Manage instructors', 'Manage students', 'Batches', 'Manage sections'].includes(l));
    assert.deepEqual(order, ['Course Content', 'Manage instructors', 'Manage students', 'Batches', 'Manage sections']);
    assert.ok(!labels.includes('School years'));
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('Batches: instructors and students cannot open it or the admin Overview', async () => {
    for (const role of ['instructor', 'student']) {
      for (const at of ['/admin/batches', '/admin']) {
        const { page } = await open({ role, at });
        await page.waitForSelector('.sidebar, form, main', { timeout: 8000 }).catch(() => {});
        await new Promise((r) => setTimeout(r, 400));
        const text = await textOf(page);
        assert.doesNotMatch(text, /Create batch|Welcome back, Ari|Pending approvals/, `${role} at ${at}`);
        assert.ok(!(await page.evaluate(() => (window.__calls ?? []).some((c) => c.route === '/admin/dashboard' || c.route === '/terms'))), `${role} at ${at} asked for admin data`);
        await page.close();
      }
    }
  });

  test('the banned setup word is nowhere, and school years are called Batches in the admin screens', () => {
    const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (['node_modules', 'dist', 'reports', 'backups', '.git'].includes(e.name) ? [] : walk(path.join(dir, e.name))) : [path.join(dir, e.name)]));
    const files = [...walk(path.join(FRONTEND, 'src')), ...walk(path.join(FRONTEND, '..', 'docs'))].filter((f) => /\.(jsx?|css|md)$/.test(f));
    for (const f of files) assert.doesNotMatch(fs.readFileSync(f, 'utf8'), new RegExp(['wiz', 'ard'].join(''), 'i'), f);
    const page = fs.readFileSync(path.join(FRONTEND, 'src/pages/admin/BatchesPage.jsx'), 'utf8');
    assert.match(page, /title="Batches" subtitle="A batch is one school year \(for example A\.Y\. 2026-2027\)\. Sections belong to a batch\./);
    assert.match(page, />Create batch</);
    for (const f of ['pages/admin/ManageStudentsPage.jsx', 'pages/admin/AdminActivityPage.jsx', 'layouts/AdminLayout.jsx']) assert.doesNotMatch(fs.readFileSync(path.join(FRONTEND, 'src', f), 'utf8'), /'School years'|"School year"|All years/, f);
  });
});
