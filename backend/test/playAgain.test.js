/**
 * "Play again" (quality pass F1): a passed level or a cleared mission says
 * "Play again" on the Missions page, the module page, the level picker, the
 * level intro and the end of a level. Never played: "Start"; in progress:
 * "Continue" (or its own Resume label); locked: "Locked".
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { before, describe, test } from 'node:test';
import { levelLabel, playLabel } from '../../frontend/src/utils/playLabel.js';
import { missionAction } from '../../frontend/src/utils/missionsOverview.js';

const FRONTEND = fs.realpathSync.native(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../frontend'));
const src = (f) => fs.readFileSync(path.join(FRONTEND, 'src', f), 'utf8');
let ui;

before(async () => {
  const { build } = await import(pathToFileURL(path.join(FRONTEND, 'node_modules/rolldown/dist/index.mjs')).href);
  const dir = path.join(FRONTEND, 'node_modules/.cache/agricore-tests');
  fs.mkdirSync(dir, { recursive: true });
  const entry = path.join(dir, 'play-again-entry.jsx');
  fs.writeFileSync(entry, `import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import LevelActions from '../../../src/components/missions/labelling/LevelActions.jsx';
import MissionIntro from '../../../src/components/missions/intro/MissionIntro.jsx';
const html = (el) => renderToString(<MemoryRouter>{el}</MemoryRouter>);
export const actions = (levelEnd) => html(<LevelActions result={{ levelEnd }} onRetry={() => {}} />);
const base = { title: 'T', kicker: 'Level 1', goal: 'g', facts: [], steps: [], goals: [], challenges: [], picture: null, caption: '', primaryLabel: 'Open the Bug Lab' };
export const intro = (props) => html(<MissionIntro intro={base} onStart={() => {}} {...props} />);
`);
  const out = path.join(os.tmpdir(), `agricore-play-again-${process.pid}`);
  await build({
    input: entry,
    platform: 'node',
    logLevel: 'silent',
    // No sign in here: the pieces that read the account get a plain student.
    plugins: [{ name: 'no-auth', resolveId: (id) => (/AuthContext\.jsx$/.test(id) ? '\0auth' : null), load: (id) => (id === '\0auth' ? 'export const useAuth = () => ({ user: { _id: "u1", role: "student" } });' : null) }],
    moduleTypes: { '.css': 'empty', '.png': 'empty', '.svg': 'empty', '.webp': 'empty', '.jpg': 'empty' },
    transform: { define: { 'import.meta.env.DEV': 'false', 'import.meta.env.VITE_API_URL': '""', 'process.env.NODE_ENV': '"production"' } },
    // Some pictures of the intro load later, so the build has more than one file.
    output: { dir: out, format: 'esm', entryFileNames: 'entry.mjs', chunkFileNames: '[name]-[hash].mjs' },
  });
  ui = await import(pathToFileURL(path.join(out, 'entry.mjs')).href);
});

/** The words of each button and link. */
const buttons = (html) => [...html.matchAll(/<(button|a)\b[^>]*>(.*?)<\/\1>/gs)].map((m) => m[2].replace(/<svg.*?<\/svg>/gs, '').replace(/<[^>]+>/g, '').trim());

describe('the label of a level or mission button', () => {
  test('one rule: Start, Continue, Play again, Locked', () => {
    assert.equal(playLabel(), 'Start');
    assert.equal(playLabel({ started: true }), 'Continue');
    assert.equal(playLabel({ passed: true, started: true }), 'Play again');
    assert.equal(playLabel({ locked: true }), 'Locked');
  });

  test('level picker: each state has its own label', () => {
    assert.equal(levelLabel({ state: 'completed', isPassed: true, isAttempted: true }), 'Play again');
    assert.equal(levelLabel({ state: 'available', isPassed: false, isAttempted: false }), 'Start');
    assert.equal(levelLabel({ state: 'in-progress', isPassed: false, isAttempted: true }), 'Continue');
    assert.equal(levelLabel({ state: 'locked', isPassed: false, isAttempted: false }), 'Locked');
    assert.match(src('pages/student/ModuleMissionPage.jsx'), /\{levelLabel\(level\)\}/, 'the picker shows it on every level');
  });

  test('Missions page: a cleared mission, folded or open, plays again; the others Start or Continue', () => {
    const level = (n, state) => ({ position: n, state, isPassed: state === 'completed', isAttempted: state !== 'available' && state !== 'locked', mission: { _id: `m${n}` } });
    const group = (state, levels) => ({ module: { _id: 'mod1', moduleNumber: 1 }, moduleState: 'in-progress', mission: { state, levels, totalLevels: levels.length, passedLevels: 0 } });
    assert.deepEqual(missionAction(group('completed', [level(1, 'completed')])), { label: 'Play again', icon: 'refresh', to: '/student/modules/mod1/mission' });
    assert.equal(missionAction(group('available', [level(1, 'available')])).label, 'Start');
    assert.equal(missionAction(group('in-progress', [level(1, 'completed'), level(2, 'available')])).label, 'Continue: Level 2');
    const page = src('pages/student/MissionsPage.jsx');
    const row = page.slice(page.indexOf('mcard--row'), page.indexOf('mcard__head'));
    assert.match(row, /mcard__again[^>]*>\{action\.label\}/, 'the folded row of a cleared mission has the button too');
  });

  test('module page: "Review the levels" is gone', () => {
    const page = src('pages/student/ModuleDetailPage.jsx');
    assert.doesNotMatch(page, /Review the levels|Open mission/);
    assert.match(page, /playLabel\(\{ passed: entry\.mission\.state === LESSON_STATE\.COMPLETED/);
  });

  test('level intro: passed says Play again whatever the game calls its start; not passed keeps its own label', () => {
    assert.ok(buttons(ui.intro({ passed: true })).includes('Play again'));
    assert.ok(!buttons(ui.intro({ passed: true })).includes('Open the Bug Lab'));
    assert.ok(buttons(ui.intro({ passed: false })).includes('Open the Bug Lab'));
    const running = buttons(ui.intro({ passed: true, resume: { label: 'Resume level', onResume() {} }, startLabel: 'Start again' }));
    assert.ok(running.includes('Resume level') && running.includes('Play again') && !running.includes('Start again'), running.join(' | '));
    assert.match(src('pages/student/MissionPlayPage.jsx'), /passed=\{Boolean\(data\.isPassed\)\}/);
  });

  test('level end: passed now or before says Play again; never passed says Retry level', () => {
    const end = (passed, levelPassed) => ({ passed, levelPassed, primary: passed ? 'next' : 'retry', next: null, finish: null, continueModule: null, backToModules: null, secondary: { label: 'Back to module missions', to: '/x' } });
    assert.ok(buttons(ui.actions(end(true, true))).includes('Play again'));
    assert.ok(buttons(ui.actions(end(false, true))).includes('Play again'), 'a replay that failed: the level is still passed');
    const never = buttons(ui.actions(end(false, false)));
    assert.ok(never.includes('Retry level') && !never.includes('Play again'));
  });
});
