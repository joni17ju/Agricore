/**
 * Rendered photo check for the Module 2 Plant Clinic: every level, every
 * plant, every view is a REAL PHOTO in the browser, never a drawing.
 *
 *   npm run check:plant-clinic-rendered                 (from frontend/)
 *   npm run check:plant-clinic-rendered -- --shots DIR  also save what was shown (for contact sheets)
 *
 * Self-contained and safe, like check-plant-clinic-layout.mjs: the real
 * backend on an IN-MEMORY database with a throwaway student, Vite against
 * it, headless Chrome. Nothing is sent to the live site. Tool limits are
 * raised for this check only, so every plant can be opened with every tool.
 *
 * For each level (1366x768) it checks:
 *   - the shelf: every plant picture is an SVG <image> of a file in the
 *     photo folder that the browser decodes;
 *   - for every plant, the zoom view: an <img> from the photo folder,
 *     decoded, natural width at least 800 px;
 *   - for every plant, Stem and Roots: the same;
 *   - for every plant, its journal page: the thumbnail is an <img> from the
 *     photo folder, decoded, at least 96 px;
 *   - at every step: no drawn leaf, plant or roots element in the page and
 *     no "Photo not available" box.
 * Then the session time out: after the session is made idle on the server,
 * the next tool shows ONE banner (no error in the plant card), and Restart
 * level starts a new session that keeps the journal pages.
 * Exit code 1 if anything fails.
 */
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND = path.resolve(HERE, '..');
const BACKEND = path.resolve(FRONTEND, '../backend');
const PHOTO = /\/images\/inspection\/module-2\/c\/[a-f0-9]{8}(-s)?\.webp$/;
const DRAWN = '.pc-leaf, .pc-plant__body, .pc-hang, .pc-drip, .pc-spot, .pc-roots, [data-drawn]';
const MIN_VIEW_WIDTH = 800;
const MIN_THUMB = 96;

const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : null;
};
const SHOTS = arg('--shots');

