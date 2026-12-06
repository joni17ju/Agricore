/**
 * The intro screen before a mission level (frontend/src/components/missions/intro).
 *
 * - Modules 1 to 3: every kind of level gets a live preview banner of its own
 *   game (rendered on the server with React, lazy parts included): the
 *   scenario game, the classic decision game, the field simulation, the
 *   Plant Clinic, the matching game and Pest Identification. None is missing or empty, and none
 *   gives away an answer (no points, no correct option).
 * - Modules 4 and 5: their intros are exactly what they were (the text from
 *   buildIntro and the rendered picture), compared with a stored snapshot.
 *   Set UPDATE_INTRO_SNAPSHOT=1 to write the snapshot again, only when a
 *   change to those intros is intended.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { after, before, describe, test } from 'node:test';
import { publicClinic } from '../utils/plantClinic.js';
import { publicPest } from '../utils/pestId.js';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
// The real path (true drive letter case), so Vite and this file load the same copy of React.
const FRONTEND = fs.realpathSync.native(path.resolve(HERE, '../../frontend'));
const CONTENT = path.resolve(HERE, '../content');
const SNAPSHOT = path.join(HERE, 'fixtures/intro-modules-4-5.json');
const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

/* ── Small, made-up levels of each game type (the real ones live in the database). ── */
const choice = (id, title, icon, points) => ({ id, title, icon, description: `${title}: what this choice does.`, outcome: 'What happened.', points });
const decisionLevel = (sceneKeys) => ({
  title: 'Sample decisions',
  instructions: 'Pick the best action.',
  scenarios: sceneKeys.map((sceneKey, i) => ({
    id: `s${i + 1}`,
    sceneKey,
    prompt: 'The rice leaves are turning yellow after a week of rain. Mang Ramon asks what to do first. The market opens tomorrow.',
    explanation: 'Why.',
    choices: [choice('c1', 'Scout the field', 'search', 100), choice('c2', 'Spray right away', 'spray', 0), choice('c3', 'Wait and see', 'clock', 40)],
  })),
});
const matchingLevel = {
  title: 'Sample matching',
  timeLimitSeconds: 120,
  target: { name: 'Rice stem borer', imageKey: 'stem-borer', hint: 'Dead hearts.' },
  columns: [
    { key: 'order', title: 'Order / Classification', correctOptionId: 'o1', options: [{ id: 'o1', label: 'Lepidoptera', sublabel: 'Moths' }, { id: 'o2', label: 'Hemiptera', sublabel: 'Bugs' }, { id: 'o3', label: 'Coleoptera', sublabel: 'Beetles' }] },
    { key: 'damage', title: 'Damage', correctOptionId: 'd1', options: [{ id: 'd1', label: 'Boring', imageKey: 'damage-boring' }, { id: 'd2', label: 'Sucking', imageKey: 'damage-sucking' }] },
    { key: 'tactic', title: 'Appropriate Management Tactic', correctOptionId: 't1', options: [{ id: 't1', label: 'Light trap', imageKey: 'tactic-trap' }, { id: 't2', label: 'Barrier', imageKey: 'tactic-barrier' }] },
  ],
  otherPests: [{ name: 'Brown planthopper', imageKey: 'planthopper', group: 'Hemiptera', note: 'Hopperburn.' }],
};
const clinic = read(path.join(CONTENT, 'plant-clinic/module-2.json'));
const pest = read(path.join(CONTENT, 'pest-id/module-3.json'));
const population = read(path.join(CONTENT, 'population/m1-lv4-spray-or-wait.json'));
const farms = ['m5-lv1-scout-and-diagnose', 'm5-lv2-thresholds', 'm5-lv3-tactics-pyramid', 'm5-lv4-full-season'].map((f) => read(path.join(CONTENT, `ipm-farm/${f}.json`)));
const labelLevel = {
  title: 'Goosegrass Morphology',
  triesPerRound: 3,
  hintsPerRound: 2,
  rounds: [{ id: 'r1', title: 'Goosegrass', art: 'goosegrass', boxes: [{ id: 'a', x: 30, y: 25, side: 'left' }, { id: 'b', x: 70, y: 50, side: 'right' }, { id: 'c', x: 40, y: 80, side: 'left' }] }],
};

