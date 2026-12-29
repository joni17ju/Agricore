/**
 * Every mission level on every device: one screen, nothing cut, nothing tiny.
 *
 *   npm run check:mission-fit                              all levels, all seven sizes
 *   npm run check:mission-fit -- --levels 2.1,m5           some levels (module.level) or a whole module
 *   npm run check:mission-fit -- --viewports 360x740
 *   npm run check:mission-fit -- --shots                   also save a picture of every state
 *   npm run check:mission-fit -- --reuse-build             skip the frontend build
 *   npm run check:mission-fit -- --app file.json           use an app that already runs on this computer
 *   npm run check:mission-fit -- --report file.json        write the report somewhere else (runs side by side)
 *
 * Nothing touches the live site or a real account: the app runs on this
 * computer with an in-memory database (see check-responsive.js) and test
 * students.
 *
 * For each level and size the script opens the intro and starts the level,
 * then presses each tool, opens each panel and plays on (lib/missionFitPlay.js).
 * In every state it runs lib/missionFitChecks.js. It fails when
 *
 *   - the page scrolls, down or sideways (panels inside a game may scroll);
 *   - a button or field is under 44 px, covered, cut or outside the screen;
 *   - text is under 14 px, shortened, cut or outside the screen;
 *   - the bar at the top is over 56 px;
 *   - at 360x740 more than one side panel shows beside the main work area;
 *   - the work area changes size when a tool is pressed.
 *
 * Writes reports/mission-fit.json. Exits 1 when anything fails.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CHROME, FRONTEND, REPORTS, buildFrontend, serveBuild, startApp, wait } from './check-responsive.js';
import { fitChecks } from './lib/missionFitChecks.js';
import { GAMES, playLevel } from './lib/missionFitPlay.js';

const BACKEND = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const FIT_VIEWPORTS = ['360x740', '412x915', '740x360', '768x1024', '1024x768', '1366x768', '1366x600'];

const arg = (name) => { const at = process.argv.indexOf(`--${name}`); return at > -1 ? process.argv[at + 1] : undefined; };
const has = (name) => process.argv.includes(`--${name}`);

/** The app with the levels of the live site and a row of test students. */
async function ownApp() {
  const app = await startApp();
  const uri = process.env.MONGODB_URI;
  if (!/^mongodb:\/\/(127\.0\.0\.1|localhost)/.test(uri)) throw new Error(`Refusing to use ${uri}`);
  const run = (file) => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [file, '--apply'], { cwd: BACKEND, stdio: 'ignore', env: { ...process.env, MONGODB_URI: uri, DOTENV_CONFIG_PATH: path.join(os.tmpdir(), 'agricore-no-env') } });
    child.on('exit', (code) => (code ? reject(new Error(`${file} failed`)) : resolve()));
  });
  await run('scripts/install-photo-labelling.js');
  await run('scripts/install-ipm-farm-missions.js');
  const { issueToken } = await import('../middleware/auth.js');
  const { models } = app;
  const base = await models.User.findOne({ role: 'student', status: 'active' }).lean();
  const tokens = [];
  const progress = await models.Progress?.find({ studentId: base._id }).lean() ?? [];
  // A student may start 40 levels in 5 minutes, so the work is shared by many.
  for (let i = 0; i < 40; i += 1) {
    const { _id, ...rest } = base;
    const user = await models.User.create({ ...rest, email: `fit${i}@example.test`, studentNumber: `2026-${8000 + i}`, schoolId: `2026-${8000 + i}`, firstName: 'Test', lastName: `Student${i}` });
    if (progress.length) await models.Progress.insertMany(progress.map(({ _id: old, ...p }) => ({ ...p, studentId: user._id })));
    tokens.push(issueToken(user));
  }
  const [modules, lessons, missions] = await Promise.all([models.Module.find().lean(), models.Lesson.find().lean(), models.Mission.find({ isPublished: { $ne: false } }).lean()]);
  await openEveryLevel(models, tokens.length, missions);
  await buildFrontend(app.apiUrl);
  const server = await serveBuild(app.web);
  return {
    info: {
      web: `http://127.0.0.1:${app.web}`,
      tokens,
      missions: missions.map((m) => {
        const mod = modules.find((x) => String(x._id) === String(lessons.find((l) => String(l._id) === String(m.lessonId))?.moduleId));
        return { id: String(m._id), title: m.scenarioData?.title, level: m.levelNumber, m: mod?.moduleNumber };
      }).filter((m) => m.m).sort((a, b) => a.m - b.m || a.level - b.level),
    },
    async stop() {
      server.close();
      app.api.close();
      await app.mongoose.disconnect();
      await app.mongo.stop();
    },
  };
}

/** Levels are locked behind each other: give the test students a pass on every level. */
async function openEveryLevel(models, count, missions) {
  const students = await models.User.find({ email: /^fit\d+@example\.test$/ }).limit(count).lean();
  const now = new Date();
  await models.MissionAttempt.insertMany(students.flatMap((s) => missions.map((m) => ({
    studentId: s._id, missionId: m._id, lessonId: m.lessonId, status: 'submitted', isPassed: true, score: 80, bestScore: 80, xpEarned: 0, attemptNumber: 1, startedAt: now, submittedAt: now, completedAt: now, timeSpentSeconds: 60,
  }))), { ordered: false }).catch(() => {});
  const lessons = await models.Lesson.find().lean();
  await models.Progress.deleteMany({ studentId: { $in: students.map((s) => s._id) } });
  await models.Progress.insertMany(students.flatMap((s) => lessons.map((l) => ({ studentId: s._id, lessonId: l._id, moduleId: l.moduleId, status: 'completed', isCompleted: true, completedAt: now, percent: 100 }))), { ordered: false }).catch(() => {});
}

