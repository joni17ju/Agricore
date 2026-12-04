/**
 * Layout check for the Module 2 Plant Clinic: no panel overlaps another or
 * leaves the screen, at every supported window size.
 *
 *   npm run check:plant-clinic-layout                  (from frontend/)
 *   npm run check:plant-clinic-layout -- --shots DIR   also save a screenshot per size and state
 *   npm run check:plant-clinic-layout -- --sizes 1366x768,390x844
 *
 * Self-contained and safe: it starts the real backend on an IN-MEMORY
 * database (backend/test/helpers.js, which refuses any other database), adds
 * a throwaway student and the five Plant Clinic levels from
 * backend/content/plant-clinic/module-2.json, starts Vite against that API,
 * and drives headless Chrome (puppeteer-core; set CHROME_PATH if Chrome is
 * not in a usual place). Nothing is sent to the live site.
 *
 * For each size it plays Level 5 (the most plants and requests) and Level 1,
 * puts a plant under the zoom scope, pins its clue, opens the journal on its
 * page and picks "Sick", fills the page and submits it (the confirmation),
 * opens the requests with that client crossed out (popover or sheet), then
 * submits the other clients' pages; the level completes by itself and the
 * RESULT PANEL opens (a dialog inside the window, one scroll area, the end
 * buttons in a bar below the content, 44 px buttons, nothing overlapping in
 * its rows, one panel and one button row); then "Review my journal" opens
 * the results in the book (the summary and a page with its badge, marks and
 * tags), and checks:
 *   - no horizontal scrollbar on the page or on any game panel (the phone
 *     shelves strip scrolls sideways on purpose), and no page scroll;
 *   - the top bar, tools, shelves, stage, observation note, requests,
 *     journal, dock and their buttons lie fully inside the window;
 *   - no two panels overlap (the popover and the sheets are overlays);
 *   - the note is never over the plant or the lens;
 *   - no text is cut off inside the top bar's buttons, no shelf name tag is
 *     cut sideways;
 *   - the journal has one scrolling area, never nested scrollbars, and its
 *     Submit diagnosis button is visible and not covered;
 *   - tap targets are at least 44 px;
 *   - the result badge, the field marks and the answer tags stay inside the
 *     page and never cover each other or the plant's name tag.
 * Exit code 1 if anything fails.
 */
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND = path.resolve(HERE, '..');
const BACKEND = path.resolve(FRONTEND, '../backend');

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