/** Modules 1–3: one entry per kind of level, as the play page builds it. */
const M123 = [
  { module: 1, level: 1, gameType: 'decision-making', data: decisionLevel(['farm-cornfield', 'rice-paddy']), kind: 'scenario' },
  { module: 1, level: 2, gameType: 'decision-making', data: decisionLevel(['tomato-farm', 'warehouse']), kind: 'scenario' },
  { module: 1, level: 4, gameType: 'population-sim', data: population.scenarioData ?? population, kind: 'population-live' },
  ...clinic.levels.map((lv, i) => ({ module: 2, level: [1, 3, 5, 7, 9][i], gameType: 'plant-clinic', data: publicClinic(lv), kind: 'clinic-live' })),
  { module: 2, level: 2, gameType: 'decision-making', data: decisionLevel(['rice-field', 'tomato-field']), kind: 'decision-live' },
  { module: 3, level: 1, gameType: 'matching', data: matchingLevel, kind: 'matching-live' },
  ...[0, 2, 5].map((i) => ({ module: 3, level: i + 1, gameType: 'pest-identification', data: publicPest(pest.levels[i]), kind: 'pest-live' })),
  { module: 3, level: 3, gameType: 'decision-making', data: decisionLevel(['rice-paddy', 'corn-field']), kind: 'decision-live' },
];
/** Modules 4–5: must stay exactly as they are. */
const M45 = [
  { module: 4, level: 1, gameType: 'drag-and-drop', data: labelLevel },
  { module: 4, level: 4, gameType: 'decision-making', data: decisionLevel(['rice-field', 'corn-field']) },
  ...farms.map((f, i) => ({ module: 5, level: i + 1, gameType: 'ipm-farm', data: f.scenarioData ?? f })),
];

let vite;
let mods;
before(async () => {
  const require = createRequire(path.join(FRONTEND, 'package.json'));
  const { createServer } = await import(pathToFileURL(require.resolve('vite')).href);
  vite = await createServer({ root: FRONTEND, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false } });
  const load = (p) => vite.ssrLoadModule(p);
  mods = {
    content: await load('/src/components/missions/intro/introContent.js'),
    art: await load('/src/components/missions/intro/IntroArt.jsx'),
    intro: await load('/src/components/missions/intro/MissionIntro.jsx'),
    auth: await load('/src/context/AuthContext.jsx'),
    // Packages load natively (as Vite's server rendering does), so there is one React.
    react: await import(pathToFileURL(require.resolve('react')).href),
    router: await import(pathToFileURL(require.resolve('react-router-dom')).href),
    statik: await import(pathToFileURL(require.resolve('react-dom/static')).href),
  };
});
after(async () => {
  await vite?.close();
});

const buildFor = (c) => mods.content.buildIntro({
  gameType: c.gameType,
  moduleNumber: c.module,
  mission: { levelNumber: c.level, scenarioData: c.data },
  lesson: { title: 'Sample topic' },
  totalLevels: 5,
});
/** Renders to HTML, waiting for lazy parts (as the browser shows them once loaded). */
async function html(element) {
  const { prerenderToNodeStream } = mods.statik;
  const { prelude } = await prerenderToNodeStream(element);
  let out = '';
  for await (const chunk of prelude) out += chunk;
  return out;
}
const renderArt = (intro) => html(mods.react.createElement(mods.art.default, { picture: intro.picture, label: 'Picture', caption: intro.caption }));
const renderIntro = (intro) => {
  const h = mods.react.createElement;
  return html(h(mods.auth.AuthProvider, null, h(mods.router.MemoryRouter, null, h(mods.intro.default, { intro, onStart: () => {} }))));
};

