/**
 * The instructor dashboard overview: the one "needs help" rule, equal counts on the tile, the
 * attention card and the list, no section password anywhere, only published modules, grammar,
 * and the Few students tag. The page runs in Chrome against a stubbed API.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { after, before, describe, test } from 'node:test';
import { studentStatusOf, findLessonsToReteach, comparePriority, publishedCourse } from '../../frontend/src/utils/analytics.js';
import { attentionRows } from '../../frontend/src/utils/dashboardAttention.js';
import { seedFixture, startTestServer } from './helpers.js';

const FRONTEND = fs.realpathSync.native(path.resolve(new URL('../../frontend', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')));
const CHROME = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium']
  .find((candidate) => candidate && fs.existsSync(candidate));

const metrics = (over = {}) => ({ totalLessons: 4, progressPercent: 50, attemptsCount: 3, daysInactive: 1, averageBestScore: 80, ...over });

describe('the one needs help rule', () => {
  test('a student at 100% is Finished and never flagged, even when quiet for weeks', () => {
    const verdict = studentStatusOf(metrics({ progressPercent: 100, daysInactive: 40, averageBestScore: 30 }));
    assert.equal(verdict.status, 'finished');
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

describe('attention rows and course', () => {
  test('rows with zero items are left out; singular and plural are right', () => {
    assert.deepEqual(attentionRows({}), []);
    const rows = attentionRows({ pendingCount: 1, needsHelp: 1, inactive: 2 });
    assert.deepEqual(rows.map((r) => r.text), ['1 student request is waiting for you', '1 student needs help', '2 students have had no activity for 7 days or more']);
    assert.equal(attentionRows({ needsHelp: 3 })[0].text, '3 students need help');
  });
  test('the password row never carries a password', () => {
    const rows = attentionRows({ temporarySections: [{ sectionName: 'BSA 1-A', joinPassword: 'Corn field 44' }], passwordOffSections: [{ sectionName: 'BSA 1-B' }] });
    assert.equal(JSON.stringify(rows).includes('Corn field'), false);
    assert.match(rows[0].text, /^1 section still uses a temporary password\. Change it in My sections\.$/);
    assert.equal(rows[0].chip, 'Section password is off for BSA 1-B');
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
  test('lessons to reteach: below the pass mark or 10 under the average; otherwise a watch list of 3', () => {
    const lesson = (id, averageScore) => ({ lessonId: id, averageScore, firstAttemptPassRate: 50 });
    const some = findLessonsToReteach([lesson('a', 60), lesson('b', 90), lesson('c', 95), lesson('d', 92)]);
    assert.deepEqual(some.reteach.map((l) => l.lessonId), ['a']);
    assert.equal(some.watchList.length, 0);
    const none = findLessonsToReteach([lesson('a', 80), lesson('b', 82), lesson('c', 85), lesson('d', 90)]);
    assert.equal(none.reteach.length, 0);
    assert.deepEqual(none.watchList.map((l) => l.lessonId), ['a', 'b', 'c']);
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
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../../../src/context/AuthContext.jsx';
import { NotificationProvider } from '../../../src/context/NotificationContext.jsx';
import { ToastProvider } from '../../../src/context/ToastContext.jsx';
import AppRouter from '../../../src/routes/AppRouter.jsx';
window.__mount = (at) => createRoot(document.getElementById('root')).render(
  <MemoryRouter initialEntries={[at]}><AuthProvider><ToastProvider><NotificationProvider><AppRouter /></NotificationProvider></ToastProvider></AuthProvider></MemoryRouter>,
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
  const entry = path.join(dir, 'dash-entry.jsx');
  fs.writeFileSync(entry, ENTRY);
  const out = path.join(os.tmpdir(), `agricore-dash-${process.pid}.js`);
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

const day = (n) => new Date(Date.now() - n * 86400000).toISOString();
const student = (id, first, createdDaysAgo, extra = {}) => ({ _id: id, role: 'student', status: 'active', firstName: first, lastName: 'Test', email: `${first}@x.test`, sectionId: 's1', createdAt: day(createdDaysAgo), ...extra });
const attempt = (id, studentId, missionId, score, daysAgo) => ({ _id: id, studentId, missionId, score, xpEarned: score, timeSpentSeconds: 60, isPassed: score >= 70, attemptedAt: day(daysAgo) });

const DATA = {
  students: [
    student('u-fin', 'Fin', 60), student('u-low', 'Low', 60), student('u-idle', 'Idle', 60),
    student('u-new', 'New', 1), student('u-old', 'Old', 30), student('u-good', 'Good', 60),
    student('u-pend', 'Pending', 3, { status: 'pending' }),
  ],
  modules: [{ _id: 'm1', moduleNumber: 1, title: 'Pest Basics', gameType: 'decision-making' }, { _id: 'm6', moduleNumber: 6, title: 'testing', gameType: 'decision-making' }],
  lessons: [
    { _id: 'l1', moduleId: 'm1', lessonNumber: 1, title: 'Know the pests' }, { _id: 'l2', moduleId: 'm1', lessonNumber: 2, title: 'Natural enemies' },
    { _id: 'l6', moduleId: 'm6', lessonNumber: 1, title: 'Hidden', isPublished: false },
  ],
  missions: [
    { _id: 'x1', lessonId: 'l1', levelNumber: 1, maxXP: 100, isPublished: true }, { _id: 'x2', lessonId: 'l2', levelNumber: 1, maxXP: 100, isPublished: true },
    { _id: 'x6', lessonId: 'l6', levelNumber: 1, maxXP: 100, isPublished: true },
  ],
  attempts: [
    attempt('a1', 'u-fin', 'x1', 95, 20), attempt('a2', 'u-fin', 'x2', 90, 20),
    attempt('a3', 'u-low', 'x1', 50, 1),
    attempt('a4', 'u-idle', 'x1', 90, 10),
    attempt('a5', 'u-good', 'x1', 85, 1),
  ],
  progress: [
    { _id: 'p1', studentId: 'u-fin', lessonId: 'l1', status: 'completed' }, { _id: 'p2', studentId: 'u-fin', lessonId: 'l2', status: 'completed' },
  ],
  pending: [{ _id: 'r1', firstName: 'Req', lastName: 'One', email: 'r1@x.test', sectionId: 's1' }, { _id: 'r2', firstName: 'Req', lastName: 'Two', email: 'r2@x.test', sectionId: 's1' }],
  mine: [
    { _id: 's1', sectionName: 'BSA 1-A', isOpen: true, isTemporary: true, requireSectionPassword: true },
    { _id: 's2', sectionName: 'BSA 1-B', isOpen: true, isTemporary: false, requireSectionPassword: false },
  ],
};

async function open(data, { width = 1280, at = '/instructor' } = {}) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  await page.setViewport({ width, height: 900 });
  await page.setRequestInterception(true);
  page.on('request', (request) => {
    if (request.url().startsWith('http://app.test/')) request.respond({ status: 200, contentType: 'text/html', body: '<!doctype html><html><head></head><body><div id="root"></div></body></html>' });
    else request.abort();
  });
  await page.goto('http://app.test/');
  await page.evaluate(({ d }) => {
    localStorage.clear();
    sessionStorage.clear();
    const payload = btoa(JSON.stringify({ sub: 'teach-1', role: 'instructor' })).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
    localStorage.setItem('agricore.token', `x.${payload}.x`);
    const me = { _id: 'teach-1', role: 'instructor', status: 'active', firstName: 'Tess', lastName: 'Teacher', email: 't@x.test', assignedSectionIds: ['s1'] };
    window.__calls = [];
    window.fetch = async (url, options = {}) => {
      const parsed = new URL(url);
      const route = parsed.pathname.replace(/^\/api/, '');
      window.__calls.push(route + parsed.search);
      let result = [];
      if (route === '/auth/me') result = { user: me };
      else if (route === '/users/teach-1') result = me;
      else if (route === '/users') result = parsed.searchParams.get('sectionId') === 's1' ? d.students : [];
      else if (route === '/modules') result = d.modules;
      else if (route === '/lessons') result = d.lessons;
      else if (route === '/missions') result = d.missions;
      else if (route === '/missionAttempts') result = d.attempts;
      else if (route === '/progress') result = d.progress;
      else if (route === '/sections') result = [{ _id: 's1', sectionName: 'BSA 1-A' }, { _id: 's2', sectionName: 'BSA 1-B' }];
      else if (route === '/sections/mine') result = d.mine;
      else if (route === '/account-requests') result = { requests: d.pending };
      else if (route === '/game-settings/hidden') result = {};
      else if (route === '/notifications/unread-count') result = { count: 0 };
      else if (route === '/health') result = { status: 'ok' };
      return new Response(JSON.stringify(result), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
  }, { d: data });
  await page.addStyleTag({ content: styles });
  await page.addScriptTag({ content: bundle });
  await page.evaluate((to) => window.__mount(to), at);
  return { page, errors };
}
const textOf = (page) => page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
const waitText = (page, text) => page.waitForFunction((t) => document.body.innerText.replace(/\s+/g, ' ').includes(t), { timeout: 15000 }, text);

describe('the dashboard on screen', { skip: !CHROME && 'Chrome not found' }, () => {
  test('one attention card, equal counts, reasons, no passwords, only published modules', async () => {
    const { page, errors } = await open(DATA);
    await waitText(page, 'Needs your attention');
    const text = await textOf(page);
    for (const line of ['2 student requests are waiting for you', '3 students need help', '2 students have had no activity for 7 days or more', '1 section still uses a temporary password. Change it in My sections.', 'Section password is off for BSA 1-B']) {
      assert.ok(text.includes(line), line);
    }
    // The old banners are gone.
    assert.ok(!/Set a section password so students can join|temporary password: /i.test(text));
    // Tiles and their help lines; the pending student is not counted.
    await waitText(page, '6 Students Approved');
    await waitText(page, '3 Need help Low score');
    const tiles = await page.$$eval('.banner-tile', (els) => els.map((el) => el.innerText.replace(/\s+/g, ' ').trim()));
    assert.match(tiles[0], /^6 Students Approved students in your sections$/);
    assert.match(tiles[2], /^3 Need help Low score or no activity for 7 days$/);
    // The same 3 are in the list, in priority order, with reasons.
    const items = await page.$$eval('.student-progress li', (els) => els.map((el) => el.innerText.replace(/\s+/g, ' ')));
    assert.equal(items.length, 5, 'top 5 only');
    assert.match(items[0], /Idle Test.*Needs help/);
    assert.match(items.join('|'), /Old Test.*Needs help.*Has not started Module 1/);
    assert.match(items.join('|'), /Idle Test.*No activity for 10 days/);
    assert.match(items.join('|'), /Low Test.*Average score 50%/);
    assert.match(items.join('|'), /New Test.*Not started/);
    assert.ok(!items.join('|').includes('Fin Test'), 'the finished student is last, so not in the top 5');
    assert.equal(items.filter((i) => i.includes('Needs help')).length, 3);
    // Finished is never red.
    assert.equal(await page.$$eval('.pill--red', (els) => els.filter((el) => /Finished|On track/.test(el.innerText)).length), 0);
    // No section password text anywhere, and no unpublished module.
    assert.ok(!/Corn field|joinPassword|TEMP-/.test(text));
    assert.ok(text.includes('Module 1: Pest Basics'));
    assert.ok(!text.includes('testing'));
    // Grammar and the Few students tag.
    assert.ok(text.includes('based on 1 student'));
    assert.ok(!text.includes('1 students'));
    assert.ok(text.includes('Few students'));
    assert.ok(text.includes('Students who need help first'));
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('tapping the Need help tile filters the list to the same count, and the choice is in the address', async () => {
    const { page } = await open(DATA);
    await waitText(page, 'Needs your attention');
    await page.evaluate(() => [...document.querySelectorAll('.banner-tile')].find((el) => el.innerText.includes('Need help')).click());
    await waitText(page, 'Students who need help: 3');
    assert.equal((await page.$$('.student-progress li')).length, 3);
    await page.close();
  });

  test('nothing to do: All caught up, with no zero rows', async () => {
    const calm = { ...DATA, pending: [], mine: [{ _id: 's1', sectionName: 'BSA 1-A', isOpen: true, isTemporary: false, requireSectionPassword: true }], students: [DATA.students[0], DATA.students[5]], attempts: DATA.attempts.filter((a) => a.studentId === 'u-fin' || a.studentId === 'u-good') };
    const { page } = await open(calm);
    await waitText(page, 'All caught up. Nothing needs your attention right now.');
    assert.equal((await page.$$('.attention-card__list li')).length, 0);
    await page.close();
  });

  test('the quick actions, the help box and a phone layout', async () => {
    const { page, errors } = await open(DATA, { width: 360 });
    await waitText(page, 'Needs your attention');
    const text = await textOf(page);
    assert.ok(text.includes('Approve requests 2'));
    assert.ok(text.includes('View roster') && text.includes('Open Course Content'));
    assert.ok(text.includes('How to read this dashboard'));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'no sideways scroll');
    const order = await page.evaluate(() => ['.attention-card', '.instructor-banner', '#students-first'].map((s) => document.querySelector(s).getBoundingClientRect().top));
    assert.ok(order[0] < order[1] && order[1] < order[2], 'attention, tiles, students');
    assert.deepEqual(errors, []);
    await page.close();
  });
});
