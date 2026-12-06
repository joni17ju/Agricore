/**
 * The end-of-level buttons are visible and readable for every module.
 *
 * The real components (MissionResult, LevelActions, ExitDialog) are rendered
 * to HTML with the frontend's own bundler, placed in each place they appear
 * (the result screen, the Plant Clinic footer, the Module 4 labelling tray,
 * the exit dialog) with the app's real CSS, and opened in headless Chrome at
 * 320, 390 and 1366 px. The CSS is loaded in BOTH orders of the two button
 * stylesheets: the white "Next" button happened when labelling.css loaded
 * after levelActions.css (an undefined colour variable gave white text on a
 * white button). For every button: opacity 1, not covered at its centre,
 * text contrast at least 4.5:1, at least 44 px high.
 * Skipped when Chrome is not installed.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { after, before, describe, test } from 'node:test';

const FRONTEND = fs.realpathSync.native(path.resolve(new URL('../../frontend', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')));
const CHROME = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => p && fs.existsSync(p));
const css = (rel) => fs.readFileSync(path.join(FRONTEND, 'src', rel), 'utf8');
const BASE = ['styles/tokens.css', 'styles/base.css', 'styles/animations.css', 'components/common/common.css', 'components/missions/missions.css', 'components/missions/mission-phone.css', 'components/missions/clinic/clinic.css', 'components/missions/exit/exit.css', 'styles/touch.css'];
const BUTTONS = ['components/missions/labelling/levelActions.css', 'components/missions/labelling/labelling.css'];

let render;
let browser;

before(async () => {
  if (!CHROME) return;
  const { build } = await import(pathToFileURL(path.join(FRONTEND, 'node_modules/rolldown/dist/index.mjs')).href);
  const dir = path.join(FRONTEND, 'node_modules/.cache/agricore-tests');
  fs.mkdirSync(dir, { recursive: true });
  const entry = path.join(dir, 'level-buttons-entry.jsx');
  fs.writeFileSync(entry, `import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import MissionResult from '../../../src/components/missions/MissionResult.jsx';
import LevelActions from '../../../src/components/missions/labelling/LevelActions.jsx';
import ExitDialog from '../../../src/components/missions/exit/ExitDialog.jsx';
const noop = () => {};
export function render(kind, props) {
  if (kind === 'result') return renderToString(<MemoryRouter><MissionResult {...props} onRetry={noop} /></MemoryRouter>);
  if (kind === 'actions') return renderToString(<MemoryRouter><LevelActions {...props} onRetry={noop} /></MemoryRouter>);
  return renderToString(<ExitDialog saved onStay={noop} onLeave={noop} />);
}
`);
  const out = path.join(os.tmpdir(), `agricore-level-buttons-${process.pid}.mjs`);
  await build({
    input: entry,
    platform: 'node',
    logLevel: 'silent',
    moduleTypes: { '.css': 'empty', '.png': 'empty', '.svg': 'empty', '.webp': 'empty', '.jpg': 'empty' },
    transform: { define: { 'import.meta.env.DEV': 'false', 'import.meta.env.VITE_API_URL': '""', 'process.env.NODE_ENV': '"production"' } },
    output: { file: out, format: 'esm', codeSplitting: false },
  });
  ({ render } = await import(pathToFileURL(out).href));
  fs.rmSync(out, { force: true });
  const puppeteer = createRequire(path.join(FRONTEND, 'package.json'))('puppeteer-core');
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
});
after(async () => browser?.close());

const levelEnd = (kind) => ({
  pass: { passed: true, primary: 'next', isLast: false, mapPath: '/', next: { position: 2, title: 'Protect the Harvest', label: 'Next level: Protect the Harvest', to: '/', enabled: true, reason: null }, finish: null, continueModule: null, backToModules: null, secondary: { label: 'Back to module missions', to: '/' } },
  fail: { passed: false, primary: 'retry', isLast: false, mapPath: '/', next: { position: 2, title: 'Protect the Harvest', label: 'Next level: Protect the Harvest', to: '/', enabled: false, reason: 'Score 70 or more to unlock level 2.' }, finish: null, continueModule: null, backToModules: null, secondary: { label: 'Back to module missions', to: '/' } },
  last: { passed: true, primary: 'finish', isLast: true, mapPath: '/', next: null, finish: { label: 'Finish module', to: '/', state: {} }, continueModule: { label: 'Continue to Module 2: Plant Pathology', to: '/' }, backToModules: null, secondary: { label: 'Back to module missions', to: '/' } },
}[kind]);
const result = (kind, breakdown) => ({ isPassed: kind !== 'fail', score: kind === 'fail' ? 40 : 90, xpEarned: kind === 'fail' ? 0 : 120, totalXP: 1200, level: { level: 5, progressPercent: 40 }, leveledUp: false, newBadges: [], unlockedLessons: [], unlockedModule: null, moduleCleared: kind === 'last', rankBefore: null, rankAfter: null, breakdown, levelEnd: levelEnd(kind), lessonNext: null, nextStep: null });

// Each module's game and where its end-of-level buttons appear.
const MODULES = [
  { name: 'Module 1 scenario', gameType: 'decision-making', data: { title: 'Food Security', scenarios: [] }, breakdown: { results: [] } },
  { name: 'Module 2 Plant Clinic', gameType: 'plant-clinic', data: { title: 'Clinic', plants: [], requests: [] }, breakdown: { clinic: true, requests: [], review: [], parts: {}, marks: {} }, wrap: ['<div class="pcp"><div class="pcp__foot">', '</div></div>'] },
  { name: 'Module 3 Bug Lab', gameType: 'matching', data: { title: 'Match', columns: [], target: { name: 'Pest' } }, breakdown: { results: [], timeBonus: 0 } },
  { name: 'Module 4 labelling', gameType: 'photo-labelling', data: { title: 'Photos', rounds: [] }, breakdown: { rounds: [] }, wrap: ['<div class="lab-board is-final"><div class="lab-foot"><div class="lab-foot__left"></div><div class="lab-tray"><div class="lab-final is-passed">', '</div></div><div class="lab-foot__right"></div></div></div>'] },
  { name: 'Module 4 drag and drop', gameType: 'drag-and-drop', data: { title: 'Weeds', rounds: [] }, breakdown: { rounds: [] } },
  { name: 'Module 5 IPM farm', gameType: 'ipm-farm', data: { title: 'Farm' }, breakdown: {} },
];

function page(body, order) {
  const sheets = [...BASE, ...(order === 'labelling-last' ? BUTTONS : [...BUTTONS].reverse())].map((f) => `<style>${css(f)}</style>`).join('\n');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${sheets}</head><body><main class="mission-page"><div class="mission-main">${body}</div></main></body></html>`;
}

/** Every button in `selector`: its colours on what is really behind it, opacity, and what is on top at its centre. */
async function measure(html, width, selector) {
  const tab = await browser.newPage();
  try {
    await tab.setViewport({ width, height: width < 800 ? 740 : 900 });
    await tab.setContent(html, { waitUntil: 'load' });
    await new Promise((r) => setTimeout(r, 1300)); // entrance animations finish
    return await tab.evaluate((sel) => {
      const rgba = (s) => { const m = s.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0, 0]; return { r: m[0], g: m[1], b: m[2], a: m[3] ?? 1 }; };
      const over = (top, under) => ({ r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a), b: top.b * top.a + under.b * (1 - top.a), a: 1 });
      const lum = ({ r, g, b }) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
      const behind = (el) => {
        const layers = [];
        for (let e = el; e; e = e.parentElement) {
          const cs = getComputedStyle(e);
          const c = rgba(cs.backgroundColor);
          if (cs.backgroundImage !== 'none' && c.a === 0) return { gradientOnly: e.className };
          if (c.a > 0) layers.push(c);
          if (c.a === 1) break;
        }
        return layers.reverse().reduce((acc, c) => over(c, acc), { r: 255, g: 255, b: 255, a: 1 });
      };
      return [...document.querySelectorAll(sel)].map((b) => {
        b.scrollIntoView({ block: 'center' });
        const r = b.getBoundingClientRect();
        const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        let opacity = 1;
        for (let e = b; e; e = e.parentElement) opacity *= Number(getComputedStyle(e).opacity);
        const bg = behind(b);
        const fg = rgba(getComputedStyle(b).color);
        const ratio = bg.gradientOnly ? 0 : ((a, c) => (Math.max(a, c) + 0.05) / (Math.min(a, c) + 0.05))(lum(over(fg, bg)), lum(bg));
        return { text: b.textContent.trim(), opacity, covered: top && !b.contains(top) ? `${top.tagName}.${top.className}` : '', ratio: Math.round(ratio * 100) / 100, gradientOnly: bg.gradientOnly ?? null, height: Math.round(r.height), overflowX: b.scrollWidth > b.clientWidth + 1 };
      });
    }, selector);
  } finally {
    await tab.close();
  }
}

