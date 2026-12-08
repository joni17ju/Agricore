/**
 * Layout check for the Module 3 Bug Lab: no panel overlaps another or leaves
 * the screen, at every supported window size (320 to 1920 px wide, and phones
 * held sideways).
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
 * For each size it plays Level 1 (the first key question locked with a plain
 * "Find the ..." line and no hint buttons, the lens moved to the part and the
 * hotspot found with the keyboard, the Field
 * Card slot lighting up, the question unlocking with picture answers, the
 * Field Card and key sheets, the Pest Dex) and Level 6 (played through the
 * in-memory API, then resumed into the field defence, with one tap-then-tap
 * match), and checks:
 *   - no page scroll and no sideways scrollbar anywhere in the game;
 *   - the mission top bar, the game's top bar, the stage, the tray, the side
 *     column and the dock lie fully inside the window, and none overlap;
 *   - every control is on screen (or scrolled inside its own panel) and at
 *     least 44 px; nothing is cut off inside the top bar's buttons;
 *   - the photo stage is shown at a usable size;
 *   - an open sheet or overlay is inside the window and has the focus;
 *   - the key panel's words ("What is it?", "Find the body covering"),
 *     Ma'am Mila's first tip, and the slot and picture answers work.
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

/**
 * The six levels, and a maker of throwaway students who have every Module 3
 * topic done and levels 1–5 passed (so level 6 is open). Each window size gets
 * its own student: the Bug Lab's action limit (400 per 5 minutes) counts per
 * student, and one student for every size would reach it.
 */
