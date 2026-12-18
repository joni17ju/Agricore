/**
 * Instructor tools: the module's Mission game picker and its lock, the lesson
 * editor's Preview (was "Student view"), and the hidden figure tools.
 * Server parts run on an in-memory MongoDB only (see helpers.js).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { seedFixture, startTestServer } from './helpers.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND = fs.realpathSync.native(path.resolve(HERE, '../../frontend'));
const read = (rel) => fs.readFileSync(path.join(FRONTEND, rel), 'utf8');
const LOCKED = 'This game cannot be changed because the module already has levels or student results.';

describe('module game lock (server)', () => {
  let ctx;
  let fx;
  before(async () => {
    ctx = await startTestServer();
    fx = await seedFixture(ctx);
  });
  after(async () => {
    await ctx?.stop();
  });

  const patchGame = (module, gameType, token = fx.tokens.admin) => ctx.call('PATCH', `/modules/${module._id}`, { token, body: { gameType } });

  test('a module with levels reports locked, and a changed game is refused with a clear message', async () => {
    const lock = await ctx.call('GET', `/modules/${fx.module._id}/game-lock`, { token: fx.tokens.admin });
    assert.equal(lock.status, 200);
    assert.deepEqual(lock.body, { missionCount: 1, hasAttempts: false, locked: true });

    const r = await patchGame(fx.module, 'matching');
    assert.equal(r.status, 409);
    assert.equal(r.body.code, 'module_game_locked');
    assert.equal(r.body.message, LOCKED);
    assert.equal((await ctx.models.Module.findById(fx.module._id).lean()).gameType, 'decision-making');
  });

  test('sending the same game again is not a change, and title edits still work', async () => {
    const r = await ctx.call('PATCH', `/modules/${fx.module._id}`, { token: fx.tokens.admin, body: { gameType: 'decision-making', title: 'Renamed module' } });
    assert.equal(r.status, 200);
    assert.equal(r.body.title, 'Renamed module');
  });

  test('a student result locks the game too', async () => {
    await ctx.models.MissionAttempt.create({ studentId: fx.ana._id, missionId: fx.mission._id, score: 50, xpEarned: 0, timeSpentSeconds: 10, isPassed: false });
    const lock = await ctx.call('GET', `/modules/${fx.module._id}/game-lock`, { token: fx.tokens.admin });
    assert.equal(lock.body.hasAttempts, true);
    assert.equal(lock.body.locked, true);
  });

  test('a module with no levels is open: the game can be changed', async () => {
    const created = await ctx.call('POST', '/modules', { token: fx.tokens.admin, body: { title: 'Empty module', gameType: 'decision-making' } });
    assert.equal(created.status, 201);
    const lock = await ctx.call('GET', `/modules/${created.body._id}/game-lock`, { token: fx.tokens.admin });
    assert.deepEqual(lock.body, { missionCount: 0, hasAttempts: false, locked: false });
    const r = await patchGame(created.body, 'matching');
    assert.equal(r.status, 200);
    assert.equal(r.body.gameType, 'matching', 'the stored value is kept as is (matching), only the UI name is friendly');
  });

  test('an unknown game is a 400, a student is refused, and a missing module is a 404 (never a 500)', async () => {
    assert.equal((await patchGame(fx.module, 'chess')).status, 400);
    assert.equal((await ctx.call('GET', `/modules/${fx.module._id}/game-lock`, { token: fx.tokens.ana })).status, 403);
    assert.equal((await ctx.call('GET', '/modules/000000000000000000000000/game-lock', { token: fx.tokens.admin })).status, 404);
  });

  test('saving a lesson keeps its figures and captions (the figure tools are only hidden)', async () => {
    const asset = { assetId: 'f1', type: 'image', title: 'Leaf spot', caption: 'Brown spots', url: '/images/x.jpg' };
    await ctx.models.Lesson.updateOne({ _id: fx.lesson._id }, { mediaAssets: [asset] });
    const body = '<p>Intro</p><figure data-layout="center"><img src="/images/x.jpg" alt="Leaf"><figcaption>Brown spots on a leaf</figcaption></figure>';
    const r = await ctx.call('PATCH', `/lessons/${fx.lesson._id}`, { token: fx.tokens.admin, body: { contentBody: body } });
    assert.equal(r.status, 200);
    const saved = await ctx.models.Lesson.findById(fx.lesson._id).lean();
    assert.match(saved.contentBody, /<figure[^>]*>.*<figcaption>Brown spots on a leaf<\/figcaption><\/figure>/s);
    assert.equal(saved.mediaAssets.length, 1);
    assert.equal(saved.mediaAssets[0].caption, 'Brown spots');
  });
});

describe('Mission game picker (UI)', () => {
  let vite;
  let mods;
  before(async () => {
    const require = createRequire(path.join(FRONTEND, 'package.json'));
    const { createServer } = await import(pathToFileURL(require.resolve('vite')).href);
    vite = await createServer({ root: FRONTEND, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false } });
    mods = {
      picker: await vite.ssrLoadModule('/src/components/instructor/ModuleGamePicker.jsx'),
      games: await vite.ssrLoadModule('/src/constants/gameTypes.js'),
      help: await vite.ssrLoadModule('/src/components/instructor/LessonInsertTools.jsx'),
      react: await import(pathToFileURL(require.resolve('react')).href),
      server: await import(pathToFileURL(require.resolve('react-dom/server')).href),
    };
  });
  after(async () => {
    await vite?.close();
  });

  const render = (props) => mods.server.renderToStaticMarkup(mods.react.createElement(mods.picker.default, props)).replace(/<!-- -->/g, '');

  test('one radio card per real game, with friendly names and the stored values unchanged', () => {
    const html = render({ value: 'matching', onChange() {} });
    assert.match(html, /role="radiogroup"/);
    assert.match(html, /Mission game/);
    assert.match(html, /Students play this game after they finish all the lessons in this module\./);
    const values = [...html.matchAll(/type="radio"[^>]*value="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(values, ['decision-making', 'identification', 'matching', 'drag-and-drop', 'strategy-management']);
    for (const name of ['Decision-making', 'Leaf inspection', 'Pest identification', 'Drag-and-drop', 'Strategy and management']) assert.match(html, new RegExp(`>${name}<`));
    assert.match(html, /Study a pest photo with a hand lens and follow a key to name the pest\./);
    assert.equal((html.match(/is-selected/g) ?? []).length, 1);
    assert.match(html, /class="game-card is-selected"[^]*?checked="" value="matching"/);
    assert.doesNotMatch(html, /[—–]/, 'no long dashes in user text');
    // Every choice maps to a game a student can really play.
    for (const choice of mods.games.MODULE_GAME_CHOICES) assert.ok(Object.values(mods.games.GAME_TYPES).includes(choice.value));
  });

  test('an older stored game outside the five is still shown, not lost', () => {
    const html = render({ value: 'ipm-farm', onChange() {} });
    assert.match(html, /checked="" value="ipm-farm"/);
    assert.match(html, />Farm Manager</);
  });

  test('locked: the cards are disabled and the note explains why', () => {
    const html = render({ value: 'decision-making', locked: true, onChange() {} });
    assert.match(html, /<fieldset class="game-picker" disabled=""/);
    assert.match(html, new RegExp(LOCKED));
  });

  test('a game with no levels shows the warning, without blocking anything', () => {
    const html = render({ value: 'decision-making', warning: mods.picker.NO_LEVELS_WARNING, onChange() {} });
    assert.match(html, /This module has no levels yet\. Students cannot play it until levels are added\./);
    assert.doesNotMatch(html, /disabled=""/);
  });

  test('the formatting help no longer mentions the hidden figure tool', () => {
    const html = mods.server.renderToStaticMarkup(mods.react.createElement(mods.help.FormattingHelp));
    assert.doesNotMatch(html, /Figure with caption/);
    assert.match(html, /The Preview tab shows the lesson exactly as students will read it\./);
    assert.match(html, /Insert image/);
  });
});

describe('lesson editor: Preview and hidden figure tools (source)', () => {
  const page = read('src/pages/instructor/LessonEditorPage.jsx');
  const editor = read('src/components/instructor/RichTextEditor.jsx');
  const insert = read('src/components/instructor/LessonInsertTools.jsx');

  test('"Student view" is now "Preview" with an eye icon, and a banner with Back to editing', () => {
    assert.doesNotMatch(page, /Student view/);
    assert.match(page, /aria-pressed=\{tab === 'preview'\} onClick=\{\(\) => changeTab\('preview'\)\}><Icon name="eye" size=\{16\} \/> Preview<\/button>/);
    assert.match(page, /You are previewing this lesson as a student\./);
    assert.match(page, />Back to editing</);
  });

  test('the figure tools sit behind one switch that is off, and no code was deleted', () => {
    assert.match(read('src/constants/editorFeatures.js'), /export const SHOW_FIGURE_TOOLS = false;/);
    // The page reads the switch through showFigures (the switch, or a scoped editor).
    assert.match(page, /const showFigures = SHOW_FIGURE_TOOLS \|\| scoped;/);
    assert.match(page, /label: 'Figures and photos', icon: 'image', onClick: \(\) => changeTab\('media'\), hidden: !\(showFigures && draftOpen\)/);
    assert.match(page, /canEdit && showFigures && tab === 'media' && <div className="doc-editor__wide"><MediaManager/);
    assert.match(editor, /onInsertMedia && SHOW_FIGURE_TOOLS && \(/);
    assert.match(insert, /SHOW_FIGURE_TOOLS && \{ key: 'figure'/);
    assert.match(insert, /function FigureInsertDialog/);
    // The figure node stays in the editor, so lessons that have figures open and save without losing them.
    assert.match(editor, /FigureNode,\s*$/m);
  });

  test('the module form uses the picker, not the old dropdown', () => {
    const add = read('src/components/instructor/AddModuleTile.jsx');
    assert.doesNotMatch(add, /Mission game type|SelectInput/);
    assert.match(add, /<ModuleGamePicker/);
    assert.match(read('src/pages/instructor/ModuleLessonsPage.jsx'), /<ModuleGamePicker[\s\S]*locked=\{gameLocked\}/);
  });
});
