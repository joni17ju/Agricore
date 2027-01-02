/**
 * Responsive audit: every main page at phone, tablet and small laptop sizes.
 *
 *   npm run check:responsive                       all pages, all viewports
 *   npm run check:responsive -- --pages lesson,roster --viewports 360x740
 *   npm run check:responsive -- --reuse-build      skip the frontend build
 *   npm run check:responsive -- --sheets-all       contact sheets of every page, not only failing ones
 *   npm run check:responsive -- --full-shots       whole page screenshots instead of the first screen
 *
 * Nothing touches the live site or a real account. The script starts an
 * in-memory MongoDB, fills it with the course seed (scripts/seed.js) and the
 * 4 A's lessons, starts the real API on a free port, builds the frontend
 * against it and serves it, then opens each page in headless Chrome as a
 * seeded student or instructor (a token in local storage, no password).
 *
 * Checks per page and viewport (see CHECKS): no sideways page scroll, nothing
 * sticking out of the screen, no narrow text column (one word per line), tap
 * targets of 44px, fixed headers within 25% of the height, fixed buttons not
 * covering other buttons, images inside the screen with a reserved height,
 * text of 14px or more, and wide tables inside their own scroll box.
 *
 * Writes reports/responsive.json and, for failing pages, one contact sheet per
 * viewport in reports/sheets/ (the reports folder is git-ignored). Exits 1 when
 * a check fails.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const BACKEND = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const FRONTEND = fs.realpathSync.native(path.resolve(BACKEND, '..', 'frontend'));
// AGRICORE_REPORTS: another folder, so two checks can run side by side (each has its own build).
export const REPORTS = process.env.AGRICORE_REPORTS ? path.resolve(process.env.AGRICORE_REPORTS) : path.join(BACKEND, 'reports');
const BUILD = path.join(REPORTS, 'build');
export const CHROME = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => p && fs.existsSync(p));

export const VIEWPORTS = ['360x740', '390x844', '412x915', '768x1024', '820x1180', '1024x768', '1180x820'];

const arg = (name) => {
  const at = process.argv.indexOf(`--${name}`);
  return at > -1 ? process.argv[at + 1] : undefined;
};
const onlyPages = arg('pages')?.split(',').map((p) => p.trim()).filter(Boolean) ?? null;
const viewports = arg('viewports')?.split(',').map((v) => v.trim()).filter(Boolean) ?? VIEWPORTS;
const reuseBuild = process.argv.includes('--reuse-build');
const sheetsAll = process.argv.includes('--sheets-all');
const fullShots = process.argv.includes('--full-shots');

/* ── The checks, run inside the page. Returns [{ check, detail }]. ── */
const CHECKS = String(function runChecks() {
  const W = window.innerWidth;
  const H = window.innerHeight;
  const out = [];
  const add = (check, el, extra = '') => {
    const name = el ? `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${el.classList?.length ? `.${[...el.classList].slice(0, 3).join('.')}` : ''}` : '';
    const text = el ? (el.innerText || el.getAttribute?.('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 40) : '';
    out.push({ check, detail: `${name}${text ? ` "${text}"` : ''}${extra ? ` ${extra}` : ''}` });
  };
  const visible = (el) => {
    const s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    // A closed drawer moved fully off the screen is not shown.
    if (r.right <= 0 || r.left >= W || r.bottom <= 0 && getComputedStyle(el).position === 'fixed') return false;
    // Screen reader only text (clipped to 1px) is not on screen.
    if (s.clip === 'rect(0px, 0px, 0px, 0px)' || s.clipPath === 'inset(50%)') return false;
    return !el.closest('[aria-hidden="true"], .visually-hidden, .sr-only, [inert]');
  };
  const inScrollBox = (el) => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (/(auto|scroll|hidden|clip)/.test(s.overflowX) && p.scrollWidth >= p.clientWidth) return true;
    }
    return false;
  };
  const all = [...document.body.querySelectorAll('*')].filter((el) => !['SCRIPT', 'STYLE', 'NOSCRIPT', 'svg', 'path', 'BR'].includes(el.tagName) && !el.closest('svg'));
  const shown = all.filter(visible);

  // 1. No sideways page scroll.
  const over = document.documentElement.scrollWidth - W;
  if (over > 1) add('horizontal-scroll', null, `page is ${over}px wider than the screen`);
  // A phone zooms out (a wider layout) when something, even a hidden tooltip, sticks out at load.
  if (navigator.maxTouchPoints > 0 && W > screen.width + 1) add('horizontal-scroll', null, `the page lays out ${W}px wide on a ${screen.width}px screen, so the phone zooms out`);

  // 2. Nothing sticks out past the left or right edge (unless inside a scroll box).
  for (const el of shown) {
    const r = el.getBoundingClientRect();
    if ((r.right > W + 1 || r.left < -1) && getComputedStyle(el).position !== 'fixed' && !inScrollBox(el)) {
      add('sticks-out', el, `(left ${Math.round(r.left)}, right ${Math.round(r.right)})`);
    }
  }

  const ownText = (el) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' ').replace(/\s+/g, ' ').trim();
  for (const el of shown) {
    const text = ownText(el);
    if (!text) continue;
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    // 3. A narrow column of many words: one word per line.
    const words = text.split(' ').length;
    const line = parseFloat(s.lineHeight) || parseFloat(s.fontSize) * 1.3;
    if (words > 4 && r.width < 140 && r.height > line * 3.5 && !inScrollBox(el)) add('narrow-text', el, `(${Math.round(r.width)}px wide, ${Math.round(r.height / line)} lines)`);
    // 8. Text at least 14px (the lesson step bar labels are 12px by design on phones).
    if (parseFloat(s.fontSize) < 13.5 && !el.closest('.four-a-stepbar, [data-small-ok]')) add('small-text', el, `(${s.fontSize})`);
  }

  // 4. Tap targets of at least 44 by 44 px (links inside running text are exempt).
  const targets = shown.filter((el) => el.matches('button, a[href], select, input:not([type="hidden"]), textarea, summary, [role="button"], [role="switch"], [role="tab"], [role="radio"], [role="checkbox"]'));
  for (const el of targets) {
    if (el.matches('a') && el.closest('p, li, td, small, label, figcaption, .lesson-sheet__body, .legal, .text-sm') && !el.matches('.btn, [class*="card"], [class*="link"]')) continue;
    if (el.matches('input[type="checkbox"], input[type="radio"]')) {
      const label = el.closest('label');
      if (label) {
        const lr = label.getBoundingClientRect();
        if (lr.height >= 43.5) continue;
      }
    }
    if (el.disabled && el.closest('[aria-busy="true"]')) continue;
    // The lesson question dots are 24x32px by design (check:lesson-4as keeps that size).
    if (el.matches('.four-a-dot')) continue;
    // A target smaller than 44px is fine when an invisible box around it gives the full size.
    const r = el.getBoundingClientRect();
    const hit = ['::after', '::before'].some((p) => { const s = getComputedStyle(el, p); return s.content !== 'none' && parseFloat(s.width) >= 43.5 && parseFloat(s.height) >= 43.5; });
    if ((r.width < 43.5 || r.height < 43.5) && !hit) add('tap-target', el, `(${Math.round(r.width)}x${Math.round(r.height)})`);
  }

  // 5. Fixed or sticky headers use at most 25% of the height (measured while scrolled).
  const tops = shown.filter((el) => {
    const s = getComputedStyle(el);
    if (s.position !== 'fixed' && s.position !== 'sticky') return false;
    const r = el.getBoundingClientRect();
    // A sticky part still in its own place is normal content; it counts once it is held at its edge (looked at again half way down).
    if (s.position === 'sticky' && r.top > (parseFloat(s.top) || 0) + 1) return false;
    return r.top < H * 0.3 && r.bottom > 0 && r.height < H * 0.9 && r.width > W * 0.5 && !el.closest('[role="dialog"], [aria-modal="true"], [role="menu"], .photo-info__pop'); // an open menu or photo info box is not a header
  });
  const outer = tops.filter((el) => !tops.some((o) => o !== el && o.contains(el)));
  const used = outer.reduce((sum, el) => { const r = el.getBoundingClientRect(); return sum + Math.max(0, Math.min(r.bottom, H) - Math.max(r.top, 0)); }, 0);
  if (used > H * 0.25 + 1) add('sticky-stack', null, `fixed headers use ${Math.round((used / H) * 100)}% of the height (${outer.map((e) => e.className.split(' ')[0]).join(' + ')})`);

  // 6. A fixed control (for example back to top) must not cover another button.
  const fixed = shown.filter((el) => getComputedStyle(el).position === 'fixed' && el.matches('button, a, [role="button"]'));
  for (const f of fixed) {
    const a = f.getBoundingClientRect();
    for (const t of targets) {
      if (t === f || f.contains(t) || t.contains(f) || getComputedStyle(t).position === 'fixed' || t.closest('[role="dialog"]')) continue;
      const b = t.getBoundingClientRect();
      const x = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (x > 8 && y > 8) { add('fixed-covers', f, `covers ${t.tagName.toLowerCase()} "${(t.innerText || t.getAttribute('aria-label') || '').trim().slice(0, 30)}"`); break; }
    }
  }

  // 7. Images stay inside the screen and keep their height.
  for (const img of document.images) {
    if (!visible(img)) continue;
    const r = img.getBoundingClientRect();
    if (r.right > W + 1 && !inScrollBox(img)) add('image-overflow', img, `(${Math.round(r.width)}px wide)`);
    if (img.complete && img.naturalWidth > 0 && r.height < 4) add('image-height', img);
  }

  // 9. Wide tables live in their own sideways scroll box.
  for (const table of document.querySelectorAll('table')) {
    if (!visible(table)) continue;
    const r = table.getBoundingClientRect();
    const box = table.parentElement.getBoundingClientRect();
    if ((r.width > box.width + 1 || r.right > W + 1) && !inScrollBox(table)) add('table-scroll', table, `(${Math.round(r.width)}px in ${Math.round(box.width)}px)`);
  }

  // One line per element and check.
  const seen = new Set();
  return out.filter((f) => { const k = `${f.check}|${f.detail}`; if (seen.has(k)) return false; seen.add(k); return true; });
});

/* ── The local app: in-memory database, seed, API and the built frontend. ── */
export async function startApp() {
  const require = createRequire(path.join(BACKEND, 'package.json'));
  const { MongoMemoryReplSet } = require('mongodb-memory-server');
  const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const uri = mongo.getUri('agricore-responsive');
  if (!/^mongodb:\/\/(127\.0\.0\.1|localhost)/.test(uri)) throw new Error(`Refusing to use ${uri}`);
  // The seed script runs on its own, pointed at the in-memory database only.
  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['scripts/seed.js'], { cwd: BACKEND, env: { ...process.env, MONGODB_URI: uri, DOTENV_CONFIG_PATH: path.join(os.tmpdir(), 'agricore-no-env') }, stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    child.stderr.on('data', (d) => { err += d; });
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`seed failed: ${(err.match(/[A-Za-z]*Error[^\n]*/g) ?? [err.slice(0, 300)]).slice(0, 3).join(" | ")}`))));
  });
  process.env.MONGODB_URI = uri;
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'responsive-audit-secret';
  const mongoose = (await import('mongoose')).default;
  await mongoose.connect(uri);
  const models = await import('../models/index.js');
  await Promise.all(Object.values(models).filter((m) => m?.syncIndexes).map((m) => m.syncIndexes()));
  // The 4 A's lessons and their visual cards, as on the live site.
  const { planMigration, applyMigration } = await import('./migrate-lessons-4as.js');
  const backup = await applyMigration(await planMigration({}), { log: () => {} });
  if (backup) fs.rmSync(backup, { force: true });
  const { planLessonVisuals, applyLessonVisuals } = await import('./migrate-lesson-visuals.js');
  await applyLessonVisuals(await planLessonVisuals({}), { log: () => {}, backupDir: path.join(os.tmpdir(), 'agricore-responsive-backups') });
  // The Module 2 Plant Clinic with its leaf photos, as on the live site.
  const { planClinicInstall, applyClinicInstall } = await import('./lib/plantClinicInstall.js');
  const clinic = JSON.parse(fs.readFileSync(path.join(BACKEND, 'content/plant-clinic/module-2.json'), 'utf8'));
  const mod2 = await models.Module.findOne({ moduleNumber: 2 }).lean();
  if (mod2) {
    const lessons2 = await models.Lesson.find({ moduleId: mod2._id }).lean();
    const missions2 = await models.Mission.find({ lessonId: { $in: lessons2.map((l) => l._id) } }).lean();
    await applyClinicInstall(models.Mission, planClinicInstall({ module: mod2, lessons: lessons2, missions: missions2, levels: clinic.levels, lessonNumbers: clinic.lessonNumbers }));
  }
  // The Module 3 Bug Lab with its photos, as on the live site.
  const { planPestInstall, applyPestInstall, prepareLevels } = await import('./lib/pestIdInstall.js');
  const { PHOTO_DIR: PEST_PHOTOS } = await import('./lib/entomologyPhotos.js');
  const pest = JSON.parse(fs.readFileSync(path.join(BACKEND, 'content/pest-id/module-3.json'), 'utf8'));
  const pestCredits = path.join(PEST_PHOTOS, 'credits.json');
  const mod3 = await models.Module.findOne({ moduleNumber: 3 }).lean();
  if (mod3) {
    const { levels: pestLevels } = prepareLevels(pest.levels, { photoDir: PEST_PHOTOS, credits: fs.existsSync(pestCredits) ? JSON.parse(fs.readFileSync(pestCredits, 'utf8')).photos ?? [] : [] });
    const lessons3 = await models.Lesson.find({ moduleId: mod3._id }).lean();
    const missions3 = await models.Mission.find({ lessonId: { $in: lessons3.map((l) => l._id) } }).lean();
    await applyPestInstall(models.Mission, planPestInstall({ module: mod3, lessons: lessons3, missions: missions3, levels: pestLevels, lessonNumbers: pest.lessonNumbers }));
  }

  // The other live games: Module 5 IPM Farm (levels 1 to 4), Module 1 level 4 population game,
  // Module 4 photo labelling. Same content files and rules as their install scripts.
  const { GAME_TYPES: GT } = await import('../constants/gameTypes.js');
  const missionAt = async (moduleNumber, levelNumber) => {
    const mod = await models.Module.findOne({ moduleNumber }).lean();
    if (!mod) return null;
    const lessonIds = (await models.Lesson.find({ moduleId: mod._id }).select('_id').lean()).map((l) => l._id);
    const found = await models.Mission.find({ lessonId: { $in: lessonIds }, levelNumber }).lean();
    return found.length === 1 ? found[0] : null;
  };
  const ipmFiles = ['m5-lv1-scout-and-diagnose.json', 'm5-lv2-thresholds.json', 'm5-lv3-tactics-pyramid.json', 'm5-lv4-full-season.json'];
  for (const [i, file] of ipmFiles.entries()) {
    const m = await missionAt(5, i + 1);
    if (m) await models.Mission.updateOne({ _id: m._id }, { $set: { gameType: GT.IPM_FARM, scenarioData: JSON.parse(fs.readFileSync(path.join(BACKEND, 'content/ipm-farm', file), 'utf8')) } });
  }
  const pop = await missionAt(1, 4);
  if (pop) await models.Mission.updateOne({ _id: pop._id }, { $set: { gameType: GT.POPULATION_SIM, scenarioData: JSON.parse(fs.readFileSync(path.join(BACKEND, 'content/population/m1-lv4-spray-or-wait.json'), 'utf8')) } });
  const { buildLabellingMission, loadLabellingModule } = await import('../utils/labellingContent.js');
  const labelling = loadLabellingModule('module-4');
  for (const entry of labelling.manifest?.missions ?? []) {
    const built = buildLabellingMission(labelling, entry);
    const m = await missionAt(4, entry.level);
    if (m && built.scenarioData) await models.Mission.updateOne({ _id: m._id }, { $set: { gameType: GT.PHOTO_LABELLING, scenarioData: built.scenarioData } });
  }

  // The Watch and learn cards (the lesson videos), as on the live site: added to each lesson's media.
  const watchCards = (await import('../content/animations.js')).default;
  for (const card of watchCards) {
    const mod = await models.Module.findOne({ moduleNumber: card.moduleNumber }).lean();
    if (mod) await models.Lesson.updateOne({ moduleId: mod._id, lessonNumber: card.lessonNumber }, { $push: { mediaAssets: card.asset } });
  }

  const web = await freePort();
  const { createApp } = await import('../app.js');
  const app = createApp({ corsOrigins: `http://127.0.0.1:${web}` });
  const api = await new Promise((resolve) => { const s = app.listen(0, () => resolve(s)); });
  const apiUrl = `http://127.0.0.1:${api.address().port}/api`;
  return { mongo, mongoose, models, api, apiUrl, web };
}

