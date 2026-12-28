/**
 * Module 4 label levels on one screen, in headless Chrome with the real game,
 * styles and every ready photo round (quality pass A1 and A2):
 *   - the level description is never cut off: a card on laptops and tablets,
 *     "Read more" on phones, and it holds the whole text;
 *   - the photo, every box and every line fit the stage with no scrolling;
 *   - each line ends within 1 px of its point (a visible dot), and on phones
 *     each numbered pin sits on its point;
 *   - boxes never overlap each other or the photo, and are 44 px or more.
 * Skipped when Chrome is not installed.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { publicScenario } from '../utils/photoLabelling.js';
import { buildLabellingMission, loadLabellingModule } from '../utils/labellingContent.js';
import { CHROME, FRONTEND, openPage } from './browserPage.js';

const mod = loadLabellingModule('module-4');
const missions = mod.manifest.missions.map((m) => buildLabellingMission(mod, m)).filter((m) => m.scenarioData ?? m.rounds);
const scenarios = missions.map((m) => m.scenarioData ?? m);
const photo = (src) => `data:image/jpeg;base64,${fs.readFileSync(path.join(FRONTEND, 'public', src)).toString('base64')}`;
const rounds = scenarios.flatMap((s) => s.rounds.map((round, i) => ({ scenario: s, round, boxes: publicScenario(s).rounds[i].boxes })));
const SRC = `${FRONTEND.replace(/\\/g, '/')}/src`;
const SOURCE = `import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { MemoryRouter } from 'react-router-dom';
import { MissionSoundProvider } from '${SRC}/components/missions/sound/MissionSound.jsx';
import { AuthProvider } from '${SRC}/context/AuthContext.jsx';
import PhotoLabellingGame from '${SRC}/components/missions/labelling/PhotoLabellingGame.jsx';
const root = createRoot(document.getElementById('root'));
let n = 0;
window.show = (scenario) => flushSync(() => root.render(
  <MemoryRouter><AuthProvider><MissionSoundProvider>
    <div className="mission-page--photo-labelling" style={{ padding: '58px 0 0' }}>
      <PhotoLabellingGame key={(n += 1)} mission={{ _id: 'm', levelNumber: 1, scenarioData: scenario }} onComplete={() => {}} seed={3} />
    </div>
  </MissionSoundProvider></AuthProvider></MemoryRouter>,
));`;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const measure = (tab) => tab.evaluate(() => {
  const box = (el) => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
  const img = document.querySelector('.lab-photo img');
  const f = box(img);
  const scale = Math.min(f.w / img.naturalWidth, f.h / img.naturalHeight);
  const w = img.naturalWidth * scale;
  const h = img.naturalHeight * scale;
  const intro = document.querySelector('.lab-top__intro');
  const board = document.querySelector('.lab-board').getBoundingClientRect();
  return {
    photo: { l: f.l + (f.w - w) / 2, t: f.t + (f.h - h) / 2, w, h },
    stage: box(document.querySelector('.lab-stage')),
    foot: box(document.querySelector('.lab-foot')),
    boxes: [...document.querySelectorAll('.lab-box')].map((el) => ({ id: el.dataset.box, ...box(el) })),
    list: (() => { const l = document.querySelector('.lab-boxlist'); return l ? l.scrollHeight - l.clientHeight : 0; })(),
    lines: [...document.querySelectorAll('[data-arrow]')].map((g) => { const c = g.querySelector('circle'); return { id: g.dataset.arrow, x: board.left + Number(c.getAttribute('cx')), y: board.top + Number(c.getAttribute('cy')), x2: board.left + Number(g.querySelector('.lab-arrow__line').getAttribute('x2')) }; }),
    pins: [...document.querySelectorAll('.lab-marker')].map((m) => { const r = m.getBoundingClientRect(); return { id: m.dataset.marker, x: r.left + r.width / 2, y: r.top + r.height / 2 }; }),
    buttons: [...document.querySelectorAll('.lab-foot button:not([data-card]), .lab-top button')].map((b) => ({ name: (b.getAttribute('aria-label') || b.innerText).trim(), ...box(b) })),
    intro: intro ? { text: intro.innerText.trim(), cut: [...intro.querySelectorAll('*'), intro].some((e) => e.scrollWidth > e.clientWidth + 1 && e.tagName !== 'svg' && getComputedStyle(e).display !== 'inline') || getComputedStyle(intro).textOverflow === 'ellipsis', size: parseFloat(getComputedStyle(intro).fontSize), ...box(intro) } : null,
    page: { w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight },
    game: (() => { const g = document.querySelector('.lab-game'); return g.scrollHeight - g.clientHeight; })(),
  };
});
const overlap = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 1 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 1;

describe('Module 4 label levels fit one screen', { skip: !CHROME && 'no Chrome' }, () => {
  let page;
  let tab;
  before(async () => {
    page = await openPage('label-levels', SOURCE, ['styles/tokens.css', 'styles/base.css', 'components/common/common.css', 'components/missions/labelling/labelling.css', 'components/missions/labelling/levelActions.css']);
    tab = await page.tab({ width: 360, reduced: true });
  });
  after(async () => { await page?.browser.close(); });

  test('every ready round is checked', () => assert.ok(rounds.length >= 17, `${rounds.length} rounds`));

  for (const [width, height] of [[360, 740], [412, 915], [740, 360], [768, 1024], [1024, 768], [1366, 768], [1366, 600]]) {
    test(`${width} x ${height}: description, photo, boxes, lines and buttons in all rounds`, async () => {
      await tab.setViewport({ width, height });
      const phone = width <= 640 && height > width;
      const folded = phone || height <= 520;
      const problems = [];
      const ok = (good, text) => { if (!good) problems.push(text); };
      for (const { scenario, round, boxes } of rounds) {
        const at = `${round.title} at ${width}x${height}`;
        await tab.evaluate((s) => window.show(s), { ...scenario, rounds: [{ ...round, image: photo(round.image) }] });
        await tab.waitForFunction(() => { const i = document.querySelector('.lab-photo img'); return i?.complete && i.naturalWidth > 0 && !document.querySelector('.lab-photo.is-loading'); }, { timeout: 8000 });
        await wait(60);
        const m = await measure(tab);
        ok(m.page.w <= width && m.page.h <= height + 1, `${at}: the page scrolls (${m.page.w}x${m.page.h})`);
        ok(m.game <= 1 && m.list <= 1, `${at}: something inside scrolls (${m.game}, ${m.list})`);
        ok(m.photo.h >= (height <= 520 ? 130 : phone ? 170 : 240) || m.photo.w >= width * 0.8, `${at}: the photo is small (${Math.round(m.photo.w)}x${Math.round(m.photo.h)})`);
        ok(m.photo.t >= m.stage.t - 1 && m.photo.t + m.photo.h <= m.foot.t + 1, `${at}: the photo leaves the stage`);
        ok(m.boxes.length === boxes.length, `${at}: ${m.boxes.length} boxes`);
        m.boxes.forEach((b, i) => {
          ok(b.l >= 0 && b.r <= width && b.t >= m.stage.t - 1 && b.b <= m.foot.t + 1, `${at}: box ${i + 1} is not fully visible (${Math.round(b.t)} to ${Math.round(b.b)}, stage ends ${Math.round(m.foot.t)})`);
          ok(b.h >= 44 && b.w >= 44, `${at}: box ${i + 1} is ${Math.round(b.w)}x${Math.round(b.h)}`);
          m.boxes.slice(i + 1).forEach((o) => ok(!overlap(b, o), `${at}: two boxes overlap`));
          ok(!overlap(b, { l: m.photo.l, t: m.photo.t, r: m.photo.l + m.photo.w, b: m.photo.t + m.photo.h }), `${at}: box ${i + 1} covers the photo`);
        });
        const marks = phone ? m.pins : m.lines;
        ok(marks.length === boxes.length, `${at}: ${marks.length} lines or pins`);
        for (const b of boxes) {
          const p = marks.find((x) => x.id === b.id);
          ok(p && Math.abs(p.x - (m.photo.l + (b.x / 100) * m.photo.w)) <= 1.2 && Math.abs(p.y - (m.photo.t + (b.y / 100) * m.photo.h)) <= 1.2, `${at}: a line or pin misses its point`);
        }
        for (const b of m.buttons) ok(b.w >= 43.5 && b.h >= 43.5 && b.l >= -1 && b.r <= width + 1 && b.b <= height + 1, `${at}: "${b.name}" is ${Math.round(b.w)}x${Math.round(b.h)}`);
        m.buttons.forEach((b, i) => m.buttons.slice(i + 1).forEach((o) => ok(!overlap(b, o) || /cards/.test(b.name + o.name), `${at}: "${b.name}" and "${o.name}" overlap`)));
        // The description.
        if (folded) {
          ok(m.intro === null, `${at}: folded at first`);
          await tab.evaluate(() => document.querySelector('.lab-top__more').click());
          await wait(20);
        }
        const { intro } = folded ? await measure(tab) : m;
        ok(intro.text === round.intro.trim(), `${at}: the whole description`);
        ok(!intro.cut && intro.size >= 14 && intro.b <= height && intro.r <= width, `${at}: the description is cut off`);
      }
      assert.deepEqual(problems, []);
    });
  }

  test('no mission screen of Module 4 cuts text with "..."', () => {
    const css = fs.readFileSync(path.join(FRONTEND, 'src/components/missions/labelling/labelling.css'), 'utf8');
    assert.doesNotMatch(css, /text-overflow:\s*ellipsis|line-clamp/);
  });
});
