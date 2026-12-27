/**
 * The Leaderboard podium and list in a real browser: 0, 1, 2, 3 and many students, the open
 * spots, the student's own row (green ring, You chip), names as first name and last initial,
 * and no emails anywhere.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { after, before, describe, test } from 'node:test';

const FRONTEND = fs.realpathSync.native(path.resolve(new URL('../../frontend', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')));
const CHROME = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium']
  .find((p) => p && fs.existsSync(p));

const ENTRY = `import { createRoot } from 'react-dom/client';
import { LeaderboardTable, Podium } from '../../../src/components/leaderboard/Leaderboard.jsx';
window.__mount = (rows, me) => createRoot(document.getElementById('root')).render(
  <div className="lb-page"><Podium rows={rows} highlightId={me} /><LeaderboardTable rows={rows} highlightId={me} /></div>,
);
`;

let browser;
let bundle;
let styles;

before(async () => {
  if (!CHROME) return;
  const { build } = await import(pathToFileURL(path.join(FRONTEND, 'node_modules/rolldown/dist/index.mjs')).href);
  const dir = path.join(FRONTEND, 'node_modules/.cache/agricore-tests');
  fs.mkdirSync(dir, { recursive: true });
  const entry = path.join(dir, 'leaderboard-entry.jsx');
  fs.writeFileSync(entry, ENTRY);
  const out = path.join(os.tmpdir(), `agricore-leaderboard-${process.pid}.js`);
  await build({
    input: entry,
    platform: 'browser',
    logLevel: 'silent',
    moduleTypes: { '.css': 'empty', '.png': 'empty', '.svg': 'empty', '.webp': 'empty', '.jpg': 'empty' },
    transform: { define: { 'import.meta.env.DEV': 'false', 'process.env.NODE_ENV': '"production"' } },
    output: { file: out, format: 'iife', codeSplitting: false },
  });
  bundle = fs.readFileSync(out, 'utf8');
  fs.rmSync(out, { force: true });
  fs.rmSync(entry, { force: true });
  styles = ['src/styles/tokens.css', 'src/styles/base.css', 'src/components/common/common.css', 'src/components/leaderboard/leaderboard.css']
    .map((f) => fs.readFileSync(path.join(FRONTEND, f), 'utf8')).join('\n');
  const puppeteer = createRequire(path.join(FRONTEND, 'package.json'))('puppeteer-core');
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
});
after(async () => { await browser?.close(); });

const rowsOf = (n) => Array.from({ length: n }, (_, i) => ({
  rank: i + 1, xp: 1000 - i * 50, level: 3, rankChange: 0,
  student: { _id: `s${i + 1}`, firstName: `Name${i + 1}`, lastName: `Family${i + 1}`, avatarUrl: null, badgeCount: i },
}));

async function render(rows, me = 's2', width = 1366) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewport({ width, height: 900 });
  await page.setContent('<!doctype html><html><body><div id="root"></div></body></html>');
  await page.addStyleTag({ content: styles });
  await page.addScriptTag({ content: bundle });
  await page.evaluate((r, m) => window.__mount(r, m), rows, me);
  return { page, errors };
}

describe('the Leaderboard podium and list', { skip: !CHROME && 'Chrome is not installed' }, () => {
  test('0, 1, 2, 3 and many students: filled places, open spots for the rest, 2 1 3 order', async () => {
    for (const n of [0, 1, 2, 3, 12]) {
      const { page, errors } = await render(rowsOf(n));
      const view = await page.evaluate(() => ({
        podium: Boolean(document.querySelector('.podium')),
        slots: [...document.querySelectorAll('.podium__slot')].map((s) => (s.classList.contains('is-empty') ? 'open' : s.querySelector('.podium__name').textContent)),
        medals: document.querySelectorAll('.podium .lb-medal').length,
        trophy: Boolean(document.querySelector('.podium__slot--1 .trophy-emblem')),
        rows: document.querySelectorAll('.leaderboard-table__row').length,
      }));
      if (n === 0) {
        assert.equal(view.podium, false, 'no podium with no students');
      } else {
        const name = (i) => `Name${i} F.`;
        const expected = [n >= 2 ? name(2) : 'open', name(1), n >= 3 ? name(3) : 'open'];
        assert.deepEqual(view.slots, expected, `${n} students`);
        assert.equal(view.medals, Math.min(n, 3));
        assert.ok(view.trophy, 'a trophy over first place');
      }
      assert.equal(view.rows, n);
      assert.deepEqual(errors, []);
      await page.close();
    }
  });

  test('the student\'s own row has the green ring and a You chip; names are first name and last initial', async () => {
    for (const width of [1366, 360]) {
      const { page } = await render(rowsOf(5), 's4', width);
      const mine = await page.evaluate(() => {
        const row = document.querySelector('.leaderboard-table__row.is-me');
        return { count: document.querySelectorAll('.leaderboard-table__row.is-me').length, name: row.querySelector('.cell-user__name').textContent, you: row.querySelector('.lb-you')?.textContent, ring: getComputedStyle(row).boxShadow !== 'none' };
      });
      assert.deepEqual(mine, { count: 1, name: 'Name4 F.', you: 'You', ring: true });
      const text = await page.evaluate(() => document.body.innerText);
      assert.ok(!/Family\d/.test(text), 'no full last names');
      assert.ok(!/@/.test(text), 'no emails');
      assert.ok(!/[\u2013\u2014]/.test(text), 'no long dashes');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `no sideways scroll at ${width}px`);
      await page.close();
    }
  });

  test('the leaderboard API sends no emails or account details', () => {
    const src = fs.readFileSync(new URL('../controllers/leaderboard.controller.js', import.meta.url), 'utf8');
    assert.match(src, /\.select\('firstName lastName avatarUrl earnedBadges'\)/);
    assert.ok(!/email/.test(src.replace(/No emails/g, '')), 'no email field is read or sent');
  });

  test('outside art for the leaderboard is listed for the Photo credits page (none is used)', () => {
    const art = fs.readFileSync(path.join(FRONTEND, 'src/components/leaderboard/leaderboardArt.js'), 'utf8');
    assert.match(art, /export const LEADERBOARD_ART = Object\.freeze\(\[\]\);/);
    assert.ok(!fs.existsSync(path.join(FRONTEND, 'src/assets/leaderboard')) || fs.readdirSync(path.join(FRONTEND, 'src/assets/leaderboard')).length === 0);
  });
});
