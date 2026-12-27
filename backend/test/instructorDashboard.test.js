/**
 * The Class Dashboard page: the one status rule in the browser, the attention strip and tile
 * words (singular and plural, never a password), and the page in Chrome against a stubbed
 * /instructor/dashboard: tiles, charts, table sort, search and paging, filters in the address,
 * the drawer, the help panel, empty states and the phone layout.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { after, before, describe, test } from 'node:test';
import { studentStatusOf, findLessonsToReteach, comparePriority, publishedCourse } from '../../frontend/src/utils/analytics.js';
import {
  attentionRows,
  bucketSummary,
  kpiTiles,
  lastActiveText,
  moduleSummary,
  pageText,
  readFilters,
  statusSummary,
} from '../../frontend/src/components/instructor/dashboard/dashboardText.js';
import { seedFixture, startTestServer } from './helpers.js';
import { detailStub } from './studentDetailStub.js';

const FRONTEND = fs.realpathSync.native(path.resolve(new URL('../../frontend', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')));
const CHROME = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium']
  .find((candidate) => candidate && fs.existsSync(candidate));

const metrics = (over = {}) => ({ totalLessons: 4, progressPercent: 50, attemptsCount: 3, daysInactive: 1, averageBestScore: 80, ...over });

describe('the one needs help rule', () => {
  test('a student at 100% is Finished and never flagged, even when quiet for weeks', () => {
    assert.equal(studentStatusOf(metrics({ progressPercent: 100, daysInactive: 40, averageBestScore: 30 })).status, 'finished');
  });
  test('no activity for 7 days needs help; 6 days does not', () => {
    assert.equal(studentStatusOf(metrics({ daysInactive: 7 })).status, 'needs-help');
    assert.equal(studentStatusOf(metrics({ daysInactive: 7 })).reason, 'No activity for 7 days');
    assert.equal(studentStatusOf(metrics({ daysInactive: 6 })).status, 'on-track');
  });
  test('an average below the pass mark (70) needs help; 70 does not', () => {
    const low = studentStatusOf(metrics({ averageBestScore: 69 }));
    assert.equal(low.status, 'needs-help');
    assert.equal(low.reason, 'Average score 69%');
    assert.equal(studentStatusOf(metrics({ averageBestScore: 70 })).status, 'on-track');
  });
  test('not started is separate, unless the account is 7 days old or more', () => {
    const now = new Date('2026-12-17T08:00:00Z');
    const none = metrics({ attemptsCount: 0, daysInactive: null, averageBestScore: null, progressPercent: 0 });
    assert.equal(studentStatusOf(none, { accountCreatedAt: '2026-12-16T08:00:00Z', now }).status, 'not-started');
    const old = studentStatusOf(none, { accountCreatedAt: '2026-12-01T08:00:00Z', now, firstModuleNumber: 1 });
    assert.equal(old.status, 'needs-help');
    assert.equal(old.reason, 'Has not started Module 1');
    assert.equal(studentStatusOf(none, { accountCreatedAt: null, now }).status, 'not-started');
  });
  test('the order puts needs help first and finished last', () => {
    const row = (status, over = {}) => ({ status, student: { lastName: 'X' }, metrics: { daysInactive: 0, averageBestScore: 80, ...over } });
    const sorted = [row('finished'), row('on-track'), row('not-started'), row('needs-help', { daysInactive: 9 }), row('needs-help', { daysInactive: 20 })].sort(comparePriority);
    assert.deepEqual(sorted.map((r) => r.status), ['needs-help', 'needs-help', 'not-started', 'on-track', 'finished']);
    assert.equal(sorted[0].metrics.daysInactive, 20);
  });
});

describe('dashboard words', () => {
  test('attention rows: zero rows left out; singular and plural are right; never a password', () => {
    assert.deepEqual(attentionRows({}), []);
    const rows = attentionRows({ pendingRequests: 1, needHelp: 1, inactive: 2, temporaryPasswordSections: 1 });
    assert.deepEqual(rows.map((r) => r.text), [
      '1 student request is waiting for you',
      '1 student needs help',
      '2 students have had no activity for 7 days or more',
      '1 section still uses a temporary password. Change it in My sections.',
    ]);
    assert.equal(attentionRows({ needHelp: 3 })[0].text, '3 students need help');
    assert.equal(attentionRows({ temporaryPasswordSections: 2 })[0].text, '2 sections still use a temporary password. Change it in My sections.');
    assert.ok(!/1234|password:/i.test(JSON.stringify(rows)));
  });
  test('tiles, summaries, pages and dates in easy words', () => {
    const tiles = kpiTiles({ students: 1, averageProgress: 50, averageScore: null, scoredStudents: 0, missionPassRate: null, tries: 0, needHelp: 0, activeThisWeek: 1, passMark: 70 });
    assert.deepEqual(tiles.map((t) => t.label), ['Students', 'Average progress', 'Average score', 'Mission pass rate', 'Need help', 'Active this week']);
    assert.deepEqual(tiles.map((t) => t.display), ['1', '50%', 'No data', 'No data', '0', '1']);
    assert.equal(tiles[2].help, 'No scores yet');
    assert.match(tiles[3].info, /0 mission level tries/);
    assert.equal(statusSummary({ 'needs-help': 1, 'not-started': 0, 'on-track': 2, finished: 0 }), 'Needs help: 1, Not started: 0, On track: 2, Finished: 0.');
    assert.equal(bucketSummary([{ max: 59, count: 1 }, { max: 100, count: 0 }]), '1 student with scores. 1 below the pass mark of 70, 0 at or above it.');
    assert.equal(bucketSummary([{ max: 59, count: 0 }]), 'No scores yet.');
    assert.equal(moduleSummary([{ moduleNumber: 1, cleared: 1, students: 1 }]), 'Module 1: 1 of 1 student.');
    assert.equal(pageText({ page: 2, pageSize: 10, total: 23 }), '11 to 20 of 23');
    assert.equal(pageText({ page: 1, pageSize: 10, total: 0 }), '0 of 0');
    assert.deepEqual([null, 0, 1, 9].map(lastActiveText), ['Never', 'Today', 'Yesterday', '9 days ago']);
    const f = readFilters(new URLSearchParams('status=bad&range=forever&page=-2&bucket=70-79'));
    assert.deepEqual([f.status, f.range, f.page, f.bucket], ['', 'all', 1, '70-79']);
  });
  test('only published modules with published lessons are listed; a testing module is not', () => {
    const course = {
      modules: [{ _id: 'm1', title: 'Pests', moduleNumber: 1 }, { _id: 'm6', title: 'testing', moduleNumber: 6 }, { _id: 'm7', title: 'Draft', moduleNumber: 7 }],
      lessons: [{ _id: 'l1', moduleId: 'm1' }, { _id: 'l6', moduleId: 'm6' }, { _id: 'l7', moduleId: 'm7', isPublished: false }],
      missions: [{ _id: 'x1', lessonId: 'l1' }, { _id: 'x7', lessonId: 'l7' }],
    };
    const kept = publishedCourse(course);
    assert.deepEqual(kept.modules.map((m) => m._id), ['m1']);
    assert.deepEqual(kept.missions.map((m) => m._id), ['x1']);
  });
  test('lessons to reteach (Student Performance page): below the pass mark or 10 under the average; else a watch list of 3', () => {
    const lesson = (id, averageScore) => ({ lessonId: id, averageScore, firstAttemptPassRate: 50 });
    assert.deepEqual(findLessonsToReteach([lesson('a', 60), lesson('b', 90), lesson('c', 95), lesson('d', 92)]).reteach.map((l) => l.lessonId), ['a']);
    assert.deepEqual(findLessonsToReteach([lesson('a', 80), lesson('b', 82), lesson('c', 85), lesson('d', 90)]).watchList.map((l) => l.lessonId), ['a', 'b', 'c']);
  });
});

describe('who counts on the server', () => {
  let ctx;
  let fx;
  before(async () => { ctx = await startTestServer(); fx = await seedFixture(ctx); });
  after(async () => { await ctx?.stop(); });
  test('the student list of a section holds only students: no admin, no instructor', async () => {
    await ctx.models.User.updateOne({ _id: fx.admin._id }, { $set: { sectionId: fx.sectionA._id } });
    const r = await ctx.call('GET', `/users?role=student&sectionId=${fx.sectionA._id}`, { token: fx.tokens.teachA });
    assert.equal(r.status, 200);
    assert.ok(r.body.length >= 2);
    assert.ok(r.body.every((u) => u.role === 'student'));
  });
});

const ENTRY = `import { createRoot } from 'react-dom/client';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { AuthProvider } from '../../../src/context/AuthContext.jsx';
import { NotificationProvider } from '../../../src/context/NotificationContext.jsx';
import { ToastProvider } from '../../../src/context/ToastContext.jsx';
import AppRouter from '../../../src/routes/AppRouter.jsx';
function Spy() { const l = useLocation(); window.__loc = l.pathname + l.search; return null; }
window.__mount = (at) => createRoot(document.getElementById('root')).render(
  <MemoryRouter initialEntries={[at]}><Spy /><AuthProvider><ToastProvider><NotificationProvider><AppRouter /></NotificationProvider></ToastProvider></AuthProvider></MemoryRouter>,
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
  const entry = path.join(dir, 'class-dash-entry.jsx');
  fs.writeFileSync(entry, ENTRY);
  const out = path.join(os.tmpdir(), `agricore-class-dash-${process.pid}.js`);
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
  styles = [...main.matchAll(/import '\.\/([^']+\.css)'/g)].map((m) => fs.readFileSync(path.join(FRONTEND, 'src', m[1]), 'utf8').replace(/@import[^;]+;/g, '')).join('\n')
    + fs.readFileSync(path.join(FRONTEND, 'src/components/instructor/dashboard/classDashboard.css'), 'utf8')
    + fs.readFileSync(path.join(FRONTEND, 'src/components/instructor/studentDetail/studentDetail.css'), 'utf8');
  const puppeteer = createRequire(path.join(FRONTEND, 'package.json'))('puppeteer-core');
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
});
after(async () => { await browser?.close(); });

/** A dashboard answer like the server's, 12 students, for the stubbed API. */
function payload(params) {
  const status = params.get('status') ?? null;
  const section = params.get('section') ?? null;
  const n = section === 's2' ? 2 : 12;
  const statuses = ['needs-help', 'needs-help', 'needs-help', 'not-started', 'on-track', 'on-track', 'on-track', 'on-track', 'on-track', 'on-track', 'on-track', 'finished'].slice(0, n);
  let rows = statuses.map((s, i) => ({
    id: `aaaaaaaaaaaaaaaaaaaaaa${String(i).padStart(2, '0')}`, name: `Student ${String(i + 1).padStart(2, '0')}`, sortName: `${i}`, sectionId: 's1', section: 'BSA 1-A', progressPercent: s === 'finished' ? 100 : 40,
    averageScore: s === 'not-started' ? null : s === 'needs-help' ? 52 : 85, missionsPassed: 3, missionsTotal: 10, lastActiveAt: new Date().toISOString(), daysInactive: s === 'needs-help' ? 9 : 1,
    status: s, statusLabel: { 'needs-help': 'Needs help', 'not-started': 'Not started', 'on-track': 'On track', finished: 'Finished' }[s], reason: s === 'needs-help' ? 'No activity for 9 days' : 'Doing well',
  }));
  if (status) rows = rows.filter((r) => r.status === status);
  const q = (params.get('q') ?? '').toLowerCase();
  if (q) rows = rows.filter((r) => r.name.toLowerCase().includes(q));
  const page = Math.max(1, Number(params.get('page') ?? 1));
  const pages = Math.max(1, Math.ceil(rows.length / 10));
  const count = (s) => statuses.filter((x) => x === s).length;
  return {
    refreshedAt: new Date().toISOString(),
    filters: {},
    options: { sections: [{ id: 's1', label: 'BSA 1-A' }, { id: 's2', label: 'BSA 1-B' }], modules: [{ id: 'm1', moduleNumber: 1, title: 'Pest Basics' }, { id: 'm2', moduleNumber: 2, title: 'Plant Pathology' }, { id: 'm3', moduleNumber: 3, title: 'Weeds' }] },
    rule: { passMark: 70, inactiveDays: 7 },
    attention: { pendingRequests: 2, needHelp: count('needs-help'), inactive: count('needs-help'), temporaryPasswordSections: 1 },
    kpis: { students: n, averageProgress: 45, averageScore: 78, scoredStudents: n - 1, missionPassRate: 64, tries: 40, needHelp: count('needs-help'), activeThisWeek: 8, passMark: 70 },
    statusCounts: { 'needs-help': count('needs-help'), 'not-started': count('not-started'), 'on-track': count('on-track'), finished: count('finished') },
    scoreBuckets: [{ key: '0-59', label: '0 to 59', min: 0, max: 59, count: 3 }, { key: '60-69', label: '60 to 69', min: 60, max: 69, count: 0 }, { key: '70-79', label: '70 to 79', min: 70, max: 79, count: 0 }, { key: '80-89', label: '80 to 89', min: 80, max: 89, count: 8 }, { key: '90-100', label: '90 to 100', min: 90, max: 100, count: 0 }],
    modules: [1, 2, 3].map((i) => ({ moduleId: `m${i}`, moduleNumber: i, title: ['Pest Basics', 'Plant Pathology', 'Weeds'][i - 1], cleared: 1, students: n, completionRate: 8, averageScore: 70 + i })),
    lessons: { reteach: [{ lessonId: 'l1', moduleId: 'm1', moduleNumber: 1, lessonNumber: 2, title: 'Natural enemies of rice pests and how to keep them in the field', averageScore: 55, firstTryPassRate: 40, students: 3, fewStudents: true }], watchList: [], classAverage: 78 },
    activity: Array.from({ length: 30 }, (_, i) => ({ date: new Date(Date.now() - (29 - i) * 86400000).toISOString().slice(0, 10), active: i % 3 })),
    table: { rows: rows.slice((page - 1) * 10, page * 10), total: rows.length, page, pageSize: 10, pages },
  };
}