describe('mission intros, Modules 1 to 3: a live preview of each level\'s own game', () => {
  for (const c of M123) {
    test(`Module ${c.module} level ${c.level} (${c.gameType}) shows a "${c.kind}" preview`, async () => {
      const intro = buildFor(c);
      assert.equal(intro.picture.kind, c.kind);
      assert.ok(intro.caption && intro.caption.length > 10, 'a caption under the preview');
      const art = await renderArt(intro);
      assert.match(art, new RegExp(`data-preview="${c.kind}"`), 'the preview frame for this game type');
      assert.match(art, /class="mi-live__stage/, 'the miniature is drawn (not an empty frame)');
      assert.ok(art.length > 2000, `the miniature has the game's art (${art.length} characters)`);
      assert.match(art, /aria-hidden="true"/, 'decorative');
      // No answers: no points, no correct option ids, no diagnosis in the picture data.
      const picture = JSON.stringify(intro.picture);
      assert.doesNotMatch(picture, /"points"|correctOptionId|"diagnosis"|"findings"|"answer"/);
      const page = await renderIntro(intro);
      assert.match(page, /Preview/, 'the "Preview" chip');
      assert.ok(page.includes(intro.caption.replace(/&/g, '&amp;')), 'the caption is on the page');
      assert.ok(intro.steps.length >= 3 && intro.steps.length <= 5);
    });
  }

  test('Module 1 scenario steps describe the real game; the clinic steps name the real tools', () => {
    assert.deepEqual(buildFor(M123[0]).steps.map((s) => s.title), ['Read the situation', 'Compare the cards', 'Pick and confirm', 'See what happens']);
    const clinicIntro = buildFor(M123.find((c) => c.kind === 'clinic-live'));
    assert.deepEqual(clinicIntro.steps.map((s) => s.title), ['Pick a plant', 'Use your tools', 'Note your clues', 'Submit each page', 'Finish the level']);
    assert.match(clinicIntro.steps[1].text, /Zoom/);
    assert.deepEqual(clinicIntro.picture.tools, ['scope', 'underside', 'stem', 'notes'], 'level 1: no microscope yet');
    assert.ok(buildFor(M123.find((c) => c.kind === 'clinic-live' && c.level === 5)).picture.tools.includes('microscope'), 'the microscope from level 3 on');
  });

  test('the scenario preview uses the level\'s own scene, a line from its first scenario and its real cards', () => {
    const p = buildFor(M123[1]).picture;
    assert.equal(p.level, 2);
    assert.equal(p.scenario.id, 's1');
    assert.deepEqual(p.scenario.choices.map((x) => x.title), ['Scout the field', 'Spray right away', 'Wait and see']);
    assert.ok(p.line.length <= 110 && p.line.startsWith('The rice leaves'));
  });
});

describe('mission intros, Modules 4 and 5: unchanged', () => {
  test('the text and the rendered picture match the stored snapshot', async () => {
    const now = {};
    for (const c of M45) {
      const intro = buildFor(c);
      now[`m${c.module}-l${c.level}-${c.gameType}`] = { intro, art: await renderArt(intro) };
    }
    if (process.env.UPDATE_INTRO_SNAPSHOT === '1' || !fs.existsSync(SNAPSHOT)) {
      fs.mkdirSync(path.dirname(SNAPSHOT), { recursive: true });
      fs.writeFileSync(SNAPSHOT, `${JSON.stringify(now, null, 1)}\n`);
    }
    const saved = read(SNAPSHOT);
    for (const [key, value] of Object.entries(now)) {
      assert.deepEqual(JSON.parse(JSON.stringify(value.intro)), saved[key].intro, `${key}: the intro text`);
      assert.equal(value.art, saved[key].art, `${key}: the picture`);
    }
  });
});
