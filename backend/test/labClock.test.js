/**
 * The Bug Lab clock in the browser: the clock rules (mm:ss, the bar colours,
 * the ticks in the last 10 seconds, the device clock corrected by the server),
 * the sounds (a woodblock tick and a chime, silent when muted or when the tab
 * is hidden), the pieces rendered for real (the clock pill, the "Ready?
 * Start level" panel, the time's up message, the result screen split), and
 * the clock step in the intro and the tutorial.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { before, describe, test } from 'node:test';

const FRONTEND = path.resolve(new URL('../../frontend', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const front = (rel) => import(pathToFileURL(path.join(FRONTEND, 'src', rel)).href);
const rules = await front('components/missions/pest/clockRules.js');

describe('clock rules', () => {
  test('mm:ss, rounded up so 00:01 shows until the end', () => {
    assert.equal(rules.formatClock(270), '04:30');
    assert.equal(rules.formatClock(0.2), '00:01');
    assert.equal(rules.formatClock(-3), '00:00');
  });

  test('green, then amber under 30% left, red in the last 10 seconds; the bonus meter follows the speed factor', () => {
    assert.equal(rules.clockView(270, 270).tone, 'ok');
    assert.equal(rules.clockView(270, 270).bonusPercent, 100);
    assert.equal(rules.clockView(82, 270).tone, 'ok');
    assert.equal(rules.clockView(80, 270).tone, 'low');
    assert.equal(rules.clockView(10, 270).tone, 'last');
    assert.equal(rules.clockView(0, 270).tone, 'over');
    assert.equal(rules.clockView(0, 270).bonusPercent, 0);
    assert.equal(rules.clockView(81, 270).bonusPercent, 50, '70% of the time used: half the bonus');
  });

  test('ticks: none before the last 10 seconds, once a second, then twice a second (urgent) in the last 5', () => {
    assert.equal(rules.tickAt(10.5), null);
    assert.deepEqual(rules.tickAt(9.2), { slot: 10, urgent: false });
    assert.deepEqual(rules.tickAt(5.4), { slot: 6, urgent: false });
    assert.deepEqual(rules.tickAt(4.8), { slot: 5, urgent: true });
    assert.deepEqual(rules.tickAt(4.4), { slot: 4.5, urgent: true });
    assert.equal(rules.tickAt(0), null);
  });

  test('time left uses the server clock: a device clock that is off does not change it', () => {
    const answer = { startedAt: '2026-01-01T00:00:00.000Z', serverNow: '2026-01-01T00:01:40.000Z', limitSeconds: 270 };
    const deviceAhead = Date.parse('2026-01-01T05:00:00.000Z');
    assert.equal(rules.remainingFrom(answer, deviceAhead, deviceAhead), 170);
    assert.equal(rules.remainingFrom(answer, deviceAhead, deviceAhead + 20000), 150);
    assert.equal(rules.remainingFrom({ startedAt: null, limitSeconds: 270 }, 0, 0), 270);
  });
});

describe('clock sounds', () => {
  /** A stand-in Web Audio context that counts the oscillators started. */
  function fakeAudio() {
    const started = [];
    const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} });
    const node = () => ({ connect() {}, disconnect() {} });
    class Ctx {
      constructor() { this.state = 'running'; this.currentTime = 0; this.sampleRate = 22050; this.destination = node(); }
      createGain() { return { ...node(), gain: param() }; }
      createOscillator() { const o = { ...node(), frequency: param(), start: (t) => started.push(o.frequency), stop() {} }; return o; }
      createBiquadFilter() { return { ...node(), frequency: param(), Q: param() }; }
      createBuffer() { return { getChannelData: () => new Float32Array(1) }; }
      createBufferSource() { return { ...node(), start() {}, stop() {} }; }
      resume() { this.state = 'running'; return Promise.resolve(); }
      suspend() { this.state = 'suspended'; return Promise.resolve(); }
      close() { return Promise.resolve(); }
    }
    return { Ctx, started };
  }

  test('a woodblock tick and a two-note chime; nothing when muted or when the tab is hidden', async () => {
    const { Ctx, started } = fakeAudio();
    globalThis.window = { AudioContext: Ctx };
    globalThis.document = { hidden: false };
    const { createMissionSoundEngine } = await front('components/missions/sound/missionSounds.js');
    const engine = createMissionSoundEngine();
    engine.unlock(); // only after a user action (the mission page calls it from a tap)
    const before = started.length;
    engine.play('woodblock', false);
    assert.equal(started.length - before, 2, 'a tick is a body tone and one overtone');
    engine.play('timeup');
    assert.equal(started.length - before, 4, 'the chime is two notes');
    globalThis.document.hidden = true;
    engine.play('woodblock', true);
    assert.equal(started.length - before, 4, 'silent while the tab is hidden');
    globalThis.document.hidden = false;
    engine.setMuted(true);
    engine.play('woodblock', true);
    engine.play('timeup');
    assert.equal(started.length - before, 4, 'silent when muted');
    delete globalThis.window;
    delete globalThis.document;
  });

  test('no audio before a user action', async () => {
    const { Ctx, started } = fakeAudio();
    globalThis.window = { AudioContext: Ctx };
    globalThis.document = { hidden: false };
    const { createMissionSoundEngine } = await front('components/missions/sound/missionSounds.js');
    createMissionSoundEngine().play('woodblock');
    assert.equal(started.length, 0);
    delete globalThis.window;
    delete globalThis.document;
  });
});

