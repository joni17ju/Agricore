/**
 * The 4 A's StepEditor (practice types): the type list of each section, the
 * friendly checks, changing the practice type (what is kept, changed or
 * removed), the "Think about it" type end to end (publish, student view,
 * the Analysis XP paid once by the server) and the wording rules.
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { after, before, beforeEach, describe, test } from 'node:test';
import { seedFixture, startTestServer } from './helpers.js';
import { sampleGameFourAs } from '../utils/fourAGameSamples.js';
import { STAGE_GAMES } from '../utils/fourAGames.js';
import {
  GAME_TYPES, TYPE_FILTERS, cardProblems, convertCard, convertCards, gameProblems, newCard,
} from '../../frontend/src/constants/fourAGames.js';

const ROOT = new URL('../../', import.meta.url);
const read = (file) => readFileSync(new URL(file, ROOT), 'utf8');

describe('practice types', () => {
  test('each section lists its own types, the same as the server', () => {
    for (const key of ['activity', 'analysis', 'application']) {
      assert.deepEqual(GAME_TYPES[key].map((type) => type.key), [...STAGE_GAMES[key]]);
    }
    assert.deepEqual(GAME_TYPES.activity.map((t) => t.label), ['Match pairs', 'Multiple choice', 'True or False', 'Sort into groups', 'Order the steps', 'Fill in the blank', 'Flip cards']);
    assert.ok(GAME_TYPES.analysis.some((t) => t.label === 'Think about it'));
    assert.deepEqual(GAME_TYPES.application.map((t) => t.label), ['Open the mission level', 'Farm decision']);
    const all = Object.values(GAME_TYPES).flat();
    assert.equal(all.length, 13);
    const chips = TYPE_FILTERS.map((f) => f.key);
    assert.deepEqual(TYPE_FILTERS.map((f) => f.label), ['All', 'Match', 'Choose', 'Sort and order', 'Write', 'Think']);
    for (const type of all) {
      assert.ok(type.bestFor && type.text && type.label, type.key);
      assert.ok(type.filters.length && type.filters.every((f) => chips.includes(f)), type.key);
    }
  });

  test('every type has its own illustration, small and with no text inside', () => {
    const art = read('frontend/src/components/instructor/stepEditor/illustrations.jsx');
    for (const type of Object.values(GAME_TYPES).flat()) assert.match(art, new RegExp(`'?${type.key}'?: \\(\\) => \\(`), type.key);
    assert.doesNotMatch(art, /<text/);
    assert.ok(Buffer.byteLength(art) < 13 * 4096, 'all 13 drawings together stay under 4 KB each');
  });
});

describe('friendly checks', () => {
  test('messages sit with their field and use easy words', () => {
    const match = newCard('match');
    match.left = [{ id: 'l1', text: 'a' }];
    match.right = [{ id: 'r1', text: 'b' }];
    assert.equal(cardProblems('match', match).items, 'Add at least 2 pairs.');
    const choice = { ...newCard('choice'), prompt: 'Which?', options: [{ id: 'a', text: 'x' }, { id: 'b', text: 'y' }], correctOptionId: '' };
    assert.equal(cardProblems('choice', choice).correct, 'Pick the correct answer.');
    assert.equal(cardProblems('blank', { ...choice, correctOptionId: 'a' }).prompt, 'Put ___ (three underscores) where the missing word goes.');
    const imageOnly = { ...choice, correctOptionId: 'a', explanation: 'Because.', options: [{ id: 'a', text: '', image: { pictureId: 'a'.repeat(24), alt: 'Leaf' } }, { id: 'b', text: 'y' }] };
    assert.deepEqual(cardProblems('choice', imageOnly), {}, 'a picture can stand in for the words of a choice');
  });

  test('an empty section cannot be finished and says what is missing', () => {
    const problems = gameProblems('activity', { game: { gameType: 'choice' }, questions: [] });
    assert.deepEqual(problems, ['Add at least one question.']);
    assert.deepEqual(gameProblems('analysis', { game: { gameType: 'think', thinkPrompt: '' }, questions: [] }), ['Write the question students think about.']);
    assert.deepEqual(gameProblems('analysis', { game: { gameType: 'think', thinkPrompt: 'Why?' }, questions: [] }), []);
  });
});

describe('changing the practice type', () => {
  const mc = (options, right = 'a') => ({ id: 'q1', kind: undefined, prompt: 'Is it so?', options, correctOptionId: right, explanation: 'Why.' });

  test('multiple choice with True and False answers becomes True or False', () => {
    const out = convertCard(mc([{ id: 'a', text: 'True' }, { id: 'b', text: 'False' }], 'b'), 'true-false');
    assert.deepEqual(out.options.map((o) => o.id), ['true', 'false']);
    assert.equal(out.correctOptionId, 'false');
  });

  test('a choice that cannot become True or False is counted as removed, never silently lost', () => {
    const result = convertCards([mc([{ id: 'a', text: 'Sap' }, { id: 'b', text: 'Roots' }, { id: 'c', text: 'Soil' }])], 'true-false');
    assert.equal(result.dropped, 1);
    assert.equal(result.cards.length, 0);
    const editor = read('frontend/src/components/instructor/stepEditor/StepEditor.jsx');
    assert.match(editor, /setPending\(\{ type: nextType, \.\.\.convertCards\(cards, nextType\) \}\)/, 'changing type with work asks first');
    assert.match(editor, /not fit and will be removed/);
  });

  test('choice types keep their questions; farm decision adds empty feedback; match only fits match', () => {
    const card = mc([{ id: 'a', text: 'Scout' }, { id: 'b', text: 'Spray' }]);
    assert.equal(convertCards([card], 'blank').kept, 1);
    const farm = convertCards([card], 'farm-decision');
    assert.equal(farm.changed, 1);
    assert.ok(farm.cards[0].options.every((o) => o.feedback === ''));
    assert.equal(convertCards([newCard('match')], 'sort').cards.length, 0);
    assert.equal(convertCards([{ ...newCard('match'), prompt: 'Match' }], 'match').kept, 1);
  });
});

describe('the StepEditor (source)', () => {
  test('three steps, Back, Next and Done, the section and lesson above the stepper', () => {
    const editor = read('frontend/src/components/instructor/stepEditor/StepEditor.jsx');
    for (const label of ['Choose a practice type', 'Add your questions', 'Settings and preview']) assert.ok(editor.includes(`'${label}'`), label);
    assert.match(editor, />Back</);
    assert.match(editor, />Next</);
    assert.match(editor, />Done</);
    assert.match(editor, /Step \{step\} of 3/);
    assert.match(editor, /\{stageLabel\}\{lessonTitle \? `, \$\{lessonTitle\}` : ''\}/);
    assert.match(editor, /useState\(type \? 2 : 1\)/, 'a section with a type opens at step 2');
    assert.match(editor, /Change practice type/);
    assert.match(editor, /if \(onAutosave && save\?\.status === 'dirty'\) onAutosave\(\);/, 'a draft is kept after each step');
  });

  test('the page warns before leaving with unsaved changes and Done publishes a new version', () => {
    const page = read('frontend/src/pages/instructor/LessonEditorPage.jsx');
    assert.match(page, /useLeaveWarning\(isDirty \|\| missionDirty\)/);
    assert.match(page, /You have unsaved changes\. Leave this page and lose them\?/);
    assert.match(page, /onDone=\{publish\}/);
    assert.match(page, /onAutosave=\{\(\) => doSave\(\{ quiet: true \}\)\}/);
  });

  test('settings show XP read only and lock with the exact message', () => {
    const settings = read('frontend/src/components/instructor/stepEditor/SettingsStep.jsx');
    assert.match(settings, /Worth \{STEP_XP\[stageKey\]\} XP, set by the system\./);
    assert.match(settings, /Ask the program head for the permission to edit 4 A's practice types and settings\./);
    assert.match(settings, /ATTEMPTS\.map/);
    assert.doesNotMatch(settings, /STEP_XP\[stageKey\] =|onChange=\{.*xp/i);
  });
});

describe('wording', () => {
  const walk = (dir, out = []) => {
    for (const name of readdirSync(dir)) {
      if (['node_modules', '.git', 'dist', 'backups', '.cache'].includes(name)) continue;
      const file = path.join(dir, name);
      if (statSync(file).isDirectory()) walk(file, out);
      else if (/\.(jsx?|mjs|css|md|json|html)$/.test(name)) out.push(file);
    }
    return out;
  };
  test('the repo never uses the word for a multi step setup helper', () => {
    const word = ['wi', 'zard'].join('');
    const root = new URL('.', ROOT).pathname.replace(/^\/([A-Za-z]:)/, '$1');
    const hits = walk(root).filter((file) => readFileSync(file, 'utf8').toLowerCase().includes(word) || file.toLowerCase().includes(word));
    assert.deepEqual(hits, []);
  });

  test('the 4 A\'s editor says practice type, not game type', () => {
    const dir = new URL('frontend/src/components/instructor/stepEditor/', ROOT);
    for (const name of readdirSync(dir)) {
      const text = readFileSync(new URL(name, dir), 'utf8');
      assert.doesNotMatch(text, /game type|Edit game|games and settings/i, name);
    }
  });
});

describe('Think about it (API)', () => {
  let ctx;
  let fx;
  const as = (who, method, url, body) => ctx.call(method, url, { token: fx.tokens[who], ...(body ? { body } : {}) });
  before(async () => { ctx = await startTestServer(); });
  after(async () => { await ctx?.stop(); });
  beforeEach(async () => {
    await Promise.all(Object.values(ctx.models).filter((model) => model?.deleteMany).map((model) => model.deleteMany({})));
    fx = await seedFixture(ctx);
  });

  async function publishThink(mutate = () => {}) {
    const created = await as('admin', 'POST', '/lessons', { moduleId: String(fx.module._id), title: 'Think lesson', contentBody: '<p>Start.</p>' });
    const id = created.body._id;
    const fourAs = sampleGameFourAs({ analysis: 'think' });
    mutate(fourAs);
    const saved = await as('admin', 'PATCH', `/lessons/${id}/four-a-draft`, { title: 'Think lesson', fourAs, baseDraftRevision: 0 });
    assert.equal(saved.status, 200, JSON.stringify(saved.body));
    const published = await as('admin', 'POST', `/lessons/${id}/four-a-publish`);
    return { id, published };
  }

  test('publishes with no questions, shows the prompt to students and pays the Analysis XP once', async () => {
    const { id, published } = await publishThink();
    assert.equal(published.status, 200, JSON.stringify(published.body));
    const view = await as('ana', 'GET', `/lessons/${id}`);
    assert.equal(view.body.fourAs.analysis.game.gameType, 'think');
    assert.equal(view.body.fourAs.analysis.game.thinkPrompt, 'What would you do first?');
    const first = await as('ana', 'POST', `/lessons/${id}/four-a/think/done`);
    assert.equal(first.status, 200, JSON.stringify(first.body));
    assert.equal(first.body.xpAwarded, 10);
    const again = await as('ana', 'POST', `/lessons/${id}/four-a/think/done`);
    assert.equal(again.body.xpAwarded, 0);
  });

  test('needs its prompt, refuses scored questions, and other sections cannot use the done route', async () => {
    const empty = await publishThink((f) => { f.analysis.game.thinkPrompt = ''; });
    assert.equal(empty.published.status, 400);
    assert.match(empty.published.body.message, /write the question students think about/);
    const withCards = await publishThink((f) => { f.analysis.questions = sampleGameFourAs().analysis.questions; });
    assert.equal(withCards.published.status, 400);
    const normal = await as('admin', 'POST', '/lessons', { moduleId: String(fx.module._id), title: 'Normal', contentBody: '<p>x</p>' });
    await as('admin', 'PATCH', `/lessons/${normal.body._id}/four-a-draft`, { title: 'Normal', fourAs: sampleGameFourAs(), baseDraftRevision: 0 });
    await as('admin', 'POST', `/lessons/${normal.body._id}/four-a-publish`);
    const refused = await as('ana', 'POST', `/lessons/${normal.body._id}/four-a/think/done`);
    assert.equal(refused.status, 400);
  });
});
