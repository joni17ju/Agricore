/**
 * The mission content editor in a real browser, from the Mission tab to the
 * student's screen, on a throwaway app (in-memory database, no live data).
 *
 *   npm run check:mission-editor
 *   npm run check:mission-editor -- --reuse-build      skip the frontend build
 *   npm run check:mission-editor -- --app file.json    use an app that already runs: { web, api, admin, teacher, students: [tokens], levels: [{ m, position, id, moduleId }] }
 *   npm run check:mission-editor -- --only clinic      one part only
 *   npm run check:mission-editor -- --shots folder     keep pictures of the screens
 *
 * It clicks what a person clicks: a text on the game screen, a photo, a
 * circle, a pin, the right answer, the XP reward, undo, publish, History. It
 * then opens the level as a student and reads what the student gets.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { CHROME, FRONTEND, buildFrontend, serveBuild, startApp, wait } from './check-responsive.js';

const arg = (name) => { const at = process.argv.indexOf(`--${name}`); return at > -1 ? process.argv[at + 1] : undefined; };
const only = arg('only')?.split(',') ?? null;
const shots = arg('shots');
if (shots) fs.mkdirSync(shots, { recursive: true });

/** The app to test: one that runs already, or a new throwaway one. */
async function openApp() {
  if (arg('app')) return { ...JSON.parse(fs.readFileSync(arg('app'), 'utf8')), close: async () => {} };
  const app = await startApp();
  const { models } = app;
  const { issueToken } = await import('../middleware/auth.js');
  await buildFrontend(app.apiUrl); // with --reuse-build it keeps the build and only sets the address of this app
  const server = await serveBuild(app.web);
  // The seeded student has finished the lessons, so every level is open.
  const seeded = await models.User.findOne({ role: 'student', status: 'active' });
  const { _id, ...base } = seeded.toObject();
  const students = [issueToken(seeded)];
  for (let i = 0; i < 6; i += 1) students.push(issueToken(await models.User.create({ ...base, email: `editor${i}@example.test`, studentNumber: `2026-88${i}0`, schoolId: `2026-88${i}0` })));
  const admin = await models.User.findOne({ role: 'admin' }) ?? await models.User.create({ role: 'admin', firstName: 'Admin', lastName: 'Tester', email: 'editor-admin@example.test', passwordHash: 'x', status: 'active', emailVerified: true });
  const modules = await models.Module.find().lean();
  const levels = [];
  for (const mod of modules) {
    const lessons = await models.Lesson.find({ moduleId: mod._id }).lean();
    const list = await models.Mission.find({ lessonId: { $in: lessons.map((l) => l._id) }, isPublished: { $ne: false } }).sort({ levelNumber: 1 }).lean();
    list.forEach((m, i) => levels.push({ m: mod.moduleNumber, position: i + 1, id: String(m._id), moduleId: String(mod._id) }));
  }
  return {
    web: `http://127.0.0.1:${app.web}`, api: app.apiUrl, admin: issueToken(admin), teacher: issueToken(await models.User.findOne({ role: 'instructor' })), students, levels,
    close: async () => { server.close?.(); await app.close?.(); await app.stop?.(); },
  };
}

const problems = [];
let checks = 0;
const check = (ok, what) => { checks += 1; if (!ok) { problems.push(what); console.log(`  FAIL ${what}`); } return ok; };

const app = await openApp();
const puppeteer = createRequire(path.join(FRONTEND, 'package.json'))('puppeteer-core');
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--mute-audio', '--hide-scrollbars'] });
const api = async (token, method, route, body) => {
  const res = await fetch(`${app.api}${route}`, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json().catch(() => null) };
};
const levelOf = (m, position) => app.levels.find((l) => l.m === m && l.position === position);

async function open(token, where, size = '1366x768') {
  const [width, height] = size.split('x').map(Number);
  const ctx = await browser.createBrowserContext();
  const tab = await ctx.newPage();
  await tab.setViewport({ width, height, isMobile: width < 1024, hasTouch: width < 1024 });
  await tab.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await tab.evaluateOnNewDocument((t) => { try { localStorage.setItem('agricore.token', t); } catch { /* no storage */ } }, token);
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(String(e).slice(0, 200)));
  tab.on('dialog', (d) => d.accept());
  await tab.goto(app.web + where, { waitUntil: 'load', timeout: 60000 });
  tab.done = async () => { check(tab.errors.length === 0, `${where}: page errors ${tab.errors[0]}`); await ctx.close(); };
  return tab;
}
const shot = async (tab, name) => { if (shots) await tab.screenshot({ path: path.join(shots, `${name}.png`) }); };
const until = (tab, fn, ...args) => tab.waitForFunction(fn, { timeout: 8000 }, ...args).then(() => true).catch(() => false);
const press = (tab, name, scope = 'body') => tab.evaluate((n, s) => {
  const b = [...document.querySelectorAll(`${s} button, ${s} a`)].find((x) => (x.getAttribute('aria-label') ?? x.innerText).trim().startsWith(n) && x.getClientRects().length && !x.disabled);
  b?.click();
  return Boolean(b);
}, name, scope);
const words = (tab) => tab.evaluate(() => document.body.innerText);
const saved = (tab) => until(tab, () => /^Saved/.test(document.querySelector('.mce-save')?.innerText.trim() ?? ''));