describe('the clock on screen', () => {
  let ui;
  before(async () => {
    const { build } = await import(pathToFileURL(path.join(FRONTEND, 'node_modules/rolldown/dist/index.mjs')).href);
    const dir = path.join(FRONTEND, 'node_modules/.cache/agricore-tests');
    fs.mkdirSync(dir, { recursive: true });
    const entry = path.join(dir, 'lab-clock-entry.jsx');
    fs.writeFileSync(entry, `import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { ClockPill, StartPanel, TimeUpBanner } from '../../../src/components/missions/pest/LabClock.jsx';
import MissionResult from '../../../src/components/missions/MissionResult.jsx';
export const pill = (clock) => renderToString(<ClockPill clock={clock} />);
export const start = (clock) => renderToString(<StartPanel clock={clock} onTutorial={() => {}} />);
export const timeUp = () => renderToString(<TimeUpBanner onClose={() => {}} />);
export const result = (props) => renderToString(<MemoryRouter><MissionResult {...props} /></MemoryRouter>);
`);
    const out = path.join(os.tmpdir(), `agricore-lab-clock-${process.pid}.mjs`);
    await build({
      input: entry,
      platform: 'node',
      logLevel: 'silent',
      moduleTypes: { '.css': 'empty', '.png': 'empty', '.svg': 'empty', '.webp': 'empty', '.jpg': 'empty' },
      transform: { define: { 'import.meta.env.DEV': 'false', 'import.meta.env.VITE_API_URL': '""', 'process.env.NODE_ENV': '"production"' } },
      output: { file: out, format: 'esm', codeSplitting: false },
    });
    ui = await import(pathToFileURL(out).href);
    fs.rmSync(out, { force: true });
  });

  const clock = (over) => ({ loaded: true, started: true, starting: false, error: null, limit: 270, remaining: 270, pulse: null, start() {}, ...over });

  test('the pill: mm:ss, a bar and the speed bonus meter, coloured by the time left', () => {
    const full = ui.pill(clock({ remaining: 200 }));
    assert.match(full, /data-tour="clock"/);
    assert.match(full, /role="timer"/);
    assert.match(full, />03:20</);
    assert.match(full, /is-ok/);
    assert.match(full, /Speed bonus/);
    assert.match(full, /100%/);
    assert.match(ui.pill(clock({ remaining: 60 })), /is-low/);
    assert.match(ui.pill(clock({ remaining: 7 })), /is-last/);
    assert.match(ui.pill(clock({ remaining: 0 })), /is-over[\s\S]*>00:00</);
    const waiting = ui.pill(clock({ started: false }));
    assert.match(waiting, /is-waiting/);
    assert.match(waiting, /starts when you press Start/);
  });

  test('"Ready?" with a Start level button, the times, and that nothing is cut off at zero', () => {
    const html = ui.start(clock({ started: false }));
    assert.match(html, /Ready\?/);
    assert.match(html, /Start level/);
    assert.match(html, /04:30/);
    assert.match(html, /01:48/, 'the full bonus window is 40% of the time');
    assert.match(html, /you can still finish the level/);
  });

  test("time's up keeps the level open", () => {
    const html = ui.timeUp();
    assert.match(html, /role="status"/);
    assert.match(html, /Time(&#x27;|')s up!/);
    assert.match(html, /The speed bonus is over, but you can keep playing\./);
  });

  test('the result screen shows Time, Speed bonus, Accuracy XP and Speed bonus XP', () => {
    const html = ui.result({
      result: { isPassed: true, score: 90, xpEarned: 30, totalXP: 900, level: { level: 3, progressPercent: 10 }, leveledUp: false, newBadges: [], unlockedLessons: [], unlockedModule: null, moduleCleared: false, breakdown: {}, levelEnd: null, lessonNext: null, nextStep: null, timer: { limitSeconds: 270, timeSpentSeconds: 95, speedFactor: 1, accuracyXP: 108, speedBonusXP: 27, totalXP: 135 } },
      answers: {},
      mission: { _id: 'x', levelNumber: 1, gameType: 'pest-identification', scenarioData: { title: 'Bugs', specimens: [] } },
      module: { _id: 'm3', moduleNumber: 3, title: 'Entomology', gameType: 'matching' },
    });
    for (const label of ['Time', 'Speed bonus', 'Accuracy XP', 'Speed bonus XP']) assert.match(html, new RegExp(`> ?${label}</dt>`));
    assert.match(html, /01:35/);
    assert.match(html, /108/);
    assert.match(html, /27/);
    assert.match(html, /beats your best run/);
  });
});

describe('the clock is explained', () => {
  test('one clock step in the tutorial, and in the intro', async () => {
    const { buildPestTour } = await front('components/missions/pest/pestTour.js');
    const steps = buildPestTour({ level: 1, data: { steps: ['examine', 'identify'] }, mode: 'full' });
    assert.equal(steps.filter((s) => s.target === 'clock').length, 1);
    const src = fs.readFileSync(path.join(FRONTEND, 'src/components/missions/intro/introContent.js'), 'utf8');
    assert.match(src, /title: 'Beat the clock'/);
    assert.match(fs.readFileSync(path.join(FRONTEND, 'src/components/missions/intro/live/PestLive.jsx'), 'utf8'), /mi-lab__clock/);
  });

  test('the Bug Lab shows "Ready? Start level" only after the tutorial, and never after the level is sent', () => {
    const src = fs.readFileSync(path.join(FRONTEND, 'src/components/missions/pest/PestIdGame.jsx'), 'utf8');
    assert.match(src, /clock\.loaded && !clock\.started && !tour && !submitted && !stale && <StartPanel/);
  });
});
