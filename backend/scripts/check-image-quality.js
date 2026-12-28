/**
 * Checks that every picture on the student side is sharp.
 *
 *   npm run check:image-quality                (from backend/)
 *   npm run check:image-quality -- --reuse-build
 *   npm run check:image-quality -- --db        (read only: also lists the pictures
 *                                               of the lesson versions in the database)
 *
 * It takes one to three minutes. It opens every lesson (all four steps), every mission level and the other
 * student pages of the app (own in-memory database, own build) in Chrome, and
 * measures each picture at five screen sizes, at 2 device pixels per CSS pixel:
 *   - blurry: the file is less than 1.5 times as wide as the picture is shown;
 *   - stretched: the picture is shown larger than the file;
 *   - tiny text: words drawn in the picture are under 12 px as shown;
 *   - heavy compression: too few bytes for the number of pixels.
 * A list of the lesson data files adds the pictures no page opened.
 * The table goes to reports/image-quality.md. Exit code 1 if a picture is flagged.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CHROME, FRONTEND, REPORTS, buildFrontend, serveBuild, startApp, wait } from './check-responsive.js';

const PUBLIC = path.join(FRONTEND, 'public');
export const VIEWPORTS = [[1366, 768], [1024, 768], [768, 1024], [412, 915], [360, 740]];
export const SHARP = 1.5;
export const MIN_TEXT_PX = 12;
/** Bytes per pixel under which a photo shows blocks (WebP and JPEG). */
export const MIN_BYTES = 0.02;
/** Other makers' pictures with words drawn in them: the height of the smallest letters, as a part of the picture's width. */
const BAKED_TEXT = { '/images/lessons/2/5-disease-triangle.jpg': 82 / 1600 };

