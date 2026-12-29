/**
 * The mission result screen, rendered for real (the React component, compiled
 * with the frontend's own bundler and rendered to HTML on the server) for
 * every game type: each end-of-level action (Next level, Retry level or Play again, Back to
 * module missions, Finish module, Continue to Module N) appears exactly once,
 * right under the score, and the headings and XP summary are not repeated.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { before, describe, test } from 'node:test';

const FRONTEND = path.resolve(new URL('../../frontend', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
let render;

before(async () => {
  const { build } = await import(pathToFileURL(path.join(FRONTEND, 'node_modules/rolldown/dist/index.mjs')).href);
  // The entry sits inside the frontend (so react and the router resolve), in an ignored cache folder.
  const dir = path.join(FRONTEND, 'node_modules/.cache/agricore-tests');
  fs.mkdirSync(dir, { recursive: true });
  const entry = path.join(dir, 'result-screen-entry.jsx');
  fs.writeFileSync(entry, `import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import MissionResult from '../../../src/components/missions/MissionResult.jsx';
export function render(props) {
  return renderToString(<MemoryRouter><MissionResult {...props} /></MemoryRouter>);
}
`);
  const out = path.join(os.tmpdir(), `agricore-result-screen-${process.pid}.mjs`);
  await build({
    input: entry,
    platform: 'node',
    logLevel: 'silent',
    moduleTypes: { '.css': 'empty', '.png': 'empty', '.svg': 'empty', '.webp': 'empty', '.jpg': 'empty' },
    transform: { define: { 'import.meta.env.DEV': 'false', 'import.meta.env.VITE_API_URL': '""', 'process.env.NODE_ENV': '"production"' } },
    output: { file: out, format: 'esm', codeSplitting: false },
  });
  ({ render } = await import(pathToFileURL(out).href));
});

const MODULE = { _id: 'm1', moduleNumber: 1, title: 'Introduction to Crop Protection', gameType: 'decision-making' };
const levelEnd = (kind) => ({
  pass: { passed: true, primary: 'next', isLast: false, mapPath: '/student/modules/m1/mission', next: { position: 2, title: 'Protect the Harvest', label: 'Next level: Protect the Harvest', to: '/student/missions/x2/play', enabled: true, reason: null }, finish: null, continueModule: null, backToModules: null, secondary: { label: 'Back to module missions', to: '/student/modules/m1/mission' } },
  fail: { passed: false, primary: 'retry', isLast: false, mapPath: '/student/modules/m1/mission', next: { position: 2, title: 'Protect the Harvest', label: 'Next level: Protect the Harvest', to: '/student/missions/x2/play', enabled: false, reason: 'Score 70 or more to unlock level 2.' }, finish: null, continueModule: null, backToModules: null, secondary: { label: 'Back to module missions', to: '/student/modules/m1/mission' } },
  last: { passed: true, primary: 'finish', isLast: true, mapPath: '/student/modules/m1/mission', next: null, finish: { label: 'Finish module', to: '/student/modules/m1/mission', state: {} }, continueModule: { label: 'Continue to Module 2: Plant Pathology', to: '/student/lessons/l21' }, backToModules: null, secondary: { label: 'Back to module missions', to: '/student/modules/m1/mission' } },
}[kind]);

/** A result as the mission page receives it (only what the screen reads). */
const result = (kind, breakdown = {}) => ({
  isPassed: kind !== 'fail',
  score: kind === 'fail' ? 40 : 90,
  xpEarned: kind === 'fail' ? 0 : 120,
  totalXP: 1200,
  level: { level: 5, progressPercent: 40 },
  leveledUp: false,
  newBadges: [],
  unlockedLessons: [],
  unlockedModule: null,
  moduleCleared: kind === 'last',
  rankBefore: null,
  rankAfter: null,
  breakdown,
  levelEnd: levelEnd(kind),
  lessonNext: null,
  nextStep: null,
});