const freePort = () => new Promise((resolve) => { const s = http.createServer().listen(0, () => { const { port } = s.address(); s.close(() => resolve(port)); }); });

// The API of this run. A reused build holds the port of an older run: the server swaps it while sending
// the files, so several checks can share one build at the same time.
let liveApi = '';

export async function buildFrontend(apiUrl) {
  liveApi = apiUrl;
  if (reuseBuild && fs.existsSync(path.join(BUILD, 'index.html'))) return;
  await new Promise((resolve, reject) => {
    const vite = path.join(FRONTEND, 'node_modules', 'vite', 'bin', 'vite.js');
    const child = spawn(process.execPath, [vite, 'build', '--outDir', BUILD, '--emptyOutDir', '--logLevel', 'error'], { cwd: FRONTEND, env: { ...process.env, VITE_API_URL: apiUrl }, stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    child.stderr.on('data', (d) => { err += d; });
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`frontend build failed: ${err.slice(-400)}`))));
  });
}

export function serveBuild(port) {
  const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4' };
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    let file = path.join(BUILD, url);
    if (!file.startsWith(BUILD) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(BUILD, 'index.html');
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] ?? 'application/octet-stream' });
    if (liveApi && file.endsWith('.js')) res.end(fs.readFileSync(file, 'utf8').replace(/http:\/\/127\.0\.0\.1:\d+\/api/g, liveApi));
    else fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}

/**
 * Opens the first client of a Plant Clinic level in Closer Inspection and
 * checks the image inspector: the photo shows, the view is a good size (about
 * half the screen height or more on a phone), the buttons are big enough, a
 * zoomed photo moves with a drag, and a tap puts a circle with a friendly answer.
 */
/**
 * The Class Dashboard: six tiles and the charts load, the tap targets are 44 px, no password
 * text is on the page, a bar shows its tooltip on tap (phones) or hover, and a status button
 * filters the table and writes the filter into the address.
 */
/** Student dashboard: hero button, Continue reading cards, Next Mission and the page order on phones. */
/**
 * In the page: each dashboard card's top, height and largest empty band (the
 * tallest stretch of its inner box with no text, picture, control, bar or
 * chart). Runs inside the browser.
 */
export function dashboardCardGaps() {
  const cards = [...document.querySelectorAll('.dashboard-grid--student > * > .card')];
  return cards.map((card) => {
    const box = card.getBoundingClientRect();
    const cs = getComputedStyle(card);
    const top = box.top + parseFloat(cs.paddingTop);
    const bottom = box.bottom - parseFloat(cs.paddingBottom);
    const spans = [];
    for (const el of card.querySelectorAll('*')) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const s = getComputedStyle(el);
      if (s.visibility === 'hidden' || s.display === 'none') continue;
      const ownText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      const solid = s.backgroundColor !== 'rgba(0, 0, 0, 0)' && s.backgroundColor !== 'transparent';
      const thing = /^(IMG|SVG|BUTTON|A|INPUT|CANVAS|svg)$/.test(el.tagName) || el.matches('[role="list"], [role="progressbar"], .weekly-chart');
      if (ownText || solid || thing || parseFloat(s.borderTopWidth) > 0) spans.push([Math.max(top, r.top), Math.min(bottom, r.bottom)]);
    }
    spans.sort((a, b) => a[0] - b[0]);
    let at = top;
    let gap = 0;
    for (const [a, b] of spans) { if (a > at) gap = Math.max(gap, a - at); at = Math.max(at, b); }
    gap = Math.max(gap, bottom - at);
    const name = card.querySelector('.card__title')?.textContent.trim() || 'card';
    return { name, top: Math.round(box.top), h: Math.round(box.height), gap: Math.round(gap) };
  });
}