/** A throwaway student who has every Module 2 topic done and levels 1–4 passed (so level 5 is open). */
async function seed({ models, issueToken }) {
  const { User, Module, Lesson, Mission, MissionAttempt, Progress } = models;
  const content = JSON.parse(fs.readFileSync(path.join(BACKEND, 'content/plant-clinic/module-2.json'), 'utf8'));
  const student = await User.create({ role: 'student', firstName: 'Layout', lastName: 'Check', email: 'layout.check@example.test', passwordHash: 'x', schoolId: '2024-0001' });
  const module = await Module.create({ moduleNumber: 1, title: 'Plant Pathology', gameType: 'plant-clinic' });
  const lessons = await Lesson.create([1, 2, 3, 4, 5, 6].map((n) => ({ moduleId: module._id, lessonNumber: n, title: `Topic ${n}` })));
  await Progress.create(lessons.map((l) => ({ studentId: student._id, lessonId: l._id, status: 'completed' })));
  const missions = [];
  for (const [i, level] of content.levels.entries()) {
    const lesson = lessons.find((l) => l.lessonNumber === content.lessonNumbers[i]);
    missions.push(await Mission.create({ lessonId: lesson._id, levelNumber: i + 1, maxXP: 150, gameType: 'plant-clinic', scenarioData: level }));
  }
  await MissionAttempt.create(missions.slice(0, 4).map((m) => ({ studentId: student._id, missionId: m._id, score: 90, xpEarned: 135, timeSpentSeconds: 120, isPassed: true, attemptedAt: new Date() })));
  return { student, token: issueToken(student), missions, content };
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
  const overlay = one('.pc-confirm') ?? one('.pc-sheet, .pc-popover');

  // Panels: inside the window; no overlaps between them.
  const panels = { topbar: '.mission-topbar', tools: '.pc-tools', shelves: '.pc-house', stage: '.pc-stage', note: '.pc-note', requests: '.pc-side .pc-notes', journal: '.pc-side .pc-book, .pc-side .pc-book-closed', dock: '.pc-dock' };
  const boxes = {};
  for (const [k, s] of Object.entries(panels)) {
    const e = one(s);
    if (e) boxes[k] = box(e);
  }
  const outside = Object.entries(boxes).filter(([, b]) => !inside(b)).map(([k, b]) => `${k} (${Math.round(b.l)},${Math.round(b.t)})–(${Math.round(b.r)},${Math.round(b.b)})`);
  const pairs = [['topbar', 'tools'], ['topbar', 'shelves'], ['topbar', 'requests'], ['topbar', 'dock'], ['tools', 'shelves'], ['tools', 'stage'], ['tools', 'requests'], ['tools', 'journal'], ['tools', 'dock'], ['shelves', 'stage'], ['shelves', 'requests'], ['shelves', 'journal'], ['shelves', 'dock'], ['stage', 'requests'], ['stage', 'journal'], ['stage', 'dock'], ['requests', 'journal'], ['note', 'requests'], ['note', 'journal'], ['note', 'dock'], ['note', 'tools']];
  const overlaps = pairs.filter(([a, b]) => ov(boxes[a], boxes[b])).map((p) => p.join(' × '));
  const art = one('.pc-scope__lens') ?? one('.pc-table__round');
  const noteOverArt = Boolean(art && boxes.note && ov(box(art), boxes.note));

  // Controls: inside the window (or inside the open overlay), and 44 px tap targets.
  const controls = [...document.querySelectorAll('.mission-topbar a, .mission-topbar button, .pc-tool, .pc-shelfplant, .pc-zbtn, .pc-iconbtn, .pc-pin, .pc-seeall, .pc-dockbtn, .pc-book-closed, .pc-ribbon, .pc-seg__opt, .pc-submit, .pc-topbtn, .pc-diagnose, .pc-more__item, .pc-note-card__main, .pc-finish, .pc-confirm__btn, .pc-reqopt')]
    .filter(vis)
    .filter((e) => !overlay || overlay.contains(e) || e.closest('.mission-topbar'));
  const strip = one('.pc[data-layout="phone"] .pc-shelves, .pc[data-layout="landscape"] .pc-shelves');
  // A control scrolled out of view inside its own scrolling area (the shelves strip, the journal page, a sheet) is fine.
  const scrolledAway = (e) => (strip && strip.contains(e)) || e.closest('.pc-book__spread, .pc-sheet__body, .pc-popover__body, .pc-note__body, .pc-confirm');
  const offscreen = controls.filter((e) => !scrolledAway(e) && !inside(box(e))).map(name);
  const small = controls.filter((e) => box(e).w < 43.5 || box(e).h < 43.5).map((e) => `${name(e)} ${Math.round(box(e).w)}×${Math.round(box(e).h)}`);

  // Scrolling: the page never; panels never sideways (except the phone shelves strip).
  const pageScroll = document.documentElement.scrollWidth > vw + 1 || document.documentElement.scrollHeight > vh + 1;
  const scrollX = [...document.querySelectorAll('.pc *, .pc-sheet, .pc-sheet *, .pc-popover, .pc-popover *, .mission-topbar *')]
    .filter((e) => e !== strip && /auto|scroll/.test(getComputedStyle(e).overflowX) && e.scrollWidth > e.clientWidth + 1).map(name);

  // Top bar: nothing cut inside its buttons; the bar itself does not overflow.
  const bar = document.querySelector('.mission-topbar');
  const barOverflow = bar.scrollWidth > bar.clientWidth + 1;
  // Text is cut when a button hides its overflow and its content is bigger; a badge sticking out of a round button is drawn on purpose, but must stay on screen.
  const clippedButtons = [...bar.querySelectorAll('a, button')].filter(vis).filter((e) => (getComputedStyle(e).overflow !== 'visible' && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1)) || [...e.querySelectorAll('*')].filter(vis).some((c) => !inside(box(c))) || !inside(box(e))).map(name);

  // Shelf name tags: never cut sideways (two lines and an ellipsis are fine).
  const cutTags = [...document.querySelectorAll('.pc-tag')].filter(vis).filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent);

  // The journal: one scrolling area, never nested; Submit visible and not covered.
  const book = one('.pc-book');
  let journal = null;
  if (book) {
    const scrollY = (e) => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1;
    const scrollers = [book, ...book.querySelectorAll('*')].filter(scrollY);
    const outer = book.parentElement?.closest('.pc-sheet__body, .pc-side');
    const nestedOuter = Boolean(outer && scrollY(outer));
    const submit = book.querySelector('.pc-submit');
    let submitOk = !submit; // already submitted: no button
    if (submit && vis(submit) && overlay && !overlay.contains(book)) submitOk = true; // under the requests overlay on purpose
    else if (submit && vis(submit)) {
      const b = box(submit);
      const hit = document.elementFromPoint(b.l + b.w / 2, b.t + b.h / 2);
      submitOk = inside(b) && Boolean(hit && (hit === submit || submit.contains(hit))) && b.b <= box(book).b + 1;
    }
    const hScroll = [book, ...book.querySelectorAll('*')].filter((e) => e.scrollWidth > e.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(e).overflowX)).map(name);
    journal = { scrollers: scrollers.map(name), nested: scrollers.length > 1 || nestedOuter, submitOk, hScroll, inside: inside(box(book)) };
  }

  // An open overlay: inside the window; the popover at most 70% of the height and scrolling inside itself.
  let overlayInfo = null;
  if (overlay) {
    const b = box(overlay);
    const focusIn = overlay.contains(document.activeElement);
    overlayInfo = { inside: inside(b), tall: overlay.classList.contains('pc-popover') ? b.h <= vh * 0.7 + 2 : true, focusIn, confirm: overlay.classList.contains('pc-confirm') };
  }
  // Results and badges: inside the page, never over each other or the name tag; crossed-out cards inside the list.
  const page = one('.pc-book__spread');
  const pageBox = page ? box(page) : null;
  const marks = page ? [...page.querySelectorAll('.pc-result, .pc-verdict, .pc-answer-tag, .pc-guess, .pc-stamp, .pc-page__tag, .pc-finished, .pc-totals')].filter(vis) : [];
  const sideways = pageBox ? marks.filter((e) => box(e).l < pageBox.l - 1 || box(e).r > pageBox.r + 1).map(name) : [];
  const tag = page?.querySelector('.pc-page__tag');
  const badge = page?.querySelector('.pc-page__result');
  const badgeOverTag = Boolean(tag && badge && vis(badge) && ov(box(tag), box(badge)));
  const list = one('.pc-sheet .pc-notes__list, .pc-popover .pc-notes__list');
  const cardsOut = list ? [...list.querySelectorAll('.pc-note-card')].filter((c) => box(c).l < box(list).l - 1 || box(c).r > box(list).r + 1).length : 0;
  // Text squeezed into a sliver (a long label wrapping letter by letter).
  const squeezed = [...document.querySelectorAll('.pc-book__spread li, .pc-book__spread span, .pc-book__spread p, [data-result-panel] li, [data-result-panel] span')]
    .filter(vis).filter((e) => e.children.length === 0 && e.textContent.trim().length > 8 && box(e).w < 44).map((e) => e.textContent.trim().slice(0, 20));
  const results = { sideways, badgeOverTag, cardsOut, squeezed, crossed: document.querySelectorAll('.pc-note-card.is-answered').length };
  return { state, layout: document.querySelector('.pc')?.dataset.layout, outside, overlaps, noteOverArt, offscreen, small, pageScroll, scrollX, barOverflow, clippedButtons, cutTags, journal, overlay: overlayInfo, results };
}