/** The game screen inside the editor. */
const stage = async (tab) => (await tab.waitForSelector('.edit-stage iframe', { timeout: 20000 })).contentFrame();
const showView = async (tab, label) => { await press(tab, label, '.mce-views'); await wait(500); };
/** Where a part of the game screen is in the window (the frame is drawn smaller, so its own numbers are scaled). */
async function placeOf(tab, frame, el) {
  const r = await el.evaluate((e) => { const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
  const f = await tab.$eval('.edit-stage iframe', (e) => { const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, k: b.width / e.offsetWidth }; });
  return { x: f.x + r.x * f.k, y: f.y + r.y * f.k, k: f.k };
}
/** A real mouse click on a part of the game screen. */
async function clickPart(tab, key) {
  const frame = await stage(tab);
  const el = await frame.waitForSelector(`[data-edit="${key}"]`, { timeout: 12000 });
  const at = await placeOf(tab, frame, el);
  await tab.mouse.click(at.x, at.y);
  await wait(250);
  return frame;
}
/** The level as it was at the start: no draft, the default content. */
async function clean(level) {
  let now = (await api(app.admin, 'GET', `/missions/${level.id}/content`)).body;
  if (now.draft) now = (await api(app.admin, 'DELETE', `/missions/${level.id}/content/draft`, { revision: now.revision })).body;
  if (now.current && !now.current.isDefault) await api(app.admin, 'POST', `/missions/${level.id}/content/reset`, { revision: now.revision });
}
const openEditor = async (token, level, size) => {
  const tab = await open(token, `/admin/course-content/${level.moduleId}/mission/${level.id}`, size);
  await tab.waitForSelector('.mce-view', { timeout: 30000 });
  return tab;
};
const fieldOf = (tab, key) => tab.$(`[data-field="${key}"]`);
async function openField(tab, key) {
  await tab.evaluate((k) => { const row = document.querySelector(`[data-field="${k}"]`); row?.scrollIntoView({ block: 'center' }); row?.querySelector('.mce-row')?.click(); }, key);
  await wait(400);
}
async function typeIn(tab, key, text) {
  await openField(tab, key);
  const input = await tab.$(`[data-field="${key}"] input, [data-field="${key}"] textarea`);
  await input.click({ clickCount: 3 });
  await tab.keyboard.down('Control'); await tab.keyboard.press('a'); await tab.keyboard.up('Control');
  await tab.keyboard.press('Backspace');
  if (text) await input.type(text);
  await tab.keyboard.press('Enter');
  await wait(300);
}

/** Test pictures of exact sizes, drawn in the browser (so no file is kept in the repository). */
const files = {};
async function makePhotos() {
  const page = await browser.newPage();
  for (const [name, w, h] of [['small', 700, 500], ['fair', 1000, 800], ['good', 1600, 1200]]) {
    const data = await page.evaluate((width, height) => {
      const c = document.createElement('canvas'); c.width = width; c.height = height;
      const g = c.getContext('2d');
      for (let i = 0; i < 60; i += 1) { g.fillStyle = `hsl(${(i * 47) % 360} 60% ${30 + (i % 5) * 10}%)`; g.fillRect((i * 97) % width, (i * 61) % height, width / 4, height / 5); }
      return c.toDataURL('image/jpeg', 0.9).split(',')[1];
    }, w, h);
    files[name] = path.join(os.tmpdir(), `agricore-editor-${process.pid}-${name}.jpg`);
    fs.writeFileSync(files[name], Buffer.from(data, 'base64'));
  }
  await page.close();
}
async function choosePhoto(tab, name) {
  const input = await tab.$('[data-testid="photo-file"]');
  await input.uploadFile(files[name]);
  await wait(700);
}

const parts = {
  /** G1, G8: the Mission tab of every module, the way in and the way back. */
  async tab() {
    for (const m of [...new Set(app.levels.map((l) => l.m))].sort()) {
      const mine = app.levels.filter((l) => l.m === m);
      const tab = await open(app.admin, `/admin/course-content/${mine[0].moduleId}?tab=mission`);
      await tab.waitForSelector('.cc-mission', { timeout: 20000 });
      const seen = await tab.evaluate(() => ({
        rows: document.querySelectorAll('.cc-mission').length,
        links: [...document.querySelectorAll('.cc-mission a')].map((a) => a.getAttribute('href')),
        text: document.body.innerText,
      }));
      check(seen.rows === mine.length && mine.every((l) => seen.links.some((h) => h.endsWith(l.id))), `Module ${m}: the tab lists only its own ${mine.length} levels, each with Edit content`);
      check(seen.text.includes('Change the texts, pictures and XP rewards. The game rules stay the same.'), `Module ${m}: the helper line`);
      check(!/try it|preview the draft/i.test(seen.text), `Module ${m}: no Try it button`);
      if (m === 3) {
        await press(tab, 'Edit content of Level 1');
        await tab.waitForSelector('.mce-banner', { timeout: 20000 });
        check((await words(tab)).includes('Course Content') && (await tab.$eval('.mce-crumbs', (n) => n.innerText.replace(/\s+/g, ' '))) === 'Course Content Module 3 Mission Level 1', 'the breadcrumb of the editor');
        await tab.click('.mce-back');
        check(await until(tab, (p) => location.pathname.endsWith(p) && location.search === '?tab=mission' && document.querySelector('.cc-mission'), `/course-content/${mine[0].moduleId}`), 'Back returns to the Mission tab of the same module');
      }
      await tab.done();
    }
  },

  /** G2, G3, G5, G6, G7, G11, G12, G13 on the Plant Clinic, start to end. */
  async clinic() {
    const level = levelOf(2, 1);
    const student = app.students[0];
    await clean(level);
    const tab = await openEditor(app.admin, level);
    const first = await api(app.admin, 'GET', `/missions/${level.id}/content`);
    const p1 = first.body.base.plants[0].id;
    check((await words(tab)).includes('Editing Plant Clinic, Level 1. Click any text or picture to change it. The game rules cannot be changed here.'), 'the banner');
    check(!/try it/i.test(await words(tab)), 'no Try it button in the editor');

    // A text, on the game screen itself.
    await showView(tab, 'Peanut');
    let frame = await clickPart(tab, `plants.${p1}.tag`);
    await frame.waitForSelector('.edit-inline textarea');
    await shot(tab, 'clinic-text');
    await tab.keyboard.type('Escaped name');
    await tab.keyboard.press('Escape');
    await wait(200);
    check((await frame.$eval(`[data-edit="plants.${p1}.tag"]`, (e) => e.textContent)) === 'Peanut', 'Esc keeps the old text');
    frame = await clickPart(tab, `plants.${p1}.tag`);
    await tab.keyboard.type('Peanut <b>one</b>');
    await tab.keyboard.press('Enter');
    await wait(200);
    check((await frame.$eval('.edit-inline__foot', (e) => e.innerText).catch(() => '')).includes('is plain text only'), 'code in a text is refused, with the reason');
    await tab.keyboard.press('Escape');
    await wait(200);
    frame = await clickPart(tab, `plants.${p1}.tag`);
    await tab.keyboard.type('Groundnut');
    await tab.keyboard.press('Enter');
    check(await saved(tab), 'the draft saves itself');
    check((await words(tab)).includes('Groundnut'), 'the new name shows');
    // A save in the background never closes a text box that is open.
    frame = await clickPart(tab, `plants.${p1}.tag`);
    await tab.keyboard.type('Half');
    await wait(2200);
    check((await frame.$eval('.edit-inline textarea', (e) => e.value).catch(() => 'closed')) === 'Half', 'an open text box stays open while the draft saves');
    await tab.keyboard.press('Escape');
    await wait(200);
    // Undo and redo, with the keys.
    await tab.evaluate(() => document.activeElement?.blur());
    await tab.keyboard.down('Control'); await tab.keyboard.press('z'); await tab.keyboard.up('Control');
    await wait(400);
    check(!(await words(tab)).includes('Groundnut'), 'Ctrl and Z undoes');
    await press(tab, 'Redo');
    await wait(400);
    check((await words(tab)).includes('Groundnut'), 'Redo brings it back');

    // Nothing of the game runs.
    frame = await stage(tab);
    await frame.waitForSelector('.pc-tool, [data-tour="tools"] button');
    const tool = await frame.$('.pc-tool, [data-tour="tools"] button');
    const at = await placeOf(tab, frame, tool);
    await tab.mouse.click(at.x, at.y);
    await wait(300);
    check(!(await frame.$('.pc-note__text')), 'a tool of the game does nothing in edit mode');

    // The keyboard reaches the parts of the game screen.
    await frame.$eval(`[data-edit="plants.${p1}.photos.plant"]`, (e) => e.focus());
    await tab.keyboard.press('Enter');
    check(Boolean(await frame.waitForSelector('.edit-photomenu', { timeout: 4000 }).catch(() => null)), 'Enter on a photo opens its menu');
    await shot(tab, 'clinic-photo-menu');

    // A photo: too small is blocked, a bit small warns, alt text is needed.
    await frame.evaluate(() => [...document.querySelectorAll('.edit-photomenu button')].find((b) => b.innerText.includes('Replace')).click());
    await tab.waitForSelector('.mce-photo');
    check((await words(tab)).includes('Use your own photos or photos that are free to reuse, and add the credit.'), 'the note about free photos');
    await choosePhoto(tab, 'small');
    check(await tab.$eval('.mce-size', (e) => e.className.includes('is-block')) && await tab.evaluate(() => [...document.querySelectorAll('.modal__footer button')].find((b) => b.innerText.includes('Use this photo')).disabled), 'a photo under 800 px is blocked');
    await choosePhoto(tab, 'fair');
    check(await tab.$eval('.mce-size', (e) => e.className.includes('is-warn')), 'a photo under 1200 px gives a warning');
    await shot(tab, 'clinic-photo-dialog');
    await choosePhoto(tab, 'good');
    await press(tab, 'Use this photo', '.modal__footer');
    await wait(300);
    check((await words(tab)).includes('Write what the photo shows.'), 'alt text is required');
    await tab.type('.mce-photo textarea', 'A test plant in a pot');
    await tab.type('.mce-credit input', 'Test Author');
    await press(tab, 'Use this photo', '.modal__footer');
    check(await until(tab, () => !document.querySelector('.mce-photo')), 'the photo is uploaded and used');
    frame = await stage(tab);
    check(await frame.waitForFunction(() => [...document.querySelectorAll('svg image')].some((i) => i.getAttribute('href')?.includes('/api/mission-pictures/')), { timeout: 8000 }).then(() => true).catch(() => false), 'the new photo is on the game screen');

    // XP: whole numbers inside the range only.
    for (const [bad, why] of [['-1', 'negative'], ['10.5', 'decimal'], ['301', 'above the maximum']]) {
      await tab.click('.mce-xp__chip');
      await tab.waitForSelector('#mce-xp-input');
      await tab.$eval('#mce-xp-input', (e) => e.select());
      await tab.type('#mce-xp-input', bad);
      await tab.keyboard.press('Enter');
      await wait(150);
      check(Boolean(await tab.$('.mce-xp__form [role="alert"]')), `an XP reward that is ${why} is refused`);
      if (bad === '301') await shot(tab, 'clinic-xp');
      await tab.keyboard.press('Escape');
      await wait(150);
    }
    await tab.click('.mce-xp__chip');
    await tab.$eval('#mce-xp-input', (e) => e.select());
    await tab.type('#mce-xp-input', '120');
    check((await words(tab)).includes('Applies to new plays only.'), 'the XP form says new plays only');
    await tab.keyboard.press('Enter');
    await wait(200);
    check((await tab.$eval('.mce-xp__chip', (e) => e.innerText)).includes('120 XP'), 'the XP reward changes');

    // An empty required text: things to fix, with a link to the field.
    await showView(tab, 'Clients');
    const q = first.body.base.requests[0].id;
    await typeIn(tab, `requests.${q}.text`, '');
    await press(tab, 'Publish');
    await wait(300);
    check(/\d+ things? to fix/.test(await words(tab)), 'an incomplete level is not published, the list opens');
    await shot(tab, 'clinic-fixes');
    await showView(tab, 'Start screen');
    await tab.click('.mce-fixes ol button');
    await wait(500);
    check(await tab.evaluate((k) => document.activeElement?.closest('[data-field]')?.dataset.field === k, `requests.${q}.text`), 'a line of the list jumps to its field');
    await press(tab, 'Undo');
    await wait(400);
    check(!/things? to fix/.test(await words(tab)), 'undo fixes it');

    // The student has the old level until it is published.
    check(await saved(tab), 'the draft is saved');
    const before = await api(student, 'GET', `/missions/${level.id}`);
    check(before.body.maxXP === first.body.defaultXP && !JSON.stringify(before.body).includes('Groundnut'), 'students get nothing of the draft');
    await press(tab, 'Publish');
    await tab.waitForSelector('.modal__footer');
    await press(tab, 'Publish', '.modal__footer');
    check(await until(tab, () => document.body.innerText.includes('Published. New plays use this content.')), 'publish');
    const after = await api(student, 'GET', `/missions/${level.id}`);
    const text = JSON.stringify(after.body);
    check(after.body.maxXP === 120 && text.includes('Groundnut') && text.includes('/api/mission-pictures/') && text.includes('A test plant in a pot'), 'students get the published level');
    check(!/"diagnosis"|"requestMatch"|"answer"|"why"|"tools":\{/.test(text), 'without the answers');
    const play = await open(student, `/student/missions/${level.id}/play`);
    if (await play.waitForSelector('.mi__start', { timeout: 15000 }).catch(() => null)) {
      await play.evaluate(() => document.querySelector('.mi__start').click());
      await wait(1500);
      check(await until(play, () => document.body.innerText.includes('Groundnut')), 'the student sees the new name in the game');
      check(!(await play.$('[data-edit]')), 'the student page has no trace of the editor');
      await shot(play, 'clinic-student');
    } else check(false, `the game opens for the student: ${(await words(play)).slice(0, 160).replace(/\s+/g, ' ')}`);
    await play.done();

    // History: restore and reset.
    await press(tab, 'History');
    await tab.waitForSelector('.mce-versions li');
    await shot(tab, 'clinic-history');
    await press(tab, 'Reset to default', '.mce-reset');
    await wait(300);
    await press(tab, 'Reset to default', '.modal__footer');
    check(await until(tab, () => document.body.innerText.includes('The default content is live again.')), 'reset to default');
    const reset = await api(student, 'GET', `/missions/${level.id}`);
    check(reset.body.maxXP === first.body.defaultXP && !JSON.stringify(reset.body).includes('Groundnut'), 'students have the default again');

    // Leaving with a change that is not saved yet.
    await showView(tab, 'Peanut');
    await typeIn(tab, `plants.${p1}.tag`, 'Not saved');
    await tab.click('.mce-back');
    await wait(200);
    check((await words(tab)).includes('Save your changes first?'), 'a warning before leaving with unsaved changes');
    await press(tab, 'Save and leave', '.modal__footer');
    check(await until(tab, () => location.search === '?tab=mission'), 'save and leave');
    check(await until(tab, () => /Draft/.test(document.querySelector('.cc-mission')?.innerText ?? '')), 'the Mission tab shows Draft');
    await clean(level);
    await tab.done();
  },

  /** Bug Lab: circles, a question, the right answer, and what the student gets. */
  async lab() {
    const level = levelOf(3, 4);
    await clean(level);
    const tab = await openEditor(app.admin, level);
    const first = (await api(app.admin, 'GET', `/missions/${level.id}/content`)).body;
    const s = first.base.specimens[0];
    const [a, b] = s.features.filter((f) => f.hotspot);
    const key = (f) => `specimens.${s.id}.features.${f.id}.hotspot`;
    await showView(tab, 'Specimen 1');
    const spotNow = async (f) => (await stage(tab)).$eval(`[data-place="${key(f)}"]`, (e) => ({ x: parseFloat(e.style.left), y: parseFloat(e.style.top), r: parseFloat(e.style.width) / 2 }));
    const drag = async (f, part, dx, dy) => {
      const frame = await stage(tab);
      const el = await frame.waitForSelector(`[data-place="${key(f)}"]${part}`, { timeout: 12000 });
      const at = await placeOf(tab, frame, el);
      await tab.mouse.move(at.x, at.y); await tab.mouse.down();
      await tab.mouse.move(at.x + dx / 2, at.y + dy / 2, { steps: 4 }); await tab.mouse.move(at.x + dx, at.y + dy, { steps: 4 });
      await tab.mouse.up(); await wait(400);
    };
    await (await stage(tab)).waitForSelector(`[data-place="${key(a)}"]`, { timeout: 12000 });
    await wait(500);
    const was = await spotNow(a);
    await drag(a, '', -30, -24);
    const now = await spotNow(a);
    check(now.x < was.x - 2 && now.y < was.y - 2, `a circle moves with the mouse (${JSON.stringify(was)} to ${JSON.stringify(now)})`);
    await drag(a, ' .edit-place__size', 12, 0);
    const big = await spotNow(a);
    check(big.r > now.r + 0.5 && Math.abs(big.x - now.x) < 0.2, 'the handle changes its size only');
    await shot(tab, 'lab-circle');
    await tab.keyboard.press('ArrowRight');
    await wait(400);
    check(Math.abs((await spotNow(a)).x - big.x - 1) < 0.2, 'the arrow keys move it');
    await drag(a, '', -900, 0);
    check((await spotNow(a)).x - (await spotNow(a)).r >= -0.2, 'a circle cannot leave the photo');
    // One circle on top of another: something to fix.
    const other = await spotNow(b);
    const mine = await spotNow(a);
    const box = await (await stage(tab)).$eval(`[data-place="${key(a)}"]`, (e) => { const q = e.offsetParent.getBoundingClientRect(); return { w: q.width, h: q.height }; });
    const k = await tab.$eval('.edit-stage iframe', (e) => e.getBoundingClientRect().width / e.offsetWidth);
    await drag(a, '', ((other.x - mine.x) / 100) * box.w * k, ((other.y - mine.y) / 100) * box.h * k);
    await wait(300);
    if (!(await words(tab)).includes('covers another one')) await tab.click('.mce-fixes button');
    await wait(200);
    check((await words(tab)).includes('covers another one'), 'circles on top of each other are listed as something to fix');
    await shot(tab, 'lab-overlap');
    await press(tab, 'Undo');
    await wait(400);
    check(!(await words(tab)).includes('covers another one'), 'undo puts it back');
    // The right name of the pest.
    const pick = s.speciesChoices.find((id) => id !== s.answer.species);
    await openField(tab, `specimens.${s.id}.answer.species`);
    await tab.evaluate((kk, label) => [...document.querySelectorAll(`[data-field="${kk}"] .mce-option`)].find((o) => o.innerText.includes(label)).querySelector('input').click(), `specimens.${s.id}.answer.species`, first.base.speciesOptions.find((o) => o.id === pick).label);
    await wait(300);
    check(await (await stage(tab)).waitForSelector('.is-edit-correct', { timeout: 5000 }).then((e) => e.evaluate((n) => n.innerText)).then((t) => t.includes(first.base.speciesOptions.find((o) => o.id === pick).label)).catch(() => false), 'Mark as correct shows on the game screen');
    await showView(tab, 'Questions');
    await typeIn(tab, `key.nodes.${first.base.key.start}.q`, 'Does this one have wings?');
    check(await saved(tab), 'the draft is saved');
    await press(tab, 'Publish'); await tab.waitForSelector('.modal__footer'); await press(tab, 'Publish', '.modal__footer');
    check(await until(tab, () => document.body.innerText.includes('Published. New plays use this content.')), 'publish');
    const got = (await api(app.students[1], 'GET', `/missions/${level.id}`)).body;
    const text = JSON.stringify(got);
    check(text.includes('Does this one have wings?'), 'the student gets the new question');
    check(got.scenarioData.specimens[0].hotspots.some((h) => Math.abs(h.r - big.r) < 0.2), 'and the new circle');
    check(!text.includes(a.text) && !/"answer"|"whyNot"|"accept"|"why"/.test(text), 'without facts or answers');
    await clean(level);
    await tab.done();
  },

  /** Label the plant: pins, labels, a card that is there two times, and what the student gets. */
  async labels() {
    const level = levelOf(4, 1);
    await clean(level);
    const tab = await openEditor(app.admin, level);
    const first = (await api(app.admin, 'GET', `/missions/${level.id}/content`)).body;
    const r = first.base.rounds[0];
    const at = `rounds.${r.id}`;
    const [one, two] = r.labels;
    const pin = `[data-place="${at}.labels.${one.id}.pin"]`;
    await showView(tab, 'Photo 1');
    await (await stage(tab)).waitForSelector(pin, { timeout: 12000 });
    await wait(500);
    const now = async () => (await stage(tab)).$eval(pin, (e) => ({ x: parseFloat(e.style.left), y: parseFloat(e.style.top) }));
    const was = await now();
    const frame = await stage(tab);
    const p = await placeOf(tab, frame, await frame.$(pin));
    await tab.mouse.move(p.x, p.y); await tab.mouse.down(); await tab.mouse.move(p.x + 30, p.y + 20, { steps: 6 }); await tab.mouse.up();
    await wait(400);
    const moved = await now();
    check(moved.x > was.x + 2 && moved.y > was.y + 2, `a pin moves with the mouse (${JSON.stringify(was)} to ${JSON.stringify(moved)})`);
    const tip = await frame.evaluate((sel, box) => {
      const q = document.querySelector(sel).getBoundingClientRect();
      const l = document.querySelector(`[data-arrow="${box}"] line`);
      const s = l.ownerSVGElement.getBoundingClientRect();
      return Math.hypot(q.x + q.width / 2 - s.x - Number(l.getAttribute('x2')), q.y + q.height / 2 - s.y - Number(l.getAttribute('y2')));
    }, pin, 'b1');
    check(tip < 2, `the arrow follows the pin (${tip.toFixed(1)} px off)`);
    await shot(tab, 'labels-pin');
    await typeIn(tab, `${at}.labels.${one.id}.text`, two.text);
    await wait(300);
    if (!(await words(tab)).includes('Every card must be different')) await tab.click('.mce-fixes button');
    check((await words(tab)).includes('Every card must be different'), 'two cards with the same words are something to fix');
    await shot(tab, 'labels-same');
    await typeIn(tab, `${at}.labels.${one.id}.text`, 'Test seed head');
    await typeIn(tab, `${at}.intro`, 'A test description.');
    check(await saved(tab), 'the draft is saved');
    await press(tab, 'Publish'); await tab.waitForSelector('.modal__footer'); await press(tab, 'Publish', '.modal__footer');
    check(await until(tab, () => document.body.innerText.includes('Published. New plays use this content.')), 'publish');
    const got = (await api(app.students[1], 'GET', `/missions/${level.id}`)).body;
    const box = got.scenarioData.rounds[0].boxes[0];
    check(Math.abs(box.x - moved.x) < 0.2 && Math.abs(box.y - moved.y) < 0.2, 'the student gets the new place');
    check(got.scenarioData.rounds[0].intro === 'A test description.', 'and the new description');
    const text = JSON.stringify(got);
    check(!text.includes('Test seed head') && !/"fact"|"labels"|"decoys"/.test(text), 'without the right labels or facts');
    await clean(level);
    await tab.done();
  },

  /** Decision game: another best card, then a student plays it: every card is answered by the server. */
  async cards() {
    const level = levelOf(1, 1);
    await clean(level);
    const tab = await openEditor(app.admin, level);
    const first = (await api(app.admin, 'GET', `/missions/${level.id}/content`)).body;
    const [s1, s2] = first.base.scenarios;
    const top = (s) => s.choices.reduce((a, b) => (b.points > a.points ? b : a));
    const next = s1.choices.find((c) => c.id !== top(s1).id);
    await showView(tab, 'Situation 1');
    await openField(tab, `scenarios.${s1.id}.@best`);
    await tab.evaluate((k, n) => document.querySelectorAll(`[data-field="${k}"] .mce-option input`)[n].click(), `scenarios.${s1.id}.@best`, s1.choices.indexOf(next));
    await wait(400);
    const marked = await (await stage(tab)).$$eval('.is-edit-correct', (els) => els.map((e) => e.dataset.edit));
    check(marked.length === 1 && marked[0].includes(next.id), `one card is marked as correct (${marked})`);
    await shot(tab, 'cards-best');
    await typeIn(tab, `scenarios.${s1.id}.choices.${next.id}.outcome`, 'Test feedback for this card.');
    await typeIn(tab, `scenarios.${s1.id}.explanation`, 'Test reason.');
    check(await until(await stage(tab), () => document.body.innerText.includes('Test reason.')), 'the feedback shows on the game screen');
    check(await saved(tab), 'the draft is saved');
    await press(tab, 'Publish'); await tab.waitForSelector('.modal__footer'); await press(tab, 'Publish', '.modal__footer');
    check(await until(tab, () => document.body.innerText.includes('Published. New plays use this content.')), 'publish');
    await tab.done();

    const got = JSON.stringify((await api(app.students[0], 'GET', `/missions/${level.id}`)).body);
    check(!/"points"|"outcome"|"explanation"|Test feedback/.test(got), 'the student gets no points and no feedback');
    const play = await open(app.students[0], `/student/missions/${level.id}/play`);
    await play.waitForSelector('.mi__start', { timeout: 15000 });
    await play.evaluate(() => document.querySelector('.mi__start').click());
    for (const [s, title] of [[s1, next.title], [s2, top(s2).title]]) {
      for (let i = 0; i < 8 && !(await play.$('.sg--choose')); i += 1) { await play.evaluate(() => document.querySelector('.sg--dialogue .sg-next')?.click()); await wait(350); }
      await play.evaluate((t) => [...document.querySelectorAll('.sg-hand .dc')].find((c) => c.getAttribute('aria-label').includes(t)).click(), title);
      await play.waitForSelector('.sg-confirm', { timeout: 5000 });
      await play.evaluate(() => document.querySelector('.sg-confirm').click());
      const ok = await until(play, () => document.querySelector('.sg--outcome .sg-bubble.is-good .sg-why'));
      check(ok, `${s.id}: the right card gets good feedback`);
      if (s === s1) { check((await words(play)).includes('Test feedback for this card.') && (await words(play)).includes('Test reason.'), 'with the new texts'); await shot(play, 'cards-student'); }
      await play.evaluate(() => document.querySelector('.sg-why .sg-next').click());
      await wait(400);
    }
    await play.evaluate(() => [...document.querySelectorAll('.sg-final button')].at(-1).click());
    check(await until(play, () => document.querySelector('.mission-result')?.innerText.includes('100%') && document.body.innerText.includes('Test reason.')), 'the result screen: 100% and the reasons');
    await shot(play, 'cards-result');
    await play.done();
    await clean(level);
  },

  /** The farm: the name of a plot and the words of a control, in the editor and in the student's Guide. */
  async farm() {
    const level = levelOf(5, 1);
    await clean(level);
    const tab = await openEditor(app.admin, level);
    const { base } = (await api(app.admin, 'GET', `/missions/${level.id}/content`)).body;
    const plot = base.farm.plots[0];
    await showView(tab, 'Farm map');
    await typeIn(tab, `farm.plots.${plot.id}.name`, 'Test paddy');
    check(await until(await stage(tab), () => document.querySelector('.ipm-plots')?.innerText.includes('Test paddy')), 'the plot has its new name on the game screen');
    await showView(tab, 'Controls');
    const key = await tab.$eval('[data-field^="farm.words.controls."]', (e) => e.dataset.field);
    await typeIn(tab, key, 'Test words about this control.');
    const inFrame = await (await stage(tab)).$eval(`[data-edit="${key}"]`, (e) => e.innerText);
    check(inFrame === 'Test words about this control.', `the control has its new words (${inFrame})`);
    await shot(tab, 'farm-words');
    await showView(tab, 'Result screen');
    check(await until(await stage(tab), () => Boolean(document.querySelector('.is-edit-selected[data-edit="explanation"]'))), 'the result screen opens at its text');
    check(await saved(tab), 'the draft is saved');
    await press(tab, 'Publish'); await tab.waitForSelector('.modal__footer'); await press(tab, 'Publish', '.modal__footer');
    check(await until(tab, () => document.body.innerText.includes('Published. New plays use this content.')), 'publish');
    await tab.done();
    const play = await open(app.students[0], `/student/missions/${level.id}/play`);
    await play.waitForSelector('.mi__start', { timeout: 15000 });
    await play.evaluate(() => document.querySelector('.mi__start').click());
    await play.waitForSelector('.ipm-plots', { timeout: 15000 });
    check((await words(play)).includes('Test paddy'), 'the student sees the new name of the plot');
    await wait(800);
    await play.evaluate(() => { [...document.querySelectorAll('button')].find((b) => /^(Skip|Close)/i.test(b.innerText.trim()) && b.closest('[class*="coach"], [class*="tour"]'))?.click(); });
    await wait(400);
    await play.evaluate(() => document.querySelector('.ipm-tool--guide').click());
    check(await until(play, () => [...document.querySelectorAll('.ipm-guide details')].some((d) => d.textContent.includes('Test words about this control.'))), 'and the new words in the Guide');
    check(!(await play.$('[data-edit]')), 'the student page has no trace of the editor');
    await play.done();
    await clean(level);
  },

  /** G9: the admin adds a term to the approved list; an instructor cannot; without the permission the editor is locked. */
  async terms() {
    const level = levelOf(2, 2);
    await clean(level);
    const term = `Test blight ${Date.now() % 100000}`;
    const tab = await openEditor(app.admin, level);
    await showView(tab, 'Answer lists');
    const { base } = (await api(app.admin, 'GET', `/missions/${level.id}/content`)).body;
    const free = base.diseaseOptions.findIndex((d) => !base.plants.some((p) => p.diagnosis?.disease === d.id));
    const key = `diseaseOptions.${free}`;
    await openField(tab, key);
    await press(tab, 'Add a new disease to the list');
    await press(tab, 'Add to the list');
    check(await until(tab, () => document.querySelector('.mce-term [role="alert"]')?.innerText.includes('Write the name')), 'a term needs a name');
    await tab.type('.mce-term .input', term);
    await shot(tab, 'terms-new');
    await press(tab, 'Add to the list');
    check(await until(tab, (k, t) => { const s = document.querySelector(`[data-field="${k}"] select`); return s?.selectedOptions[0]?.textContent.includes(t); }, key, term), 'the new disease is in the list and chosen');
    check(await saved(tab), 'the draft with the new disease is saved');
    await tab.done();
    await clean(level);

    const me = (await api(app.teacher, 'GET', '/auth/me')).body.user;
    const give = async (permissions) => { const r = await api(app.admin, 'PUT', `/admin/instructors/${me._id}/permissions`, { permissions }); if (r.status >= 400) throw new Error(`permissions: ${r.status}`); };
    const all = (await api(app.admin, 'GET', '/admin/permissions')).body.presets.find((p) => p.key === 'standard').keys;
    try {
      await give(all);
      const own = await open(app.teacher, `/instructor/course-content/${level.moduleId}/mission/${level.id}`);
      await own.waitForSelector('.mce-view', { timeout: 20000 });
      await showView(own, 'Answer lists');
      await openField(own, key);
      check(!(await words(own)).includes('Add a new disease'), 'an instructor with the permission edits, but adds no terms');
      await own.done();
      await give(all.filter((k) => k !== 'editMissionContent'));
      const list = await open(app.teacher, `/instructor/course-content/${level.moduleId}?tab=mission`);
      await list.waitForSelector('.cc-mission', { timeout: 20000 });
      const text = await words(list);
      check(text.includes('ask the administrator for “Edit mission content”') && !text.includes('Edit content\n') && !(await list.$('.cc-mission a[href*="/mission/"]')), 'without the permission: the locked message and no Edit content button');
      await shot(list, 'terms-locked');
      await list.done();
      const direct = await open(app.teacher, `/instructor/course-content/${level.moduleId}/mission/${level.id}`);
      check(await until(direct, () => !document.querySelector('.mce') && /permission|administrator/i.test(document.body.innerText)), 'the address of the editor is locked too');
      await shot(direct, 'terms-direct');
      await direct.done();
    } finally {
      await give(all);
    }
  },

  /** G7: two people at once, History, Restore and Reset. */
  async versions() {
    const level = levelOf(4, 2);
    await clean(level);
    const a = await openEditor(app.admin, level);
    const b = await openEditor(app.admin, level);
    const publish = async (tab, title) => {
      await showView(tab, 'Start screen');
      await typeIn(tab, 'title', title);
      await saved(tab);
      await press(tab, 'Publish'); await tab.waitForSelector('.modal__footer'); await press(tab, 'Publish', '.modal__footer');
      return until(tab, () => document.body.innerText.includes('Published. New plays use this content.'));
    };
    const live = async () => (await api(app.students[0], 'GET', `/missions/${level.id}`)).body.scenarioData.title;
    const first = await live();
    check(await publish(a, 'First title') && (await live()) === 'First title', 'publish: students get the first title');
    // The other window still has the old version.
    await showView(b, 'Start screen');
    await typeIn(b, 'title', 'Second title');
    check(await until(b, () => document.querySelector('.mce-alert')?.innerText.includes('Keep mine')), 'the second person is told that the level changed');
    await shot(b, 'versions-conflict');
    await press(b, 'Keep mine');
    check(await saved(b), 'Keep mine saves the draft on top of the newest version');
    await press(b, 'Publish'); await b.waitForSelector('.modal__footer'); await press(b, 'Publish', '.modal__footer');
    check(await until(b, () => document.body.innerText.includes('Published. New plays use this content.')) && (await live()) === 'Second title', 'and it can be published');
    const older = (await api(app.admin, 'GET', `/missions/${level.id}/content/versions`)).body.filter((v) => !v.isCurrent)[0].versionNumber;
    await press(b, 'History');
    await b.waitForSelector('.mce-versions li', { timeout: 10000 });
    await wait(400);
    await shot(b, 'versions-history');
    await b.evaluate(() => [...document.querySelectorAll('.mce-versions button')][0].click());
    await wait(400);
    await b.evaluate(() => [...document.querySelectorAll('.modal__footer button')].at(-1).click());
    check(await until(b, (n) => document.body.innerText.includes(`Version ${n} is live again.`), older) && (await live()) === 'First title', 'Restore brings the older version back');
    await wait(600);
    await press(b, 'History');
    await b.waitForSelector('.mce-reset button', { timeout: 10000 });
    await b.click('.mce-reset button');
    await wait(400);
    await b.evaluate(() => [...document.querySelectorAll('.modal__footer button')].at(-1).click());
    check(await until(b, () => document.body.innerText.includes('The default content is live again.')) && (await live()) === first, 'Reset brings the default content back');
    await a.done();
    await b.done();
    await clean(level);
  },

  /** G11: the form on a phone, for a level of every module. */
  async phone() {
    for (const m of [...new Set(app.levels.map((l) => l.m))].sort()) {
      const tab = await openEditor(app.admin, levelOf(m, 1), '360x740');
      const views = await tab.$$eval('.mce-view', (n) => n.length);
      for (let i = 0; i < views; i += 1) {
        await tab.evaluate((n) => document.querySelectorAll('.mce-view')[n].click(), i);
        await wait(350);
        const r = await tab.evaluate(() => {
          const small = [...document.querySelectorAll('.mce button, .mce a, .mce select, .mce input:not([type="radio"]):not([type="checkbox"]):not([type="file"]), .mce .mce-option')]
            .filter((e) => e.getClientRects().length && e.getBoundingClientRect().height < 43.5).map((e) => (e.innerText || e.getAttribute('aria-label') || e.className).trim().slice(0, 40));
          const tiny = [...document.querySelectorAll('.mce *')].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && e.getClientRects().length && parseFloat(getComputedStyle(e).fontSize) < 14).map((e) => e.textContent.trim().slice(0, 40));
          return { small, tiny, wide: document.documentElement.scrollWidth - innerWidth, fields: document.querySelectorAll('.mce-list > li').length };
        });
        check(r.small.length === 0, `Module ${m} view ${i + 1}: controls under 44 px: ${r.small.slice(0, 3).join(' | ')}`);
        check(r.tiny.length === 0, `Module ${m} view ${i + 1}: text under 14 px: ${r.tiny.slice(0, 3).join(' | ')}`);
        check(r.wide <= 0, `Module ${m} view ${i + 1}: ${r.wide} px sideways scroll`);
        check(r.fields > 0, `Module ${m} view ${i + 1}: it has fields`);
      }
      // Scrolled to a field: the picture stays above it, small, with the part of that field in it, and the page does not jump.
      await tab.evaluate(() => { document.querySelectorAll('.mce-view')[1].click(); window.scrollTo(0, 0); });
      await wait(700);
      const key = await tab.evaluate(() => { const shown = new Set([...document.querySelector('.mce-stage iframe').contentDocument.querySelectorAll('[data-edit]')].map((e) => e.dataset.edit)); return [...document.querySelectorAll('.mce-list > li')].map((li) => li.dataset.field).filter((k) => shown.has(k)).at(-1); });
      await tab.evaluate((k) => { const f = document.querySelector(`[data-field="${k}"] :is(input, textarea, select, button)`); f.focus({ preventScroll: true }); document.querySelector(`[data-field="${k}"]`).scrollIntoView({ block: 'end' }); }, key);
      await wait(700);
      await until(tab, () => { const box = document.querySelector('.mce-stage'); return !box.classList.contains('is-small') || box.getBoundingClientRect().height <= innerHeight * 0.26; });
      const s = await tab.evaluate((k) => {
        const box = document.querySelector('.mce-stage').getBoundingClientRect(); const frame = document.querySelector('.mce-stage iframe'); const part = frame.contentDocument.querySelector(`[data-edit="${CSS.escape(k)}"]`)?.getBoundingClientRect(); const y = part ? part.top + part.height / 2 + frame.getBoundingClientRect().top : -1;
        return { small: document.querySelector('.mce-stage').classList.contains('is-small'), share: box.height / innerHeight, seen: y >= box.top && y <= box.bottom, field: document.querySelector(`[data-field="${k}"]`).getBoundingClientRect().bottom <= innerHeight + 1, y: scrollY };
      }, key);
      if (s.y > 420) check(s.small && s.share <= 0.26 && s.seen && s.field, `Module ${m}: the small picture above the field ${key} (${JSON.stringify(s)})`);
      await shot(tab, `phone-m${m}`);
      await tab.done();
    }
  },
};

const t0 = Date.now();
await makePhotos();
try {
  // Parts that do not touch the same level run side by side.
  const names = Object.keys(parts).filter((n) => !only || only.includes(n));
  await Promise.all(names.map(async (name) => {
    try { await parts[name](); } catch (err) { check(false, `${name}: ${err.message.slice(0, 300)}`); }
  }));
} finally {
  for (const f of Object.values(files)) fs.rmSync(f, { force: true });
  await browser.close();
  await app.close();
}
console.log(`${problems.length === 0 ? 'PASS' : 'FAIL'}: ${checks} checks, ${problems.length} problem(s), ${Math.round((Date.now() - t0) / 1000)} s`);
process.exit(problems.length ? 1 : 0);