async function checkStudentDashboard(tab, width, height = 800) {
  const out = [];
  const panel = await tab.evaluate(() => {
    const rect = (el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
    const q = (sel) => document.querySelector(sel);
    if (!q('.continue-reading__head')) return null;
    const cards = [...document.querySelectorAll('.cr-track .cr-card')].map((c) => Math.round(c.getBoundingClientRect().height));
    return {
      head: rect(q('.continue-reading__head')), title: rect(q('.continue-reading__title')), chips: q('.cr-filters') ? rect(q('.cr-filters')) : null,
      chipRows: new Set([...document.querySelectorAll('.cr-filter')].map((b) => Math.round(b.getBoundingClientRect().top))).size,
      arrows: q('.continue-reading__arrows') ? getComputedStyle(q('.continue-reading__arrows')).display : 'none',
      dots: document.querySelectorAll('.cr-dot').length, cards, first: q('.cr-track .cr-card') ? rect(q('.cr-track .cr-card')) : null,
      btn: q('.cr-card__action') ? rect(q('.cr-card__action')).h : null, titleLines: Math.round(rect(q('.continue-reading__title')).h / parseFloat(getComputedStyle(q('.continue-reading__title')).lineHeight || 24)),
    };
  });
  if (panel) {
    if (panel.head.h > height * 0.25) out.push({ check: 'student-dashboard', detail: `the Continue reading header is ${Math.round(panel.head.h)} px high (over 25% of ${height})` });
    if (width <= 767) {
      if (panel.titleLines > 1) out.push({ check: 'student-dashboard', detail: 'the Continue reading title wraps' });
      if (panel.chipRows > 1) out.push({ check: 'student-dashboard', detail: 'the filter chips wrap into more than one row' });
      if (panel.arrows !== 'none') out.push({ check: 'student-dashboard', detail: 'the arrows show on a phone' });
      if (panel.first && Math.abs(panel.first.x - panel.title.x) > 6) out.push({ check: 'student-dashboard', detail: `the first card is not lined up with the title (${Math.round(panel.first.x)} vs ${Math.round(panel.title.x)})` });
      if (panel.cards.length && Math.max(...panel.cards) > 400) out.push({ check: 'student-dashboard', detail: `a card is ${Math.max(...panel.cards)} px high (over 400)` });
    } else if (panel.arrows === 'none') out.push({ check: 'student-dashboard', detail: 'the arrows are hidden from 768 px' });
    if (width <= 1023 && panel.cards.length > 1 && panel.dots !== panel.cards.length) out.push({ check: 'student-dashboard', detail: `${panel.dots} dots for ${panel.cards.length} cards` });
    if (panel.cards.length && new Set(panel.cards).size > 1) out.push({ check: 'student-dashboard', detail: `cards have different heights (${panel.cards.join(', ')})` });
    if (panel.btn !== null && panel.btn < 44) out.push({ check: 'student-dashboard', detail: `the card button is ${Math.round(panel.btn)} px high` });
  }
  const m = await tab.evaluate(() => {
    const rect = (sel) => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
    const order = ['.welcome-banner', '.continue-reading', '.next-mission', '.dash-leaderboard'].map((sel) => rect(sel)?.y ?? null);
    const track = rect('.cr-track');
    const card = rect('.cr-track__item');
    return { button: rect('.welcome-banner__continue'), banner: rect('.welcome-banner'), section: rect('.continue-reading'), track, card, next: rect('.next-mission'), order, weekly: document.querySelectorAll('.weekly-chart__label').length };
  });
  // Dashboard cards: cards in one row are the same height, and no card has an
  // empty band over 40 px (from 768 px wide; phones stack the cards).
  if (width >= 768) {
    const cards = await tab.evaluate(dashboardCardGaps);
    const rows = new Map();
    for (const c of cards) { const key = Math.round(c.top / 4); rows.set(key, [...(rows.get(key) ?? []), c]); }
    for (const row of rows.values()) {
      if (row.length < 2) continue;
      const hs = row.map((c) => c.h);
      if (Math.max(...hs) - Math.min(...hs) > 2) out.push({ check: 'student-dashboard', detail: `cards in one row have different heights (${row.map((c) => `${c.name} ${c.h}`).join(', ')})` });
    }
    for (const c of cards) if (c.gap > 40) out.push({ check: 'student-dashboard', detail: `the ${c.name} card has an empty band of ${c.gap} px` });
  }
  if (!m.button) out.push({ check: 'student-dashboard', detail: 'no Continue button in the hero' });
  if (!m.section) out.push({ check: 'student-dashboard', detail: 'no Continue reading section' });
  if (!m.next) out.push({ check: 'student-dashboard', detail: 'no Next Mission card' });
  if (m.weekly !== 7) out.push({ check: 'student-dashboard', detail: `Weekly Activity shows ${m.weekly} day labels, not 7` });
  if (m.button && m.button.h < 44) out.push({ check: 'student-dashboard', detail: `the hero button is ${Math.round(m.button.h)} px high` });
  if (width <= 760 && m.button && m.banner && m.button.w < m.banner.w * 0.7) out.push({ check: 'student-dashboard', detail: 'the hero button is not full width on a phone' });
  if (width <= 760 && m.track && m.card && !(m.card.w < m.track.w && m.card.w > m.track.w * 0.7)) out.push({ check: 'student-dashboard', detail: 'phones should show one card with a peek of the next' });
  const ys = m.order.filter((y) => y !== null);
  if (width <= 760 && ys.some((y, i) => i > 0 && y < ys[i - 1])) out.push({ check: 'student-dashboard', detail: 'phone order is not hero, Continue reading, Next Mission, Leaderboard' });
  return out;
}

async function checkDashboard(tab, width) {
  const out = [];
  const ready = await tab.waitForFunction(() => document.querySelectorAll('.cd-kpi').length === 6 && document.querySelectorAll('[data-chart] .recharts-surface').length >= 3, { timeout: 15000 }).then(() => true).catch(() => false);
  if (!ready) return [{ check: 'dashboard', detail: 'the six tiles or the charts did not load' }];
  const small = await tab.evaluate(() => [...document.querySelectorAll('.cd-kpi__tap, .cd-key, .cd-lessonbtn, .cd-sort, .cd-studentcard, .cd-attention__action, .cd-filter select, .cd-filters__open')]
    .filter((el) => el.offsetParent).map((el) => el.getBoundingClientRect()).filter((r) => r.height < 43.5).length);
  if (small) out.push({ check: 'dashboard', detail: `${small} dashboard control(s) under 44 px` });
  if (/\b1234\b|temporary password:/i.test(await tab.evaluate(() => document.body.innerText))) out.push({ check: 'dashboard', detail: 'password text on the page' });
  await tab.evaluate(() => document.querySelector('[data-chart="cd-status"]')?.scrollIntoView({ block: 'center' }));
  await wait(400);
  const bar = await tab.evaluate(() => {
    const el = [...document.querySelectorAll('[data-chart="cd-status"] .recharts-bar-rectangle path, [data-chart="cd-status"] .recharts-rectangle')].find((p) => p.getBoundingClientRect().height > 2);
    const r = el?.getBoundingClientRect();
    return r ? { x: r.x + r.width / 2, y: r.y + Math.min(r.height / 2, 20) } : null;
  });
  if (bar) {
    if (width < 1024) await tab.touchscreen.tap(bar.x, bar.y); else await tab.mouse.move(bar.x, bar.y);
    const tip = await tab.waitForSelector('[data-chart="cd-status"] .cd-tip', { timeout: 3000 }).then(() => true).catch(() => false);
    if (!tip) out.push({ check: 'dashboard', detail: `no tooltip after a ${width < 1024 ? 'tap' : 'hover'} on a bar` });
  }
  await tab.evaluate(() => document.querySelector('[data-chart="cd-status"] .cd-key--needs-help')?.click());
  const filtered = await tab.waitForFunction(() => location.search.includes('status=needs-help'), { timeout: 4000 }).then(() => true).catch(() => false);
  if (!filtered) out.push({ check: 'dashboard', detail: 'the status button did not put the filter in the address' });
  return out;
}

/**
 * The student background: one layer whose box is exactly the page area (beside
 * the sidebar, from under the header to the bottom of the page), and text that
 * sits straight on it with a contrast of at least 4.5:1 (on the leaf lines too).
 */
async function checkBackdrop(tab) {
  const m = await tab.evaluate(async () => {
    const layer = document.querySelector('.app-backdrop');
    if (!layer) return null;
    const settle = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const from = window.scrollY;
    window.scrollTo({ top: 0, behavior: 'instant' });
    await settle();
    const side = document.querySelector('.sidebar').getBoundingClientRect();
    const want = {
      left: Math.max(0, side.right),
      top: document.querySelector('.topbar').getBoundingClientRect().bottom,
      right: document.documentElement.clientWidth,
      bottom: Math.max(document.documentElement.scrollHeight, window.innerHeight),
    };
    const top = layer.getBoundingClientRect();
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
    await settle();
    const end = layer.getBoundingClientRect();
    const endGap = window.innerHeight - end.bottom;
    window.scrollTo({ top: from, behavior: 'instant' });
    const rgb = (text) => (text.match(/[\d.]+/g) ?? []).map(Number);
    const lum = ([r, g, b]) => [r, g, b].map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
    const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
    // The darkest spot of the layer: its green end with a leaf line (7% of #14713c) over it.
    const green = [239, 250, 242];
    const darkest = green.map((v, i) => v * 0.93 + [20, 113, 60][i] * 0.07);
    const weak = new Map();
    const walker = document.createTreeWalker(document.querySelector('.app-content'), NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const el = walker.currentNode.parentElement;
      if (!walker.currentNode.textContent.trim() || !el.getClientRects().length || el.closest('.visually-hidden, svg, :disabled')) continue;
      let node = el;
      let bare = true;
      while (node && !node.classList.contains('app-content')) {
        const st = getComputedStyle(node);
        if (st.backgroundImage !== 'none' || (rgb(st.backgroundColor)[3] ?? 1) > 0.05) { bare = false; break; }
        node = node.parentElement;
      }
      if (!bare) continue;
      const value = ratio(rgb(getComputedStyle(el).color), darkest);
      if (value < 4.5) weak.set(`"${walker.currentNode.textContent.trim().slice(0, 30)}" ${value.toFixed(2)}`, true);
    }
    return { want, got: { left: top.left, top: top.top, right: top.right, bottom: top.bottom }, endGap, weak: [...weak.keys()] };
  });
  if (!m) return [{ check: 'backdrop', detail: 'the student page has no shared background' }];
  const out = [];
  for (const edge of ['left', 'top', 'right', 'bottom']) {
    if (Math.abs(m.want[edge] - m.got[edge]) > 1) out.push({ check: 'backdrop', detail: `the background ${edge} edge is at ${m.got[edge].toFixed(1)}, the page area ends at ${m.want[edge].toFixed(1)}` });
  }
  if (Math.abs(m.endGap) > 1) out.push({ check: 'backdrop', detail: `scrolled to the end, the background stops ${m.endGap.toFixed(1)} px from the bottom` });
  if (m.weak.length) out.push({ check: 'backdrop', detail: `weak text on the background: ${m.weak.slice(0, 4).join(', ')}` });
  return out;
}

/** The compact video bar of the Watch and learn card: one row of icon buttons, 44 px targets, no sideways scroll. */
async function checkWatchCard(tab, width) {
  const out = [];
  const found = await tab.waitForSelector('.watch-card__row', { timeout: 15000 }).then(() => true).catch(() => false);
  if (!found) return [{ check: 'watch-card', detail: 'no Watch and learn card with the control bar on this lesson' }];
  await tab.evaluate(() => document.querySelector('.watch-card')?.scrollIntoView({ block: 'center' }));
  const m = await tab.evaluate(() => {
    const row = document.querySelector('.watch-card__row');
    const buttons = [...row.querySelectorAll('button')];
    const boxes = buttons.map((b) => b.getBoundingClientRect());
    const card = document.querySelector('.watch-card').getBoundingClientRect();
    return {
      count: buttons.length,
      lines: new Set(boxes.map((b) => Math.round(b.top))).size,
      small: boxes.filter((b) => b.height < 43.5 || b.width < 43.5).length,
      unnamed: buttons.filter((b) => !b.getAttribute('aria-label')).length,
      texts: buttons.map((b) => b.innerText.trim()).filter(Boolean),
      over: row.scrollWidth - row.clientWidth,
      outside: Math.max(...boxes.map((b) => b.right)) > card.right + 0.5,
      height: Math.round(row.getBoundingClientRect().height),
      // A Small card is narrow on a wide screen too: it keeps the phone bar.
      room: row.clientWidth,
      volume: getComputedStyle(row.querySelector('.watch-card__volume') ?? document.body).display !== 'none' && Boolean(row.querySelector('.watch-card__volume')),
    };
  });
  if (m.lines > 1) out.push({ check: 'watch-card', detail: `the video buttons wrap onto ${m.lines} lines` });
  if (m.small) out.push({ check: 'watch-card', detail: `${m.small} video button(s) under 44 px` });
  if (m.unnamed) out.push({ check: 'watch-card', detail: `${m.unnamed} video button(s) without an aria-label` });
  if (m.texts.some((t) => t !== '1x')) out.push({ check: 'watch-card', detail: `a video button shows text: ${m.texts.join(', ')}` });
  if (m.over > 0 || m.outside) out.push({ check: 'watch-card', detail: 'the video bar is wider than its card' });
  if (m.height > 50) out.push({ check: 'watch-card', detail: `the video bar is ${m.height} px high (about 48)` });
  if (width < 640 && m.volume) out.push({ check: 'watch-card', detail: 'the volume slider shows under 640 px' });
  if (width >= 640 && m.room > 480 && !m.volume) out.push({ check: 'watch-card', detail: 'the volume slider is missing from 640 px' });
  return out;
}

/**
 * The match pairs card (line matching): pair every term, then each line end
 * must sit on its card edge (2 px), lines stay in the card, rows 56 px or more,
 * tap targets 44 px or more, text 14 px or more, nothing scrolls sideways.
 */
async function checkMatchCard(tab) {
  const out = [];
  const found = await tab.waitForSelector('.qk-mp__card', { timeout: 15000 }).then(() => true).catch(() => false);
  if (!found) return [{ check: 'match-card', detail: 'no match pairs card on this lesson' }];
  await tab.evaluate(() => document.querySelector('.qk-mp')?.scrollIntoView({ block: 'center' }));
  // One tap at a time, as a student would (each tap renders before the next).
  const terms = await tab.$$eval('.qk-mp__board [data-mp-side="left"]', (nodes) => nodes.length);
  for (let i = 0; i < terms; i += 1) {
    for (const side of ['left', 'right']) {
      await tab.evaluate((pick, index) => document.querySelectorAll('.qk-mp__board [data-mp-side="' + pick + '"]')[index]?.click(), side, i);
      await wait(80);
    }
  }
  await wait(500);
  const m = await tab.evaluate(() => {
    const root = document.querySelector('.qk-mp');
    const card = root.closest('.four-a-card').getBoundingClientRect();
    const board = root.querySelector('.qk-mp__board').getBoundingClientRect();
    const cards = [...root.querySelectorAll('.qk-mp__card')];
    const lines = [...root.querySelectorAll('.qk-mp__line')];
    let off = 0;
    for (const g of lines) {
      const [a, b] = [...g.querySelectorAll('.qk-mp__end')].map((c) => ({ x: board.left + Number(c.getAttribute('cx')), y: board.top + Number(c.getAttribute('cy')) }));
      const l = root.querySelector('[data-mp-side="left"][data-mp-id="' + g.dataset.left + '"]').getBoundingClientRect();
      const r = root.querySelector('[data-mp-side="right"][data-mp-id="' + g.dataset.right + '"]').getBoundingClientRect();
      if (Math.abs(a.x - l.right) > 2 || Math.abs(a.y - (l.top + l.height / 2)) > 2 || Math.abs(b.x - r.left) > 2 || Math.abs(b.y - (r.top + r.height / 2)) > 2) off += 1;
    }
    const svg = root.querySelector('.qk-mp__lines')?.getBoundingClientRect();
    return {
      terms: root.querySelectorAll('[data-mp-side="left"]').length,
      lines: lines.length,
      off,
      outside: Boolean(svg) && (svg.left < card.left - 1 || svg.right > card.right + 1),
      short: cards.filter((n) => n.getBoundingClientRect().height < 55.5).length,
      narrow: cards.filter((n) => n.getBoundingClientRect().width < 44).length,
      small: Math.min(...cards.map((n) => parseFloat(getComputedStyle(n).fontSize))),
      over: document.documentElement.scrollWidth - innerWidth,
      check: root.closest('.four-a-card').querySelector('.four-a-check')?.innerText.trim() ?? '',
    };
  });
  if (m.lines !== m.terms) out.push({ check: 'match-card', detail: `${m.lines} line(s) for ${m.terms} pair(s)` });
  if (m.off) out.push({ check: 'match-card', detail: `${m.off} line end(s) off their card edge by more than 2 px` });
  if (m.outside) out.push({ check: 'match-card', detail: 'the lines leave the card' });
  if (m.short) out.push({ check: 'match-card', detail: `${m.short} match row(s) under 56 px` });
  if (m.narrow) out.push({ check: 'match-card', detail: `${m.narrow} match item(s) under 44 px wide` });
  if (m.small < 14) out.push({ check: 'match-card', detail: `match text ${m.small} px (under 14)` });
  if (m.over > 0) out.push({ check: 'match-card', detail: 'the page scrolls sideways' });
  if (!/^Check \d+ of \d+$/.test(m.check)) out.push({ check: 'match-card', detail: `the Check button says "${m.check}" with every pair made` });
  return out;
}

/**
 * Lesson spacing: the question card, its dots and the gaps to the next section.
 * Returns findings and (for docs/lesson-spacing.md) the raw numbers.
 */
async function checkLessonSpacing(tab, width, height, metricsOut) {
  const found = await tab.waitForSelector('.four-a-pager__dots-area', { timeout: 15000 }).then(() => true).catch(() => false);
  if (!found) return [{ check: 'lesson-spacing', detail: 'no question pager with dots on this lesson' }];
  await tab.evaluate(() => document.querySelector('.four-a-pager')?.scrollIntoView({ block: 'center' }));
  await wait(300);
  const m = await tab.evaluate(() => {
    const r = (el) => el.getBoundingClientRect();
    const pager = document.querySelector('.four-a-pager');
    const slide = pager.querySelector('.four-a-pager__slide.is-current');
    const card = slide.querySelector('.four-a-card');
    const dots = pager.querySelector('.four-a-pager__dots-area');
    const step = pager.closest('.four-a-step');
    const next = step.nextElementSibling;
    const nextHead = next?.querySelector('h2');
    const bar = document.querySelector('.four-a-stepbar');
    const stack = pager.querySelector('.four-a-pager__stack');
    // After a jump to the card (as Check or Continue do), the card must sit below the bar.
    card.scrollIntoView({ block: 'start' });
    const barBottom = r(bar).bottom;
    const cardTop = r(card).top;
    return {
      cardToDots: Math.round(r(dots).top - r(card).bottom),
      dotsToDivider: next ? Math.round(r(next).top - r(dots).bottom) : null,
      dividerToHeading: next ? Math.round(r(nextHead).top - r(next).top) : null,
      pagerToHeading: next ? Math.round(r(nextHead).top - r(pager).bottom) : null,
      barHeight: Math.round(r(bar).height),
      stackHeight: Math.round(r(stack).height),
      slideHeight: Math.round(r(card).height),
      cardBottomPad: parseFloat(getComputedStyle(card).paddingBottom),
      overlap: Math.round(barBottom - cardTop),
    };
  });
  if (metricsOut) metricsOut.push({ width, height, ...m });
  const out = [];
  const phone = width < 640;
  if (m.cardToDots > 24) out.push({ check: 'lesson-spacing', detail: `${m.cardToDots}px between the question card and the dots (max 24)` });
  if (m.dotsToDivider !== null && m.dotsToDivider > 32) out.push({ check: 'lesson-spacing', detail: `${m.dotsToDivider}px between the dots and the divider (max 32)` });
  if (m.pagerToHeading !== null && m.pagerToHeading > (phone ? 40 : 56)) out.push({ check: 'lesson-spacing', detail: `${m.pagerToHeading}px between the questions and the next title` });
  if (m.barHeight > height * 0.25) out.push({ check: 'lesson-spacing', detail: `sticky bar ${m.barHeight}px is over 25% of the screen` });
  if (width >= 1024 && m.barHeight > 56) out.push({ check: 'lesson-spacing', detail: `sticky bar ${m.barHeight}px on desktop (max 56)` });
  if (m.stackHeight > m.slideHeight + 8) out.push({ check: 'lesson-spacing', detail: `question area ${m.stackHeight}px but the card is ${m.slideHeight}px` });
  if (m.overlap > 1) out.push({ check: 'lesson-spacing', detail: `the sticky bar covers the question card by ${m.overlap}px after a jump` });
  return out;
}

/**
 * Lesson step bar: the bar and every child (tabs row, progress line, "Lesson XP")
 * stay inside the bar's panel; only the tabs row may scroll, inside itself.
 * On an editor page the student preview is opened first.
 */
async function checkStepBar(tab) {
  let found = await tab.waitForSelector('.four-a-stepbar', { visible: true, timeout: 6000 }).then(() => true).catch(() => false);
  if (!found) {
    await tab.evaluate(() => [...document.querySelectorAll('button, [role="tab"]')].find((b) => /^preview$/i.test((b.innerText || '').trim()))?.click());
    found = await tab.waitForSelector('.four-a-stepbar', { visible: true, timeout: 8000 }).then(() => true).catch(() => false);
  }
  if (!found) return [{ check: 'step-bar', detail: 'no lesson step bar on this page' }];
  return tab.evaluate(() => {
    const out = [];
    for (const bar of [...document.querySelectorAll('.four-a-stepbar')].filter((el) => el.offsetParent)) {
      const panel = bar.parentElement.getBoundingClientRect();
      const b = bar.getBoundingClientRect();
      if (b.left < panel.left - 1 || b.right > panel.right + 1) out.push({ check: 'step-bar', detail: `the bar (${Math.round(b.width)}px) is wider than its panel (${Math.round(panel.width)}px)` });
      const list = bar.querySelector('ol');
      for (const el of bar.querySelectorAll('ol, .four-a-stepbar__foot, .four-a-stepbar__progress, .four-a-stepbar__xp, .four-a-stepbar__xp > *')) {
        const st = getComputedStyle(el);
        if (st.display === 'none' || st.position === 'absolute') continue;
        const r = el.getBoundingClientRect();
        if (r.left < b.left - 1 || r.right > b.right + 1) out.push({ check: 'step-bar', detail: `${String(el.className || el.tagName).split(' ')[0]} goes past the bar edge by ${Math.round(Math.max(b.left - r.left, r.right - b.right))}px` });
      }
      const xp = bar.querySelector('.four-a-stepbar__xp');
      if (xp && xp.scrollWidth > xp.clientWidth + 1) out.push({ check: 'step-bar', detail: 'the Lesson XP text is cut' });
      if (list && getComputedStyle(list).overflowX === 'visible' && list.scrollWidth > list.clientWidth + 1) out.push({ check: 'step-bar', detail: 'the tabs row spills out instead of scrolling' });
    }
    return out;
  });
}

/**
 * Lesson editor: one clean page. Nothing inside it is sticky or fixed, and no
 * box scrolls up and down on its own (only the page does). The phone button
 * row may scroll sideways.
 */
async function checkDocEditor(tab) {
  const ready = await tab.waitForSelector('.doc-editor .doc-page', { timeout: 15000 }).then(() => true).catch(() => false);
  if (!ready) return [{ check: 'doc-editor', detail: 'the clean editor page did not load' }];
  await tab.waitForSelector('.doc-page .rte__surface', { timeout: 8000 }).catch(() => {});
  return tab.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll('.doc-editor *')) {
      if (!el.offsetParent && getComputedStyle(el).position !== 'fixed') continue;
      const st = getComputedStyle(el);
      const name = String(el.className || el.tagName).split(' ')[0];
      // The student view in Preview keeps its own sticky step bar, as students see it.
      // The StepEditor keeps its live preview beside the questions and its Back and Next bar on phones in view, on purpose.
      const stepEditorSticky = el.matches('.step-editor .se-preview, .step-editor .se-actions')
        // The open Look window: a sheet on small screens, with its own list of looks.
        || Boolean(el.closest('.lesson-look__popover'));
      if ((st.position === 'sticky' || st.position === 'fixed') && !el.closest('.doc-editor__preview') && !stepEditorSticky) out.push({ check: 'doc-editor', detail: `${name} is ${st.position}` });
      if (['auto', 'scroll'].includes(st.overflowY) && !el.matches('input, textarea, select') && !stepEditorSticky && el.scrollHeight > el.clientHeight + 1) out.push({ check: 'doc-editor', detail: `${name} scrolls on its own` });
    }
    if (document.querySelector('.workspace-footer, .live-preview')) out.push({ check: 'doc-editor', detail: 'the old footer or side preview is still there' });
    return out.slice(0, 4);
  });
}

/** The lesson editor starts high: on a laptop screen the formatting toolbar shows without scrolling. */
async function checkEditorTop(tab, width, height) {
  if (width < 1024) return [];
  await openAbstraction(tab);
  await tab.waitForSelector('.rte__toolbar', { timeout: 8000 }).catch(() => {});
  const box = await tab.evaluate(() => { window.scrollTo(0, 0); const r = document.querySelector('.rte__toolbar')?.getBoundingClientRect(); return r ? { top: r.top, bottom: r.bottom } : null; });
  if (!box) return [{ check: 'editor-top', detail: 'no formatting toolbar on the page' }];
  return box.bottom <= height ? [] : [{ check: 'editor-top', detail: `the toolbar ends at ${Math.round(box.bottom)}px on a ${height}px screen` }];
}

/** Student Performance: six tiles, the charts, the heatmap; a cell puts its level in the address. */
async function checkPerformance(tab) {
  const out = [];
  const ready = await tab.waitForFunction(() => document.querySelectorAll('.cd-kpi').length === 6 && document.querySelector('.sp-heat') && document.querySelectorAll('[data-chart] .recharts-surface').length >= 2, { timeout: 15000 }).then(() => true).catch(() => false);
  if (!ready) return [{ check: 'performance', detail: 'the six tiles, the charts or the heatmap did not load' }];
  const small = await tab.evaluate(() => [...document.querySelectorAll('.cd-kpi__tap, .cd-key, .cd-sort, .cd-studentcard, .cd-filter select, .cd-filters__open, .sp-heat__cell, .sp-person')]
    .filter((el) => el.offsetParent).map((el) => el.getBoundingClientRect()).filter((r) => r.height < 43.5).length);
  if (small) out.push({ check: 'performance', detail: `${small} control(s) under 44 px` });
  if (/@|temporary password:/i.test(await tab.evaluate(() => document.querySelector('main')?.innerText ?? ''))) out.push({ check: 'performance', detail: 'an email or password text on the page' });
  await tab.evaluate(() => document.querySelector('.sp-heat__cell')?.click());
  const filtered = await tab.waitForFunction(() => location.search.includes('level='), { timeout: 4000 }).then(() => true).catch(() => false);
  if (!filtered) out.push({ check: 'performance', detail: 'a heatmap cell did not put the level in the address' });
  return out;
}