const check = (rows, where) => {
  assert.ok(rows.length > 0, `${where}: buttons rendered`);
  for (const b of rows) {
    const at = `${where}: "${b.text}"`;
    assert.equal(b.gradientOnly, null, `${at} has a solid background colour`);
    assert.equal(b.opacity, 1, `${at} is fully visible`);
    assert.equal(b.covered, '', `${at} is not covered`);
    assert.ok(b.ratio >= 4.5, `${at} text contrast ${b.ratio}:1`);
    assert.ok(b.height >= 44, `${at} is ${b.height} px high`);
    assert.equal(b.overflowX, false, `${at} text fits inside the button`);
  }
};

describe('end-of-level buttons are visible and readable', { skip: CHROME ? false : 'Chrome is not installed' }, () => {
  for (const m of MODULES) {
    test(`${m.name}: pass, fail and last level, at 320, 390 and 1366 px, in both stylesheet orders`, async () => {
      for (const kind of ['pass', 'fail', 'last']) {
        const props = { result: result(kind, m.breakdown), answers: {}, mission: { _id: 'x1', levelNumber: 1, maxXP: 150, gameType: m.gameType, scenarioData: m.data }, module: { _id: 'm1', moduleNumber: 1, title: 'Intro', gameType: m.gameType } };
        const body = m.wrap ? `${m.wrap[0]}${render('actions', { result: props.result })}${m.wrap[1]}` : render('result', props);
        for (const order of ['labelling-last', 'labelling-first']) {
          for (const width of [320, 390, 1366]) check(await measure(page(body, order), width, '.lab-act'), `${m.name} ${kind} ${width}px ${order}`);
        }
      }
    });
  }

  test('the exit dialog buttons, at 320, 390 and 1366 px', async () => {
    for (const width of [320, 390, 1366]) check(await measure(page(render('exit'), 'labelling-last'), width, '.exit-dialog__actions button'), `exit dialog ${width}px`);
  });
});