/** A Student Performance answer like the server's, built on the dashboard rows. */
function perfPayload() {
  const base = payload(new URLSearchParams());
  const id = (i) => `aaaaaaaaaaaaaaaaaaaaaa${String(i).padStart(2, '0')}`;
  const people = (list) => list.map((r) => ({ id: r.id, name: r.name, initials: 'S', avatarColor: 1, avatar: null, section: r.section, averageScore: r.averageScore, status: r.status, statusLabel: r.statusLabel, reason: r.reason }));
  return {
    refreshedAt: base.refreshedAt,
    filters: {},
    options: base.options,
    rule: { passMark: 70 },
    kpis: { students: 12, averageScore: 78, scoredStudents: 11, firstTryPassRate: 61, firstTries: 33, attempts: 40, levelsPassed: 36, levelsTotal: 120, needHelp: 3, topScore: { score: 98, name: 'Student 05', id: id(4) }, passMark: 70 },
    statusCounts: base.statusCounts,
    chartSections: [{ id: 's1', label: 'BSA 1-A' }, { id: 's2', label: 'BSA 1-B' }],
    byModule: base.modules.map((m) => ({ moduleId: m.moduleId, moduleNumber: m.moduleNumber, title: m.title, average: m.averageScore, bySection: { s1: m.averageScore, s2: m.averageScore - 5 } })),
    trend: Array.from({ length: 8 }, (_, i) => ({ week: new Date(Date.now() - (7 - i) * 7 * 86400000).toISOString().slice(0, 10), average: i < 3 ? null : 70 + i, tries: i < 3 ? 0 : 4 })),
    heatmap: base.modules.map((m, mi) => ({ moduleId: m.moduleId, moduleNumber: m.moduleNumber, title: m.title, levels: [1, 2, 3].map((l) => ({ missionId: id(50 + mi * 3 + l), level: l, lessonNumber: l, passed: 6 - l, students: 12, percent: Math.round(((6 - l) / 12) * 100) })) })),
    triesByModule: base.modules.map((m) => ({ moduleId: m.moduleId, moduleNumber: m.moduleNumber, title: m.title, firstTry: 8, afterRetries: 3, notYet: 2 })),
    scoreBuckets: base.scoreBuckets,
    topPerformers: people(base.table.rows.slice(4, 9)),
    toSupport: people(base.table.rows.slice(0, 3)),
    level: null,
    table: base.table,
  };
}