/** The student panel opened from the address: its width, 44 px controls, Esc closes it. */
async function checkPanel(tab, width) {
  const out = [];
  const ready = await tab.waitForSelector('.sd-drawer .sd-actions', { timeout: 15000 }).then(() => true).catch(() => false);
  if (!ready) return [{ check: 'panel', detail: 'the student panel did not open from ?student=' }];
  const m = await tab.evaluate(() => {
    const d = document.querySelector('.sd-drawer').getBoundingClientRect();
    const small = [...document.querySelectorAll('.sd-drawer button, .sd-drawer a')].filter((el) => el.offsetParent && !el.closest('.info-tooltip, .info-tip')).map((el) => el.getBoundingClientRect()).filter((r) => r.height < 43.5 || r.width < 43.5).length;
    const avatar = document.querySelector('.sd-head .avatar')?.getBoundingClientRect().width ?? 0;
    return { w: Math.round(d.width), small, avatar: Math.round(avatar), sw: (() => { const b = document.querySelector('.sd-body')?.getBoundingClientRect(); if (!b) return []; return [...document.querySelectorAll('.sd-body *')].filter((el) => { const st = getComputedStyle(el); return st.visibility !== 'hidden' && st.display !== 'none' && Number(st.opacity) > 0 && el.getBoundingClientRect().right > b.right + 1; }).slice(0, 3).map((el) => String(el.className).split(' ')[0]); })() };
  });
  const want = width < 640 ? [width, width] : width < 1024 ? [480, 480] : [520, 560];
  if (m.w < want[0] - 1 || m.w > want[1] + 1) out.push({ check: 'panel', detail: `the panel is ${m.w} px wide (want ${want.join(' to ')})` });
  if (m.avatar !== (width < 640 ? 56 : 72)) out.push({ check: 'panel', detail: `the profile circle is ${m.avatar} px` });
  if (m.small) out.push({ check: 'panel', detail: `${m.small} panel control(s) under 44 px` });
  if (m.sw.length) out.push({ check: 'panel', detail: `the panel is wider than the screen: ${m.sw.join(', ')}` });
  // A picture with the panel open (reports are not committed).
  await tab.screenshot({ path: path.join(REPORTS, 'shots', `${width}x${tab.viewport()?.height ?? 0}__student-panel-open.png`) }).catch(() => {});
  await tab.keyboard.press('Escape');
  const closed = await tab.waitForFunction(() => !document.querySelector('.sd-drawer') && !location.search.includes('student='), { timeout: 4000 }).then(() => true).catch(() => false);
  if (!closed) out.push({ check: 'panel', detail: 'Esc did not close the panel' });
  return out;
}

async function checkClinicCard(tab, width, height) {
  const out = [];
  // The general rules (text size, 44 px targets, no sideways scroll, ...) again on each Module 2 screen state.
  const rules = async (state) => {
    for (const f of await tab.evaluate(`(${CHECKS})()`)) {
      const g = { check: f.check, detail: `[${state}] ${f.detail}` };
      if (!out.some((x) => x.check === g.check && x.detail === g.detail)) out.push(g);
    }
  };
  const clickText = (re) => tab.evaluate((src) => { const b = [...document.querySelectorAll('button')].find((x) => new RegExp(src, 'i').test(x.innerText.trim())); b?.click(); return Boolean(b); }, re.source);
  await clickText(/^skip tutorial$/);
  await wait(400);
  const picked = await tab.evaluate(() => { const b = [...document.querySelectorAll('.pc-shelfplant')].find((x) => !x.dataset.tour); b?.click(); return Boolean(b); });
  if (!picked) return [{ check: 'clinic-card', detail: 'no client plant on the shelf' }];
  await wait(400);
  await tab.evaluate(() => document.querySelector('[data-tour="tool-scope"]')?.click());
  const ok = await tab.waitForSelector('.ii__view .ii__img', { timeout: 8000 }).then(() => true).catch(() => false);
  if (!ok) return [{ check: 'clinic-card', detail: 'the leaf photo did not open in the inspector' }];
  await wait(500);
  const m = await tab.evaluate(() => {
    const v = document.querySelector('.ii__view').getBoundingClientRect();
    const btns = [...document.querySelectorAll('.ii__btn')].map((b) => { const r = b.getBoundingClientRect(); return Math.min(r.width, r.height); });
    const img = document.querySelector('.ii__img');
    return { h: v.height, w: v.width, top: v.top, left: v.left, btns, natural: Math.max(img.naturalWidth, img.naturalHeight), touch: getComputedStyle(document.querySelector('.ii__view')).touchAction };
  });
  if (m.natural < 1200) out.push({ check: 'clinic-card', detail: `the leaf photo is ${m.natural} px on its long side (under 1200)` });
  if (m.touch !== 'none') out.push({ check: 'clinic-card', detail: 'the photo area is not touch-action: none' });
  if (m.btns.some((b) => b < 44)) out.push({ check: 'clinic-card', detail: `a zoom button is under 44 px (${m.btns.map(Math.round).join(', ')})` });
  if (width <= 412 && height > width && m.h < height * 0.45) out.push({ check: 'clinic-card', detail: `the photo view is ${Math.round(m.h)} px high (${Math.round((m.h / height) * 100)} dvh, want about 55)` });
  // Zoom in, then a drag must move the photo.
  await tab.click('.ii__btn[aria-label="Zoom in"]');
  await tab.click('.ii__btn[aria-label="Zoom in"]');
  await wait(400);
  const t0 = await tab.$eval('.ii__layer', (el) => el.style.transform);
  const cx = m.left + m.w / 2;
  const cy = m.top + m.h / 2;
  await tab.mouse.move(cx, cy);
  await tab.mouse.down();
  await tab.mouse.move(cx - 40, cy - 30, { steps: 6 });
  await tab.mouse.up();
  await wait(400);
  const t1 = await tab.$eval('.ii__layer', (el) => el.style.transform);
  if (t0 === t1) out.push({ check: 'clinic-card', detail: 'a drag did not move the zoomed photo' });
  // Observe only: a tap on the leaf adds nothing; the observation card has the clue and Add to journal.
  await tab.mouse.click(cx, cy);
  await wait(400);
  if (await tab.$('.pc-mark, .ii-spot, .pc-say')) out.push({ check: 'clinic-card', detail: 'the leaf still has spots to tap or a find the spots line' });
  await rules('zoom');
  const card = await tab.evaluate(() => {
    const note = document.querySelector('.pc-note');
    const pin = note?.querySelector('.pc-pin');
    const r = pin?.getBoundingClientRect();
    return { text: note?.querySelector('.pc-note__text')?.textContent ?? '', head: note?.querySelector('.pc-note__head')?.textContent ?? '', pin: pin?.textContent.trim() ?? '', h: r ? r.height : 0, inView: r ? r.bottom <= innerHeight + 1 && r.top >= 0 : false };
  });
  if (!card.text) out.push({ check: 'clinic-card', detail: 'no observation card under the leaf' });
  if (!/Leaf/.test(card.head)) out.push({ check: 'clinic-card', detail: `the card heading does not say Leaf (${card.head})` });
  if (!/Add to journal|Added/.test(card.pin) || card.h < 43.5) out.push({ check: 'clinic-card', detail: 'no Add to journal button of 44 px' });
  // The journal: after Add to journal a journal button or book is on screen (the clue flies there), 44 px, no sideways scroll; opened, it fits the screen.
  await tab.evaluate(() => [...document.querySelectorAll('button')].find((b) => /^Add to journal/i.test(b.innerText.trim()))?.click());
  await wait(1400);
  const j = await tab.evaluate(() => {
    const vis = [...document.querySelectorAll('[data-journal-target]')].map((el) => el.getBoundingClientRect())
      .filter((r) => r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth);
    return { vis: vis.map((r) => Math.min(r.width, r.height)), wide: document.documentElement.scrollWidth > innerWidth + 1 };
  });
  if (!j.vis.length) out.push({ check: 'clinic-journal', detail: 'no journal button or book on screen after Add to journal' });
  else if (Math.max(...j.vis) < 43.5) out.push({ check: 'clinic-journal', detail: `the journal button is under 44 px (${j.vis.map(Math.round).join(', ')})` });
  if (j.wide) out.push({ check: 'clinic-journal', detail: 'the page scrolls sideways after Add to journal' });
  const opened = await tab.evaluate(() => { const b = document.querySelector('.pc-dockbtn[data-journal-target], .pc-book-closed'); if (b && b.getBoundingClientRect().width > 0) { b.click(); return true; } return Boolean(document.querySelector('.pc-book')); });
  if (opened) {
    await wait(700);
    const book = await tab.evaluate(() => {
      const el = [...document.querySelectorAll('.pc-book, [role="dialog"]')].find((x) => x.getBoundingClientRect().width > 0);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, wide: document.documentElement.scrollWidth > innerWidth + 1 };
    });
    if (!book) out.push({ check: 'clinic-journal', detail: 'the journal did not open' });
    else if (book.left < -1 || book.right > width + 1 || book.wide) out.push({ check: 'clinic-journal', detail: `the open journal does not fit the screen width (${Math.round(book.left)} to ${Math.round(book.right)})` });
    // The journal page shows the plant's real photo as its thumbnail.
    const thumb = await tab.evaluate(() => { const i = document.querySelector('.pc-book .pc-page__sketch, .pc-book .pc-ribbon__pic'); return i ? { tag: i.tagName, w: i.naturalWidth } : null; });
    if (thumb && (thumb.tag !== 'IMG' || !(thumb.w > 0))) out.push({ check: 'clinic-journal', detail: 'the journal thumbnail is not a loaded photo' });
    await rules('journal');
    await tab.keyboard.press('Escape');
    await wait(400);
  }
  // Stem and Roots: a real photo, at least 1200 px on its long side, on screen.
  await tab.evaluate(() => document.querySelector('.pc-sheet .pc-sheet__close, [aria-label="Close journal"]')?.click());
  await wait(300);
  await tab.evaluate(() => document.querySelector('[data-tour="tool-stem"]')?.click());
  const stemOk = await tab.waitForFunction(() => { const i = document.querySelector('.pc-scope.is-roots .ii__img'); return i && i.complete && i.naturalWidth > 0; }, { timeout: 8000 }).then(() => true).catch(() => false);
  if (!stemOk) out.push({ check: 'clinic-stem', detail: 'the Stem and Roots photo did not open' });
  else {
    await wait(400);
    const st = await tab.evaluate(() => {
      const i = document.querySelector('.pc-scope.is-roots .ii__img');
      const r = document.querySelector('.pc-scope.is-roots .ii__view').getBoundingClientRect();
      return { natural: Math.max(i.naturalWidth, i.naturalHeight), left: r.left, right: r.right, w: r.width, drawn: document.querySelectorAll('.pc-photo-missing, .pc-roots, .pc-leaf').length };
    });
    if (st.natural < 1200) out.push({ check: 'clinic-stem', detail: `the Stem and Roots photo is ${st.natural} px on its long side (under 1200)` });
    if (st.left < -1 || st.right > width + 1) out.push({ check: 'clinic-stem', detail: `the Stem and Roots photo leaves the screen (${Math.round(st.left)} to ${Math.round(st.right)})` });
    if (st.drawn) out.push({ check: 'clinic-stem', detail: 'a drawing or "Photo not available" box is on screen' });
    await rules('stem');
  }
  return out;
}

/**
 * Plant Clinic, each level (Module 2): 4 plants on the shelf in equal pots,
 * with no box around them and no sideways scroll; the current request stays on screen once a
 * plant is picked; the diagnosis page: Sick, 5 to 7 symptom and sign choices
 * with pencil ticks, 4 to 5 diseases or problems, and no "Likely cause". The
 * general rules run again on the filled page (it is the screenshot).
 */
/** The sizes a mission must fit: laptops with browser bars and Windows scaling, tablets and phones. */
export const MISSION_FIT_VIEWPORTS = ['1366x600', '1280x560', '1536x730', '1024x600', '360x740', '412x915', '768x1024', '1024x768', '1366x768'];

/**
 * Mission fit: with a level open (intro started, tutorial skipped) the page
 * does not scroll, the game stage and the tools are fully on screen, the tools
 * are at least 44 px, and pressing any tool does not change the stage size or
 * its scale (data-stage-scale, when the game has a zoomable map).
 * The stage is [data-mission-stage] (else the mission stage box); the tools are
 * [data-mission-tool] buttons.
 */