async function seed({ models, issueToken }) {
  const { User, Module, Lesson, Mission, MissionAttempt, Progress } = models;
  const content = JSON.parse(fs.readFileSync(path.join(BACKEND, 'content/pest-id/module-3.json'), 'utf8'));
  const { prepareLevels } = await import(pathToFileURL(path.join(BACKEND, 'scripts/lib/pestIdInstall.js')).href);
  const credits = JSON.parse(fs.readFileSync(path.join(PHOTOS, 'credits.json'), 'utf8'));
  const { levels } = prepareLevels(content.levels, { photoDir: PHOTOS, credits: credits.photos ?? credits });
  const module = await Module.create({ moduleNumber: 1, title: 'Agricultural Entomology', gameType: 'pest-identification' });
  const lessons = await Lesson.create([1, 2, 3, 4, 5, 6].map((n) => ({ moduleId: module._id, lessonNumber: n, title: `Topic ${n}` })));
  const missions = [];
  for (const [i, level] of levels.entries()) {
    const lesson = lessons.find((l) => l.lessonNumber === content.lessonNumbers[i]);
    missions.push(await Mission.create({ lessonId: lesson._id, levelNumber: i + 1, maxXP: 150, gameType: 'pest-identification', scenarioData: level }));
  }
  let n = 0;
  const newStudent = async () => {
    n += 1;
    const student = await User.create({ role: 'student', firstName: 'Layout', lastName: `Check ${n}`, email: `layout.check${n}@example.test`, passwordHash: 'x', schoolId: `2024-${String(1000 + n)}` });
    await Progress.create(lessons.map((l) => ({ studentId: student._id, lessonId: l._id, status: 'completed' })));
    await MissionAttempt.create(missions.slice(0, 5).map((m) => ({ studentId: student._id, missionId: m._id, score: 90, xpEarned: 135, timeSpentSeconds: 120, isPassed: true, attemptedAt: new Date() })));
    return { student, token: issueToken(student) };
  };
  return { ...(await newStudent()), newStudent, missions, levels };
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
  const name = (e) => `${e.tagName.toLowerCase()}.${String(e.className?.baseVal ?? e.className).split(' ')[0]}`;
  const one = (sel) => [...document.querySelectorAll(sel)].find(vis) ?? null;
  const overlay = one('.pid-sheet, .pid-overlay');
  const panels = { topbar: '.mission-topbar', top: '.pid-top', stage: '.pid-stagebox', tray: '.pid-traybar', side: '.pid-side', dock: '.pid-dock' };
  const boxes = {};
  for (const [k, sel] of Object.entries(panels)) {
    const e = one(sel);
    if (e) boxes[k] = box(e);
  }
  const outside = Object.entries(boxes).filter(([, b]) => !inside(b)).map(([k, b]) => `${k} (${Math.round(b.l)},${Math.round(b.t)})–(${Math.round(b.r)},${Math.round(b.b)})`);
  const pairs = [['topbar', 'top'], ['topbar', 'stage'], ['topbar', 'side'], ['top', 'stage'], ['top', 'side'], ['top', 'dock'], ['stage', 'tray'], ['stage', 'side'], ['stage', 'dock'], ['tray', 'side'], ['tray', 'dock'], ['side', 'dock']];
  const overlaps = pairs.filter(([a, b]) => ov(boxes[a], boxes[b])).map((p) => p.join(' × '));
  const controls = [...document.querySelectorAll('.mission-topbar a, .mission-topbar button, .pid-top button, .pid-thumb, .pid-finish, .pid-roundbtn, .pid-btn, .pid-keyopt, .pid-chipbtn, .pid-showme, .pid-keypath summary, .pid-dock button, .pid-section__head, .pid-iconbtn, .pid-overlay button, .pid-hot, .pid-speciescard, .pid-traycard, .pid-plot__pest')]
    .filter(vis)
    .filter((e) => !overlay || overlay.contains(e) || e.closest('.mission-topbar'));
  const scrolledAway = (e) => [...document.querySelectorAll('.pid *, .pid-sheet *, .pid-overlay, .pid-overlay *')]
    .some((x) => x.contains(e) && x !== e && /auto|scroll/.test(getComputedStyle(x).overflowY + getComputedStyle(x).overflowX) && (x.scrollHeight > x.clientHeight + 1 || x.scrollWidth > x.clientWidth + 1));
  const offscreen = controls.filter((e) => !inside(box(e)) && !scrolledAway(e)).map(name);
  const small = controls.filter((e) => box(e).w < 43.5 || box(e).h < 43.5).map((e) => `${name(e)} ${Math.round(box(e).w)}×${Math.round(box(e).h)}`);
  const pageScroll = document.documentElement.scrollWidth > vw + 1 || document.documentElement.scrollHeight > vh + 1;
  // Sideways scrolling: none, except the specimen strip and (on phones) the defence tray: horizontal strips by design.
  const scrollX = [...document.querySelectorAll('.pid, .pid *, .pid-sheet, .pid-sheet *, .pid-overlay, .pid-overlay *, .mission-topbar *')]
    .filter((e) => !e.classList.contains('pid-specimens') && !e.classList.contains('pid-tray'))
    .filter((e) => /auto|scroll/.test(getComputedStyle(e).overflowX) && e.scrollWidth > e.clientWidth + 1).map(name);
  const bar = document.querySelector('.mission-topbar');
  const barOverflow = bar.scrollWidth > bar.clientWidth + 1;
  const clippedButtons = [...bar.querySelectorAll('a, button')].filter(vis).filter((e) => (getComputedStyle(e).overflow !== 'visible' && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1)) || [...e.querySelectorAll('*')].filter(vis).some((c) => !inside(box(c))) || !inside(box(e))).map(name);
  const stage = one('.pid-lens-area, .pid-defense__field');
  const photoOk = !stage || (box(stage).h >= 110 && box(stage).w >= 140);
  let overlayInfo = null;
  if (overlay) overlayInfo = { inside: inside(box(overlay)), focusIn: overlay.contains(document.activeElement) };
  return { state, layout: document.querySelector('.pid')?.dataset.layout, outside, overlaps, offscreen, small, pageScroll, scrollX, barOverflow, clippedButtons, photoOk, stage: stage ? `${Math.round(box(stage).w)}×${Math.round(box(stage).h)}` : '', overlay: overlayInfo };
}

