/**
 * Layout check for the Module 3 Pest Identification game: no panel overlaps
 * another or leaves the screen, at every supported window size.
 *
 *   npm run check:pest-id-layout                  (from frontend/)
 *   npm run check:pest-id-layout -- --shots DIR   also save a screenshot per size and state
 *   npm run check:pest-id-layout -- --sizes 1366x768,390x844
 *
 * Self-contained and safe: it starts the real backend on an IN-MEMORY
 * database (backend/test/helpers.js, which refuses any other database), adds
 * a throwaway student and the six levels from
 * backend/content/pest-id/module-3.json (with the real photo credits, as the
 * install script does), starts Vite against that API, and drives headless
 * Chrome (puppeteer-core; set CHROME_PATH if Chrome is not in a usual place).
 * Nothing is sent to the live site.
 *
 * For each size it plays Level 6 (the most specimens and four answer steps)
 * and Level 1: it picks a specimen, unlocks two clues and chooses answers,
 * opens the Pest Dex and the "More" menu, and checks:
 *   - no horizontal scrollbar on the page or in any game panel, and no page
 *     scroll (the specimen grid and the clue panel scroll inside themselves);
 *   - the top bar, the specimen board, the clue panel and their buttons lie
 *     fully inside the window, and no two of them overlap;
 *   - nothing is cut off inside the top bar's buttons;
 *   - an open sheet or overlay is inside the window and has the focus;
 *   - tap targets are at least 44 px.
 * Exit code 1 if anything fails.
 */
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND = path.resolve(HERE, '..');
const BACKEND = path.resolve(FRONTEND, '../backend');
const PHOTOS = path.join(FRONTEND, 'public/images/entomology/module-3');

export const SIZES = [
  [1920, 1080], [1680, 1050], [1536, 864], [1440, 900], [1366, 768], [1280, 720], [1024, 768],
  [820, 1180], [768, 1024], [412, 915], [390, 844], [360, 740], [320, 568], [844, 390], [740, 360],
];

const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : null;
};
const SHOTS = arg('--shots');
const sizes = arg('--sizes') ? arg('--sizes').split(',').map((s) => s.split('x').map(Number)) : SIZES;

function chromePath() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p));
}