export async function checkMissionFit(tab, width, height) {
  const out = [];
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const skip = async () => {
    for (let i = 0; i < 3; i += 1) {
      const did = await tab.evaluate(() => {
        const b = [...document.querySelectorAll('button, a')].find((x) => /^skip (the )?tutorial$/i.test(x.innerText.trim()) && x.offsetParent);
        b?.click();
        return Boolean(b);
      });
      if (!did) break;
      await wait(500);
    }
  };
  await skip();
  // A slow page may still show its intro: press start once more, then measure.
  if (!(await tab.$('[data-mission-stage]')) && await tab.evaluate(() => Boolean([...document.querySelectorAll('button')].find((b) => /^(start|start the season|play again|let's go!?|play|open the clinic|open the bug lab)$/i.test(b.innerText.trim()))))) {
    await tab.evaluate(() => [...document.querySelectorAll('button')].find((b) => /^(start|start the season|play again|let's go!?|play|open the clinic|open the bug lab)$/i.test(b.innerText.trim()))?.click());
    await wait(2000);
    await skip();
  }
  const measure = () => tab.evaluate(() => {
    const doc = document.documentElement;
    const stageEl = document.querySelector('[data-mission-stage]') ?? document.querySelector('.mission-stage');
    const r = stageEl?.getBoundingClientRect();
    const tools = [...document.querySelectorAll('[data-mission-tool]')].filter((t) => t.offsetParent || t.getClientRects().length).map((t) => {
      const b = t.getBoundingClientRect();
      return { name: (t.getAttribute('aria-label') || t.innerText || '').trim().slice(0, 30), top: b.top, left: b.left, right: b.right, bottom: b.bottom, w: b.width, h: b.height };
    });
    return {
      sh: doc.scrollHeight, sw: doc.scrollWidth, ih: innerHeight, iw: innerWidth,
      stage: r ? { top: r.top, left: r.left, right: r.right, bottom: r.bottom, w: Math.round(r.width), h: Math.round(r.height) } : null,
      scale: stageEl?.getAttribute('data-stage-scale') ?? null,
      tools,
    };
  });
  const m = await measure();
  if (m.sh > m.ih + 1) out.push({ check: 'mission-fit', detail: `the page scrolls down (${m.sh}px in ${m.ih}px)` });
  if (m.sw > m.iw + 1) out.push({ check: 'mission-fit', detail: `the page scrolls sideways (${m.sw}px in ${m.iw}px)` });
  if (!m.stage) out.push({ check: 'mission-fit', detail: 'no game stage found' });
  else if (m.stage.top < -1 || m.stage.left < -1 || m.stage.right > m.iw + 1 || m.stage.bottom > m.ih + 1) out.push({ check: 'mission-fit', detail: `the stage is not fully on screen (${Math.round(m.stage.left)},${Math.round(m.stage.top)} to ${Math.round(m.stage.right)},${Math.round(m.stage.bottom)})` });
  for (const t of m.tools) {
    if (t.top < -1 || t.left < -1 || t.right > m.iw + 1 || t.bottom > m.ih + 1) out.push({ check: 'mission-fit', detail: `tool "${t.name}" is off screen` });
    if (t.w < 43.5 || t.h < 43.5) out.push({ check: 'mission-fit', detail: `tool "${t.name}" is ${Math.round(t.w)}x${Math.round(t.h)} px (under 44)` });
  }
  // Every tool, one by one: the stage keeps its size and scale.
  const count = await tab.evaluate(() => document.querySelectorAll('[data-mission-tool]').length);
  for (let i = 0; i < count; i += 1) {
    const before = await measure();
    const name = await tab.evaluate((n) => {
      const t = document.querySelectorAll('[data-mission-tool]')[n];
      if (!t || t.disabled) return null;
      t.click();
      return (t.getAttribute('aria-label') || t.innerText || '').trim().slice(0, 30);
    }, i);
    if (!name) continue;
    await wait(450);
    const after = await measure();
    if (before.scale !== after.scale) out.push({ check: 'mission-fit', detail: `tool "${name}" changed the stage scale (${before.scale} to ${after.scale})` });
    if (before.stage && after.stage && (Math.abs(before.stage.w - after.stage.w) > 1 || Math.abs(before.stage.h - after.stage.h) > 1)) out.push({ check: 'mission-fit', detail: `tool "${name}" changed the stage size (${before.stage.w}x${before.stage.h} to ${after.stage.w}x${after.stage.h})` });
    if (after.sh > after.ih + 1) out.push({ check: 'mission-fit', detail: `after tool "${name}" the page scrolls (${after.sh}px in ${after.ih}px)` });
    await tab.keyboard.press('Escape').catch(() => {});
    await wait(150);
  }
  return out;
}

export async function checkClinicForm(tab, width, height) {
  const out = [];
  const clickText = (re) => tab.evaluate((src) => { const b = [...document.querySelectorAll('button')].find((x) => new RegExp(src, 'i').test(x.innerText.trim())); b?.click(); return Boolean(b); }, re.source);
  await clickText(/^skip tutorial$/);
  await wait(500);
  const shelf = await tab.evaluate(() => {
    const frames = [...document.querySelectorAll('.pc-shelfplant:not([data-tour]) .pc-plant.is-photo')].map((el) => el.getBoundingClientRect());
    const strip = document.querySelector('.pc-shelves');
    return { n: frames.length, w: frames.map((r) => r.width), h: frames.map((r) => r.height), loaded: [...document.querySelectorAll('.pc-shelfplant .pc-plant image')].every((i) => i.getAttribute('opacity') === '1'), sideways: strip ? strip.scrollWidth > strip.clientWidth + 1 : false };
  });
  if (shelf.n !== 4) out.push({ check: 'clinic-shelf', detail: `${shelf.n} plants on the shelf (want 4)` });
  if (Math.max(...shelf.w) - Math.min(...shelf.w) > 1 || Math.max(...shelf.h) - Math.min(...shelf.h) > 1 || shelf.w.some((w, i) => Math.abs(w - shelf.h[i]) > 1)) out.push({ check: 'clinic-shelf', detail: `the pots differ (${shelf.w.map(Math.round).join(', ')} wide)` });
  if (shelf.w.some((w) => w < 60)) out.push({ check: 'clinic-shelf', detail: `a pot is under 60 px (${Math.round(Math.min(...shelf.w))})` });
  if (!shelf.loaded) out.push({ check: 'clinic-shelf', detail: 'a shelf photo did not load' });
  if (shelf.sideways) out.push({ check: 'clinic-shelf', detail: 'the 4 plants do not fit the shelf width (it scrolls sideways)' });
  await tab.evaluate(() => document.querySelector('.pc-shelfplant:not([data-tour])')?.click());
  await wait(600);
  const req = await tab.evaluate(() => {
    const el = [...document.querySelectorAll('.pc-pinreq, .pc-dockbtn.has-req, [data-tour="notifications"]')].find((x) => { const r = x.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.top >= 0 && r.bottom <= innerHeight + 1; });
    return el ? el.innerText.trim().length : 0;
  });
  if (req < 20) out.push({ check: 'clinic-request', detail: 'the current request is not on screen while a plant is examined' });
  // A clue from the zoom scope gives the plant its journal page; then Sick, and two symptoms ticked.
  await tab.evaluate(() => document.querySelector('[data-tour="tool-scope"]')?.click());
  await tab.waitForSelector('.ii__view .ii__img', { timeout: 8000 }).catch(() => null);
  await wait(500);
  await clickText(/^Add to journal/);
  await wait(1400);
  await tab.evaluate(() => { const b = document.querySelector('.pc-dockbtn[data-journal-target], .pc-book-closed, [data-tour="book"]'); if (b && !document.querySelector('.pc-page--right')) b.click(); });
  await wait(800);
  await tab.evaluate(() => [...document.querySelectorAll('.pc-page--right input[value="sick"]')].find((i) => i.getBoundingClientRect().width > 0 || i.closest('label')?.getBoundingClientRect().width > 0)?.click());
  await wait(400);
  await tab.evaluate(() => { [...document.querySelectorAll('.pc-check__input')].slice(0, 2).forEach((i) => i.click()); document.querySelector('.pc-checks')?.scrollIntoView({ block: 'center' }); });
  await wait(700);
  const form = await tab.evaluate(() => ({
    checks: document.querySelectorAll('.pc-check').length,
    on: [...document.querySelectorAll('.pc-check__input')].filter((i) => i.checked).length,
    ticks: [...document.querySelectorAll('.pc-check.is-on .pc-tick path')].map((p) => getComputedStyle(p).strokeDashoffset),
    diseases: Math.max(0, (document.querySelector('.pc-page--right .pc-select select')?.options.length ?? 1) - 1),
    cause: /Likely cause/i.test(document.body.innerText),
    meaning: document.querySelectorAll('.pc-check__meaning').length,
    groups: [...document.querySelectorAll('.pc-checkgroup__title')].map((t) => t.textContent),
  }));
  if (!form.checks) out.push({ check: 'clinic-form', detail: 'the symptom list did not open' });
  else {
    if (form.checks < 5 || form.checks > 7) out.push({ check: 'clinic-form', detail: `${form.checks} symptom choices (want 5 to 7)` });
    if (form.meaning !== form.checks) out.push({ check: 'clinic-form', detail: 'a symptom choice has no plain meaning' });
    if (form.on !== 2 || form.ticks.length !== 4 || form.ticks.some((v) => parseFloat(v) > 0.01)) out.push({ check: 'clinic-form', detail: `the pencil ticks did not draw (${form.on} checked, offsets ${form.ticks.join(', ')})` });
    if (form.diseases < 4 || form.diseases > 5) out.push({ check: 'clinic-form', detail: `${form.diseases} diseases or problems (want 4 to 5)` });
  }
  if (form.cause) out.push({ check: 'clinic-form', detail: 'Likely cause is still on screen' });
  for (const f of await tab.evaluate(`(${CHECKS})()`)) out.push({ check: f.check, detail: `[form] ${f.detail}` });
  return out;
}

/**
 * Plant Clinic, a level played to the end (Module 2): one page per client
 * (a clue, Sick, a symptom, a disease, the client, Submit), then the results.
 * The general rules run on the results; with review, on the journal review
 * that shows the cause in simple words.
 */
export async function checkClinicDone(tab, width, height, { age, review = false } = {}) {
  const out = [];
  const clickText = (re, root = 'button') => tab.evaluate((src, sel) => { const b = [...document.querySelectorAll(sel)].find((x) => new RegExp(src, 'i').test(x.innerText.trim()) && x.getBoundingClientRect().width > 0 && !x.disabled); b?.click(); return Boolean(b); }, re.source, root);
  await clickText(/^skip tutorial$/);
  await wait(500);
  const total = await tab.evaluate(() => Number(/\/(\d+)/.exec(document.querySelector('.pc-progress__n')?.textContent ?? '')?.[1] ?? 0));
  for (let k = 0; k < total; k += 1) {
    await tab.keyboard.press('Escape');
    await wait(300);
    await tab.evaluate((i) => [...document.querySelectorAll('.pc-shelfplant:not([data-tour])')][i]?.click(), k);
    await wait(500);
    await tab.evaluate(() => document.querySelector('[data-tour="tool-scope"]')?.click());
    await tab.waitForSelector('.ii__view .ii__img', { timeout: 8000 }).catch(() => null);
    await wait(400);
    await clickText(/^Add to journal/);
    await wait(1300);
    await tab.evaluate(() => { const b = document.querySelector('.pc-dockbtn[data-journal-target], .pc-book-closed, [data-tour="book"]'); if (b && !document.querySelector('.pc-page--right')) b.click(); });
    await wait(700);
    await tab.evaluate(() => document.querySelector('.pc-page--right input[value="sick"]')?.click());
    await wait(300);
    await tab.evaluate(() => document.querySelector('.pc-check__input')?.click());
    const sel = '.pc-page--right .pc-select select';
    const value = await tab.evaluate((s) => document.querySelector(s)?.options[1]?.value ?? '', sel);
    if (value) await tab.select(sel, value);
    await tab.evaluate(() => [...document.querySelectorAll('.pc-page--right .pc-reqopt input')].slice(1).find((i) => !i.disabled)?.click());
    await wait(300);
    await clickText(/^Submit diagnosis/);
    await wait(500);
    await tab.evaluate(() => document.querySelector('[data-confirm]')?.click());
    await wait(1500);
  }
  if (age) await age();
  await tab.waitForSelector('[data-result-panel]', { timeout: 12000 }).catch(() => null);
  await wait(800);
  if (!(await tab.$('[data-result-panel]'))) return [{ check: 'clinic-done', detail: 'the level did not finish (no results)' }];
  if (review) {
    // A diagnosis card opens its details: the cause in simple words and what to look for.
    await tab.evaluate(() => [...document.querySelectorAll('[data-result-panel] button')].find((b) => /open details/.test(b.getAttribute('aria-label') ?? ''))?.click());
    await wait(1000);
    const line = await tab.evaluate(() => [...document.querySelectorAll('.pc-causeline, .pcr-causeline')].map((p) => p.textContent));
    if (!line.some((t) => / is caused by | is an abiotic problem/.test(t))) out.push({ check: 'clinic-done', detail: 'the review does not show the cause in simple words' });
    await tab.evaluate(() => [...document.querySelectorAll('.pc-causeline, .pcr-causeline')].find((p) => p.getBoundingClientRect().width > 0)?.scrollIntoView({ block: 'center' }));
    await wait(400);
  }
  if (await tab.evaluate(() => /Likely cause/i.test(document.body.innerText))) out.push({ check: 'clinic-done', detail: 'Likely cause is on the results' });
  for (const f of await tab.evaluate(`(${CHECKS})()`)) out.push({ check: f.check, detail: `[${review ? 'review' : 'results'}] ${f.detail}` });
  return out;
}

/** Bug Lab (Module 3): the photo starts clean with no question panel; Show me rings one part for 3 seconds; tapping that part marks it and opens its question by itself, inside the screen, with the same zoom and no page scroll. */
async function checkBugLab(tab, width, height) {
  const out = [];
  const bad = (detail) => out.push({ check: 'bug-lab', detail });
  const clickText = (re) => tab.evaluate((src) => { const b = [...document.querySelectorAll('button')].find((x) => new RegExp(src, 'i').test(x.innerText.trim())); b?.click(); return Boolean(b); }, re.source);
  await clickText(/^skip tutorial$/);
  await wait(400);
  await tab.evaluate(() => document.querySelector('.pid-start__actions .pid-btn')?.click());
  const ok = await tab.waitForSelector('.pid-ii .ii__view', { timeout: 8000 }).then(() => true).catch(() => false);
  if (!ok) return [{ check: 'bug-lab', detail: 'the specimen did not open in the inspector' }];
  await wait(600);
  const look = () => tab.evaluate(() => ({
    h: document.querySelector('.pid-ii .ii__view').getBoundingClientRect().height,
    drawn: document.querySelectorAll('.ii__over > *').length,
    panel: document.querySelectorAll('.pid-key, [data-tour="dock-key"], .pid-askbtn').length,
    progress: document.querySelector('[data-progress]')?.textContent ?? '',
    zoom: document.querySelector('.ii__zoom')?.textContent,
    scroll: window.scrollY,
  }));
  const m = await look();
  if (m.drawn) bad('something is drawn on the photo before the first find');
  if (m.panel) bad('the question panel shows before the first find');
  if (!/\d+ of \d+ parts found/.test(m.progress)) bad('no parts found progress line');
  if (width <= 412 && height > width && m.h < height * 0.3) bad(`the specimen view is only ${Math.round(m.h)} px high`);
  if (!(await clickText(/show me/))) { bad('no Show me button'); return out; }
  await wait(500);
  const at = await tab.evaluate(() => { const r = document.querySelector('[data-hint]')?.getBoundingClientRect(); return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width } : null; });
  if (!at) { bad('Show me did not ring the next part'); return out; }
  if (at.w < 43.5) bad(`the ring of Show me is ${Math.round(at.w)} px`);
  await wait(3200);
  if ((await look()).drawn) bad('the ring of Show me stays after 3 seconds');
  await tab.mouse.click(at.x, at.y);
  const panel = width < 1024 || height <= 520 ? '.pid-sheet.is-ask' : '.pid-side [data-sec="key"]';
  const asked = await tab.waitForSelector(panel, { timeout: 8000 }).then(() => true).catch(() => false);
  if (!asked) { bad('finding a part did not open the question'); return out; }
  await wait(500);
  const q = await tab.evaluate((sel) => {
    const r = document.querySelector(sel).getBoundingClientRect();
    const btns = [...document.querySelectorAll(`${sel} .pid-keyopt`)].map((b) => b.getBoundingClientRect().height);
    return { top: r.top, bottom: sel.includes('sheet') ? r.bottom : 0, left: r.left, right: r.right, btns, scroll: window.scrollY, wide: document.documentElement.scrollWidth > innerWidth + 1, marks: document.querySelectorAll('.pid-mark').length };
  }, panel);
  if (q.marks !== 1) bad(`${q.marks} found parts are marked instead of 1`);
  if ((await look()).zoom !== m.zoom) bad('the zoom changed when the question opened');
  if (q.top < -1 || q.bottom > height + 1 || q.left < -1 || q.right > width + 1) bad('the question layer goes off the screen');
  if (!q.btns.length || q.btns.some((h) => h < 43.5)) bad('an answer button is missing or under 44 px');
  if (q.scroll !== m.scroll) bad('the page scrolled when the question opened');
  if (q.wide) bad('sideways scroll with the question open');
  return out;
}

/* ── The pages. ── */
/** The StepEditor sizes asked for: phones, a tablet both ways and a laptop. */
const STEP_EDITOR_VIEWPORTS = ['360x740', '412x915', '768x1024', '1024x768', '1366x768'];

/** The lesson editor on its Abstraction step, where the full editor is. */
async function openAbstraction(tab) {
  await tab.waitForSelector('.doc-page', { timeout: 15000 }).catch(() => {});
  await tab.evaluate(() => [...document.querySelectorAll('.doc-editor__stages [role="tab"]')].find((t) => /Abstraction/.test(t.textContent))?.click());
  await tab.waitForSelector('.ProseMirror', { timeout: 15000 }).catch(() => {});
}

/**
 * StepEditor pages on the draft lesson (in-memory database only). Each page's
 * setup writes the draft's sections with one practice type and a picture on
 * the question, the choices and the items, then the action opens the step.
 */
async function stepEditorPageList(models, draftLesson, path, as) {
  const { sampleGameFourAs } = await import('../utils/fourAGameSamples.js');
  const { STAGE_GAMES } = await import('../utils/fourAGames.js');
  // A small real picture (served by the API like any question picture).
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAQAAAADCAIAAAA7ljmRAAAAE0lEQVR42mNk2PWfARswwSYoBQBdtwIFqv2v4AAAAABJRU5ErkJggg==', 'base64');
  const key = 'e'.repeat(24);
  await models.LessonPicture.updateOne({ key }, { $setOnInsert: { key, lessonId: draftLesson._id, type: 'image/png', data: png, width: 4, height: 3, bytes: png.length } }, { upsert: true });
  const img = (alt) => ({ pictureId: key, alt, credit: 'Photo: AgriCore', width: 400, height: 300 });
  const withPictures = (types) => {
    const four = sampleGameFourAs(types);
    for (const k of ['activity', 'analysis', 'application']) {
      for (const q of four[k].questions) {
        q.image = img('A rice field');
        for (const o of q.options ?? []) o.image = img('A farm photo');
        for (const list of [q.left, q.right, q.cards, q.steps]) for (const item of list ?? []) item.image = img('A farm photo');
        for (const g of q.groups ?? []) g.image = img('A basket');
      }
    }
    four.analysis.game.caseImage = img('Yellow pechay leaves');
    if (four.activity.game.flipCards) four.activity.game.flipCards[0].frontImage = img('A pest on a leaf');
    return four;
  };
  const setDraft = (types) => async () => {
    await models.Lesson.updateOne({ _id: draftLesson._id }, { $set: { 'fourAsDraft.fourAs': withPictures(types), 'fourAsDraft.revision': 1 } });
  };
  const page = (name, types, action) => ({ name, path, as, action, setup: setDraft(types), docEditor: true, onlyViewports: STEP_EDITOR_VIEWPORTS });
  return [
    ...['activity', 'analysis', 'application'].map((key) => page(`step-editor-gallery-${key}`, {}, `steps-${key}-gallery`)),
    ...Object.entries(STAGE_GAMES).flatMap(([key, types]) => types.map((type) => page(`step-editor-${type}`, { [key]: type }, `steps-${key}-questions`))),
    page('step-editor-settings', { activity: 'choice' }, 'steps-activity-settings'),
    page('step-editor-preview', { activity: 'sort' }, 'steps-activity-preview'),
  ];
}

export async function pageList(models) {
  const { Lesson, Mission, Module, User } = models;
  const modules = await Module.find().sort({ moduleNumber: 1 }).lean();
  const lessons = await Lesson.find().sort({ lessonNumber: 1 }).lean();
  const missions = await Mission.find().sort({ levelNumber: 1 }).lean();
  const clinicL1 = missions.find((m) => m.gameType === 'plant-clinic' && m.isPublished !== false);
  const clinicLevels = missions.filter((m) => m.gameType === 'plant-clinic' && m.isPublished !== false).slice(0, 5);
  const pestL1 = missions.find((m) => m.gameType === 'pest-identification' && m.isPublished !== false);
  const m1 = modules.find((m) => m.moduleNumber === 1) ?? modules[0];
  // The Module 2 lesson with a Watch and learn card (Disease Cycle).
  const watchLesson = lessons.find((l) => String(l.moduleId) === String(modules.find((m) => m.moduleNumber === 2)?._id) && l.lessonNumber === 4);
  // The Module 1 lesson with the Yield loss and Post-harvest losses match card.
  // Suggested Activity types (in-memory database only): one lesson of each type as students see it
  // after publishing, and one draft waiting for review.
  const { ACTIVITIES } = await import('../content/activity-types.js');
  const { activityOf, REVIEW_NOTE } = await import('./lib/activityTypes.js');
  const suggested = {};
  for (const [key, moduleNumber, lessonNumber] of [['match', 3, 3], ['sort', 2, 5], ['order', 2, 1], ['ideas', 2, 6], ['draft', 3, 4]]) {
    const item = ACTIVITIES.find((a) => a.module === moduleNumber && a.lesson === lessonNumber);
    const lesson = lessons.find((l) => l.title === item.title);
    if (!lesson?.fourAs) continue;
    suggested[key] = lesson._id;
    const activity = { ...lesson.fourAs.activity, ...activityOf(item, lesson.fourAs.activity) };
    await Lesson.updateOne({ _id: lesson._id }, { $set: key === 'draft'
      ? { fourAsDraft: { title: lesson.title, theme: 'classic', mediaAssets: lesson.mediaAssets ?? [], fourAs: { ...lesson.fourAs, activity }, baseVersion: 0, revision: 0, updatedAt: new Date(), reviewNote: REVIEW_NOTE } }
      : { 'fourAs.activity': activity } });
  }
  const matchLesson = lessons.find((l) => String(l.moduleId) === String(m1._id) && l.lessonNumber === 4);
  // A lesson with a figure whose license asks for a credit (its small (i) button).
  const creditLesson = lessons.find((l) => (l.mediaAssets ?? []).some((a) => /CC BY/.test(a.credit ?? '') && /\.(jpe?g|png|webp)$/i.test(a.url ?? '')));
  const l1 = lessons.find((l) => String(l.moduleId) === String(m1._id) && l.contentFormat === 'four-a') ?? lessons.find((l) => String(l.moduleId) === String(m1._id));
  // A second 4 A's lesson with an open draft, so the editor shows its writing page (in-memory database only).
  const draftLesson = lessons.find((l) => String(l.moduleId) === String(m1._id) && l.contentFormat === 'four-a' && String(l._id) !== String(l1._id));
  if (draftLesson) {
    await Lesson.updateOne({ _id: draftLesson._id }, { $set: { fourAsDraft: { title: draftLesson.title, theme: draftLesson.theme ?? 'classic', mediaAssets: draftLesson.mediaAssets ?? [], fourAs: draftLesson.fourAs, baseVersion: 0, revision: 1, updatedAt: new Date() } } });
  }
  // A lesson with video cards as blocks, one of each narrower size (in-memory database only).
  const cardLesson = lessons.find((l) => String(l.moduleId) === String(m1._id) && l.contentFormat === 'four-a' && ![String(l1._id), String(draftLesson?._id)].includes(String(l._id)));
  if (cardLesson) {
    let n = 0;
    const body = (cardLesson.fourAs?.abstraction?.contentBody ?? '').replace(/<\/p>(?!\s*<\/li>)/g, (end) => {
      n += 1;
      const size = { 1: 'small', 3: 'medium', 5: 'large' }[n];
      return size ? `${end}<div data-video="youtube" data-id="6TGNIMEPS2k" data-card="true" data-size="${size}" data-title="Complete and incomplete metamorphosis" data-notice="Notice which type has a pupa stage."></div>` : end;
    });
    await Lesson.updateOne({ _id: cardLesson._id }, { $set: { 'fourAs.abstraction.contentBody': body } });
  }
  const gameOf = (n) => {
    const mod = modules.find((m) => m.moduleNumber === n);
    const ids = new Set(lessons.filter((l) => String(l.moduleId) === String(mod?._id)).map((l) => String(l._id)));
    return missions.find((m) => ids.has(String(m.lessonId)));
  };
  const student = await User.findOne({ email: 'juan.delacruz@dorsu.edu.ph' }) ?? await User.findOne({ role: 'student', status: 'active' });
  const instructor = await User.findOne({ role: 'instructor', status: 'active' });
  await User.updateOne({ _id: instructor._id }, { $set: { emailVerified: true } });
  // A counted student in one of the instructor's sections, for the student panel.
  const ownSections = [...(instructor.assignedSectionIds ?? []), ...(await models.Section.find({ instructorId: instructor._id }).select('_id').lean()).map((x) => x._id)];
  const panelStudent = await User.findOne({ role: 'student', status: 'active', sectionId: { $in: ownSections } }).sort({ lastName: 1 });
  // The administrator (program head): made here only for the check, in the in-memory database.
  const admin = await User.create({ role: 'admin', firstName: 'Program', lastName: 'Head', email: 'program.head@example.test', passwordHash: 'x', status: 'active', emailVerified: true });
  // A Read only instructor in the same sections: Student Performance shows the locked export hint.
  const lockedInstructor = await User.create({ role: 'instructor', firstName: 'Read', lastName: 'Only', email: 'read.only@example.test', passwordHash: 'x', status: 'active', emailVerified: true, assignedSectionIds: ownSections, permissions: ['content.view', 'students.view', 'reports.dashboard', 'reports.leaderboard'] });
  const S = 'student';
  const I = 'instructor';
  const A = 'admin';
  const L = 'locked';
  const stepEditorPages = draftLesson ? await stepEditorPageList(models, draftLesson, `/admin/course-content/${m1._id}/lessons/${draftLesson._id}`, A) : [];
  const list = [
    { name: 'landing', path: '/' },
    // The about block (dark green): its text and the three counts from /api/public/stats.
    { name: 'landing-about', path: '/', scrollTo: '#about', about: true, extraViewports: ['1366x768'] },
    { name: 'login', path: '/login' },
    { name: 'register-student', path: '/register', action: 'student', extraViewports: ['1366x768'] },
    { name: 'register-instructor', path: '/register', action: 'instructor', extraViewports: ['1366x768'] },
    // Instructor sign up: every message shown, then the code, waiting and login screens (pretend answers).
    ...['errors', 'verify', 'waiting'].map((state) => ({ name: `register-${state}`, path: '/register', action: `signup-${state}`, extraViewports: ['1366x768'] })),
    { name: 'login-unverified', path: '/login', action: 'signup-unverified', extraViewports: ['1366x768'] },
    { name: 'student-dashboard', path: '/student', as: S, studentDashboard: true, extraViewports: ['1366x768'] },
    { name: 'modules', path: '/student/modules', as: S, extraViewports: ['1366x768'] },
    { name: 'module', path: `/student/modules/${m1._id}`, as: S, extraViewports: ['1366x768'] },
    { name: 'credits', path: '/student/credits', as: S, extraViewports: ['1366x768'] },
    { name: 'lesson-top', path: `/student/lessons/${l1._id}`, as: S, stepBar: true, extraViewports: ['1366x768'] },
    ...['activity', 'analysis', 'abstraction', 'application'].map((key) => ({ name: `lesson-${key}`, path: `/student/lessons/${l1._id}#${key}`, as: S, scrollTo: `#${key}` })),
    // The practice panel on question 2: Back beside Check inside the card.
    { name: 'lesson-practice-q2', path: `/student/lessons/${l1._id}#application`, as: S, action: 'pager-q2', scrollTo: '#application .is-current .four-a-card__actions', extraViewports: ['1366x768'] },
    { name: 'lesson-photo-info', path: creditLesson ? `/student/lessons/${creditLesson._id}#abstraction` : null, as: S, action: 'photo-info', extraViewports: ['1366x768'] },
    { name: 'lesson-watch', path: watchLesson ? `/student/lessons/${watchLesson._id}` : null, as: S, watch: true, extraViewports: ['1366x768'] },
    { name: 'lesson-video-blocks', path: cardLesson ? `/student/lessons/${cardLesson._id}#abstraction` : null, as: S, watch: true, scrollTo: '.watch-card', extraViewports: ['1366x768'] },
    ...['sort', 'order', 'ideas'].map((key) => ({ name: `activity-${key}`, path: suggested[key] ? `/student/lessons/${suggested[key]}#activity` : null, as: S, scrollTo: '#activity', extraViewports: ['1366x768'] })),
    { name: 'activity-match', path: suggested.match ? `/student/lessons/${suggested.match}#activity` : null, as: S, scrollTo: '#activity', match: true, extraViewports: ['1366x768'] },
    { name: 'activity-match-checked', path: suggested.match ? `/student/lessons/${suggested.match}#activity` : null, as: S, scrollTo: '#activity', match: true, matchCheck: true, extraViewports: ['1366x768'] },
    { name: 'editor-suggested', path: suggested.draft ? `/instructor/course-content/${lessons.find((l) => String(l._id) === String(suggested.draft)).moduleId}/lessons/${suggested.draft}` : null, as: I, extraViewports: ['1366x768'] },
    { name: 'lesson-match', path: matchLesson ? `/student/lessons/${matchLesson._id}#activity` : null, as: S, scrollTo: '#activity', match: true, spacing: true, stepBar: true, extraViewports: ['1366x768'] },
    { name: 'module-mission', path: `/student/modules/${m1._id}/mission`, as: S },
    ...[1, 2, 3, 4, 5].map((n) => ({ name: `game-module-${n}`, path: gameOf(n) ? `/student/missions/${gameOf(n)._id}/play` : null, as: S, game: true })),
    // Mission fit: every published level of every module, at the laptop, tablet and phone sizes.
    ...modules.flatMap((mod) => {
      const ids = new Set(lessons.filter((l) => String(l.moduleId) === String(mod._id)).map((l) => String(l._id)));
      return missions.filter((m) => ids.has(String(m.lessonId)) && m.isPublished !== false).map((m) => ({ name: `mission-fit-m${mod.moduleNumber}-l${m.levelNumber}`, path: `/student/missions/${m._id}/play`, as: S, game: true, missionFit: true, onlyViewports: MISSION_FIT_VIEWPORTS }));
    }),
    // A Plant Clinic card open in Closer Inspection: the leaf photo in the image inspector.
    // Module 2 mission screens: the shelf (on start), the zoom view, the journal and Stem and Roots (checkClinicCard).
    { name: 'plant-clinic-card', path: clinicL1 ? `/student/missions/${clinicL1._id}/play` : null, as: S, game: true, clinic: true },
    // Each Plant Clinic level: the shelf, the pinned request and the filled diagnosis page (checkClinicForm).
    ...[1, 2, 3, 4, 5].map((n) => ({ name: `plant-clinic-form-${n}`, path: clinicLevels[n - 1] ? `/student/missions/${clinicLevels[n - 1]._id}/play` : null, as: S, game: true, clinicForm: true, layoutPrep: true })),
    // Each level played to the end: the results, and for levels 1 and 4 the journal review with the cause line.
    ...[1, 2, 3, 4, 5].map((n) => ({ name: `plant-clinic-done-${n}`, path: clinicLevels[n - 1] ? `/student/missions/${clinicLevels[n - 1]._id}/play` : null, as: S, game: true, clinicDone: { age: () => models.MissionSession.updateMany({}, { $set: { startedAt: new Date(Date.now() - 600000) } }) } })),
    ...[1, 4].map((n) => ({ name: `plant-clinic-review-${n}`, path: clinicLevels[n - 1] ? `/student/missions/${clinicLevels[n - 1]._id}/play` : null, as: S, game: true, clinicDone: { review: true, age: () => models.MissionSession.updateMany({}, { $set: { startedAt: new Date(Date.now() - 600000) } }) } })),
    // A Bug Lab specimen: Show me, a found part, and the question that opens by itself.
    { name: 'bug-lab-question', path: pestL1 ? `/student/missions/${pestL1._id}/play` : null, as: S, game: true, bugLab: true },
    { name: 'missions', path: '/student/missions', as: S, extraViewports: ['1366x768'] },
    { name: 'missions-levels', path: '/student/missions', as: S, action: 'show-levels', extraViewports: ['1366x768'] },
    { name: 'leaderboard', path: '/student/leaderboard', as: S, extraViewports: ['1366x768'] },
    { name: 'profile', path: '/student/profile', as: S },
    { name: 'notifications', path: '/student/notifications', as: S },
    { name: 'instructor-dashboard', path: '/instructor', as: I, dashboard: true, extraViewports: ['1366x768'] },
    { name: 'student-panel', path: `/instructor?student=${panelStudent?._id}`, as: I, panel: true, extraViewports: ['1366x768'] },
    { name: 'student-performance', path: '/instructor/performance', as: I, performance: true, extraViewports: ['1366x768'] },
    { name: 'student-performance-export', path: '/instructor/performance', as: I, action: 'export-menu', extraViewports: ['1366x768'] },
    { name: 'student-performance-locked', path: '/instructor/performance', as: L, action: 'export-locked', extraViewports: ['1366x768'] },
    { name: 'student-performance-report', path: `/instructor/performance?student=${panelStudent?._id}`, as: I, panel: true, action: 'panel-report', extraViewports: ['1366x768'] },
    { name: 'sections', path: '/instructor/sections', as: I },
    { name: 'roster', path: '/instructor/roster', as: I },
    { name: 'requests', path: '/instructor/requests', as: I },
    { name: 'course-content-instructor', path: '/instructor/course-content', as: I },
    { name: 'module-view', path: `/instructor/course-content/${m1._id}`, as: I },
    { name: 'instructor-lesson-editor', path: `/instructor/course-content/${m1._id}/lessons/${l1._id}`, as: I, docEditor: true },
    // The administrator's pages, and their hidden login.
    { name: 'admin-login', path: '/admin/login' },
    { name: 'admin-overview', path: '/admin', as: A, extraViewports: ['1366x768'] },
    { name: 'course-content-admin', path: '/admin/course-content', as: A },
    { name: 'module-editor', path: `/admin/course-content/${m1._id}`, as: A },
    { name: 'lesson-editor', path: `/admin/course-content/${m1._id}/lessons/${l1._id}`, as: A, docEditor: true, extraViewports: ['1366x768'] },
    { name: 'lesson-editor-draft', path: draftLesson ? `/admin/course-content/${m1._id}/lessons/${draftLesson._id}` : null, as: A, docEditor: true, editorTop: true, extraViewports: ['1366x768'] },
    // The lesson editor's menus and bars, open, at the editor sizes: Insert, highlight styles,
    // a selected picture, a block's bar, the "Used in" popover, a video card, its form and the Look window.
    ...(draftLesson ? ['insert', 'highlight', 'picture', 'blocks', 'usage', 'video-card', 'video-form', 'look'].map((what) => ({
      name: `editor-${what}`, path: `/admin/course-content/${m1._id}/lessons/${draftLesson._id}`, as: A, docEditor: true, action: `editor-${what}`, onlyViewports: STEP_EDITOR_VIEWPORTS,
    })) : []),
    // The 4 A's StepEditor: the gallery of each section, every practice type with pictures, settings, preview.
    ...stepEditorPages,
    // The student preview inside the editor: the step bar must stay inside its panel.
    { name: 'lesson-editor-preview', path: `/admin/course-content/${m1._id}/lessons/${l1._id}`, as: A, stepBar: true, extraViewports: ['1366x768'] },
    { name: 'history-panel', path: `/admin/course-content/${m1._id}`, as: A, action: 'history' },
    // The Mission tab of a module (with a level's settings open), and Points and rules.
    { name: 'module-mission', path: `/admin/course-content/${m1._id}?tab=mission`, as: A, action: 'mission-settings', extraViewports: ['1366x768'] },
    // The Mission tab and the mission content editor of every module: the start screen, and a game screen with a field open.
    ...modules.flatMap((mod) => {
      const ids = new Set(lessons.filter((l) => String(l.moduleId) === String(mod._id)).map((l) => String(l._id)));
      const level = missions.find((m) => ids.has(String(m.lessonId)) && m.isPublished !== false);
      if (!level) return [];
      const base = `/admin/course-content/${mod._id}`;
      const at = { as: A, onlyViewports: STEP_EDITOR_VIEWPORTS };
      return [
        { name: `mission-tab-m${mod.moduleNumber}`, path: `${base}?tab=mission`, ...at },
        { name: `mission-editor-m${mod.moduleNumber}`, path: `${base}/mission/${level._id}`, action: 'mission-editor', ...at },
        { name: `mission-editor-m${mod.moduleNumber}-game`, path: `${base}/mission/${level._id}`, action: 'mission-editor-game', ...at },
      ];
    }),
    { name: 'course-content-rules', path: '/admin/course-content?tab=rules', as: A, extraViewports: ['1366x768'] },
    { name: 'course-content-rules-instructor', path: '/instructor/course-content?tab=rules', as: I, extraViewports: ['1366x768'] },
    { name: 'admin-batches', path: '/admin/batches', as: A, action: 'batches-list', extraViewports: ['1366x768'] },
    { name: 'admin-instructors', path: '/admin/instructors', as: A, extraViewports: ['1366x768'] },
    // Add instructor: the form, the form with errors, and the one-time temporary password result.
    { name: 'admin-add-instructor', path: '/admin/instructors', as: A, action: 'add-instructor', extraViewports: ['1366x768'] },
    { name: 'admin-add-instructor-errors', path: '/admin/instructors', as: A, action: 'add-instructor-errors', extraViewports: ['1366x768'] },
    { name: 'admin-add-instructor-result', path: '/admin/instructors', as: A, action: 'add-instructor-result', extraViewports: ['1366x768'] },
    { name: 'set-password', path: '/set-password?token=check', extraViewports: ['1366x768'] },
    { name: 'admin-instructors-access', path: '/admin/instructors', as: A, action: 'manage-access', extraViewports: ['1366x768'] },
    { name: 'admin-students', path: '/admin/students', as: A, extraViewports: ['1366x768'] },
    { name: 'admin-students-move', path: '/admin/students', as: A, action: 'student-move', extraViewports: ['1366x768'] },
    { name: 'admin-sections', path: '/admin/sections', as: A, extraViewports: ['1366x768'] },
    { name: 'admin-sections-edit', path: '/admin/sections', as: A, action: 'section-edit', extraViewports: ['1366x768'] },
    { name: 'admin-performance', path: '/admin/performance', as: A, performance: true },
    { name: 'admin-reports', path: '/admin/reports', as: A, extraViewports: ['1366x768'] },
    { name: 'admin-reports-grades', path: '/admin/reports?tab=grades', as: A, extraViewports: ['1366x768'] },
    { name: 'admin-reports-sections', path: '/admin/reports?tab=sections', as: A, extraViewports: ['1366x768'] },
    { name: 'admin-reports-panel', path: '/admin/reports?tab=sections', as: A, action: 'reports-panel', extraViewports: ['1366x768'] },
    { name: 'admin-reports-panel-filter', path: '/admin/reports?tab=sections', as: A, action: 'reports-panel-filter', extraViewports: ['1366x768'] },
    { name: 'admin-reports-exports', path: '/admin/reports?tab=exports', as: A, extraViewports: ['1366x768'] },
    { name: 'admin-activity', path: '/admin/activity', as: A },
    { name: 'admin-settings', path: '/admin/settings', as: A },
  ];
  const { issueToken } = await import('../middleware/auth.js');
  const tokens = { [S]: issueToken(student), [I]: issueToken(await User.findById(instructor._id)), [A]: issueToken(admin), [L]: issueToken(lockedInstructor) };
  return { list: list.filter((p) => !onlyPages || onlyPages.some((o) => p.name.startsWith(o))), tokens };
}

export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Instructor sign up states, with the auth answers faked in the page so no email is needed. */
async function signUpState(tab, state) {
  await tab.waitForSelector('form', { timeout: 8000 });
  await tab.evaluate(() => {
    const real = window.fetch;
    const answer = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
    window.fetch = (url, options) => {
      const address = String(url?.url ?? url);
      if (address.includes('/auth/register')) return Promise.resolve(answer(201, { verificationRequired: true, email: 'm***@gmail.com', cooldownSeconds: 60, token: null }));
      if (address.includes('/auth/verify-email')) return Promise.resolve(answer(200, { awaitingApproval: true, message: 'ok', token: null }));
      if (address.includes('/auth/login')) return Promise.resolve(answer(403, { message: 'Please verify your email first.', code: 'email_unverified', email: 'm***@gmail.com' }));
      return real(url, options);
    };
  });
  if (state === 'unverified') {
    await tab.type('input[autocomplete="username"]', 'maria.santos@gmail.com');
    await tab.type('input[type="password"]', 'my rice field 2026');
    await tab.click('button[type="submit"]');
    await tab.waitForSelector('.form-error__link', { timeout: 8000 });
    await wait(600);
    return;
  }
  await act(tab, 'instructor');
  const fill = (field, text) => tab.type(`[data-field="${field}"]`, text);
  if (state === 'errors') {
    await fill('email', 'maria@');
    await fill('password', 'abc');
    await fill('confirmPassword', 'abd');
  } else {
    await fill('firstName', 'Maria');
    await fill('lastName', 'Santos');
    await fill('email', 'maria.santos@gmail.com');
    await fill('password', 'my rice field 2026');
    await fill('confirmPassword', 'my rice field 2026');
    await tab.click('.terms-check input');
  }
  await tab.evaluate(() => [...document.querySelectorAll('form button[type="submit"]')].at(-1).click());
  if (state === 'errors') await tab.waitForSelector('.field__error', { timeout: 8000 });
  else await tab.waitForSelector('.verify-email__box', { timeout: 8000 });
  if (state === 'waiting') {
    await tab.type('.verify-email__box', '123456');
    await tab.evaluate(() => document.querySelector('.verify-email button[type="submit"]').click());
    await tab.waitForSelector('.auth-pending:not(.verify-email)', { timeout: 8000 });
  }
  await wait(600);
}

export async function act(tab, action) {
  if (action.startsWith('signup-')) return signUpState(tab, action.slice('signup-'.length));
  if (action === 'student' || action === 'instructor') {
    await tab.waitForSelector('select', { timeout: 8000 });
    await tab.evaluate((value) => {
      const select = [...document.querySelectorAll('select')].find((s) => [...s.options].some((o) => o.value === value));
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
      setter.call(select, value);
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }, action);
    await wait(400);
  }
  if (action.startsWith('steps-')) {
    // The StepEditor: open the section, then the step to check.
    const [, key, view] = action.split('-');
    const labels = { activity: 'Activity', analysis: 'Analysis', application: 'Application' };
    await tab.waitForSelector('.doc-editor__stages', { timeout: 15000 }).catch(() => {});
    await tab.evaluate((label) => [...document.querySelectorAll('.doc-editor__stages [role="tab"], .doc-editor__stages button')].find((b) => b.innerText.trim() === label)?.click(), labels[key]);
    await tab.waitForSelector('.step-editor', { timeout: 10000 }).catch(() => {});
    await wait(400);
    if (view === 'gallery') await tab.evaluate(() => [...document.querySelectorAll('.se-current button')].find((b) => /Change practice type/.test(b.innerText))?.click());
    if (view === 'settings') await tab.evaluate(() => [...document.querySelectorAll('.se-actions button')].find((b) => /Next/.test(b.innerText))?.click());
    if (view === 'preview') {
      await tab.evaluate(() => {
        const phone = [...document.querySelectorAll('.se-tabs button')].find((b) => /Preview/.test(b.innerText));
        if (phone && phone.offsetParent) phone.click();
        else document.querySelector('.se-preview')?.scrollIntoView({ block: 'start' });
      });
    }
    if (view === 'questions') await tab.evaluate(() => document.querySelector('.se-items')?.scrollIntoView({ block: 'start' }));
    await wait(500);
  }
  if (action.startsWith('editor-')) {
    // The lesson editor with one of its menus or bars open (nothing is saved).
    const what = action.slice('editor-'.length);
    // The full editor is in the Abstraction; the other steps have a small instruction box.
    await openAbstraction(tab);
    await wait(400);
    const editor = (code) => tab.evaluate((source) => {
      const ed = document.querySelector('.ProseMirror')?.editor;
      if (ed) new Function('ed', source)(ed);
    }, code);
    if (what === 'insert') await tab.evaluate(() => document.querySelector('.rte-insert__button')?.click());
    if (what === 'highlight') await tab.evaluate(() => document.querySelector('.hl-menu .rte-color__chevron')?.click());
    if (what === 'picture') await editor("ed.chain().focus('start').insertPicture({ src: '/images/lessons/module-1/w02-fig1-world-population-top-20-countries.jpg', alt: 'A table of countries' }).run();");
    if (what === 'blocks') await editor("ed.chain().focus('start').insertNewBlock('objectives').run();");
    if (what.startsWith('video')) {
      await editor("ed.chain().focus('start').insertVideoCard({ provider: 'youtube', videoId: '6TGNIMEPS2k', size: 'medium', title: 'Complete and incomplete metamorphosis', notice: 'Notice which type has a pupa stage.' }).run();");
      await wait(500);
      if (what === 'video-form') await tab.evaluate(() => document.querySelector('.vc [data-vc="edit"]')?.click());
      await tab.evaluate(() => document.querySelector('.vc')?.scrollIntoView({ block: 'center' }));
    }
    if (what === 'look') {
      await tab.evaluate(() => document.querySelector('.lesson-look__button')?.click());
      await wait(200);
      await tab.evaluate(() => document.querySelector('.theme-option[data-key="meadow"]')?.click());
    }
    if (what === 'usage') await tab.evaluate(() => document.querySelector('.syllabus-usage__info')?.click());
    await wait(500);
  }
  if (action === 'export-menu') {
    // Student Performance: the info button next to Download Excel opens its popover.
    await tab.waitForSelector('.ex-info__btn', { timeout: 15000 }).catch(() => {});
    await tab.evaluate(() => document.querySelector('.ex-info__btn')?.click());
    await tab.waitForSelector('.ex-info__pop', { timeout: 8000 }).catch(() => {});
    await wait(300);
  }
  if (action === 'export-locked') {
    await tab.waitForSelector('.ex-locked', { timeout: 15000 }).catch(() => {});
  }
  if (action === 'panel-report') {
    // The student panel: scroll to "Download student report".
    await tab.waitForSelector('#sd-report', { timeout: 15000 }).catch(() => {});
    await tab.evaluate(() => document.querySelector('#sd-report')?.scrollIntoView({ block: 'center' }));
    await wait(300);
  }
  if (action === 'show-levels') {
    // Missions: open the first folded (cleared) mission to show its level path.
    await tab.waitForSelector('.mcard__toggle', { timeout: 15000 }).catch(() => {});
    await tab.evaluate(() => document.querySelector('.mcard__toggle')?.click());
    await tab.waitForSelector('.mpath', { timeout: 8000 }).catch(() => {});
    await wait(300);
  }
  if (action === 'pager-q2') {
    await tab.waitForSelector('#application .four-a-dot', { timeout: 15000 }).catch(() => {});
    await tab.evaluate(() => {
      document.querySelector('#application .four-a-dot[aria-label^="Question 2"]')?.click();
      document.querySelector('#application .four-a-pager')?.scrollIntoView({ block: 'center' });
    });
    await wait(500);
  }
  if (action === 'photo-info') {
    // The (i) button of a photo that needs a credit opens its small box.
    await tab.waitForSelector('.photo-info__btn', { timeout: 15000 }).catch(() => {});
    // The first one that is shown (a closed lesson step keeps its own copy hidden).
    await tab.evaluate(() => [...document.querySelectorAll('.photo-info__btn')].find((b) => b.getClientRects().length > 0)?.scrollIntoView({ block: 'center' }));
    await wait(400);
    await tab.evaluate(() => [...document.querySelectorAll('.photo-info__btn')].find((b) => b.getClientRects().length > 0)?.click());
    await tab.waitForSelector('.photo-info__pop', { timeout: 8000 }).catch(() => {});
    await wait(300);
  }
  if (action === 'mission-editor' || action === 'mission-editor-game') {
    await tab.waitForSelector('.mce-view', { timeout: 15000 });
    if (action === 'mission-editor-game') {
      await tab.evaluate(() => document.querySelectorAll('.mce-view')[1].click());
      await wait(300);
      await tab.evaluate(() => document.querySelector('.mce-list .mce-row')?.click());
    }
    await tab.waitForFunction(() => { const f = document.querySelector('.mce-stage iframe'); return !f || (f.contentDocument?.body && !f.contentDocument.body.innerText.includes('Loading the game screen')); }, { timeout: 10000 }).catch(() => {});
    await wait(600);
    return;
  }
  if (action === 'mission-settings') {
    // The module's Mission tab: open the first level's settings for the first section.
    await tab.waitForSelector('.cc-mission__actions [aria-expanded]', { timeout: 15000 }).catch(() => {});
    await tab.evaluate(() => document.querySelector('.cc-mission__actions [aria-expanded]')?.click());
    await tab.waitForSelector('.gs-form', { timeout: 8000 }).catch(() => {});
    await wait(300);
  }
  if (action === 'batches-list') {
    // Batches: the seed has none, so make one (in the throwaway database) to see a row with its buttons.
    await tab.waitForSelector('.terms-start button[type="submit"]', { timeout: 15000 }).catch(() => {});
    if (!(await tab.$('.terms-list__item'))) {
      await tab.evaluate(() => document.querySelector('.terms-start button[type="submit"]')?.click());
      await tab.waitForSelector('.terms-list__item', { timeout: 8000 }).catch(() => {});
    }
    await wait(600);
  }
  if (action === 'reports-panel') {
    // Reports > Progress per section: a section row opens the side panel with its students.
    await tab.waitForSelector('.rp-open', { timeout: 15000 }).catch(() => {});
    await tab.evaluate(() => document.querySelector('.rp-open')?.click());
    await tab.waitForSelector('.sp-panel', { timeout: 8000 }).catch(() => {});
    await wait(500);
  }
  if (action === 'reports-panel-filter') {
    // The section panel with a search and a status chip chosen.
    await tab.waitForSelector('.rp-open', { timeout: 15000 }).catch(() => {});
    await tab.evaluate(() => document.querySelector('.rp-open')?.click());
    await tab.waitForSelector('.sp-panel .sp-chip', { timeout: 8000 }).catch(() => {});
    await tab.evaluate(() => [...document.querySelectorAll('.sp-chip')].find((b) => /Passed/.test(b.innerText))?.click());
    await tab.type('.sp-search input', 'a').catch(() => {});
    await wait(500);
  }
  if (action === 'section-edit') {
    // Manage sections: the pencil opens the Edit section dialog.
    await tab.waitForSelector('[aria-label^="Edit section"]', { timeout: 15000 }).catch(() => {});
    await tab.evaluate(() => document.querySelector('[aria-label^="Edit section"]')?.click());
    await wait(600);
  }
  if (action && action.startsWith('add-instructor')) {
    await tab.waitForSelector('.manage-row', { timeout: 15000 }).catch(() => {});
    await tab.evaluate(() => [...document.querySelectorAll('.page-header button')].find((b) => /Add instructor/.test(b.innerText))?.click());
    await tab.waitForSelector('#add-instructor-form', { timeout: 8000 }).catch(() => {});
    await wait(400);
    const type = async (label, text) => {
      const handle = await tab.evaluateHandle((l) => [...document.querySelectorAll('#add-instructor-form label')].find((n) => n.innerText.toLowerCase().startsWith(l.toLowerCase()))?.control, label);
      await handle.asElement()?.type(text);
    };
    if (action === 'add-instructor-errors') {
      await tab.evaluate(() => document.querySelector('button[form="add-instructor-form"]')?.click());
      await wait(400);
    }
    if (action === 'add-instructor-result') {
      await type('Full name', 'Check Person');
      await type('Email', `check${Date.now()}@school.test`);
      await tab.evaluate(() => document.querySelector('#add-instructor-form input[role="switch"]')?.click());
      await tab.evaluate(() => document.querySelector('button[form="add-instructor-form"]')?.click());
      await tab.waitForSelector('.add-instructor__secret', { timeout: 10000 }).catch(() => {});
      await wait(400);
    }
  }
  if (action === 'manage-access') {
    // Manage instructors > Manage access: the drawer with presets and permission groups.
    await tab.waitForSelector('.manage-row', { timeout: 15000 }).catch(() => {});
    await tab.evaluate(() => [...document.querySelectorAll('.manage-row button')].find((b) => /Manage access/.test(b.innerText))?.click());
    await tab.waitForSelector('.access-drawer', { timeout: 8000 }).catch(() => {});
    await wait(500);
  }
  if (action === 'student-move') {
    // Manage students: a row's three dots menu, then "Move to section".
    await tab.waitForSelector('.manage-row', { timeout: 15000 }).catch(() => {});
    await tab.evaluate(() => document.querySelector('.manage-row .more-menu button')?.click());
    await wait(300);
    await tab.evaluate(() => [...document.querySelectorAll('.more-menu__list button')].find((b) => /Move to section/.test(b.innerText))?.click());
    await wait(600);
  }
  if (action === 'history') {
    await tab.evaluate(() => {
      const button = [...document.querySelectorAll('button, a')].find((b) => /history/i.test(b.innerText || b.getAttribute('aria-label') || ''));
      button?.click();
    });
    await wait(800);
  }
}

async function main() {
  if (!CHROME) {
    console.log('check:responsive skipped: Chrome was not found.');
    return;
  }
  fs.mkdirSync(REPORTS, { recursive: true });
  const started = Date.now();
  const app = await startApp();
  await buildFrontend(app.apiUrl);
  const web = await serveBuild(app.web);
  const origin = `http://127.0.0.1:${app.web}`;
  const { list, tokens } = await pageList(app.models);
  const puppeteer = createRequire(path.join(FRONTEND, 'package.json'))('puppeteer-core');
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--hide-scrollbars'] });
  const shots = path.join(REPORTS, 'shots');
  fs.rmSync(shots, { recursive: true, force: true });
  fs.mkdirSync(shots, { recursive: true });
  const results = [];
  const skipped = [];
  const spacingMetrics = [];
  /*
   * Every game page starts a mission as the same test student, and the API
   * allows 40 starts in 5 minutes (routes/missionAttempt.routes.js). A full
   * run has more game pages than that, so starts are paced under the limit
   * instead of being refused (a refused start shows an error toast).
   */
  const START_LIMIT = 38;
  const START_WINDOW_MS = 5 * 60 * 1000 + 2000;
  let startWindow = 0;
  let starts = 0;
  const paceStart = async () => {
    if (Date.now() - startWindow >= START_WINDOW_MS) { startWindow = Date.now(); starts = 0; }
    if (starts >= START_LIMIT) {
      await wait(startWindow + START_WINDOW_MS - Date.now());
      startWindow = Date.now();
      starts = 0;
    }
    starts += 1;
  };
  try {
    for (const page of list) {
      if (!page.path) { skipped.push({ page: page.name, reason: 'no seeded mission for this game' }); continue; }
      const pageViewports = page.onlyViewports && !arg('viewports') ? page.onlyViewports : arg('viewports') ? viewports : [...new Set([...viewports, ...(page.extraViewports ?? [])])];
      for (const vp of pageViewports) {
        const [width, height] = vp.split('x').map(Number);
        if (page.game) await paceStart();
        const tab = await browser.newPage();
        await tab.setViewport({ width, height, isMobile: width < 1024, hasTouch: width < 1024 });
        await tab.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
        await tab.evaluateOnNewDocument((token) => {
          try { localStorage.clear(); if (token) localStorage.setItem('agricore.token', token); } catch { /* storage off */ }
        }, page.as ? tokens[page.as] : null);
        const errors = [];
        tab.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
        let findings = [];
        try {
          if (page.setup) await page.setup();
          await tab.goto(origin + page.path, { waitUntil: 'load', timeout: 30000 });
          // Some pages keep a video or animation loading: wait for a quiet moment, at most 6 seconds.
          await tab.waitForNetworkIdle({ idleTime: 500, timeout: 6000 }).catch(() => {});
          await wait(400);
          if (page.action) await act(tab, page.action);
          if (page.scrollTo) {
            await tab.evaluate((sel) => document.querySelector(sel)?.scrollIntoView({ block: 'start' }), page.scrollTo);
            await wait(400);
          }
          findings = await tab.evaluate(`(${CHECKS})()`);
          // Fixed headers and covering buttons are checked again half way down a long page.
          if (!page.scrollTo && !page.game) {
            const mid = await tab.evaluate(() => { const y = Math.max(0, (document.documentElement.scrollHeight - innerHeight) / 2); window.scrollTo(0, y); return y; });
            if (mid > 200) {
              await wait(300);
              const again = await tab.evaluate(`(${CHECKS})()`);
              findings.push(...again.filter((f) => ['sticky-stack', 'fixed-covers'].includes(f.check) && !findings.some((g) => g.check === f.check && g.detail === f.detail)));
              await tab.evaluate(() => window.scrollTo(0, 0));
            }
          }
          if (page.game) {
            // Mission fit: the intro's start button is on screen without scrolling.
            if (page.missionFit) {
              const start = await tab.evaluate(() => {
                const b = [...document.querySelectorAll('button')].find((x) => /^(start|start the season|play again|let's go!?|play|open the clinic|open the bug lab)$/i.test(x.innerText.trim()));
                if (!b) return null;
                const r = b.getBoundingClientRect();
                return { bottom: r.bottom, top: r.top, h: r.height, ih: innerHeight, y: scrollY };
              });
              if (start && (start.top < 0 || start.bottom > start.ih + 1)) findings.push({ check: 'mission-fit', detail: `the intro's start button is below the screen (${Math.round(start.bottom)}px in ${start.ih}px)` });
              if (start && start.h < 43.5) findings.push({ check: 'mission-fit', detail: `the intro's start button is ${Math.round(start.h)} px high` });
            }
            // The intro screen first: press its start button, then measure the playing area.
            await tab.evaluate(() => [...document.querySelectorAll('button')].find((b) => /^(start|start the season|play again|let's go!?|play|open the clinic|open the bug lab)$/i.test(b.innerText.trim()))?.click());
            await wait(1500);
            const playing = await tab.evaluate(`(${CHECKS})()`);
            findings.push(...playing.filter((f) => !findings.some((g) => g.check === f.check && g.detail === f.detail)));
            const fits = await tab.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 2);
            if (!fits && width <= 412 && height > width) findings.push({ check: 'game-fit', detail: `the game scrolls (${await tab.evaluate(() => document.documentElement.scrollHeight)}px in ${height}px)` });
            if (page.clinic) findings.push(...(await checkClinicCard(tab, width, height)));
            if (page.clinicForm) findings.push(...(await checkClinicForm(tab, width, height)));
            if (page.clinicDone) findings.push(...(await checkClinicDone(tab, width, height, page.clinicDone)));
            if (page.bugLab) findings.push(...(await checkBugLab(tab, width, height)));
            if (page.missionFit) findings.push(...(await checkMissionFit(tab, width, height)));
          }
          if (page.dashboard) findings.push(...(await checkDashboard(tab, width)));
          if (page.performance) findings.push(...(await checkPerformance(tab)));
          if (/^\/student(?!\/lessons|\/missions\/[^/]+\/play)/.test(page.path)) findings.push(...(await checkBackdrop(tab)));
          if (page.watch) findings.push(...(await checkWatchCard(tab, width)));
          if (page.about) {
            await tab.waitForFunction(() => !document.querySelector('.landing-stat--loading'), { timeout: 8000 }).catch(() => {});
            const about = await tab.evaluate(() => ({ text: document.querySelector('#about')?.innerText ?? '', stats: document.querySelectorAll('#about .landing-stat:not(.landing-stat--loading)').length }));
            if (!about.text.includes('Learn at your own pace.')) findings.push({ check: 'about', detail: 'the about block heading is missing' });
            if (about.stats !== 3 || !/modules[\s\S]*mission levels[\s\S]*badges/.test(about.text)) findings.push({ check: 'about', detail: `the about block shows ${about.stats} counts, want modules, mission levels and badges` });
          }
          if (page.spacing) findings.push(...(await checkLessonSpacing(tab, width, height, spacingMetrics)));
          if (page.match) findings.push(...(await checkMatchCard(tab)));
          if (page.matchCheck) {
            // After Check every line has a tick or a cross, not only a color.
            await tab.evaluate(() => document.querySelector('.qk-mp')?.closest('.four-a-card').querySelector('.four-a-check')?.click());
            await tab.waitForSelector('.qk-mp__tick, .qk-mp__cross', { timeout: 8000 }).catch(() => {});
            const signs = await tab.evaluate(() => [document.querySelectorAll('.qk-mp__line').length, document.querySelectorAll('.qk-mp__tick, .qk-mp__cross').length]);
            if (!signs[0] || signs[0] !== signs[1]) findings.push({ check: 'match-card', detail: `${signs[1]} tick or cross signs on ${signs[0]} checked lines` });
          }
          if (page.stepBar) findings.push(...(await checkStepBar(tab)));
          if (page.docEditor) findings.push(...(await checkDocEditor(tab)));
          if (page.editorTop) findings.push(...(await checkEditorTop(tab, width, height)));
          if (page.panel) findings.push(...(await checkPanel(tab, width)));
          if (page.studentDashboard) findings.push(...(await checkStudentDashboard(tab, width, height)));
        } catch (error) {
          findings.push({ check: 'load', detail: String(error.message).slice(0, 160) });
        }
        if (errors.length) findings.push(...errors.slice(0, 2).map((e) => ({ check: 'page-error', detail: e })));
        const shot = findings.length || sheetsAll ? path.join(shots, `${vp}__${page.name}.png`) : null;
        if (shot) await tab.screenshot({ path: shot, fullPage: fullShots }).catch(() => {});
        results.push({ page: page.name, path: page.path, viewport: vp, ok: findings.length === 0, findings, shot: shot ? path.relative(REPORTS, shot) : null });
        await tab.close();
      }
    }
    // One contact sheet per viewport with the failing pages.
    const sheets = path.join(REPORTS, 'sheets');
    fs.rmSync(sheets, { recursive: true, force: true });
    fs.mkdirSync(sheets, { recursive: true });
    for (const vp of new Set(results.map((r) => r.viewport))) { // every size shot, the extra 1366 included
      const failing = results.filter((r) => r.viewport === vp && r.shot);
      if (!failing.length) continue;
      const [w] = vp.split('x').map(Number);
      const thumb = w < 700 ? 240 : 360;
      const html = `<!doctype html><body style="margin:0;font:12px sans-serif;background:#eee"><div style="display:flex;flex-wrap:wrap;gap:8px;padding:8px">${failing.map((r) => `<figure style="margin:0;width:${thumb}px;background:#fff;padding:4px"><img src="${pathToFileURL(path.join(REPORTS, r.shot)).href}" style="width:100%"><figcaption><b>${r.page}</b><br>${[...new Set(r.findings.map((f) => f.check))].join(', ')}</figcaption></figure>`).join('')}</div></body>`;
      const sheetHtml = path.join(sheets, `${vp}.html`);
      fs.writeFileSync(sheetHtml, html);
      const tab = await browser.newPage();
      await tab.setViewport({ width: 1600, height: 900 });
      await tab.goto(pathToFileURL(sheetHtml).href, { waitUntil: 'load' });
      await tab.screenshot({ path: path.join(sheets, `${vp}.png`), fullPage: true });
      await tab.close();
    }
  } finally {
    await browser.close();
    web.close();
    app.api.close();
    await app.mongoose.disconnect();
    await app.mongo.stop();
  }
  const failed = results.filter((r) => !r.ok);
  const byCheck = {};
  for (const r of failed) for (const f of r.findings) byCheck[f.check] = (byCheck[f.check] ?? 0) + 1;
  const report = { at: new Date().toISOString(), seconds: Math.round((Date.now() - started) / 1000), pages: new Set(results.map((r) => r.page)).size, viewports, checked: results.length, failed: failed.length, byCheck, skipped, results };
  fs.writeFileSync(path.join(REPORTS, 'lesson-spacing.json'), JSON.stringify(spacingMetrics, null, 2));
  fs.writeFileSync(path.join(REPORTS, 'responsive.json'), JSON.stringify(report, null, 2));
  console.log(`check:responsive: ${results.length} page views (${report.pages} pages x ${viewports.length} viewports), ${failed.length} with problems. ${JSON.stringify(byCheck)}`);
  if (skipped.length) console.log(`Not covered: ${skipped.map((s) => `${s.page} (${s.reason})`).join(', ')}`);
  console.log('Report: backend/reports/responsive.json');
  if (failed.length) process.exitCode = 1;
}

// Run only as a script: check-layout.js imports the app setup, page list and actions from here.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`check:responsive failed to run: ${error.message}`);
    process.exitCode = 2;
  }).finally(() => setTimeout(() => process.exit(process.exitCode ?? 0), 500));
}