/** Plays a whole level through the API with the answer key (the test owns the in-memory data), for the Resume into the field defence. */
async function playThrough(ctx, token, mission, level) {
  const { LAB_VERSION, publicIds, keyPath } = await import(pathToFileURL(path.join(BACKEND, 'utils/pestId.js')).href);
  const started = await ctx.call('POST', '/missionAttempts/start', { token, body: { missionId: mission._id } });
  const { attemptId, seed } = started.body;
  const act = (body) => ctx.call('POST', `/missionAttempts/${attemptId}/pest/act`, { token, body: { lab: LAB_VERSION, ...body } });
  const lab = {};
  for (const s of level.specimens) {
    const found = {};
    for (const f of s.features) {
      const r = await act({ type: 'reveal', specimenId: s.id, feature: publicIds(s)[f.id] });
      found[r.body.id] = { cat: r.body.cat, title: r.body.title, text: r.body.text };
    }
    const pathTo = keyPath(level, s.answer.kind);
    let last = null;
    for (const p of pathTo) last = (await act({ type: 'key', specimenId: s.id, node: p.node, option: p.option })).body;
    const sp = level.species ? (await act({ type: 'species', specimenId: s.id, pick: s.answer.species })).body : null;
    lab[s.id] = { found, key: { path: pathTo, done: true, at: null, result: last.result, resultLabel: last.resultLabel }, wrong: null, species: sp ? { done: true, label: sp.speciesLabel } : {}, why: (sp ?? last).why, tip: (sp ?? last).tip };
  }
  return { v: 2, attemptId, seed, log: [], week: level.specimens.length, savedAt: Date.now(), pest: { lab: LAB_VERSION, selected: level.specimens[0].id, lab_: lab, defense: {}, found: [], view: 'defend' } };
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
  try {
    for (const [w, h] of sizes) {
      const who = await fx.newStudent();
      const uid = String(who.student._id);
      for (const levelNo of [1, 6]) {
        const mission = fx.missions[levelNo - 1];
        const tag = `${w}x${h} L${levelNo}`;
        const page = await browser.newPage();
        const touch = w < 1024 || h <= 520;
        await page.setViewport({ width: w, height: h, isMobile: touch && w < 900, hasTouch: touch });
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        const saved = levelNo === 6 ? await playThrough(ctx, who.token, mission, fx.levels[5]) : null;
        await page.goto(origin, { waitUntil: 'domcontentloaded' });
        await page.evaluate((t, u, mid, run) => {
          localStorage.clear();
          localStorage.setItem('agricore.token', t);
          localStorage.setItem(`agricore.pestTour.v2.${u}`, JSON.stringify({ full: true, levels: [1, 2, 3, 4, 5, 6] }));
          if (run) localStorage.setItem(`agricore.ipmRun.${u}.${mid}`, JSON.stringify(run));
        }, who.token, uid, String(mission._id), saved);
        await page.goto(`${origin}/student/missions/${mission._id}/play`, { waitUntil: 'networkidle2', timeout: 120000 });
        await page.waitForSelector('.mi__start', { timeout: 60000 });
        await page.click('.mi__start');
        await page.waitForSelector('.pid', { timeout: 60000 });
        await sleep(900);
        // The lab clock (lab 5) waits behind a Start panel: press Start, as a student does.
        const startButton = await page.$('.pid-start .pid-btn.is-primary');
        if (startButton) {
          await startButton.click();
          await page.waitForFunction(() => !document.querySelector('.pid-start'), { timeout: 15000 });
          await sleep(300);
        }
        const shot = async (name) => SHOTS && page.screenshot({ path: path.join(SHOTS, `${w}x${h}-L${levelNo}-${name}.png`) });
        const report = (m) => {
          check(`${tag} ${m.state} [${m.layout}]: no page scroll, no sideways scrollbar in a panel`, !m.pageScroll && !m.scrollX.length, m.scrollX.join(', '));
          check(`${tag} ${m.state}: every panel inside the window`, !m.outside.length, m.outside.join('; '));
          check(`${tag} ${m.state}: no panels overlap`, !m.overlaps.length, m.overlaps.join('; '));
          check(`${tag} ${m.state}: every control on screen and at least 44 px`, !m.offscreen.length && !m.small.length, [...m.offscreen.map((x) => `off: ${x}`), ...m.small].slice(0, 6).join('; '));
          check(`${tag} ${m.state}: the top bar fits, no text cut in its buttons`, !m.barOverflow && !m.clippedButtons.length, m.clippedButtons.join('; '));
          check(`${tag} ${m.state}: the stage is shown at a usable size`, m.photoOk, m.stage);
          if (m.overlay) check(`${tag} ${m.state}: the sheet or overlay is inside the window, focus inside`, m.overlay.inside && m.overlay.focusIn, JSON.stringify(m.overlay));
        };
        const compact = await page.evaluate(() => document.querySelector('.pid')?.dataset.layout !== 'desktop');

        if (levelNo === 1) {
          report(await page.evaluate(measure, 'lab'));
          await shot('0-lab');
          check(`${tag}: Ma'am Mila's first tip shows while the first question is locked`, await page.evaluate(() => /Zoom in on the body covering, tap it, and the question unlocks!/.test(document.querySelector('[data-mila]')?.textContent ?? '')));
          // The first question, locked: open the key (a sheet on small screens). It only says which part to find.
          if (compact) {
            await page.click('[data-tour="dock-key"]');
            await sleep(450);
          }
          const panel = await page.evaluate(() => ({
            title: (document.querySelector('.pid-sheet__head h3') ?? document.querySelector('[data-sec="key"] .pid-section__head span'))?.textContent,
            promise: document.querySelector('.pid-key__promise')?.textContent,
            strip: [...document.querySelectorAll('.pid-keystrip li')].map((li) => `${li.textContent.replace(/\d/g, '').trim()}${li.classList.contains('is-now') ? '*' : ''}`).join(' '),
            find: document.querySelector('.pid-lock__title')?.textContent.trim(),
            count: document.querySelector('.pid-lock__count')?.textContent.trim(),
            icon: Boolean(document.querySelector('.pid-lock__icon svg')),
            hints: [...document.querySelectorAll('button')].filter((b) => /go find|show me where|^hint/i.test(`${b.textContent} ${b.getAttribute('aria-label') ?? ''}`.trim())).length,
            q: document.querySelector('.pid-key__now h4')?.textContent,
          }));
          check(`${tag}: the key panel is "What is it?" with its promise line and the Look step current`, panel.title === 'What is it?' && panel.promise === 'Look closely at the photo to answer each question.' && panel.strip === 'Look* Answer Result', JSON.stringify(panel));
          check(`${tag}: the first question is locked: "Find the body covering", its icon, "0 of 1 found", and no hint buttons`, /Does it have fur or feathers, or a hard outer shell with jointed legs\?/.test(panel.q ?? '') && panel.find === 'Find the body covering' && panel.count === '0 of 1 found' && panel.icon && panel.hints === 0, JSON.stringify(panel));
          report(await page.evaluate(measure, 'locked'));
          await shot('1-locked');
          // Move the lens to the body covering with the keyboard (2% a press) and zoom in enough to see it.
          if (compact) {
            await page.keyboard.press('Escape');
            await sleep(300);
          }
          const spot = mission.scenarioData.specimens[0].features.find((x) => x.cat === 'covering').hotspot;
          await page.focus('.pid-lens-area');
          for (const [key, d] of [['ArrowRight', spot.x - 50], ['ArrowDown', spot.y - 50]]) {
            const other = key === 'ArrowRight' ? 'ArrowLeft' : 'ArrowUp';
            for (let i = 0; i < Math.round(Math.abs(d) / 2); i += 1) await page.keyboard.press(d > 0 ? key : other);
          }
          for (let z = 2; z < spot.zoom; z += 0.5) await page.keyboard.press('+');
          await sleep(500);
          const ready = await page.evaluate(() => document.querySelectorAll('.pid-hot').length);
          check(`${tag}: the lens moved to the body covering shows its glowing ring`, ready >= 1, JSON.stringify({ ready, spot }));
          report(await page.evaluate(measure, 'lens'));
          await shot('2-lens');
          // The part, found with the keyboard: Enter examines what is under the lens.
          await page.focus('.pid-lens-area');
          await page.keyboard.press('Enter');
          await sleep(700);
          const milaGone = await page.evaluate(() => !document.querySelector('[data-mila]'));
          if (compact) {
            await page.click('[data-tour="dock-card"]');
            await sleep(450);
          }
          const lit = await page.evaluate(() => ({ slot: document.querySelector('.pid-slot[data-slot="covering"]')?.className ?? '', mila: Boolean(document.querySelector('[data-mila]')), milaSaved: Object.keys(localStorage).some((k) => k.startsWith('agricore.pestMila.v1.')) }));
          check(`${tag}: the body covering slot lights up; Ma'am Mila's tip goes away (remembered)`, /is-found/.test(lit.slot) && milaGone && lit.milaSaved, JSON.stringify({ ...lit, milaGone }));
          if (compact) {
            await page.keyboard.press('Escape');
            await sleep(300);
            await page.click('[data-tour="dock-key"]');
            await sleep(450);
          }
          const opts = await page.evaluate(() => ({ n: document.querySelectorAll('.pid-key__options.has-pics .pid-keyopt').length, pics: document.querySelectorAll('.pid-key__options .pid-optpic').length, strip: document.querySelector('.pid-keystrip li.is-now')?.textContent.replace(/\d/g, '').trim(), path: document.querySelector('.pid-keypath') ? document.querySelector('.pid-keypath').open : null }));
          check(`${tag}: the question unlocks: two big picture answers, the Answer step current`, opts.n === 2 && opts.pics === 2 && opts.strip === 'Answer', JSON.stringify(opts));
          report(await page.evaluate(measure, 'unlocked'));
          await shot('3-unlocked');
          if (compact) {
            await page.keyboard.press('Escape');
            await sleep(300);
          }
          report(await page.evaluate(measure, 'feature'));
          await shot('4-feature');
          for (const sec of compact ? ['dock-card', 'dock-key'] : []) {
            await page.click(`[data-tour="${sec}"]`);
            await sleep(450);
            report(await page.evaluate(measure, sec));
            await shot(`5-${sec}`);
            await page.keyboard.press('Escape');
            await sleep(300);
            check(`${tag}: Escape closes the ${sec} sheet`, !(await page.$('.pid-sheet')));
          }
          await page.evaluate(() => document.querySelector('[data-tour="dex"]')?.click());
          await page.waitForSelector('.pid-overlay', { timeout: 15000 }).catch(() => {});
          await sleep(600);
          report(await page.evaluate(measure, 'dex'));
          await shot('6-dex');
          await page.keyboard.press('Escape');
          await sleep(300);
          check(`${tag}: Escape closes the Pest Dex`, !(await page.$('.pid-overlay')));
        } else {
          const field = await page.$('.pid-defense');
          check(`${tag}: Resume opens the field defence`, Boolean(field));
          report(await page.evaluate(measure, 'defend'));
          await shot('7-defend');
          // Tap a card, then a pest (the tap-then-tap path).
          await page.evaluate(() => document.querySelector('.pid-traycard')?.focus());
          await page.keyboard.press('Enter');
          await sleep(150);
          await page.evaluate(() => document.querySelector('.pid-plot__pest:not(:disabled)')?.click());
          await sleep(900);
          report(await page.evaluate(measure, 'defend-match'));
          await shot('8-defend-match');
        }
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
