/**
 * The Module 1 card choice (lift, switch, put back, confirm), the decision
 * effects (one for every Module 1 decision, drawn from known props), and the
 * shared "Leave this mission?" rules for every game type (when it appears,
 * its truthful message, which links it catches, and the back-button guard).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, test } from 'node:test';
import { initialPick, pickReducer } from '../../frontend/src/components/missions/scenario/selection.js';
import { DECISION_EFFECTS, KIND_EFFECTS, effectFor, kindOf } from '../../frontend/src/components/missions/scenario/decisionEffects.js';
import { SFX_NAMES } from '../../frontend/src/components/missions/scenario/audio/audioManager.js';
import { EXIT_TEXT, GUARD_KEY, createBackGuard, exitMessage, linkTarget, shouldConfirmExit } from '../../frontend/src/components/missions/exit/exitGuard.js';

const SCENARIO_DIR = new URL('../../frontend/src/components/missions/scenario/', import.meta.url);
const LINES = JSON.parse(fs.readFileSync(new URL('module1-lines.json', SCENARIO_DIR), 'utf8')).lines;
const LAYER = fs.readFileSync(new URL('EffectLayer.jsx', SCENARIO_DIR), 'utf8');
const block = (name) => LAYER.slice(LAYER.indexOf(`const ${name} = {`), LAYER.indexOf('\n};', LAYER.indexOf(`const ${name} = {`)));
const PROP_TYPES = new Set([...block('PROPS').matchAll(/^ {2}([a-zA-Z]+): /gm)].map((m) => m[1]));
const PARTICLE_TYPES = new Set([...block('PARTICLES').matchAll(/^ {2}([a-zA-Z]+): /gm)].map((m) => m[1]));
const HINT_TYPES = [...LAYER.match(/HINT_PROPS = new Set\(\[([^\]]+)\]/)[1].matchAll(/'([a-zA-Z]+)'/g)].map((m) => m[1]);

describe('choosing a decision card', () => {
  const ids = ['c2', 'c3', 'c1']; // the order the cards were dealt in
  test('a tap lifts a card; a tap on another switches; a second tap on the same card confirms', () => {
    let s = pickReducer(initialPick, { type: 'select', id: 'c3' });
    assert.deepEqual(s, { selected: 'c3', confirmed: null });
    s = pickReducer(s, { type: 'select', id: 'c1' });
    assert.deepEqual(s, { selected: 'c1', confirmed: null }, 'tapping a darkened card switches');
    s = pickReducer(s, { type: 'select', id: 'c1' });
    assert.deepEqual(s, { selected: 'c1', confirmed: 'c1' });
  });
  test('Confirm needs a lifted card; Escape puts it back; nothing changes after confirming', () => {
    assert.equal(pickReducer(initialPick, { type: 'confirm' }), initialPick);
    let s = pickReducer(initialPick, { type: 'select', id: 'c2' });
    assert.deepEqual(pickReducer(s, { type: 'unselect' }), { selected: null, confirmed: null });
    s = pickReducer(s, { type: 'confirm' });
    assert.equal(s.confirmed, 'c2');
    for (const action of [{ type: 'select', id: 'c3' }, { type: 'unselect' }, { type: 'switch', dir: 1, ids }, { type: 'confirm' }]) {
      assert.equal(pickReducer(s, action), s, `${action.type} after confirming`);
    }
    assert.equal(pickReducer(s, { type: 'reset' }), initialPick, 'the next situation starts fresh');
  });
  test('the arrow keys switch in the dealt order and wrap around', () => {
    let s = pickReducer(initialPick, { type: 'switch', dir: 1, ids });
    assert.equal(s.selected, 'c2');
    s = pickReducer(s, { type: 'switch', dir: 1, ids });
    assert.equal(s.selected, 'c3');
    s = pickReducer(pickReducer(s, { type: 'switch', dir: 1, ids }), { type: 'switch', dir: 1, ids });
    assert.equal(s.selected, 'c2', 'wraps');
    assert.equal(pickReducer({ selected: 'c2', confirmed: null }, { type: 'switch', dir: -1, ids }).selected, 'c1');
  });
});

describe('the decision effects', () => {
  const decisions = LINES.flatMap((line) => line.outcomes.map((o) => `${line.key}:${o.decisionId}`));

  test('every Module 1 decision has its own effect, and no effect is left over', () => {
    assert.equal(decisions.length, 24);
    assert.deepEqual([...decisions].sort(), Object.keys(DECISION_EFFECTS).sort());
    const looks = decisions.map((k) => {
      const e = DECISION_EFFECTS[k];
      return `${e.banner}|${e.props.map((p) => JSON.stringify(p)).join(',')}`;
    });
    assert.equal(new Set(looks).size, looks.length, 'no two decisions play the same animation');
  });

  test('each effect uses known props, particles, sounds and moves, and has a banner', () => {
    assert.ok(PROP_TYPES.size > 20, 'the prop list was read from EffectLayer.jsx');
    for (const [key, e] of [...Object.entries(DECISION_EFFECTS), ...Object.entries(KIND_EFFECTS)]) {
      assert.ok(e.props.length >= 1, key);
      for (const p of e.props) assert.ok(PROP_TYPES.has(p.type), `${key}: unknown prop ${p.type}`);
      if (e.particles) assert.ok(PARTICLE_TYPES.has(e.particles), `${key}: particles ${e.particles}`);
      if (e.sound) assert.ok(SFX_NAMES.includes(e.sound), `${key}: sound ${e.sound}`);
      if (e.camera) assert.ok(['push', 'shake'].includes(e.camera), key);
      if (e.light) assert.ok(['bright', 'dim', 'warm'].includes(e.light), key);
    }
    for (const e of Object.values(DECISION_EFFECTS)) assert.ok(e.banner && e.banner.length <= 14, e.banner);
    for (const sound of ['whoosh', 'spray', 'sprout', 'buzz', 'click', 'gate']) assert.ok(SFX_NAMES.includes(sound), sound);
  });

  test('a selected card only hints at the action, never at whether it works', () => {
    for (const type of HINT_TYPES) assert.ok(PROP_TYPES.has(type), type);
    for (const outcomeProp of ['mark', 'swarmGrow', 'swarmFlee', 'spotsSpread', 'spotsShrink', 'moldSpread', 'snailsMore', 'stallsFill', 'stallsEmpty', 'coinsIn', 'coinsAway']) {
      assert.ok(!HINT_TYPES.includes(outcomeProp), `${outcomeProp} would give the answer away`);
    }
  });

  test('the ending (good or bad) comes from the points, not from the effect', () => {
    const choice = { id: 'c1', icon: 'tractor' };
    assert.equal(effectFor('l1-s1', choice, true).tone, 'good');
    assert.equal(effectFor('l1-s1', choice, false).tone, 'bad');
    assert.equal(effectFor('l1-s1', choice, true).banner, 'GROWING!');
  });

  test('a decision that is not listed (an edited scenario) falls back to its kind', () => {
    const e = effectFor('l9-s9', { id: 'c7', icon: 'spray' }, true);
    assert.equal(kindOf({ icon: 'spray' }), 'control');
    assert.deepEqual(e.props, KIND_EFFECTS.control.props);
    assert.ok(e.banner);
    assert.ok(effectFor('l9-s9', { id: 'c7', icon: 'unknown-icon' }, false).props.length >= 1);
  });
});

describe('"Leave this mission?"', () => {
  test('appears only while a started run is being played', () => {
    assert.equal(shouldConfirmExit({ phase: 'playing', started: true }), true);
    assert.equal(shouldConfirmExit({ phase: 'playing', started: false }), false, 'nothing started yet: leave at once');
    assert.equal(shouldConfirmExit({ phase: 'intro', started: true }), false, 'intro');
    assert.equal(shouldConfirmExit({ phase: 'result', started: true }), false, 'result screen');
    assert.equal(shouldConfirmExit({ phase: 'submitting', started: true }), false, 'being submitted');
    assert.equal(shouldConfirmExit({ phase: 'ended', started: true }), false);
    assert.equal(shouldConfirmExit({ phase: 'playing', started: true, result: { score: 80 } }), false, 'after submission');
    assert.equal(shouldConfirmExit({ phase: 'playing', started: true, complete: true }), false, "the game's completion screen");
  });

  test('says truthfully whether the progress is kept', () => {
    assert.equal(EXIT_TEXT.title, 'Leave this mission?');
    assert.equal(exitMessage(true), 'Your progress is saved, so you can come back and continue later.');
    assert.equal(exitMessage(false), 'If you leave now, your current progress in this level will be lost.');
    assert.equal(EXIT_TEXT.stay, 'Stay');
    assert.equal(EXIT_TEXT.leave, 'Leave');
  });

  test('catches the links that leave this page, and only those', () => {
    const here = new URL('https://agricore.test/student/missions/m1/play');
    const a = (href, attrs = {}) => ({ getAttribute: (n) => (n === 'href' ? href : attrs[n] ?? null), hasAttribute: (n) => n in attrs });
    assert.equal(linkTarget(a('/student/modules/7/mission'), {}, here), '/student/modules/7/mission');
    assert.equal(linkTarget(a('/student'), { button: 0 }, here), '/student');
    assert.equal(linkTarget(a('https://agricore.test/student/lessons/3?x=1#top'), {}, here), '/student/lessons/3?x=1#top');
    assert.equal(linkTarget(a('/student'), { ctrlKey: true }, here), null, 'opens a new tab');
    assert.equal(linkTarget(a('/student'), { button: 1 }, here), null, 'middle click');
    assert.equal(linkTarget(a('/student', { target: '_blank' }), {}, here), null);
    assert.equal(linkTarget(a('/files/guide.pdf', { download: '' }), {}, here), null);
    assert.equal(linkTarget(a('https://example.org/'), {}, here), null, 'another site');
    assert.equal(linkTarget(a('#help'), {}, here), null);
    assert.equal(linkTarget(a('/student/missions/m1/play#x'), {}, here), null, 'the same page');
    assert.equal(linkTarget(a('/student'), { defaultPrevented: true }, here), null);
  });

  function fakeWindow() {
    const entries = [{ state: { idx: 0 } }];
    let at = 0;
    const listeners = [];
    const win = {
      history: {
        get state() { return entries[at].state; },
        get length() { return entries.length; },
        pushState(state) { entries.splice(at + 1); entries.push({ state }); at += 1; },
        back() { if (at > 0) { at -= 1; listeners.forEach((fn) => fn(entries[at].state)); } },
      },
    };
    return { win, entries: () => entries, at: () => at, pop: (fn) => listeners.push(fn) };
  }

  test('the first back press asks instead of leaving; Stay keeps the guard; no loops', () => {
    const w = fakeWindow();
    let asked = 0;
    const guard = createBackGuard(w.win, () => { asked += 1; });
    w.pop((state) => guard.onPop(state));
    guard.arm();
    guard.arm();
    assert.equal(w.entries().length, 2, 'one extra entry, however often it is armed');
    assert.equal(w.win.history.state[GUARD_KEY], true);
    w.win.history.back();
    assert.equal(asked, 1, 'the back press opened the dialog');
    assert.equal(w.at(), 0, 'still on the mission page');
    guard.stay();
    assert.equal(w.win.history.state[GUARD_KEY], true, 'Stay: guarded again');
    w.win.history.back();
    assert.equal(asked, 2, 'asks again on the next back press');
  });

  test('disarming removes the extra entry without asking; Leave does not unwind', () => {
    const w = fakeWindow();
    let asked = 0;
    const guard = createBackGuard(w.win, () => { asked += 1; });
    w.pop((state) => guard.onPop(state));
    guard.arm();
    guard.disarm();
    assert.equal(asked, 0);
    assert.equal(w.at(), 0, 'back where it was: no extra back press needed later');
    guard.disarm();
    assert.equal(w.at(), 0);
    guard.arm();
    guard.disarm({ unwind: false });
    assert.equal(w.at(), 1, 'Leave replaces the entry by navigating instead');
    w.win.history.back();
    assert.equal(asked, 0, 'not armed: the back button just works');
  });

  test('re-armed while the unwinding is pending (React double effects): still guarded', () => {
    const w = fakeWindow();
    let asked = 0;
    const guard = createBackGuard(w.win, () => { asked += 1; });
    w.pop((state) => guard.onPop(state));
    // The browser handles back() later (asynchronously).
    const pending = [];
    const realBack = w.win.history.back;
    w.win.history.back = () => pending.push(realBack);
    guard.arm();
    guard.disarm();
    guard.arm();
    pending.forEach((run) => run());
    assert.equal(w.win.history.state[GUARD_KEY], true, 'the entry is back on top');
    assert.equal(asked, 0);
  });
});