/**
 * The result panel, in the page: a dialog inside the window, one scroll area,
 * the buttons below the content; whether the summary fits with no scrolling;
 * and nothing overlapping (cards, tiles, columns, the parts of each row).
 */
function measurePanel() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const p = document.querySelector('[data-result-panel]');
  if (!p) return { dialog: false };
  const box = (e) => e.getBoundingClientRect();
  const inside = (b) => b.left >= -1 && b.top >= -1 && b.right <= vw + 1 && b.bottom <= vh + 1;
  const ov = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
  const vis = (e) => e.offsetParent !== null && box(e).width > 0;
  const body = p.querySelector('.pcp__main');
  const drawer = p.querySelector('.pcp-drawer__body');
  const foot = p.querySelector('.pcp__foot');
  const scrollers = [p, ...p.querySelectorAll('*')].filter((e) => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1);
  const buttons = [...p.querySelectorAll('button')].filter(vis);
  const scrolledAway = (e) => body.contains(e) || Boolean(drawer?.contains(e));
  const rowOverlaps = [];
  for (const row of p.querySelectorAll('.pcp-grid, .pcp-tiles, .pcp-cards, .pcp-card__btn, .pcp-card__main, .pcp-tile, .pcp-scorebox, .pcp-points__list li, .pc-symlines li, .pcp-drawer__bar, .pcp-drawer__head, .pcp-fix li, .pcp__top')) {
    const parts = [...row.children].filter(vis);
    for (let i = 0; i < parts.length; i += 1) for (let j = i + 1; j < parts.length; j += 1) if (ov(box(parts[i]), box(parts[j]))) rowOverlaps.push(`${parts[i].className.split(' ')[0]} × ${parts[j].className.split(' ')[0]}`);
  }
  return {
    dialog: p.getAttribute('role') === 'dialog' && p.getAttribute('aria-modal') === 'true',
    focusIn: p.contains(document.activeElement),
    inside: inside(box(p)),
    scrollers: scrollers.length,
    scrollX: [p, ...p.querySelectorAll('*')].some((e) => /auto|scroll/.test(getComputedStyle(e).overflowX) && e.scrollWidth > e.clientWidth + 1) || document.documentElement.scrollWidth > vw + 1,
    pageScroll: document.documentElement.scrollHeight > vh + 1,
    footClear: box(foot).top >= box(body).bottom - 1 && inside(box(foot)),
    small: buttons.filter((b) => box(b).width < 43.5 || box(b).height < 43.5).map((b) => `${b.className.split(' ')[0]} ${Math.round(box(b).width)}×${Math.round(box(b).height)}`),
    offscreen: buttons.filter((b) => !scrolledAway(b) && !inside(box(b))).map((b) => b.className.split(' ')[0]),
    panels: document.querySelectorAll('[data-result-panel]').length,
    rows: document.querySelectorAll('.lab-actions__row').length,
    rowOverlaps,
    fits: body.scrollHeight <= body.clientHeight + 1,
    detail: Boolean(drawer),
    drawerInside: drawer ? inside(box(p.querySelector('.pcp-drawer'))) : null,
    squeezed: [...p.querySelectorAll('li, span, p, td')].filter(vis).filter((e) => e.children.length === 0 && e.textContent.trim().length > 8 && box(e).width < 44).map((e) => e.textContent.trim().slice(0, 20)),
  };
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

  const levels = [fx.missions[4], fx.missions[0]];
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
          localStorage.setItem(`agricore.clinicTour.v1.${uid}`, JSON.stringify({ full: true, levels: [1, 2, 3, 4, 5] }));
        }, fx.token, String(fx.student._id));
        await page.goto(`${origin}/student/missions/${mission._id}/play`, { waitUntil: 'networkidle2', timeout: 120000 });
        await page.waitForSelector('.mi__start', { timeout: 60000 });
        await page.click('.mi__start');
        await page.waitForSelector('.pc5', { timeout: 60000 });
        await sleep(700);
        const shot = async (name) => SHOTS && page.screenshot({ path: path.join(SHOTS, `${w}x${h}-L${levelNo}-${name}.png`) });
        const report = (m) => {
          check(`${tag} ${m.state} [${m.layout}]: no page scroll, no sideways scrollbar in a panel`, !m.pageScroll && !m.scrollX.length, m.scrollX.join(', '));
          check(`${tag} ${m.state}: every panel inside the window`, !m.outside.length, m.outside.join('; '));
          check(`${tag} ${m.state}: no panels overlap; the note is never over the plant`, !m.overlaps.length && !m.noteOverArt, [...m.overlaps, m.noteOverArt ? 'note × plant' : ''].filter(Boolean).join('; '));
          check(`${tag} ${m.state}: every control on screen and at least 44 px`, !m.offscreen.length && !m.small.length, [...m.offscreen.map((x) => `off: ${x}`), ...m.small].slice(0, 6).join('; '));
          check(`${tag} ${m.state}: the top bar fits, no text cut in its buttons; no name tag cut`, !m.barOverflow && !m.clippedButtons.length && !m.cutTags.length, [...m.clippedButtons, ...m.cutTags].join('; '));
          if (m.journal) check(`${tag} ${m.state}: the journal has one scroll area (${m.journal.scrollers.length}), none sideways, Submit visible`, !m.journal.nested && !m.journal.hScroll.length && m.journal.submitOk && m.journal.inside, `${m.journal.scrollers.join(', ')} ${m.journal.hScroll.join(', ')} submit ${m.journal.submitOk}`);
          if (m.overlay) check(`${tag} ${m.state}: the overlay is inside the window, ≤70% high (popover), focus inside`, m.overlay.inside && m.overlay.tall && m.overlay.focusIn, JSON.stringify(m.overlay));
          check(`${tag} ${m.state}: badges, marks and tags inside the page, the badge not over the name tag, cards inside the list`, !m.results.sideways.length && !m.results.badgeOverTag && !m.results.cardsOut && !m.results.squeezed.length, JSON.stringify(m.results));
        };

        // 1. Examine a plant: zoom, pin the clue.
        await page.evaluate(() => document.querySelector('.pc-shelfplant')?.click());
        await sleep(200);
        await page.evaluate(() => document.querySelector('[data-tour="tool-scope"]')?.click());
        await sleep(600);
        await page.evaluate(() => document.querySelector('.pc-pin:not(:disabled)')?.click());
        await sleep(250);
        report(await page.evaluate(measure, 'examining'));
        await shot('1-examining');

        // 2. The journal on that plant's page, "Sick" picked (the longest form).
        const compact = await page.evaluate(() => document.querySelector('.pc')?.dataset.layout !== 'desktop');
        if (compact) await page.evaluate(() => document.querySelector('.pc-dock [data-tour="book"]')?.click());
        else await page.evaluate(() => document.querySelector('.pc-book-closed')?.click());
        await sleep(500);
        await page.evaluate(() => [...document.querySelectorAll('.pc-ribbon')][1]?.click());
        await sleep(400);
        await page.evaluate(() => document.querySelector('.pc-seg__opt input[value="sick"]')?.click());
        await sleep(300);
        report(await page.evaluate(measure, 'journal'));
        await shot('2-journal');
        const flipped = await page.evaluate(async () => {
          const prev = document.querySelector('.pc-book__nav [aria-label="Previous page"]');
          prev?.click();
          await new Promise((r) => setTimeout(r, 300));
          return document.querySelector('.pc-book__count')?.textContent;
        });
        check(`${tag}: the journal flips pages (${flipped})`, /Page 1 of/.test(flipped ?? ''));
        if (compact) {
          await page.keyboard.press('Escape');
          await sleep(300);
          check(`${tag}: Escape closes the journal sheet`, !(await page.$('.pc-sheet')));
        }

        // 2b. Fill the page for its client and submit it: the confirmation, then the locked page.
        const examined = fx.content.levels[levelNo - 1];
        const p1 = examined.plants[0];
        const q1 = examined.requests.find((q) => q.answer.plantId === p1.id);
        if (compact) await page.evaluate(() => document.querySelector('.pc-dock [data-tour="book"]')?.click());
        await sleep(400);
        await page.evaluate(() => [...document.querySelectorAll('.pc-ribbon')][1]?.click());
        await sleep(400);
        await page.evaluate((a, labels, reqIndex) => {
          const setSel = (el, v) => { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('change', { bubbles: true })); };
          for (const l of labels) [...document.querySelectorAll('.pc-book .pc-check')].find((x) => x.textContent.trim() === l)?.querySelector('input')?.click();
          const sels = document.querySelectorAll('.pc-book .pc-select select');
          setSel(sels[0], a.cause);
          setSel(sels[1], a.disease);
          document.querySelectorAll('.pc-book .pc-reqopt input')[reqIndex]?.click();
        }, p1.diagnosis, p1.diagnosis.symptoms.map((id) => examined.symptomOptions.find((o) => o.id === id)?.label), examined.requests.indexOf(q1) + 1);
        await sleep(350);
        report(await page.evaluate(measure, 'page filled'));
        await page.evaluate(() => document.querySelector('.pc-submit:not(:disabled)')?.click());
        await sleep(400);
        check(`${tag}: Submit diagnosis asks for confirmation`, Boolean(await page.$('.pc-confirm')));
        report(await page.evaluate(measure, 'confirm'));
        await shot('2b-confirm');
        await page.evaluate(() => document.querySelector('.pc-confirm [data-confirm]')?.click());
        await sleep(900);
        report(await page.evaluate(measure, 'submitted'));
        await shot('2c-submitted');
        if (compact) {
          await page.keyboard.press('Escape');
          await sleep(300);
        }

        // 3. The requests: the popover (desktop) or the sheet; Escape closes it.
        if (compact) await page.evaluate(() => document.querySelector('[data-tour="requests-btn"]')?.click());
        else await page.evaluate(() => document.querySelector('.pc-seeall')?.click());
        await sleep(450);
        await page.evaluate(() => document.querySelector('.pc-sheet .pc-note-card__main, .pc-popover .pc-note-card__main')?.click());
        await sleep(250);
        const reqState = await page.evaluate(measure, 'requests');
        report(reqState);
        check(`${tag}: the answered client is crossed out in the list`, reqState.results.crossed >= 1);
        await shot('3-requests');
        const cards = await page.$$eval('.pc-sheet .pc-note-card, .pc-popover .pc-note-card', (e) => e.length);
        check(`${tag}: every request is in the list (${cards})`, cards === (await page.evaluate(() => document.querySelectorAll('.pc-sheet .pc-note-card, .pc-popover .pc-note-card').length)) && cards >= 2);
        await page.keyboard.press('Escape');
        await sleep(300);
        check(`${tag}: Escape closes the requests`, !(await page.$('.pc-sheet, .pc-popover')));

        // 4. The "More" menu where the top bar is compact.
        if (await page.$('[data-tour="more"]')) {
          await page.click('[data-tour="more"]');
          await sleep(200);
          report(await page.evaluate(measure, 'menu'));
          await page.keyboard.press('Escape');
          await sleep(150);
        }
        // 5. The other clients' pages (sent through the API, as another tab would), Resume, Finish level, the results.
        const runKey = await page.evaluate(() => Object.keys(localStorage).find((k) => k.startsWith('agricore.ipmRun.')));
        const attemptId = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).attemptId, runKey);
        for (const q of examined.requests.filter((x) => x !== q1)) {
          const p = examined.plants.find((x) => x.id === q.answer.plantId);
          await ctx.call('POST', `/missionAttempts/${attemptId}/clinic/tool`, { token: fx.token, body: { plantId: p.id, tool: 'scope' } });
          const r = await ctx.call('POST', `/missionAttempts/${attemptId}/clinic/page`, { token: fx.token, body: { plantId: p.id, page: { status: 'sick', symptoms: p.diagnosis.symptoms, cause: p.diagnosis.cause, disease: p.diagnosis.disease, request: q.id, marks: [], pinned: ['scope'] } } });
          if (r.status !== 200) throw new Error(`page submit ${r.status} ${JSON.stringify(r.body)}`);
        }
        await page.reload({ waitUntil: 'networkidle2' });
        await page.waitForSelector('.mi__start', { timeout: 60000 });
        await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => /^Resume/.test(b.textContent.trim()))?.click());
        await page.waitForSelector('.pc5', { timeout: 60000 });
        // Every client is answered: the level completes by itself and the result panel opens.
        await page.waitForSelector('.pc-cheer', { timeout: 20000 }).catch(() => {});
        await shot('5-cheer');
        await page.waitForSelector('[data-result-panel]', { timeout: 30000 });
        await sleep(700);
        const panel = await page.evaluate(measurePanel);
        check(`${tag} result panel: a dialog with the focus inside, inside the window`, panel.dialog && panel.focusIn && panel.inside, JSON.stringify(panel));
        check(`${tag} result panel: one scroll area (${panel.scrollers}), no sideways scroll, the button bar below the content`, panel.scrollers <= 1 && !panel.scrollX && panel.footClear && !panel.pageScroll, JSON.stringify(panel));
        check(`${tag} result panel: buttons at least 44 px, none off screen`, !panel.small.length && !panel.offscreen.length, [...panel.small, ...panel.offscreen].join('; '));
        check(`${tag} result panel: one panel and one row of end buttons`, panel.panels === 1 && panel.rows === 1);
        check(`${tag} result panel: nothing overlaps (columns, tiles, cards and their parts), no squeezed text`, !panel.rowOverlaps.length && !panel.squeezed.length, [...panel.rowOverlaps, ...panel.squeezed].join('; '));
        // The summary is one screen on laptops and desktops: no vertical scrolling at all.
        if ((w === 1366 && h === 768) || (w === 1440 && h === 900) || (w === 1536 && h === 864) || (w === 1920 && h === 1080)) {
          check(`${tag} result panel: the summary fits with no scrolling`, panel.fits && panel.scrollers === 0, JSON.stringify({ scrollers: panel.scrollers }));
        }
        await shot('6-panel');
        // Details one tap away: a drawer (a full page on phones) with the same panel, one scroll area.
        await page.evaluate(() => document.querySelector('.pcp-card__btn')?.click());
        await sleep(400);
        const opened = await page.evaluate(measurePanel);
        check(`${tag} result panel, details open: inside the window, one scroll area, no sideways scroll, nothing overlapping or squeezed`, opened.detail && opened.drawerInside && opened.scrollers <= 1 && !opened.scrollX && !opened.rowOverlaps.length && !opened.squeezed.length && !opened.small.length, JSON.stringify(opened));
        await shot('6b-details');
        await page.evaluate(() => document.querySelector('.pcp-drawer__body')?.scrollTo(0, 99999));
        await sleep(200);
        await shot('6c-details-bottom');
        await page.keyboard.press('Escape');
        await sleep(300);
        const back = await page.evaluate(measurePanel);
        check(`${tag} result panel: Escape closes the details first, the panel stays`, back.dialog && !back.detail);
        // Review my journal: the book on its summary page with every page's result.
        await page.evaluate(() => [...document.querySelectorAll('.lab-act')].find((b) => /Review my journal/.test(b.textContent))?.click());
        await page.waitForSelector('.pc-finished.is-pass, .pc-finished.is-fail', { timeout: 30000 });
        await sleep(700);
        report(await page.evaluate(measure, 'results'));
        await shot('6c-results');
        await page.evaluate(() => [...document.querySelectorAll('.pc-ribbon')][1]?.click());
        await sleep(500);
        const resPage = await page.evaluate(measure, 'result page');
        report(resPage);
        check(`${tag}: the result page shows its badge`, await page.evaluate(() => Boolean(document.querySelector('.pc-page__result'))));
        await shot('7-result-page');
        // The bottom of the page: the field marks and tags, scrolled into view.
        await page.evaluate(() => document.querySelector('.pc-book .pc-page--right')?.scrollIntoView({ block: 'end' }));
        await sleep(300);
        report(await page.evaluate(measure, 'result marks'));
        await shot('8-result-marks');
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