const freePort = () => new Promise((resolve, reject) => {
  const s = net.createServer();
  s.once('error', reject);
  s.listen(0, '127.0.0.1', () => {
    const { port } = s.address();
    s.close(() => resolve(port));
  });
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let failures = 0;
let passes = 0;
const check = (label, ok, detail = '') => {
  if (ok) passes += 1;
  else failures += 1;
  if (!ok || process.env.VERBOSE) console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ` — ${detail}` : ''}`);
};

/** A throwaway student who has every Module 3 topic done and levels 1–5 passed (so level 6 is open). */
async function seed({ models, issueToken }) {
  const { User, Module, Lesson, Mission, MissionAttempt, Progress } = models;
  const content = JSON.parse(fs.readFileSync(path.join(BACKEND, 'content/pest-id/module-3.json'), 'utf8'));
  const { prepareLevels } = await import(pathToFileURL(path.join(BACKEND, 'scripts/lib/pestIdInstall.js')).href);
  const credits = JSON.parse(fs.readFileSync(path.join(PHOTOS, 'credits.json'), 'utf8'));
  const { levels } = prepareLevels(content.levels, { photoDir: PHOTOS, credits: credits.photos ?? credits });
  const student = await User.create({ role: 'student', firstName: 'Layout', lastName: 'Check', email: 'layout.check@example.test', passwordHash: 'x', schoolId: '2024-0001' });
  const module = await Module.create({ moduleNumber: 1, title: 'Agricultural Entomology', gameType: 'pest-identification' });
  const lessons = await Lesson.create([1, 2, 3, 4, 5, 6].map((n) => ({ moduleId: module._id, lessonNumber: n, title: `Topic ${n}` })));
  await Progress.create(lessons.map((l) => ({ studentId: student._id, lessonId: l._id, status: 'completed' })));
  const missions = [];
  for (const [i, level] of levels.entries()) {
    const lesson = lessons.find((l) => l.lessonNumber === content.lessonNumbers[i]);
    missions.push(await Mission.create({ lessonId: lesson._id, levelNumber: i + 1, maxXP: 150, gameType: 'pest-identification', scenarioData: level }));
  }
  await MissionAttempt.create(missions.slice(0, 5).map((m) => ({ studentId: student._id, missionId: m._id, score: 90, xpEarned: 135, timeSpentSeconds: 120, isPassed: true, attemptedAt: new Date() })));
  return { student, token: issueToken(student), missions };
}

/** Everything measured on one screen state, in the page. */
function measure(state) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const vis = (e) => {
    if (!e) return false;
    const r = e.getBoundingClientRect();
    const cs = getComputedStyle(e);
    return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none';
  };
  const box = (e) => {
    const r = e.getBoundingClientRect();
    return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height };
  };
  const inside = (b) => b.l >= -1 && b.t >= -1 && b.r <= vw + 1 && b.b <= vh + 1;
  const ov = (a, b) => a && b && a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1;
  const name = (e) => `${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]}`;
  const one = (sel) => [...document.querySelectorAll(sel)].find(vis) ?? null;
  const overlay = one('.pid-sheet, .pid-overlay, .pid-more__menu');

  // Panels: inside the window; no overlaps between them.
  const panels = { topbar: '.mission-topbar', board: '.pid-board', panel: '.pid > .pid-panel', foot: '.pid-board__foot' };
  const boxes = {};
  for (const [k, s] of Object.entries(panels)) {
    const e = one(s);
    if (e) boxes[k] = box(e);
  }
  const outside = Object.entries(boxes).filter(([, b]) => !inside(b)).map(([k, b]) => `${k} (${Math.round(b.l)},${Math.round(b.t)})–(${Math.round(b.r)},${Math.round(b.b)})`);
  const overlaps = [['topbar', 'board'], ['topbar', 'panel'], ['board', 'panel'], ['foot', 'panel']].filter(([a, b]) => ov(boxes[a], boxes[b])).map((p) => p.join(' × '));

  // Controls: inside the window (or inside the open overlay), and 44 px tap targets.
  const controls = [...document.querySelectorAll('.mission-topbar a, .mission-topbar button, .pid-card__btn, .pid-cluebtn, .pid-chip, .pid-checkbtn, .pid-finish, .pid-iconbtn, .pid-nextbtn, .pid-more__item, .pid-overlay button')]
    .filter(vis)
    .filter((e) => !overlay || overlay.contains(e) || e.closest('.mission-topbar'));
  // A control scrolled out of view inside its own scrolling area (the specimen grid, the clue panel, a sheet) is fine.
  const scrolledAway = (e) => [...document.querySelectorAll('.pid *, .pid-sheet *, .pid-overlay, .pid-overlay *')]
    .some((s) => s.contains(e) && s !== e && /auto|scroll/.test(getComputedStyle(s).overflowY) && s.scrollHeight > s.clientHeight + 1);
  const offscreen = controls.filter((e) => !inside(box(e)) && !scrolledAway(e)).map(name);
  // Chips are labels around a radio button; the whole label is the target.
  const small = controls.filter((e) => box(e).w < 43.5 || box(e).h < 43.5).map((e) => `${name(e)} ${Math.round(box(e).w)}×${Math.round(box(e).h)}`);

  // Scrolling: the page never; panels never sideways.
  const pageScroll = document.documentElement.scrollWidth > vw + 1 || document.documentElement.scrollHeight > vh + 1;
  const scrollX = [...document.querySelectorAll('.pid, .pid *, .pid-sheet, .pid-sheet *, .pid-overlay, .pid-overlay *, .mission-topbar *')]
    .filter((e) => /auto|scroll/.test(getComputedStyle(e).overflowX) && e.scrollWidth > e.clientWidth + 1).map(name);

  // Top bar: nothing cut inside its buttons; the bar itself does not overflow.
  const bar = document.querySelector('.mission-topbar');
  const barOverflow = bar.scrollWidth > bar.clientWidth + 1;
  const clippedButtons = [...bar.querySelectorAll('a, button')].filter(vis).filter((e) => (getComputedStyle(e).overflow !== 'visible' && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1)) || [...e.querySelectorAll('*')].filter(vis).some((c) => !inside(box(c))) || !inside(box(e))).map(name);

  // The photo of the selected specimen is on screen (desktop panel or the sheet).
  const photo = one('.pid-panel__photo img');
  const photoOk = !photo || (box(photo).h >= 80 && box(photo).w >= 80);

  let overlayInfo = null;
  if (overlay) overlayInfo = { inside: inside(box(overlay)), focusIn: overlay.contains(document.activeElement) || overlay.classList.contains('pid-more__menu') };
  return { state, layout: document.querySelector('.pid')?.dataset.layout, outside, overlaps, offscreen, small, pageScroll, scrollX, barOverflow, clippedButtons, photoOk, overlay: overlayInfo };
}

async function main() {
  const executablePath = chromePath();
  if (!executablePath) {
    console.error('Chrome was not found. Set CHROME_PATH to a Chrome or Chromium executable.');
    process.exit(2);
  }
  const vitePort = await freePort();
  const origin = `http://localhost:${vitePort}`;
  const { startTestServer } = await import(pathToFileURL(path.join(BACKEND, 'test/helpers.js')).href);
  const ctx = await startTestServer({ corsOrigins: `${origin},http://127.0.0.1:${vitePort}` });
  const fx = await seed(ctx);
  const ready = await ctx.call('GET', '/missions', { token: fx.token });
  if (ready.status !== 200) throw new Error(`The test API did not answer (${ready.status})`);

  process.env.VITE_API_URL = ctx.base;
  const { createServer } = await import('vite');
  const vite = await createServer({ root: FRONTEND, logLevel: 'error', server: { port: vitePort, strictPort: true, host: 'localhost' } });
  await vite.listen();

  const puppeteer = (await import('puppeteer-core')).default;
  const browser = await puppeteer.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

  const levels = [fx.missions[5], fx.missions[0]];
  try {
    for (const [w, h] of sizes) {
      for (const mission of levels) {
        const levelNo = fx.missions.indexOf(mission) + 1;
        const tag = `${w}x${h} L${levelNo}`;
        const page = await browser.newPage();
        const touch = w < 1024 || h <= 520;
        await page.setViewport({ width: w, height: h, isMobile: touch && w < 900, hasTouch: touch });
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.goto(origin, { waitUntil: 'domcontentloaded' });
        await page.evaluate((t, uid) => {
          localStorage.clear();
          localStorage.setItem('agricore.token', t);
          localStorage.setItem(`agricore.pestTour.v1.${uid}`, JSON.stringify({ full: true, levels: [1, 2, 3, 4, 5, 6] }));
        }, fx.token, String(fx.student._id));
        await page.goto(`${origin}/student/missions/${mission._id}/play`, { waitUntil: 'networkidle2', timeout: 120000 });
        await page.waitForSelector('.mi__start', { timeout: 60000 });
        await page.click('.mi__start');
        await page.waitForSelector('.pid', { timeout: 60000 });
        await sleep(800);
        const shot = async (name) => SHOTS && page.screenshot({ path: path.join(SHOTS, `${w}x${h}-L${levelNo}-${name}.png`) });
        const report = (m) => {
          check(`${tag} ${m.state} [${m.layout}]: no page scroll, no sideways scrollbar in a panel`, !m.pageScroll && !m.scrollX.length, m.scrollX.join(', '));
          check(`${tag} ${m.state}: every panel inside the window`, !m.outside.length, m.outside.join('; '));
          check(`${tag} ${m.state}: no panels overlap`, !m.overlaps.length, m.overlaps.join('; '));
          check(`${tag} ${m.state}: every control on screen and at least 44 px`, !m.offscreen.length && !m.small.length, [...m.offscreen.map((x) => `off: ${x}`), ...m.small].slice(0, 6).join('; '));
          check(`${tag} ${m.state}: the top bar fits, no text cut in its buttons`, !m.barOverflow && !m.clippedButtons.length, m.clippedButtons.join('; '));
          check(`${tag} ${m.state}: the specimen photo is shown at a usable size`, m.photoOk);
          if (m.overlay) check(`${tag} ${m.state}: the overlay is inside the window, focus inside`, m.overlay.inside && m.overlay.focusIn, JSON.stringify(m.overlay));
        };

        report(await page.evaluate(measure, 'board'));
        await shot('0-board');

        // 1. A specimen: two clues and answers chosen (on small screens in the sheet).
        await page.evaluate(() => document.querySelectorAll('.pid-card__btn')[1]?.click());
        await sleep(500);
        await page.evaluate(async () => {
          for (const b of [...document.querySelectorAll('.pid-cluebtn')].slice(0, 2)) {
            b.click();
            await new Promise((r) => setTimeout(r, 250));
          }
          for (const group of document.querySelectorAll('.pid-chips')) group.querySelector('input:not(:disabled)')?.click();
        });
        await sleep(500);
        report(await page.evaluate(measure, 'specimen'));
        await shot('1-specimen');
        const compact = await page.evaluate(() => document.querySelector('.pid')?.dataset.layout !== 'desktop');
        if (compact) {
          await page.keyboard.press('Escape');
          await sleep(350);
          check(`${tag}: Escape closes the specimen sheet`, !(await page.$('.pid-sheet')));
        }

        // 2. The Pest Dex overlay.
        if (await page.$('[data-tour="more"]')) {
          await page.click('[data-tour="more"]');
          await sleep(250);
          report(await page.evaluate(measure, 'menu'));
          await shot('2-menu');
        }
        await page.evaluate(() => document.querySelector('[data-tour="dex"]')?.click());
        await page.waitForSelector('.pid-overlay', { timeout: 15000 }).catch(() => {});
        await sleep(600);
        report(await page.evaluate(measure, 'dex'));
        await shot('3-dex');
        await page.keyboard.press('Escape');
        await sleep(300);
        check(`${tag}: Escape closes the Pest Dex`, !(await page.$('.pid-overlay')));
        check(`${tag}: no page errors`, !errors.length, errors.join(' | '));
        await page.close();
      }
    }
  } finally {
    await browser.close();
    await vite.close();
    await ctx.stop();
  }
  console.log(`\n${passes} passed, ${failures} failed (${sizes.length} sizes × 2 levels).`);
  process.exit(failures ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