// One case per game type: its own mission data and breakdown shape.
const GAMES = {
  'decision-making': { scenarioData: { title: 'Food Security', scenarios: [] }, breakdown: { results: [] } },
  identification: { scenarioData: { title: 'Leaf', symptomSpots: [], pathogenOptions: [{ id: 'a', commonName: 'Leaf spot', scientificName: 'Cercospora' }], correctPathogenId: 'a' }, breakdown: { spotsFound: 0, totalSpots: 0, misplacedMarks: 0, wrongGuesses: 0, identified: true } },
  matching: { scenarioData: { title: 'Match', columns: [], target: { name: 'Pest' } }, breakdown: { results: [], timeBonus: 0 } },
  'drag-and-drop': { scenarioData: { title: 'Weeds', rounds: [] }, breakdown: { rounds: [] } },
  'photo-labelling': { scenarioData: { title: 'Photos', rounds: [] }, breakdown: { rounds: [] } },
  'strategy-management': { scenarioData: { title: 'Strategy', pestOptions: [{ id: 'p', name: 'Pest', scientificName: 'P. pest' }], correctPestId: 'p', tactics: [], bestTacticIds: [], requiredTacticCount: 2 }, breakdown: { goals: { diagnosed: true, deployedRequired: true }, isBestCombination: true } },
  // A season that could not be checked (the shortest breakdown the screen accepts).
  'population-sim': { scenarioData: { title: 'Field', sim: {} }, breakdown: { invalid: true, error: 'test' } },
  'ipm-farm': { scenarioData: { title: 'Farm' }, breakdown: {} },
  inspection: { scenarioData: { title: 'Inspect', rounds: [] }, breakdown: { rounds: [] } },
  'plant-clinic': { scenarioData: { title: 'Clinic', plants: [], requests: [] }, breakdown: { clinic: true, requests: [], review: [], parts: {}, marks: {} } },
};

const count = (html, text) => html.split(text).length - 1;
const ACTIONS = ['Next level: Protect the Harvest', 'Retry level', 'Play again', 'aria-label="Back to module missions"', 'Finish module', 'Continue to Module 2: Plant Pathology'];

describe('the result screen of every game type', () => {
  for (const [gameType, game] of Object.entries(GAMES)) {
    test(`${gameType}: one row of actions, right under the score, for a pass, a fail and the last level`, () => {
      for (const kind of ['pass', 'fail', 'last']) {
        const html = render({
          result: result(kind, game.breakdown),
          answers: {},
          mission: { _id: 'x1', levelNumber: 1, maxXP: 150, gameType, scenarioData: game.scenarioData },
          module: { ...MODULE, gameType },
          onRetry: () => {},
        });
        const want = {
          pass: { 'Next level: Protect the Harvest': 1, 'Retry level': 0, 'Play again': 1, 'aria-label="Back to module missions"': 1, 'Finish module': 0, 'Continue to Module 2: Plant Pathology': 0 },
          fail: { 'Next level: Protect the Harvest': 1, 'Retry level': 1, 'Play again': 0, 'aria-label="Back to module missions"': 1, 'Finish module': 0, 'Continue to Module 2: Plant Pathology': 0 },
          last: { 'Next level: Protect the Harvest': 0, 'Retry level': 0, 'Play again': 1, 'aria-label="Back to module missions"': 1, 'Finish module': 1, 'Continue to Module 2: Plant Pathology': 1 },
        }[kind];
        for (const a of ACTIONS) assert.equal(count(html, a), want[a], `${gameType} ${kind}: "${a}"`);
        assert.equal(count(html, 'class="lab-actions '), 1, `${gameType} ${kind}: one action row`);
        assert.equal(count(html, '<h1'), 1, `${gameType} ${kind}: one heading`);
        assert.equal(count(html, 'mission-result__xp-gain'), 1, `${gameType} ${kind}: one XP summary`);
        assert.equal(count(html, 'leaf-confetti'), kind === 'fail' ? 0 : 1, `${gameType} ${kind}: at most one celebration`);
        // The row comes right after the score and XP, before any review or feedback.
        const row = html.indexOf('class="lab-actions ');
        assert.ok(row > html.indexOf('mission-result__xp-gain') && row < html.indexOf('mission-result__feedback'), `${gameType} ${kind}: the row sits under the score`);
        if (kind === 'fail') assert.ok(/disabled=""[^>]*>Next level|Next level: Protect the Harvest/.test(html));
      }
    });
  }
});