async function open({ width = 1366, at = '/instructor', empty = false, perms = null } = {}) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  await page.setViewport({ width, height: 900, isMobile: width < 1024, hasTouch: width < 1024 });
  await page.setRequestInterception(true);
  page.on('request', (request) => {
    if (request.url().startsWith('http://app.test/')) request.respond({ status: 200, contentType: 'text/html', body: '<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div></body></html>' });
    else request.abort();
  });
  await page.goto('http://app.test/');
  await page.evaluate(({ src, detailSrc, perf, isEmpty, permissions }) => {
    localStorage.clear();
    sessionStorage.clear();
    const payloadOf = new Function(`return ${src}`)();
    const detailOf = new Function(`return ${detailSrc}`)();
    window.__reminders = 0;
    const token = btoa(JSON.stringify({ sub: 'teach-1', role: 'instructor' })).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
    localStorage.setItem('agricore.token', `x.${token}.x`);
    const me = { _id: 'teach-1', role: 'instructor', status: 'active', firstName: 'Tess', lastName: 'Teacher', email: 't@x.test', assignedSectionIds: ['s1', 's2'], ...(permissions ? { permissions } : {}) };
    window.__calls = [];
    window.fetch = async (url, options = {}) => {
      const parsed = new URL(url);
      const route = parsed.pathname.replace(/^\/api/, '');
      window.__calls.push(route + parsed.search);
      let result = [];
      if (route === '/auth/me') result = { user: me };
      else if (route === '/users/teach-1') result = me;
      else if (route === '/instructor/dashboard') {
        result = payloadOf(parsed.searchParams);
        if (isEmpty) result = { ...result, kpis: { ...result.kpis, students: 0 }, attention: { pendingRequests: 0, needHelp: 0, inactive: 0, temporaryPasswordSections: 0 } };
      } else if (/^\/students\/[a-f0-9]{24}\/detail$/.test(route)) {
        result = detailOf(route.split('/')[2], payloadOf(new URLSearchParams()).table.rows.map((r) => r.id), parsed.searchParams.get('list'));
      } else if (/^\/students\/[a-f0-9]{24}\/reminder$/.test(route) && options.method === 'POST') {
        window.__reminders += 1;
        result = { sent: true, message: 'Reminder sent to Student.', body: 'Hi Student, your instructor invites you to continue Module 1 in AgriCore.', nextAllowedAt: new Date(Date.now() + 86400000).toISOString() };
      } else if (route === '/performance') {
        const level = parsed.searchParams.get('level');
        result = { ...perf, level: level ? { missionId: level, label: 'Module 1, level 2' } : null };
      } else if (route === '/users' && parsed.searchParams.get('role') === 'student' && parsed.searchParams.get('sectionId') !== 's1') {
        result = [];
      } else if (route === '/users' && parsed.searchParams.get('role') === 'student') {
        result = payloadOf(new URLSearchParams()).table.rows.slice(0, 3).map((r, i) => ({ _id: r.id, role: 'student', status: 'active', firstName: 'Student', lastName: `0${i + 1}`, sectionId: 's1', schoolId: `2026-000${i}` }));
      } else if (route === '/account-requests') result = { requests: [] };
      else if (route === '/sections/mine') result = [];
      else if (route === '/notifications/unread-count') result = { count: 0 };
      else if (route === '/health') result = { status: 'ok' };
      return new Response(JSON.stringify(result), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
  }, { src: payload.toString(), detailSrc: detailStub.toString(), perf: perfPayload(), isEmpty: empty, permissions: perms });
  await page.addStyleTag({ content: styles });
  await page.addScriptTag({ content: bundle });
  await page.evaluate((to) => window.__mount(to), at);
  return { page, errors };
}
const panelName = (page, name) => page.waitForFunction((n) => document.querySelector('.sd-head__name')?.innerText === n && document.querySelector('.sd-actions'), { timeout: 20000 }, name);
const textOf = (page) => page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
const waitText = (page, text) => page.waitForFunction((t) => document.body.innerText.replace(/\s+/g, ' ').includes(t), { timeout: 20000 }, text);
const lastCall = (page) => page.evaluate(() => window.__calls.filter((c) => c.startsWith('/instructor/dashboard')).at(-1));
const clickText = (page, selector, text) => page.evaluate((s, t) => [...document.querySelectorAll(s)].find((el) => el.innerText.replace(/\s+/g, ' ').includes(t))?.click(), selector, text);

describe('the Class Dashboard on screen', { skip: !CHROME && 'Chrome not found' }, () => {
  test('header, attention strip, six tiles, six charts and the table; equal counts; no password', async () => {
    const { page, errors } = await open();
    await waitText(page, 'Class Dashboard');
    await waitText(page, 'Student details');
    await page.waitForFunction(() => document.querySelectorAll('[data-chart] .recharts-surface').length >= 3, { timeout: 20000 });
    const text = await textOf(page);
    for (const line of ['How your students are doing in Principles of Crop Protection I', 'Data refreshed at', '2 student requests are waiting for you', '3 students need help', '1 section still uses a temporary password. Change it in My sections.', 'Students by status', 'Score distribution', 'Module completion', 'Lessons to reteach', 'Score and completion by module', 'Activity in the last 30 days', '1 of 12 students', 'based on 3 students', 'Few students', '1 to 10 of 12']) {
      assert.ok(text.includes(line), line);
    }
    assert.equal(await page.$$eval('.cd-kpi', (els) => els.length), 6);
    const needHelpTile = await page.$eval('[data-kpi="needs-help"] .cd-kpi__value', (el) => el.innerText);
    const chip = await page.$eval('.cd-chips .cd-key--needs-help strong', (el) => el.innerText);
    assert.equal(needHelpTile, '3');
    assert.equal(chip, '3');
    assert.ok(!/1234|joinPassword|testing/.test(text));
    // Needs help first, with an icon and words.
    const first = await page.$eval('.cd-table tbody tr .cd-chip', (el) => el.innerText.trim());
    assert.equal(first, 'Needs help');
    assert.equal(await page.$$eval('.cd-chip--finished, .cd-chip--on-track', (els) => els.filter((el) => getComputedStyle(el).color === 'rgb(180, 42, 38)').length), 0, 'red only for Needs help');
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('filters, sort, search and paging change the request and the address', async () => {
    const { page } = await open();
    await waitText(page, 'Student details');
    await page.click('[data-kpi="needs-help"] .cd-kpi__tap');
    await page.waitForFunction(() => window.__loc.includes('status=needs-help'));
    await page.waitForFunction(() => window.__calls.some((c) => c.startsWith('/instructor/dashboard?') && c.includes('status=needs-help')));
    assert.match(await lastCall(page), /status=needs-help/);
    await waitText(page, '1 to 3 of 3');
    await page.select('#cd-f-section', 's2');
    await page.waitForFunction(() => window.__loc.includes('section=s2'));
    await page.waitForFunction(() => document.querySelector('[data-kpi="students"] .cd-kpi__value')?.innerText === '2');
    await page.select('#cd-f-section', '');
    // One change at a time: each builds on the address of the last render.
    await page.waitForFunction(() => !window.__loc.includes('section='));
    await page.select('#cd-f-status', '');
    await waitText(page, '1 to 10 of 12');
    await clickText(page, '.cd-sort', 'Average score');
    await page.waitForFunction(() => window.__loc.includes('sort=score'));
    await page.type('.cd-search input', 'Student 1');
    await page.waitForFunction(() => window.__loc.includes('q=Student'), { timeout: 5000 });
    await page.focus('.cd-search input');
    await page.keyboard.down('Control');
    await page.keyboard.press('KeyA');
    await page.keyboard.up('Control');
    await page.keyboard.press('Backspace');
    assert.equal(await page.$eval('.cd-search input', (el) => el.value), '');
    await page.waitForFunction(() => !window.__loc.includes('q='), { timeout: 5000 });
    await waitText(page, '1 to 10 of 12');
    await clickText(page, '.cd-pager button', 'Next');
    await page.waitForFunction(() => window.__loc.includes('page=2'));
    await waitText(page, '11 to 12 of 12');
    await page.close();
  });

  test('a chart button filters the table; a row opens the student panel with why', async () => {
    const { page, errors } = await open();
    await waitText(page, 'Student details');
    await page.waitForSelector('[data-chart="cd-status"] .cd-key--finished');
    await page.click('[data-chart="cd-status"] .cd-key--finished');
    await page.waitForFunction(() => window.__loc.includes('status=finished'));
    await waitText(page, '1 to 1 of 1');
    await page.click('[data-chart="cd-scores"] .cd-key');
    await page.waitForFunction(() => window.__loc.includes('bucket=0-59'));
    await page.click('.cd-table tbody tr .cd-namebtn');
    await waitText(page, 'Why this status: No activity for 9 days.');
    await waitText(page, 'Mission levels passed');
    await waitText(page, '1 of 25');
    await waitText(page, 'Module progress');
    await waitText(page, 'Locked until the module is read');
    assert.ok(await page.$('.sd-drawer .sd-head .student-avatar'), 'the profile circle is shown');
    assert.ok((await page.evaluate(() => window.__calls)).some((c) => /^\/students\/[a-f0-9]{24}\/detail\?list=dashboard/.test(c)), 'the new endpoint is used');
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('the student panel: URL, arrows and keys, focus trap, Esc returns focus, no reminder button', async () => {
    const { page } = await open();
    await waitText(page, 'Student details');
    await page.focus('.cd-table tbody tr:nth-child(2) .cd-namebtn');
    await page.keyboard.press('Enter');
    await panelName(page, 'Student 02');
    await page.waitForFunction(() => window.__loc.includes('student=aaaaaaaaaaaaaaaaaaaaaa01'));
    await waitText(page, '2 of 10');
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(() => window.__loc.includes('student=aaaaaaaaaaaaaaaaaaaaaa02'));
    await panelName(page, 'Student 03');
    await page.keyboard.press('ArrowLeft');
    await page.waitForFunction(() => window.__loc.includes('student=aaaaaaaaaaaaaaaaaaaaaa01'));
    await panelName(page, 'Student 02');
    await page.click('.sd-actions button[aria-label="Next student"]');
    await page.waitForFunction(() => window.__loc.includes('student=aaaaaaaaaaaaaaaaaaaaaa02'));
    await panelName(page, 'Student 03');
    for (let i = 0; i < 30; i += 1) await page.keyboard.press('Tab');
    assert.ok(await page.evaluate(() => Boolean(document.activeElement?.closest('.sd-drawer'))), 'Tab stays inside the panel');
    const hasReminder = await page.evaluate(() => [...document.querySelectorAll('.sd-drawer button')].some((b) => /Send a reminder/.test(b.innerText)));
    assert.equal(hasReminder, false, 'reminders are admin only, so an instructor sees no reminder button');
    assert.equal(await page.evaluate(() => window.__reminders), 0);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('.sd-drawer'));
    await page.waitForFunction(() => !window.__loc.includes('student='));
    assert.match(await page.evaluate(() => document.activeElement?.className + ' ' + document.activeElement?.innerText), /cd-namebtn.*Student 02/s, 'focus returns to the clicked row');
    await page.close();
  });

  test('a link with ?student= opens the panel; a phone gets the full screen sheet', async () => {
    const { page } = await open({ width: 360, at: '/instructor?student=aaaaaaaaaaaaaaaaaaaaaa03' });
    await panelName(page, 'Student 04');
    const box = await page.$eval('.sd-drawer', (el) => { const r = el.getBoundingClientRect(); return { w: r.width, sw: document.documentElement.scrollWidth }; });
    assert.equal(Math.round(box.w), 360);
    assert.ok(box.sw <= 360, 'no sideways scroll');
    assert.equal(await page.$eval('.sd-head .student-avatar', (el) => el.getBoundingClientRect().width), 56);
    await page.close();
  });

  test('Student Performance: tiles, charts, a heatmap cell filters the table, a top performer opens the panel', async () => {
    const { page, errors } = await open({ at: '/instructor/performance' });
    await waitText(page, 'How each student and section is performing in assessments and missions');
    await page.waitForFunction(() => document.querySelectorAll('.cd-kpi').length === 6 && document.querySelector('[data-chart="sp-people"]'));
    const text = await textOf(page);
    for (const words of ['First try pass rate', 'Mission attempts', 'Students who need help', 'Top score', 'Average score by module', 'Score trend', 'Mission level pass rate', 'First try or retry', 'Score distribution', 'Top performers', 'Students to support', 'First try pass rate']) assert.ok(text.includes(words), words);
    await page.waitForSelector('.sp-heat__cell');
    assert.match(await page.$eval('.sp-heat__cell', (el) => el.getAttribute('aria-label')), /Module 1, level 1: 42% passed \(5 of 12 students\)/);
    await page.click('.sp-heat tbody tr:first-child td:nth-of-type(2) .sp-heat__cell');
    await page.waitForFunction(() => window.__loc.includes('level='));
    await waitText(page, 'Showing students who have not passed Module 1, level 2.');
    await clickText(page, '.sp-person', 'Student 05');
    await panelName(page, 'Student 05');
    assert.ok((await page.evaluate(() => window.__calls)).some((c) => /^\/students\/[a-f0-9]{24}\/detail\?list=performance.*level=/.test(c)), 'the arrows follow the filtered table');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('.sd-drawer'));
    await page.click('.cd-table tbody tr .cd-namebtn');
    await panelName(page, 'Student 01');
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('the roster opens the same panel from a row or a name', async () => {
    const { page, errors } = await open({ at: '/instructor/roster' });
    await page.waitForSelector('.cell-userbtn', { timeout: 20000 });
    await page.click('.cell-userbtn');
    await panelName(page, 'Student 01');
    assert.ok((await page.evaluate(() => window.__calls)).some((c) => /detail\?list=roster/.test(c)));
    assert.ok(!(await textOf(page)).includes('View in roster'), 'no link to the page it is already on');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('.sd-drawer'));
    assert.match(await page.evaluate(() => document.activeElement?.className ?? ''), /cell-userbtn/, 'focus returns to the name');
    await page.evaluate(() => document.querySelectorAll('tbody tr')[1]?.querySelector('td:nth-last-child(3)')?.click());
    await panelName(page, 'Student 02');
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('help on the first visit only, and from the More menu', async () => {
    const { page } = await open();
    await waitText(page, 'How to read this dashboard');
    await clickText(page, '.cd-help button', 'Got it');
    await page.waitForFunction(() => !document.querySelector('.cd-help'));
    assert.equal(await page.evaluate(() => localStorage.getItem('agricore.classDashboard.help.seen.teach-1')), '1');
    await clickText(page, '.cd-header button', 'More');
    await clickText(page, '.cd-menu__list button', 'How to read this dashboard');
    await page.waitForSelector('.cd-help');
    const text = await textOf(page);
    assert.ok(text.includes('Approve requests') && text.includes('View roster') && text.includes('Open Course Content'));
    assert.equal(await page.$eval('.cd-quick .cd-quick__count', (el) => el.innerText), '2');
    await page.close();
  });

  test('empty: no students yet, and All caught up', async () => {
    const { page } = await open({ empty: true });
    await waitText(page, 'No students yet');
    await waitText(page, 'All caught up.');
    assert.equal(await page.$$eval('.cd-kpi', (els) => els.length), 0);
    await page.close();
  });

  test('a phone: one Filters button with a sheet, tiles two by two, student cards, no sideways scroll', async () => {
    const { page, errors } = await open({ width: 360 });
    await waitText(page, 'Student details');
    assert.equal(await page.evaluate(() => window.scrollY), 0, 'the first visit does not jump down the page');
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.cd-filters__row')).display), 'none');
    await page.click('.cd-filters__open');
    await page.waitForSelector('#cd-s-section');
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.cd-kpis')).gridTemplateColumns.split(' ').length), 2);
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.cd-table--wide')).display), 'none');
    assert.ok((await page.$$('.cd-cards li')).length >= 1);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth && window.innerWidth === 360), true, 'no sideways scroll, no zoom out');
    // The charts load in their own chunk: wait for the last one before measuring the order.
    await page.waitForSelector('[data-chart="cd-activity"]', { timeout: 10000 });
    const order = await page.evaluate(() => ['.cd-attention', '.cd-filters', '.cd-kpis', '[data-chart="cd-status"]', '[data-chart="cd-scores"]', '[data-chart="cd-modules"]', '[data-chart="cd-reteach"]', '[data-chart="cd-radar"]', '[data-chart="cd-activity"]', '.cd-cards'].map((s) => (document.querySelector(s)?.getBoundingClientRect().top ?? -9999) + window.scrollY));
    assert.ok(order.every((top, i) => top >= 0 && (i === 0 || top > order[i - 1])), `phone order ${order.join(', ')}`);
    assert.deepEqual(errors, []);
    await page.close();
  });
});

describe('Student Performance header and export', { skip: !CHROME && 'Chrome not found' }, () => {
  test('one Download Excel button, no CSV, no "Export N students", an info popover, centered with the title', async () => {
    for (const width of [1366, 360]) {
      const { page, errors } = await open({ width, at: '/instructor/performance' });
      await page.waitForSelector('.ex-excel');
      const head = await page.evaluate(() => {
        const header = document.querySelector('.cd-header');
        const tools = header.querySelector('.cd-header__tools');
        const r = (el) => el.getBoundingClientRect();
        const mid = (el) => r(el).top + r(el).height / 2;
        return {
          buttons: [...tools.querySelectorAll('button, a.btn')].map((b) => b.getAttribute('aria-label') || b.innerText.trim()),
          text: header.innerText,
          page: document.body.innerText,
          tooltip: document.querySelector('.ex-excel').getAttribute('title'),
          heights: [...tools.querySelectorAll('.btn, .ex-info__btn')].map((b) => Math.round(r(b).height)),
          offCenter: Math.abs(mid(header.querySelector('.cd-header__text')) - mid(tools)),
          wrapped: r(tools).top >= r(header.querySelector('.cd-header__text')).bottom - 1,
          time: Math.abs(mid(tools.querySelector('.cd-header__time')) - mid(tools.querySelector('.btn'))),
        };
      });
      assert.deepEqual(head.buttons, ['Refresh', 'Download Excel', 'About the Excel file'], `${width}: Refresh, Download Excel and the info button only`);
      assert.ok(!/Export CSV|Download CSV/.test(head.page), 'no CSV on this page');
      assert.ok(!/Export \d+ students?/.test(head.page), 'no "Export N students" text');
      assert.match(head.tooltip, /^Download Excel: \d+ students?$/);
      assert.ok(head.heights.every((h) => h === 44), `every header control is 44 px: ${head.heights}`);
      if (width >= 1024) {
        assert.ok(!head.wrapped && head.offCenter <= 6, `title and actions centered (${head.offCenter}px)`);
        assert.ok(head.time <= 3, 'the refreshed time is centered with the buttons');
      }
      await page.click('.ex-info__btn');
      await page.waitForSelector('.ex-info__pop');
      const pop = await page.$eval('.ex-info__pop', (el) => ({ text: el.innerText, left: el.getBoundingClientRect().left, right: el.getBoundingClientRect().right }));
      assert.match(pop.text, /How to open in Google Sheets: download the Excel file, upload it to Google Drive and open it with Google Sheets\./);
      assert.match(pop.text, /This file has student information\. Keep it private\./);
      // Its place on the screen is checked by check:layout (student-performance-export, all five sizes) with the real styles.
      assert.ok(!/[–—]/.test(pop.text + head.text), 'no long dashes');
      assert.deepEqual(errors, []);
      await page.close();
    }
  });

  test('without the export permission the locked hint shows instead', async () => {
    const { page } = await open({ at: '/instructor/performance', perms: ['students.view', 'reports.dashboard'] });
    await page.waitForSelector('.ex-locked');
    assert.equal(await page.$('.ex-excel'), null);
    assert.match(await page.$eval('.ex-locked', (el) => el.innerText), /Ask the program head for the permission to export grades\./);
    await page.close();
  });

  test('the More menu only shows when it has something in it', async () => {
    const { page } = await open({ at: '/instructor/performance' });
    await page.waitForSelector('.ex-excel');
    assert.equal(await page.$('.cd-header .cd-menu'), null, 'Student Performance: no empty More menu');
    await page.close();
    const dash = await open({ at: '/instructor' });
    await dash.page.waitForSelector('.cd-header');
    assert.ok(await dash.page.$('.cd-header .cd-menu'), 'the Class Dashboard keeps its More menu (it has items)');
    await dash.page.close();
  });
});