function chromePath() {
  return [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean).find((p) => fs.existsSync(p));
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
  if (!ok || process.env.VERBOSE) console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? `: ${detail}` : ''}`);
};

/** A throwaway student with every topic done and every level open; tool limits raised for this check. */
async function seed({ models, issueToken }) {
  const { User, Module, Lesson, Mission, MissionAttempt, Progress } = models;
  const content = JSON.parse(fs.readFileSync(path.join(BACKEND, 'content/plant-clinic/module-2.json'), 'utf8'));
  const student = await User.create({ role: 'student', firstName: 'Photo', lastName: 'Check', email: 'photo.check@example.test', passwordHash: 'x', schoolId: '2024-0002' });
  const module = await Module.create({ moduleNumber: 1, title: 'Plant Pathology', gameType: 'plant-clinic' });
  const lessons = await Lesson.create([1, 2, 3, 4, 5, 6].map((n) => ({ moduleId: module._id, lessonNumber: n, title: `Topic ${n}` })));
  await Progress.create(lessons.map((l) => ({ studentId: student._id, lessonId: l._id, status: 'completed' })));
  const missions = [];
  for (const [i, level] of content.levels.entries()) {
    const lesson = lessons.find((l) => l.lessonNumber === content.lessonNumbers[i]);
    const toolLimits = { scope: 12, stem: 12, microscope: 12, notes: 12 };
    missions.push(await Mission.create({ lessonId: lesson._id, levelNumber: i + 1, maxXP: 150, gameType: 'plant-clinic', scenarioData: { ...level, toolLimits } }));
  }
  await MissionAttempt.create(missions.slice(0, 4).map((m) => ({ studentId: student._id, missionId: m._id, score: 90, xpEarned: 135, timeSpentSeconds: 120, isPassed: true, attemptedAt: new Date() })));
  return { student, token: issueToken(student), missions, content };
}

/** In the page: drawn elements and "Photo not available" boxes. */
function drawnCount(sel) {
  return { drawn: document.querySelectorAll(sel).length, missing: document.querySelectorAll('.pc-photo-missing').length };
}

/** In the page: waits for an <img> under `sel` from the photo folder (not the small copy) to decode. */
async function waitImg(sel, wantFull, ms = 20000) {
  const end = Date.now() + ms;
  for (;;) {
    const img = [...document.querySelectorAll(`${sel} img`)].find((i) => i.getAttribute('src'));
    if (img) {
      const src = img.getAttribute('src') ?? '';
      const ready = img.complete && img.naturalWidth > 0 && (!wantFull || !/-s\.webp$/.test(src));
      if (ready) {
        let decoded = true;
        try { await img.decode(); } catch { decoded = false; }
        return { tag: img.tagName.toLowerCase(), src, w: img.naturalWidth, h: img.naturalHeight, decoded };
      }
    }
    if (Date.now() > end) return img ? { tag: 'img', src: img.getAttribute('src'), w: img.naturalWidth, h: 0, decoded: false, timeout: true } : null;
    await new Promise((r) => setTimeout(r, 150));
  }
}

/** In the page: every shelf plant's SVG <image>, decoded by the browser. */
async function shelfImages() {
  const out = [];
  for (const btn of document.querySelectorAll('.pc-shelfplant')) {
    const im = btn.querySelector('svg image');
    const href = im?.getAttribute('href') ?? '';
    let w = 0;
    let decoded = false;
    if (href) {
      const probe = new Image();
      probe.src = href;
      try { await probe.decode(); decoded = true; w = probe.naturalWidth; } catch { decoded = false; }
    }
    out.push({ name: btn.getAttribute('aria-label') ?? btn.textContent.trim(), href, w, decoded });
  }
  return out;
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

  process.env.VITE_API_URL = ctx.base;
  const { createServer } = await import('vite');
  const vite = await createServer({ root: FRONTEND, logLevel: 'error', server: { port: vitePort, strictPort: true, host: 'localhost' } });
  await vite.listen();
  const puppeteer = (await import('puppeteer-core')).default;
  const browser = await puppeteer.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

  const open = async (mission) => {
    const page = await browser.newPage();
    await page.setViewport({ width: 1366, height: 768 });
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
    await sleep(800);
    return { page, errors };
  };
  const noDrawing = async (page, label) => {
    const d = await page.evaluate(drawnCount, DRAWN);
    check(`${label}: no drawn leaf or plant, no "Photo not available"`, d.drawn === 0 && d.missing === 0, JSON.stringify(d));
  };
  const shotOf = async (page, sel, file) => {
    if (!SHOTS) return;
    const el = await page.$(sel);
    if (el) await el.screenshot({ path: path.join(SHOTS, file) });
  };

  try {
    for (const [li, mission] of fx.missions.entries()) {
      const L = li + 1;
      const plants = fx.content.levels[li].plants;
      const { page, errors } = await open(mission);

      // The shelf.
      const shelf = await page.evaluate(shelfImages);
      check(`L${L} shelf: one picture per plant (${shelf.length} of ${plants.length})`, shelf.length === plants.length);
      for (const s of shelf) check(`L${L} shelf ${s.name}: a decoded photo from the photo folder`, PHOTO.test(s.href) && s.decoded && s.w > 0, JSON.stringify(s));
      await noDrawing(page, `L${L} shelf`);
      await shotOf(page, '.pc-house', `L${L}-0-shelf.png`);

      // Every plant: the zoom view, then Stem and Roots.
      for (let i = 0; i < plants.length; i++) {
        const tag = plants[i].tag;
        await page.evaluate((n) => document.querySelectorAll('.pc-shelfplant')[n]?.click(), i);
        await sleep(250);
        await page.evaluate(() => document.querySelector('[data-tour="tool-scope"]')?.click());
        const leaf = await page.evaluate(waitImg, '.pc-scope', true);
        check(`L${L} ${tag} zoom: an <img> from the photo folder, decoded, at least ${MIN_VIEW_WIDTH} px wide`, Boolean(leaf && leaf.tag === 'img' && PHOTO.test(leaf.src) && leaf.decoded && leaf.w >= MIN_VIEW_WIDTH), JSON.stringify(leaf));
        await noDrawing(page, `L${L} ${tag} zoom`);
        await shotOf(page, '.pc-scope', `L${L}-${i + 1}-a-leaf.png`);

        await page.evaluate(() => document.querySelector('[data-tour="tool-stem"]')?.click());
        const stem = await page.evaluate(waitImg, '.pc-viewphoto', false);
        check(`L${L} ${tag} Stem and Roots: an <img> from the photo folder, decoded, at least ${MIN_VIEW_WIDTH} px wide`, Boolean(stem && stem.tag === 'img' && PHOTO.test(stem.src) && !/-s\.webp$/.test(stem.src) && stem.decoded && stem.w >= MIN_VIEW_WIDTH), JSON.stringify(stem));
        await noDrawing(page, `L${L} ${tag} Stem and Roots`);
        await shotOf(page, '.pc-viewphoto', `L${L}-${i + 1}-b-stem.png`);
      }

      // The journal: every plant's page and its thumbnail.
      await page.evaluate(() => document.querySelector('.pc-book-closed')?.click());
      await sleep(500);
      const ribbons = await page.$$eval('.pc-ribbon', (e) => e.length);
      check(`L${L} journal: a page for every plant (${ribbons - 1} of ${plants.length})`, ribbons - 1 === plants.length);
      for (let r = 1; r < ribbons; r++) {
        await page.evaluate((n) => document.querySelectorAll('.pc-ribbon')[n]?.click(), r);
        await sleep(350);
        const thumb = await page.evaluate(async () => {
          const img = document.querySelector('.pc-book .pc-page__sketch');
          if (!img) return null;
          try { await img.decode(); } catch { return { tag: img.tagName.toLowerCase(), src: img.getAttribute('src'), decoded: false }; }
          return { tag: img.tagName.toLowerCase(), src: img.getAttribute('src'), w: img.naturalWidth, decoded: true, page: document.querySelector('.pc-book__count')?.textContent };
        });
        check(`L${L} journal page ${r}: the thumbnail is a decoded <img> from the photo folder, at least ${MIN_THUMB} px`, Boolean(thumb && thumb.tag === 'img' && PHOTO.test(thumb.src) && thumb.decoded && thumb.w >= MIN_THUMB), JSON.stringify(thumb));
        await shotOf(page, '.pc-book .pc-page__sketch', `L${L}-${r}-c-thumb.png`);
      }
      await noDrawing(page, `L${L} journal`);
      const ribbonPics = await page.$$eval('.pc-ribbon__pic', (e) => e.map((i) => ({ tag: i.tagName.toLowerCase(), src: i.getAttribute('src') })));
      check(`L${L} journal: every page tab shows a photo`, ribbonPics.length === plants.length && ribbonPics.every((p) => p.tag === 'img' && PHOTO.test(p.src ?? '')), JSON.stringify(ribbonPics.slice(0, 3)));

      // The session time out (Level 1 only): one banner, then Restart level keeps the journal.
      if (L === 1) {
        const before = await page.evaluate(() => {
          const k = Object.keys(localStorage).find((x) => x.startsWith('agricore.ipmRun.'));
          const run = JSON.parse(localStorage.getItem(k));
          return { attemptId: run.attemptId, pages: Object.keys(run.clinic?.pages ?? {}).length };
        });
        const ago = new Date(Date.now() - 4 * 60 * 60 * 1000);
        await ctx.models.MissionSession.updateOne({ _id: before.attemptId }, { $set: { startedAt: ago, lastActiveAt: ago } });
        await page.evaluate(() => document.querySelector('.pc-book-closed, .pc-book__close')?.click());
        await page.evaluate(() => document.querySelectorAll('.pc-shelfplant')[1]?.click());
        await sleep(200);
        await page.evaluate(() => document.querySelector('[data-tour="tool-notes"]')?.click());
        await page.waitForSelector('.mission-timeout', { timeout: 15000 }).catch(() => {});
        await sleep(400);
        const banner = await page.evaluate(() => ({
          banners: document.querySelectorAll('.mission-timeout').length,
          text: document.querySelector('.mission-timeout p')?.textContent,
          cardError: document.querySelectorAll('.pc-note__error').length,
          button: (() => {
            const b = [...document.querySelectorAll('.mission-timeout button')].find((x) => /Restart level/.test(x.textContent));
            return b ? b.getBoundingClientRect().height : 0;
          })(),
        }));
        check('Time out: one banner with the calm message, no error in the plant card', banner.banners === 1 && banner.text === 'Your session timed out. Tap Restart level to continue.' && banner.cardError === 0, JSON.stringify(banner));
        check('Time out: the Restart level button is at least 44 px tall', banner.button >= 44, String(banner.button));
        await shotOf(page, '.mission-main', 'L1-9-timeout.png');
        await page.evaluate(() => [...document.querySelectorAll('.mission-timeout button')].find((x) => /Restart level/.test(x.textContent))?.click());
        await page.waitForFunction(() => !document.querySelector('.mission-timeout'), { timeout: 20000 }).catch(() => {});
        await sleep(1200);
        const after = await page.evaluate(() => {
          const k = Object.keys(localStorage).find((x) => x.startsWith('agricore.ipmRun.'));
          const run = JSON.parse(localStorage.getItem(k) ?? 'null');
          return { attemptId: run?.attemptId, pages: Object.keys(run?.clinic?.pages ?? {}).length, banners: document.querySelectorAll('.mission-timeout').length };
        });
        check('Restart level: a new session, the banner gone, the journal pages kept', after.attemptId && after.attemptId !== before.attemptId && after.banners === 0 && after.pages >= before.pages && before.pages > 0, JSON.stringify({ before, after }));
        const fresh = await ctx.models.MissionSession.findById(after.attemptId).lean();
        check('Restart level: the new session is open on the server', fresh?.status === 'in_progress');
        const old = await ctx.call('POST', `/missionAttempts/${before.attemptId}/clinic/tool`, { token: fx.token, body: { plantId: plants[0].id, tool: 'scope' } });
        check('The old session cannot be used any more', old.status === 409, String(old.status));
      }
      check(`L${L}: no page errors`, !errors.length, errors.join(' | '));
      await page.close();
    }
  } finally {
    await browser.close();
    await vite.close();
    await ctx.stop();
  }
  console.log(`\n${passes} passed, ${failures} failed (5 levels, every plant, shelf, zoom, Stem and Roots and journal).`);
  process.exit(failures ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
