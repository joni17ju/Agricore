/**
 * The home page hero's animated devices (frontend/src/components/landing):
 * - rendered for real (the React component, built with the frontend's own
 *   bundler and rendered to HTML): three devices, each with its scene;
 * - with no motion allowed (the server, like reduced motion) it is the still,
 *   final frame of every scene;
 * - only made-up demo data, nothing read from an account or the API;
 * - below 640 px only the laptop and the phone show;
 * - motion uses transform and opacity only, stops for reduced motion and
 *   pauses off screen;
 * - no long dashes, and one text alternative for screen readers.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { before, describe, test } from 'node:test';
import { findDashes } from '../scripts/lib/dashScan.js';

const FRONTEND = fs.realpathSync.native(path.resolve(new URL('../../frontend', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')));
const LANDING = path.join(FRONTEND, 'src/components/landing');
const read = (rel) => fs.readFileSync(path.join(FRONTEND, rel), 'utf8');
let html;

before(async () => {
  const { build } = await import(pathToFileURL(path.join(FRONTEND, 'node_modules/rolldown/dist/index.mjs')).href);
  const dir = path.join(FRONTEND, 'node_modules/.cache/agricore-tests');
  fs.mkdirSync(dir, { recursive: true });
  const entry = path.join(dir, 'hero-devices-entry.jsx');
  fs.writeFileSync(entry, `import { renderToString } from 'react-dom/server';
import HeroDevices from '../../../src/components/landing/HeroDevices.jsx';
export const render = () => renderToString(<HeroDevices />);
`);
  const out = path.join(os.tmpdir(), `agricore-hero-devices-${process.pid}.mjs`);
  await build({
    input: entry,
    platform: 'node',
    logLevel: 'silent',
    moduleTypes: { '.css': 'empty', '.png': 'empty', '.svg': 'empty', '.webp': 'empty', '.jpg': 'empty' },
    transform: { define: { 'import.meta.env.DEV': 'false', 'import.meta.env.VITE_API_URL': '""', 'process.env.NODE_ENV': '"production"' } },
    output: { file: out, format: 'esm', codeSplitting: false },
  });
  html = (await import(pathToFileURL(out).href)).render();
  fs.rmSync(out, { force: true });
});

const text = () => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ');

describe('hero devices', () => {
  test('three devices: the dashboard on the laptop, Bug Lab on the phone, rewards on the tablet', () => {
    for (const d of ['laptop', 'tablet', 'phone']) assert.equal(html.split(`device device--${d}`).length - 1, 1, d);
    assert.match(html, /class="device-stack[^"]*"[^>]*aria-hidden="true"/, 'the devices are hidden from screen readers');
    assert.match(text(), /Good morning!.*Total XP.*Current Module.*Achievements.*Leaderboard/);
    assert.match(text(), /Field Card.*Which order is it\?.*Keyed out!/);
    assert.match(html, /src="\/images\/entomology\/module-3\/thumbs\/rice-bug\.webp"/);
    assert.match(text(), /Photo: Jeevan Jose, CC BY-SA 4\.0/, 'the photo keeps its credit');
    assert.match(text(), /\+25 XP.*Sharp Eye.*Class ranking.*Rank up! #2/);
  });

  test('with no motion it is the final frame, still', () => {
    assert.match(html, /class="hd is-still/);
    assert.match(html, /hd-laptop is-still/);
    for (const d of ['phone', 'tablet']) {
      assert.match(html, new RegExp(`hd-${d} is-s1 is-s2 is-s3 is-s4 is-s5"`), d);
    }
    assert.doesNotMatch(html, /is-reset|is-out|is-armed|is-run/);
  });

  test('only made-up demo data, nothing from an account or the API', () => {
    const src = ['HeroDevices.jsx', 'DeviceFrames.jsx'].map((f) => fs.readFileSync(path.join(LANDING, f), 'utf8')).join('\n');
    assert.doesNotMatch(src, /useAuth|AuthContext|services\/|api\.|fetch\(|localStorage|sessionStorage/);
    assert.doesNotMatch(html, /@[a-z0-9-]+\.[a-z]{2,}/i, 'no e-mail addresses');
    const names = [...html.matchAll(/hd-ranks__name">([^<]+)</g), ...html.matchAll(/<li[^>]*><span>([^<]+)<\/span><b/g)].map((m) => m[1]);
    assert.ok(names.length >= 6);
    for (const n of names) assert.match(n, /^(Student [A-Z]|You)$/, n);
  });

  test('no long dashes, and one text alternative on the page', () => {
    assert.deepEqual(findDashes(text()), []);
    const page = read('src/pages/LandingPage.jsx');
    assert.equal(page.split('Preview of the AgriCore dashboard, a Bug Lab game screen and the rewards screen').length - 1, 1);
    assert.match(page, /<p className="sr-only">Preview of the AgriCore dashboard/);
  });

  test('below 640 px only the laptop and the phone show', () => {
    const css = read('src/pages/landing.css').replace(/\r\n/g, '\n');
    const small = css.match(/@media \(max-width: 639\.98px\) \{([\s\S]*?)\n\}/);
    assert.ok(small, 'the phone-width rule');
    assert.match(small[1], /\.device--tablet \{\s*display: none;/);
    for (const d of ['laptop', 'phone']) assert.doesNotMatch(css, new RegExp(`\\.device--${d}\\s*\\{[^}]*display:\\s*none`), d);
  });

  test('motion: transform and opacity only, still for reduced motion, paused off screen', () => {
    const css = fs.readFileSync(path.join(LANDING, 'heroDevices.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [, name, body] of css.matchAll(/@keyframes ([\w-]+) \{([\s\S]*?\})\s*\}/g)) {
      const props = [...body.matchAll(/([a-z-]+):/g)].map((m) => m[1]);
      for (const p of props) assert.ok(['transform', 'opacity'].includes(p), `${name} animates ${p}`);
    }
    for (const [, value] of css.matchAll(/transition:\s*([^;]+);/g)) {
      for (const part of value.split(/,(?![^(]*\))/)) assert.match(part.trim(), /^(transform|opacity|none)\b/, value);
    }
    assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\s*\.hd \*,\s*\.hd \*::before,\s*\.hd \*::after \{ animation: none !important; transition: none !important; \}/);
    assert.match(css, /\.hd\.is-paused \*[\s\S]*animation-play-state: paused !important/);
    const src = fs.readFileSync(path.join(LANDING, 'HeroDevices.jsx'), 'utf8');
    assert.match(src, /IntersectionObserver/);
    assert.match(src, /visibilitychange/);
  });
});
