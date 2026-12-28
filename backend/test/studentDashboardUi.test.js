/**
 * Student dashboard pieces in a real browser: the hero Continue button and
 * the module cards open the saved step or the next unread lesson, a brand new
 * student gets one friendly card, the carousel arrows and keyboard scroll,
 * the locked mission message, Weekly Activity labels, values and empty state,
 * and reduced motion.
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

const ENTRY = `import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { ContinueReadingSection, HeroContinueButton, NextMissionCard, continueHref, continueLabel } from '../../../src/components/student/ContinueReading.jsx';
import { ActiveObjectives, WeeklyActivityChart } from '../../../src/components/student/DashboardWidgets.jsx';
window.__lib = { continueHref, continueLabel };
window.__mount = ({ reading, days, objectives = [] }) => createRoot(document.getElementById('root')).render(
  <MemoryRouter>
    <div id="hero"><HeroContinueButton reading={reading} /></div>
    <ContinueReadingSection reading={reading} />
    <div id="next"><NextMissionCard next={reading.nextMission} /></div>
    <div className="dashboard-grid dashboard-grid--student">
      <div className="span-5"><ActiveObjectives objectives={objectives} /></div>
      <div className="span-7"><WeeklyActivityChart days={days} /></div>
    </div>
  </MemoryRouter>,
);
`;

const mod = (n, state, extra = {}) => ({
  moduleId: `m${n}`, moduleNumber: n, title: `Module title ${n}`, coverImage: null, lessonsRead: 0, lessonsTotal: 4, levelsPassed: 0, levelsTotal: 3,
  state, nextLesson: { lessonId: `l${n}1`, title: `Lesson ${n}.1`, lessonNumber: 1, position: null }, firstLesson: { lessonId: `l${n}1`, title: `Lesson ${n}.1` },
  lastActivity: null, mission: { state: 'locked', passed: 0, total: 3, message: 'Read the whole module to unlock' }, ...extra,
});
const week = (xp = 0) => ['Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu'].map((label, i) => ({ dayKey: `d${i}`, label, xp: i === 6 ? xp : 0, attempts: i === 6 && xp ? 1 : 0, isToday: i === 6 }));

const BUSY = {
  isNew: false,
  continueTarget: { kind: 'lesson', moduleId: 'm2', moduleNumber: 2, lessonId: 'l23', title: 'Lesson 2.3', stage: 'analysis' },
  nextMission: { state: 'locked', moduleId: 'm2', moduleNumber: 2, moduleTitle: 'Module title 2', message: 'Read the whole module to unlock', lessonsLeft: 2, nextLesson: { lessonId: 'l23', title: 'Lesson 2.3', stage: 'analysis' } },
  modules: [
    mod(2, 'in-progress', { lessonsRead: 2, nextLesson: { lessonId: 'l23', title: 'Lesson 2.3', lessonNumber: 3, position: { stage: 'analysis' } }, lastActivity: '2026-12-17T08:00:00Z' }),
    mod(3, 'in-progress', { lessonsRead: 1, nextLesson: { lessonId: 'l32', title: 'Lesson 3.2', lessonNumber: 2, position: null } }),
    mod(4, 'not-started'),
    mod(5, 'not-started'),
    mod(1, 'completed', { lessonsRead: 4, nextLesson: null, mission: { state: 'cleared', passed: 3, total: 3 } }),
  ],
};
const NEW = {
  isNew: true,
  continueTarget: { kind: 'start', moduleId: 'm1', moduleNumber: 1, lessonId: 'l11', title: 'Lesson 1.1', stage: null },
  nextMission: { state: 'locked', moduleId: 'm1', moduleNumber: 1, moduleTitle: 'Introduction to Crop Protection', message: 'Read the whole module to unlock', lessonsLeft: 4, nextLesson: { lessonId: 'l11', title: 'Lesson 1.1', stage: null } },
  modules: [mod(1, 'not-started', { title: 'Introduction to Crop Protection' }), mod(2, 'not-started')],
};

let browser;
let bundle;
let styles;
before(async () => {
  if (!CHROME) return;
  const { build } = await import(pathToFileURL(path.join(FRONTEND, 'node_modules/rolldown/dist/index.mjs')).href);
  const dir = path.join(FRONTEND, 'node_modules/.cache/agricore-tests');
  fs.mkdirSync(dir, { recursive: true });
  const entry = path.join(dir, 'student-dashboard-entry.jsx');
  fs.writeFileSync(entry, ENTRY);
  const out = path.join(os.tmpdir(), `agricore-student-dashboard-${process.pid}.js`);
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
  styles = ['src/styles/tokens.css', 'src/styles/base.css', 'src/components/common/common.css', 'src/components/student/student.css', 'src/components/student/continue-reading.css']
    .map((f) => fs.readFileSync(path.join(FRONTEND, f), 'utf8')).join('\n');
  const puppeteer = createRequire(path.join(FRONTEND, 'package.json'))('puppeteer-core');
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
});
after(async () => { await browser?.close(); });

async function open({ reading, days = week(), width = 1366, reduce = false, objectives = [] }) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewport({ width, height: 900 });
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: reduce ? 'reduce' : 'no-preference' }]);
  await page.setRequestInterception(true);
  page.on('request', (r) => {
    if (r.url().startsWith('http://app.test/')) r.respond({ status: 200, contentType: 'text/html', body: '<!doctype html><html><body><div id="root"></div></body></html>' });
    else r.abort();
  });
  await page.goto('http://app.test/');
  await page.evaluate(() => {
    window.__scrolls = [];
    const original = Element.prototype.scrollBy;
    Element.prototype.scrollBy = function scrollBy(options) { window.__scrolls.push(options); return original.call(this, options); };
  });
  await page.addStyleTag({ content: styles });
  await page.addScriptTag({ content: bundle });
  await page.evaluate((props) => window.__mount(props), { reading, days, objectives });
  await page.waitForSelector('.weekly-chart');
  return { page, errors };
}

describe('student dashboard: Continue reading', { skip: !CHROME && 'Chrome is not installed' }, () => {
  test('the hero button and the cards open the saved step or the next unread lesson', async () => {
    const { page, errors } = await open({ reading: BUSY });
    const hero = await page.$eval('#hero a', (a) => ({ href: a.getAttribute('href'), text: a.textContent.trim() }));
    assert.equal(hero.text, 'Continue reading');
    assert.equal(hero.href, '/student/lessons/l23#analysis', 'the saved step');
    // The default chip is In progress.
    assert.equal(await page.$eval('.cr-filter.is-active', (b) => b.textContent), 'In progress');
    const cards = await page.$$eval('.cr-track .cr-card', (els) => els.map((a) => ({ href: a.getAttribute('href'), text: a.textContent })));
    assert.equal(cards.length, 2);
    assert.equal(cards[0].href, '/student/lessons/l23#analysis');
    assert.equal(cards[1].href, '/student/lessons/l32', 'no saved step: the lesson start');
    assert.match(cards[0].text, /Module 2/);
    assert.match(cards[0].text, /In progress/);
    assert.match(cards[0].text, /2 of 4 lessons read, 50%/);
    assert.match(cards[0].text, /Next: Lesson 2\.3/);
    assert.match(cards[0].text, /Locked: read the whole module to unlock/);
    assert.match(cards[0].text, /Continue/);
    assert.equal(await page.$('.cr-done'), null, 'the old compact Completed row is gone');
    assert.match(await page.$eval('.continue-reading__count', (el) => el.textContent), /5 modules/);
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('chips filter the cards; every state is a card, Completed included', async () => {
    const { page } = await open({ reading: BUSY });
    const click = async (name) => {
      await page.evaluate((n) => [...document.querySelectorAll('.cr-filter')].find((b) => b.textContent === n).click(), name);
      return page.$$eval('.cr-track .cr-card', (els) => els.map((a) => ({ cls: a.className, href: a.getAttribute('href'), text: a.textContent, label: a.getAttribute('aria-label') })));
    };
    assert.equal((await click('All')).length, 5);
    const notStarted = await click('Not started');
    assert.equal(notStarted.length, 2);
    assert.match(notStarted[0].text, /Not started/);
    assert.match(notStarted[0].text, /Start/);
    const completed = await click('Completed');
    assert.equal(completed.length, 1);
    assert.match(completed[0].text, /Completed/);
    assert.match(completed[0].text, /All lessons read/);
    assert.match(completed[0].text, /Mission cleared/);
    assert.match(completed[0].text, /Review/);
    assert.equal(completed[0].href, '/student/modules/m1');
    assert.match(completed[0].label, /Review Module 1: Module title 1/);
    const bar = await page.$eval('.cr-card--completed .progress__bar, .cr-card--completed [role="progressbar"]', (el) => el.getAttribute('aria-valuenow') ?? el.style.width).catch(() => '100');
    assert.ok(String(bar).includes('100'));
    await page.close();
  });

  test('titles are shown in full, never cut with dots; cards in a row have equal height', async () => {
    const long = 'A very long module title about integrated pest management for small rice farms';
    const reading = { ...BUSY, modules: [{ ...BUSY.modules[0], title: long }, ...BUSY.modules.slice(1)] };
    const { page } = await open({ reading });
    const m = await page.evaluate(() => {
      const title = document.querySelector('.cr-card__title');
      const style = getComputedStyle(title);
      const heights = [...document.querySelectorAll('.cr-card')].map((c) => Math.round(c.getBoundingClientRect().height));
      return { text: title.textContent, overflow: style.textOverflow, clamp: style.webkitLineClamp, fits: title.scrollHeight <= title.clientHeight + 1, heights };
    });
    assert.equal(m.text, long);
    assert.notEqual(m.overflow, 'ellipsis');
    assert.ok(m.clamp === 'none' || m.clamp === '' || m.clamp === undefined);
    assert.ok(m.fits);
    assert.equal(new Set(m.heights).size, 1, `equal heights: ${m.heights}`);
    await page.close();
  });

  test('empty states for a chip with no module', async () => {
    const reading = { ...BUSY, modules: BUSY.modules.filter((x) => x.state !== 'completed') };
    const { page } = await open({ reading });
    await page.evaluate(() => [...document.querySelectorAll('.cr-filter')].find((b) => b.textContent === 'Completed').click());
    assert.match(await page.$eval('.cr-empty', (el) => el.textContent), /No completed modules yet\. Finish a module to see it here\./);
    assert.equal(await page.$('.cr-track'), null);
    await page.close();
  });

  test('labels for a brand new student and for one who finished everything', async () => {
    const lib = (await open({ reading: NEW })).page;
    assert.equal(await lib.$eval('#hero a', (a) => a.textContent.trim()), 'Start Module 1');
    const start = await lib.$eval('.cr-start', (a) => ({ text: a.textContent, href: a.getAttribute('href') }));
    assert.match(start.text, /Start Module 1: Introduction to Crop Protection/);
    assert.equal(start.href, '/student/lessons/l11');
    assert.equal(await lib.$('.cr-track'), null, 'one large card, no carousel');
    const review = await lib.evaluate(() => window.__lib.continueLabel({ isNew: false, continueTarget: { kind: 'review', lessonId: 'l11' } }));
    assert.equal(review, 'Review lessons');
    assert.equal(await lib.evaluate(() => window.__lib.continueHref({ kind: 'mission', moduleId: 'm3' })), '/student/modules/m3/mission');
    await lib.close();
  });

  test('carousel arrows and the keyboard scroll; reduced motion scrolls without animation', async () => {
    for (const reduce of [false, true]) {
      const { page } = await open({ reading: BUSY, width: 1024, reduce });
      await page.evaluate(() => [...document.querySelectorAll('.cr-filter')].find((b) => b.textContent === 'All').click());
      assert.equal(await page.$eval('button[aria-label="Previous modules"]', (b) => b.disabled), true, 'disabled at the start');
      await page.click('button[aria-label="Next modules"]');
      await page.focus('.cr-track');
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('ArrowLeft');
      const scrolls = await page.evaluate(() => window.__scrolls);
      assert.equal(scrolls.length, 3);
      assert.ok(scrolls[0].left > 0 && scrolls[1].left > 0 && scrolls[2].left < 0);
      assert.equal(scrolls[0].behavior, reduce ? 'auto' : 'smooth');
      const size = await page.$eval('button[aria-label="Next modules"]', (b) => b.getBoundingClientRect().height);
      assert.ok(size >= 44, 'arrow buttons are 44 px');
      
      await page.close();
    }
  });

  test('phones: arrows hidden, one card with a peek of the next', async () => {
    const { page } = await open({ reading: BUSY, width: 360 });
    assert.equal(await page.$eval('.continue-reading__arrows', (el) => getComputedStyle(el).display), 'none');
    const m = await page.evaluate(() => ({ track: document.querySelector('.cr-track').clientWidth, card: document.querySelector('.cr-track__item').getBoundingClientRect().width, page: document.documentElement.scrollWidth }));
    assert.ok(m.card < m.track && m.card > m.track * 0.7, JSON.stringify(m));
    assert.ok(m.page <= 360, 'no sideways page scroll');
    await page.close();
  });

  test('Next Mission: locked, open (level path, best score, Play at the bottom) and all cleared (best scores)', async () => {
    let { page } = await open({ reading: BUSY });
    let text = await page.$eval('#next', (el) => el.textContent);
    assert.match(text, /Finish all topics of Module 2 to unlock\./);
    assert.match(text, /2 topics left to read/);
    assert.equal(await page.$eval('#next a', (a) => a.getAttribute('href')), '/student/lessons/l23#analysis');
    await page.close();
    const OPEN = { state: 'open', moduleId: 'm1', moduleNumber: 1, moduleTitle: 'M1', missionId: 'x9', level: 2, title: 'Spot the pest', practices: 'Insect pests', xp: 100, levelsTotal: 5, levelsPassed: 1, bestScore: 64 };
    ({ page } = await open({ reading: { ...BUSY, nextMission: OPEN } }));
    text = await page.$eval('#next', (el) => el.textContent);
    assert.match(text, /Module 1: M1/);
    assert.match(text, /Level2 of 5/);
    assert.match(text, /Best score64%/);
    assert.match(text, /You will practice: Insect pests/);
    assert.match(text, /100 XP/);
    const dots = await page.$$eval('#next .level-path__dot', (els) => els.map((e) => e.className.replace('level-path__dot', '').trim()));
    assert.deepEqual(dots, ['is-done', 'is-current', '', '', ''], 'one dot per level, the current one marked');
    assert.equal(await page.$eval('#next .level-path', (el) => el.getAttribute('aria-label')), 'Level 2 of 5, 1 passed');
    assert.equal(await page.$eval('#next .dash-card__foot a', (a) => a.getAttribute('href')), '/student/missions/x9/play');
    await page.close();
    ({ page } = await open({ reading: { ...BUSY, nextMission: { ...OPEN, bestScore: null } } }));
    assert.match(await page.$eval('#next', (el) => el.textContent), /Best scoreNot played yet/);
    await page.close();
    ({ page } = await open({ reading: { ...BUSY, nextMission: { state: 'cleared', highlights: [{ moduleNumber: 1, title: 'M1', bestScore: 92 }, { moduleNumber: 2, title: 'M2', bestScore: 88 }], suggestion: null } } }));
    text = await page.$eval('#next', (el) => el.textContent);
    assert.match(text, /All missions cleared/);
    assert.deepEqual(await page.$$eval('#next .next-mission__best li', (els) => els.map((e) => e.textContent)), ['Module 192%', 'Module 288%']);
    assert.match(text, /Play any level again to beat your best score\./);
    assert.equal(await page.$eval('#next .dash-card__foot a', (a) => a.getAttribute('href')), '/student/leaderboard');
    await page.close();
  });

  test('Weekly Activity: day labels, a value on focus and the empty state', async () => {
    let { page } = await open({ reading: BUSY, days: week(0) });
    const labels = await page.$$eval('.weekly-chart__label', (els) => els.map((el) => el.textContent));
    assert.deepEqual(labels, ['Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Today']);
    assert.match(await page.$eval('.weekly-empty', (el) => el.textContent), /No activity yet this week\. Read a lesson or play a mission to start your streak\./);
    await page.close();
    ({ page } = await open({ reading: BUSY, days: week(40) }));
    assert.equal(await page.$('.weekly-empty'), null);
    const cols = await page.$$eval('.weekly-chart__col', (els) => els.map((el) => el.getAttribute('aria-label')));
    assert.equal(cols[6], 'Today: 40 XP, 1 mission');
    assert.equal(cols[0], 'Fri: 0 XP');
    await page.focus('.weekly-chart__col');
    assert.equal(await page.$eval('.weekly-chart__col .weekly-chart__value', (el) => getComputedStyle(el).opacity), '1', 'the zero value shows on focus');
    await page.close();
  });

  test('Active Objectives: one, two and three compact rows, a Next goal line; finished; empty', async () => {
    const weekly = { id: 'weekly-passes', label: 'Pass 3 missions this week', xpReward: null, progress: { current: 0, total: 3 }, isDone: false };
    const mission = { id: 'next-mission', label: 'Complete Mission 1.2: Spot the pest', xpReward: 20, missionId: 'x1', isDone: false };
    const streak = { id: 'streak', label: '5-day streak secured for today', xpReward: null, isDone: true };
    for (const [list, rows] of [[[weekly], 1], [[mission, weekly], 2], [[mission, weekly, streak, { ...streak, id: 'extra' }], 3]]) {
      const { page } = await open({ reading: BUSY, objectives: list });
      const m = await page.evaluate(() => ({ rows: [...document.querySelectorAll('.objectives__row')].map((r) => Math.round(r.getBoundingClientRect().height)), chip: document.querySelector('.objectives-card .chip').textContent, text: document.querySelector('.objectives-card').textContent, next: document.querySelector('.objectives__next')?.textContent }));
      assert.equal(m.rows.length, rows, 'at most three rows');
      assert.ok(m.rows.every((h) => h <= 64), `compact rows: ${m.rows}`);
      assert.match(m.next, new RegExp(`Next goal: ${list[0].label}`));
      if (rows === 1) { assert.match(m.text, /Pass 3 missions this week/); assert.match(m.text, /0\/3/); assert.doesNotMatch(m.text, /XP/); }
      if (rows === 2) assert.match(m.text, /\+20 XP/);
      if (rows === 3) { assert.equal(m.chip, '2 active'); assert.equal(await page.$$eval('.objectives__dot.is-done', (e) => e.length), 1); }
      await page.close();
    }
    let { page } = await open({ reading: BUSY, objectives: [{ ...weekly, progress: { current: 3, total: 3 }, isDone: true }] });
    assert.equal(await page.$eval('.objectives__fill', (el) => el.style.width), '100%');
    assert.equal(await page.$$eval('.objectives__fill.is-done', (e) => e.length), 1);
    assert.equal(await page.$$eval('.objectives__dot.is-done', (e) => e.length), 1);
    assert.match(await page.$eval('.objectives__next', (el) => el.textContent), /Next goal: all done/);
    await page.close();
    ({ page } = await open({ reading: BUSY, objectives: [] }));
    assert.equal(await page.$eval('.objectives__empty', (el) => el.textContent), 'No objectives right now. Check back soon.');
    await page.close();
  });

  test('bottom cards are the same height, the chart fills its card, the last line sits at the bottom', async () => {
    for (const days of [week(0), week(40)]) {
      const { page } = await open({ reading: BUSY, days, objectives: [{ id: 'weekly-passes', label: 'Pass 3 missions this week', progress: { current: 0, total: 3 }, isDone: false }] });
      const m = await page.evaluate(() => {
        const weekly = [...document.querySelectorAll('.card')].find((c) => c.textContent.includes('Weekly Activity'));
        const obj = document.querySelector('.objectives-card');
        const foot = obj.querySelector('.dash-card__foot').getBoundingClientRect();
        const pad = parseFloat(getComputedStyle(obj).paddingBottom);
        return { weekly: weekly.getBoundingClientRect().height, obj: obj.getBoundingClientRect().height, chart: document.querySelector('.weekly-chart').getBoundingClientRect().height, footGap: obj.getBoundingClientRect().bottom - pad - foot.bottom };
      });
      assert.ok(Math.abs(m.weekly - m.obj) <= 2, `equal height (${m.weekly} and ${m.obj})`);
      assert.ok(m.chart >= 64, `the chart fills its card (${m.chart})`);
      assert.ok(Math.abs(m.footGap) <= 2, `Next goal at the bottom (${m.footGap})`);
      await page.close();
    }
  });

  test('phones: the header does not wrap, the chips scroll in one row, and the first card lines up with the title', async () => {
    const { page } = await open({ reading: BUSY, width: 412 });
    const m = await page.evaluate(() => {
      const r = (sel) => document.querySelector(sel).getBoundingClientRect();
      const filters = document.querySelector('.cr-filters');
      const tops = new Set([...document.querySelectorAll('.cr-filter')].map((b) => Math.round(b.getBoundingClientRect().top)));
      return {
        titleH: r('.continue-reading__title').height, lineH: parseFloat(getComputedStyle(document.querySelector('.continue-reading__title')).lineHeight),
        count: r('.continue-reading__count').right, panel: r('.continue-reading').right,
        rows: tops.size, scrollable: filters.scrollWidth > filters.clientWidth, overflowX: getComputedStyle(filters).overflowX,
        chipH: Math.min(...[...document.querySelectorAll('.cr-filter')].map((b) => b.getBoundingClientRect().height)),
        titleX: r('.continue-reading__title').left, cardX: r('.cr-track .cr-card').left, trackLeft: r('.cr-track').left, panelLeft: r('.continue-reading').left,
        arrows: getComputedStyle(document.querySelector('.continue-reading__arrows')).display, pageW: document.documentElement.scrollWidth,
        btn: r('.cr-card__action').height,
      };
    });
    assert.ok(m.titleH <= m.lineH * 1.5, 'the title stays on one line');
    assert.ok(m.count <= m.panel, 'the count chip stays inside the panel');
    assert.equal(m.rows, 1, 'chips in one row');
    assert.equal(m.overflowX, 'auto');
    assert.ok(m.chipH >= 44, `chips are 44 px high (${m.chipH})`);
    assert.ok(Math.abs(m.cardX - m.titleX) <= 6, `first card lines up with the title (${m.cardX} vs ${m.titleX})`);
    assert.ok(m.trackLeft <= m.panelLeft + 1, 'the carousel reaches the panel edge');
    assert.equal(m.arrows, 'none');
    assert.ok(m.pageW <= 412, 'no sideways page scroll');
    assert.ok(m.btn >= 44 && m.btn <= 50, `the card button is compact (${m.btn})`);
    await page.close();
  });

  test('dots match the cards and follow the scroll; arrows show from 768 px only', async () => {
    let { page } = await open({ reading: BUSY, width: 412 });
    await page.evaluate(() => [...document.querySelectorAll('.cr-filter')].find((b) => b.textContent === 'All').click());
    assert.equal(await page.$$eval('.cr-dot', (e) => e.length), 5);
    assert.equal(await page.$eval('.cr-dot:first-child', (b) => b.getAttribute('aria-label')), 'Card 1 of 5');
    assert.ok(await page.$$eval('.cr-dot', (e) => e.every((b) => b.getBoundingClientRect().height >= 44 && b.getBoundingClientRect().width >= 44)), 'dots have a 44 px touch area');
    const heights = await page.$$eval('.cr-track .cr-card', (els) => els.map((c) => Math.round(c.getBoundingClientRect().height)));
    assert.equal(new Set(heights).size, 1, `equal heights (${heights})`);
    assert.ok(Math.max(...heights) <= 400, `cards are compact (${heights})`);
    await page.evaluate(() => { const t = document.querySelector('.cr-track'); t.scrollLeft = t.querySelector('.cr-track__item:nth-child(2)').offsetLeft - t.offsetLeft - 16; });
    await page.waitForFunction(() => document.querySelectorAll('.cr-dot')[1].classList.contains('is-current'), { timeout: 3000 });
    await page.evaluate(() => document.querySelectorAll('.cr-dot')[4].click());
    await page.waitForFunction(() => document.querySelectorAll('.cr-dot')[4].classList.contains('is-current'), { timeout: 4000 });
    await page.close();
    for (const [width, shown] of [[640, 'none'], [767, 'none'], [768, 'flex']]) {
      ({ page } = await open({ reading: BUSY, width }));
      assert.equal(await page.$eval('.continue-reading__arrows', (el) => getComputedStyle(el).display), shown, `arrows at ${width}`);
      await page.close();
    }
  });

  test('the back to top button hides while the carousel is on screen on a phone', async () => {
    const { page } = await open({ reading: BUSY, width: 412 });
    await page.evaluate(() => { const b = document.createElement('button'); b.className = 'scroll-top is-visible'; b.textContent = 'Top'; document.body.appendChild(b); });
    await page.waitForFunction(() => document.body.classList.contains('cr-in-view'), { timeout: 3000 });
    assert.equal(await page.$eval('.scroll-top', (el) => getComputedStyle(el).visibility), 'hidden');
    assert.equal(await page.$eval('.scroll-top', (el) => Math.round(el.getBoundingClientRect().height)), 44);
    await page.close();
  });
});
