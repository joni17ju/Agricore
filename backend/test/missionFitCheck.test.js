/**
 * check:mission-fit finds what it should: a small mission page with one known
 * problem per check, and a tidy page with none (quality pass E1 and E2). Also
 * A1: no text in a mission screen is shortened with "...".
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { CHROME, FRONTEND } from '../scripts/check-responsive.js';
import { fitChecks } from '../scripts/lib/missionFitChecks.js';

const BASE = `<!doctype html><style>
  * { box-sizing: border-box; }
  body { margin: 0; font: 16px sans-serif; }
  .mission-page { display: flex; flex-direction: column; height: 100vh; overflow: hidden; }
  .mission-topbar { height: 50px; }
  .mission-main { position: relative; flex: 1; min-height: 0; overflow: hidden; }
  .stage { height: 300px; }
  button { min-width: 48px; min-height: 48px; font: inherit; }
</style>`;
const page = (inside, bar = '') => `${BASE}<div class="mission-page"><header class="mission-topbar" style="${bar}">Level 1</header><main class="mission-main"><div class="stage">Farm</div>${inside}</main></div>`;

describe('check:mission-fit', { skip: !CHROME && 'Chrome was not found' }, () => {
  let browser;
  before(async () => {
    const puppeteer = createRequire(path.join(FRONTEND, 'package.json'))('puppeteer-core');
    browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
  });
  after(async () => { await browser?.close(); });

  const run = async (html, options = {}) => {
    const tab = await browser.newPage();
    await tab.setViewport({ width: 360, height: 740 });
    await tab.setContent(html);
    const found = await tab.evaluate(fitChecks, { stageSel: '.stage', panelSel: '.panel', phone: true, ...options });
    await tab.close();
    return found;
  };
  const checks = (found) => [...new Set(found.problems.map((p) => p.check))].sort();

  test('a tidy page has no problems, and the size of the work area is reported', async () => {
    const found = await run(page('<button>Scout</button><div class="panel">Objectives</div>'));
    assert.deepEqual(found.problems, []);
    assert.deepEqual([found.stage.w, found.stage.h], [360, 300]);
  });

  test('each known problem is found', async () => {
    const cases = {
      header: page('', 'height:64px'),
      'small tap': page('<button style="min-width:0;min-height:0;width:40px;height:30px;padding:0">A</button>'),
      'small text': page('<p style="font-size:12px">Tiny words</p>'),
      panels: page('<div class="panel">Journal</div><div class="panel">Requests</div>'),
    };
    for (const [name, html] of Object.entries(cases)) assert.deepEqual(checks(await run(html)), [name], name);
    const finds = async (name, html) => assert.ok(checks(await run(html)).includes(name), name);
    await finds('scroll', page('').replace('height: 100vh; overflow: hidden', 'height: 900px'));
    await finds('outside', page('<button style="position:fixed;left:20px;top:710px">Late</button>'));
    await finds('cut', page('<p style="width:90px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">A long description of the level</p>'));
    await finds('covered', page('<button style="position:absolute;left:10px;top:310px">Under</button><div style="position:absolute;left:0;top:300px;width:200px;height:90px;background:#fff"></div>'));
    await finds('text covered', page('<p style="margin:0">These words tell what to do next</p><button style="position:absolute;left:0;top:296px;width:300px">Photo</button>'));
  });

  test('text inside a panel that scrolls is fine', async () => {
    const found = await run(page(`<div class="panel" style="height:80px;overflow:auto">${'<p>One more line to read</p>'.repeat(12)}</div>`));
    assert.deepEqual(found.problems, []);
  });
});

test('no text in the mission screens is shortened with "..."', () => {
  const root = path.join(FRONTEND, 'src/components');
  const files = ['missions', 'missions3d'].flatMap((dir) => fs.readdirSync(path.join(root, dir), { recursive: true }).filter((f) => /\.(css|jsx)$/.test(f)).map((f) => path.join(root, dir, f)));
  assert.ok(files.length > 30);
  const found = files.filter((f) => /text-overflow:\s*ellipsis|line-clamp:\s*\d|textOverflow/.test(fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''))).map((f) => path.relative(root, f));
  assert.deepEqual(found, []);
  assert.doesNotMatch(fs.readFileSync(path.join(root, 'student/missions.css'), 'utf8'), /text-overflow:\s*ellipsis|line-clamp:\s*\d/, 'the Missions page');
});