/** The smallest text of one of our SVG diagrams, as a part of its width. */
function svgText(file) {
  const svg = fs.readFileSync(file, 'utf8');
  const sizes = [...svg.matchAll(/<text[^>]*font-size="([\d.]+)"/g)].map((m) => Number(m[1]));
  return sizes.length ? Math.min(...sizes) / Number(svg.match(/viewBox="0 0 (\d+)/)[1]) : null;
}

/** What is wrong with a picture shown `shown` CSS pixels wide (its file is `natural` wide). */
export function verdict({ src, natural, height, shown, smallest, bytes, textShare }) {
  const problems = [];
  const drawing = /\.svg$/i.test(src);
  if (!drawing && natural < shown) problems.push('stretched');
  else if (!drawing && natural < SHARP * shown) problems.push('blurry');
  if (textShare && textShare * smallest < MIN_TEXT_PX) problems.push(`tiny text (${(textShare * smallest).toFixed(1)} px)`);
  if (!drawing && bytes && /\.(jpe?g|webp)$/i.test(src) && bytes / (natural * height) < MIN_BYTES) problems.push('heavy compression');
  return problems;
}

/** Runs in the page: every picture, how wide it is really drawn, and its file's own size. */
async function measure() {
  const out = [];
  const real = window.__sizes ??= new Map();
  const sizeOf = (src) => {
    if (!real.has(src)) real.set(src, new Promise((resolve) => { const probe = new Image(); probe.onload = () => resolve([probe.naturalWidth, probe.naturalHeight]); probe.onerror = () => resolve([0, 0]); probe.src = src; }));
    return real.get(src);
  };
  const drawn = (box, fit, w, h) => {
    if (!w || !h) return box.width;
    if (fit === 'contain' || fit === 'scale-down') return Math.min(box.width, box.height * (w / h));
    if (fit === 'cover') return Math.max(box.width, box.height * (w / h));
    return box.width;
  };
  for (const img of document.querySelectorAll('img')) {
    const box = img.getBoundingClientRect();
    const src = img.currentSrc || img.src;
    if (box.width < 2 || !src || getComputedStyle(img).visibility === 'hidden') continue;
    const [w, h] = await sizeOf(src);
    out.push({ src, w, h, part: img.closest('[id^="four-a-"]')?.id.slice(7) ?? '', shown: drawn(box, getComputedStyle(img).objectFit, w, h) });
  }
  for (const el of document.querySelectorAll('body *')) {
    const style = getComputedStyle(el);
    const url = style.backgroundImage.match(/url\("?([^")]+)"?\)/)?.[1];
    const box = el.getBoundingClientRect();
    if (!url || url.startsWith('data:') || box.width < 2) continue;
    const [w, h] = await sizeOf(url);
    const px = style.backgroundSize.match(/^([\d.]+)px/);
    out.push({ src: new URL(url, location.href).href, w, h, shown: px ? Number(px[1]) : drawn(box, style.backgroundSize, w, h) });
  }
  return out;
}

const click = (tab, pattern) => tab.evaluate((source) => {
  const button = [...document.querySelectorAll('button')].find((b) => new RegExp(source, 'i').test(b.innerText.trim()) && b.getBoundingClientRect().width);
  button?.click();
  return Boolean(button);
}, pattern);

/** Waits until the page stopped changing and its pictures are in (at most 6 s). */
async function settled(tab) {
  let last = null;
  let same = 0;
  for (let i = 0; i < 40 && same < 2; i += 1) {
    const now = await tab.evaluate(() => {
      const waiting = [...document.querySelectorAll('img')].filter((x) => x.loading !== 'lazy' && !x.complete).length;
      return { waiting, key: `${document.querySelectorAll('body *').length}`, empty: !document.querySelector('#root')?.innerText.trim() || Boolean(document.querySelector('[class*="skeleton"], [aria-busy="true"]')) };
    });
    same = !now.waiting && !now.empty && now.key === last ? same + 1 : 0;
    last = now.key;
    await wait(150);
  }
}

async function openPage(tab, page) {
  await tab.goto(page.url, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await settled(tab);
  if (page.game) {
    await click(tab, '^(start|play|play again|retry|open|let.s go|continue)');
    await settled(tab);
    for (let i = 0; i < 3 && await click(tab, '^skip'); i += 1) await wait(250);
    await tab.evaluate(() => document.querySelector('.pid-start__actions .pid-btn')?.click());
    await settled(tab);
    if (page.game === 'plant-clinic') {
      await tab.evaluate(() => document.querySelector('.pc-shelfplant')?.click());
      await wait(400);
      page.steps = ['[data-tour="tool-stem"]'];
    }
  }
}

async function main() {
  if (!CHROME) { console.log('check:image-quality skipped: Chrome was not found.'); return; }
  const started = Date.now();
  const rows = new Map();
  const note = (page, order, { src, w, h, shown, part }) => {
    const where = part ? `${page}, ${part}` : page;
    const file = decodeURIComponent(new URL(src, 'http://x').pathname);
    if (!file.startsWith('/images/')) return;
    const key = `${where}|${file}`;
    const row = rows.get(key) ?? { where, order, file, natural: w, height: h, shown: 0, smallest: Infinity };
    row.shown = Math.max(row.shown, shown);
    row.smallest = Math.min(row.smallest, shown);
    rows.set(key, row);
  };

  const app = await startApp();
  await buildFrontend(app.apiUrl);
  const web = await serveBuild(app.web);
  const origin = `http://127.0.0.1:${app.web}`;
  const { issueToken } = await import('../middleware/auth.js');
  const { copyStudent, installLiveMissions } = await import('./lib/liveLike.js');
  await installLiveMissions();
  const { Lesson, Mission, Module, User } = app.models;
  const student = await User.findOne({ role: 'student', status: 'active' }).lean();
  const modules = await Module.find().sort({ moduleNumber: 1 }).lean();
  const lessons = await Lesson.find().sort({ lessonNumber: 1 }).lean();
  const missions = await Mission.find({ isPublished: { $ne: false } }).sort({ levelNumber: 1 }).lean();
  const numberOf = (id) => modules.find((m) => String(m._id) === String(id))?.moduleNumber;
  const pages = [
    ...['/', '/login', '/register'].map((url) => ({ where: url === '/' ? 'Home page' : `Page ${url}`, order: 0, url, guest: true })),
    ...['', 'modules', 'missions', 'leaderboard', 'achievements', 'pest-dex', 'credits', 'profile'].map((name) => ({ where: `Student ${name || 'dashboard'}`, order: 1, url: `/student/${name}` })),
    ...modules.map((m) => ({ where: `Module ${m.moduleNumber} page`, order: 2, url: `/student/modules/${m._id}` })),
    // One lesson page holds all four steps; each picture is listed under its own step.
    ...lessons.map((l) => ({ where: `Module ${numberOf(l.moduleId)} lesson ${l.lessonNumber} ${l.title}`, order: 10 * numberOf(l.moduleId) + l.lessonNumber / 10, url: `/student/lessons/${l._id}` })),
    ...missions.map((m) => { const lesson = lessons.find((l) => String(l._id) === String(m.lessonId)); const n = numberOf(lesson?.moduleId); return { where: `Module ${n} mission level ${m.levelNumber}`, order: 10 * n + 5 + m.levelNumber / 10, url: `/student/missions/${m._id}/play`, game: m.gameType ?? modules.find((x) => x.moduleNumber === n)?.gameType ?? 'game' }; }),
  ].map((page) => ({ ...page, url: origin + page.url }));

  const puppeteer = createRequire(path.join(FRONTEND, 'package.json'))('puppeteer-core');
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--hide-scrollbars'] });
  const failed = [];
  // One student per few games: a student may start 40 missions in 5 minutes, and every level must be open.
  try {
    const queue = [...pages];
    await Promise.all([1, 2, 3].map(async (n) => {
      const token = issueToken(await copyStudent(User, student, n));
      const context = await browser.createBrowserContext();
      while (queue.length) {
        const page = queue.shift();
        const tab = await context.newPage();
        try {
          await tab.setViewport({ width: VIEWPORTS[0][0], height: VIEWPORTS[0][1], deviceScaleFactor: 2 });
          await tab.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
          await tab.evaluateOnNewDocument((t) => { try { if (t) localStorage.setItem('agricore.token', t); else localStorage.clear(); } catch { /* storage off */ } }, page.guest ? null : token);
          await openPage(tab, page);
          for (const step of [null, ...(page.steps ?? [])]) {
            if (step) { await tab.evaluate((sel) => document.querySelector(sel)?.click(), step); await wait(500); }
            for (const [width, height] of VIEWPORTS) {
              await tab.setViewport({ width, height, deviceScaleFactor: 2 });
              await tab.evaluate(() => { document.querySelectorAll('details').forEach((d) => { d.open = true; }); document.querySelectorAll('img').forEach((i) => { i.loading = 'eager'; }); });
              await wait(60);
              for (const item of await tab.evaluate(measure)) note(page.where, page.order, item);
            }
          }
        } catch (error) { failed.push(`${page.where}: ${String(error.message).slice(0, 120)}`); }
        await tab.close();
      }
    }));
  } finally {
    await browser.close();
    web.close?.();
    await app.mongoose.disconnect();
    app.api.close();
    await app.mongo.stop();
  }

  // Lesson pictures that no page opened (a fallback, so nothing in the data is missed).
  const seen = new Set([...rows.values()].map((r) => r.file.replace(/\.svg$/, '')));
  const missed = [];
  const dir = path.join(FRONTEND, 'src/data/lessonContent');
  for (const name of fs.readdirSync(dir)) {
    const text = fs.readFileSync(path.join(dir, name), 'utf8');
    const base = text.match(/const IMG = ['"`]([^'"`]+)/)?.[1] ?? '';
    for (const [, src] of text.matchAll(/<img src="([^"]+)"/g)) {
      const file = src.replace('${IMG}', base);
      if (!seen.has(file.replace(/\.\w+$/, '')) && !seen.has(file)) missed.push(`${name}: ${file}`);
    }
  }
  if (process.argv.includes('--db')) missed.push(...await databasePictures(seen));

  const list = [...rows.values()].sort((a, b) => a.order - b.order || a.where.localeCompare(b.where) || a.file.localeCompare(b.file)).map((row) => {
    const disk = path.join(PUBLIC, row.file);
    const drawing = row.file.endsWith('.svg');
    const bytes = fs.existsSync(disk) ? fs.statSync(disk).size : 0;
    return { ...row, bytes, problems: bytes ? verdict({ ...row, src: row.file, bytes, textShare: drawing ? svgText(disk) : BAKED_TEXT[row.file] }) : ['file is missing'] };
  });
  const flagged = list.filter((row) => row.problems.length);
  const table = ['| Where | Picture | File size (px) | Largest shown (CSS px) | Ratio | Result |', '| --- | --- | --- | --- | --- | --- |',
    ...list.map((r) => `| ${r.where} | ${r.file.replace('/images/', '')} | ${r.natural} x ${r.height} | ${Math.round(r.shown)} | ${r.file.endsWith('.svg') ? 'drawing' : (r.natural / r.shown).toFixed(1)} | ${r.problems.join(', ') || 'ok'} |`)];
  fs.mkdirSync(REPORTS, { recursive: true });
  fs.writeFileSync(path.join(REPORTS, 'image-quality.md'), `# Picture quality\n\n${list.length} uses of ${new Set(list.map((r) => r.file)).size} pictures, ${flagged.length} flagged.\n\n${table.join('\n')}\n`);
  for (const row of flagged) console.log(`FLAGGED ${row.where}: ${row.file} (${row.natural} px, shown ${Math.round(row.shown)} px): ${row.problems.join(', ')}`);
  for (const item of [...missed.map((m) => `not opened: ${m}`), ...failed.map((f) => `page failed: ${f}`)]) console.log(item);
  console.log(`${pages.length} pages, ${list.length} uses of ${new Set(list.map((r) => r.file)).size} pictures, ${flagged.length} flagged, ${missed.length} not opened, ${failed.length} pages failed (${Math.round((Date.now() - started) / 1000)} s).`);
  process.exit(flagged.length || missed.length || failed.length ? 1 : 0);
}

/** Read only: pictures of the current lesson versions in the database that the check did not open. */
async function databasePictures(seen) {
  await import('dotenv/config');
  const uri = process.env.IMAGE_CHECK_DB_URI;
  if (!uri) { console.log('--db: set IMAGE_CHECK_DB_URI to the database to read. Skipped.'); return []; }
  const mongoose = (await import('mongoose')).default;
  await mongoose.connect(uri);
  try {
    const { Lesson } = await import('../models/index.js');
    const out = [];
    for (const lesson of await Lesson.find().lean()) {
      const urls = new Set(JSON.stringify(lesson).match(/\/images\/lessons\/[^"'\\ )]+/g) ?? []);
      for (const url of urls) {
        if (!fs.existsSync(path.join(PUBLIC, decodeURIComponent(url)))) out.push(`${lesson.title}: ${url} has no file`);
        else if (!seen.has(url) && !seen.has(url.replace(/\.\w+$/, ''))) out.push(`${lesson.title}: ${url} is only in the database`);
      }
    }
    return out;
  } finally { await mongoose.disconnect(); }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === pathToFileURL(fileURLToPath(import.meta.url)).href) await main();