export const pickLevels = (missions, spec) => missions
  .map((m, i) => ({ ...m, key: `${m.m}.${missions.filter((x, j) => x.m === m.m && j <= i).length}` }))
  .filter((m) => !spec || spec.split(',').some((s) => s === `m${m.m}` || s === m.key));

async function main() {
  if (!CHROME) throw new Error('Chrome was not found (set CHROME_PATH).');
  const viewports = arg('viewports')?.split(',') ?? FIT_VIEWPORTS;
  const started = Date.now();
  const external = arg('app');
  const app = external ? { info: JSON.parse(fs.readFileSync(external, 'utf8')), stop: async () => {} } : await ownApp();
  const { info } = app;
  if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(info.web)) throw new Error('Only an app on this computer can be checked.');
  const tokens = info.tokens.map((t) => t.token ?? t);
  const levels = pickLevels(info.missions, arg('levels'));
  const shots = has('shots') ? path.resolve(arg('out') ?? path.join(REPORTS, 'mission-fit')) : null;
  if (shots) fs.mkdirSync(shots, { recursive: true });
  const puppeteer = createRequire(path.join(FRONTEND, 'package.json'))('puppeteer-core');
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--hide-scrollbars', '--mute-audio'] });
  const failures = [];
  const states = {};
  let user = Number(arg('user') ?? 0);
  const jobs = levels.flatMap((level) => viewports.map((vp) => ({ level, vp })));
  const work = async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      const { level, vp } = job;
      const [width, height] = vp.split('x').map(Number);
      const context = await browser.createBrowserContext();
      const tab = await context.newPage();
      const touch = width < 1024 || height <= 520;
      await tab.setViewport({ width, height, deviceScaleFactor: 1, isMobile: touch, hasTouch: touch });
      await tab.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
      const token = tokens[(user++) % tokens.length];
      await tab.evaluateOnNewDocument((t) => { localStorage.setItem('agricore.token', t); }, token);
      const game = GAMES[level.m];
      let stage = null;
      const seen = [];
      const check = async (state, { keepStage = false, reading = false, newStage = false } = {}) => {
        await wait(250);
        const r = await tab.evaluate(fitChecks, { ...game, reading, phone: vp === '360x740' });
        seen.push(state);
        for (const p of r.problems) failures.push({ level: level.key, viewport: vp, state, ...p });
        if (newStage || !stage) stage = r.stage;
        else if (keepStage && r.stage && (Math.abs(r.stage.w - stage.w) > 1 || Math.abs(r.stage.h - stage.h) > 1)) failures.push({ level: level.key, viewport: vp, state, check: 'stage size', detail: `${stage.w}x${stage.h} became ${r.stage.w}x${r.stage.h}` });
        if (shots) await tab.screenshot({ path: path.join(shots, `${vp}__${level.key}__${String(seen.length).padStart(2, '0')}-${state.replace(/[^a-z0-9]+/gi, '-')}.png`) });
      };
      try {
        await tab.goto(`${info.web}/student/missions/${level.id}/play`, { waitUntil: 'load', timeout: 60000 });
        await playLevel({ tab, level, width, height, check, wait, api: info.api, token });
      } catch (err) {
        // On a busy computer a walk can lose its place: play the level once more before it counts.
        if (!job.again) jobs.push({ ...job, again: true });
        else failures.push({ level: level.key, viewport: vp, state: seen.at(-1) ?? 'open', check: 'stopped', detail: String(err.message).split('\n')[0].slice(0, 400) });
      }
      states[`${level.key} ${vp}`] = seen;
      await context.close();
    }
  };
  await Promise.all(Array.from({ length: Number(arg('parallel') ?? 3) }, work));
  await browser.close();
  await app.stop();

  fs.mkdirSync(REPORTS, { recursive: true });
  fs.writeFileSync(path.resolve(arg('report') ?? path.join(REPORTS, 'mission-fit.json')), JSON.stringify({ viewports, levels: levels.map((l) => l.key), states, failures }, null, 1));
  const groups = new Map();
  for (const f of failures) {
    const key = `M${f.level.split('.')[0]} ${f.check}: ${f.detail.replace(/ "[^"]*"/, '').replace(/[\d.]+/g, '#')}`;
    const g = groups.get(key) ?? { n: 0, first: f, vps: new Set(), states: new Set(), levels: new Set() };
    g.n += 1; g.vps.add(f.viewport); g.states.add(f.state); g.levels.add(f.level);
    groups.set(key, g);
  }
  for (const [, g] of [...groups].sort((a, b) => a[0].localeCompare(b[0]))) {
    console.log(`  M${g.first.level.split('.')[0]} ${g.first.check}: ${g.first.detail}\n      x${g.n} · levels ${[...g.levels].sort().join(' ')} · ${[...g.vps].join(' ')} · ${[...g.states].slice(0, 5).join(', ')}`);
  }
  const total = Object.values(states).reduce((n, s) => n + s.length, 0);
  console.log(`\n${levels.length} levels x ${viewports.length} sizes, ${total} screens, ${Math.round((Date.now() - started) / 1000)} s: ${failures.length ? `${failures.length} problems` : 'everything fits'}.`);
  process.exitCode = failures.length ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((err) => { console.error(err); process.exit(1); });
