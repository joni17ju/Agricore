/**
 * Module 1 scenario game: the seeded display order of the decision cards maps
 * back to the right decision ids; the server still scores by id and accepts
 * only valid ids; and the audio manager's rules (file when present, generated
 * fallback otherwise, ducking, mute, per-layer volume, one voice at a time).
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { decisionIdAt, displayOrder } from '../../frontend/src/components/missions/scenario/cardOrder.js';
import { DUCK_LEVEL, createAudioManager, urls } from '../../frontend/src/components/missions/scenario/audio/audioManager.js';
import { splitBubbles } from '../../frontend/src/components/missions/scenario/scenes.js';
import { ageSession, seedFixture, startTestServer } from './helpers.js';

const CHOICES = [
  { id: 'c1', title: 'A', points: 100 },
  { id: 'c2', title: 'B', points: 0 },
  { id: 'c3', title: 'C', points: 20 },
];

describe('the card display order', () => {
  test('is a seeded shuffle: the same attempt deals the same way, the data is not changed', () => {
    const copy = JSON.parse(JSON.stringify(CHOICES));
    const a = displayOrder(CHOICES, 12345, '1:s1');
    const b = displayOrder(CHOICES, 12345, '1:s1');
    assert.deepEqual(a.map((c) => c.id), b.map((c) => c.id));
    assert.deepEqual(CHOICES, copy, 'the scenario data is untouched');
    assert.deepEqual([...a.map((c) => c.id)].sort(), ['c1', 'c2', 'c3'], 'every card is still there, once');
  });

  test('the best card is not always first across attempts', () => {
    const firstIds = new Set();
    for (let seed = 1; seed <= 40; seed += 1) firstIds.add(displayOrder(CHOICES, seed, '1:s1')[0].id);
    assert.equal(firstIds.size, 3, 'each card leads in some attempts');
  });

  test('the position picked maps back to the decision id that is sent', () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const order = displayOrder(CHOICES, seed, '2:s2');
      order.forEach((card, pos) => assert.equal(decisionIdAt(order, pos), card.id));
    }
    assert.equal(decisionIdAt([], 0), null);
  });

  test('long prompts become 1–3 bubbles with the exact wording', () => {
    const prompt = 'Two weeks before harvest, a tomato farmer sees leaf spots spreading across the field. The buyer has warned that blemished fruit will be rejected.';
    const parts = splitBubbles(prompt);
    assert.ok(parts.length >= 1 && parts.length <= 3);
    assert.equal(parts.join(' '), prompt);
    assert.deepEqual(splitBubbles('Short line.'), ['Short line.']);
  });
});

describe('the server scores decisions by id', () => {
  let ctx;
  let fx;
  before(async () => {
    ctx = await startTestServer();
    fx = await seedFixture(ctx);
  });
  after(async () => {
    await ctx?.stop();
  });
  const play = async (choices) => {
    const s = await ctx.call('POST', '/missionAttempts/start', { token: fx.tokens.ana, body: { missionId: fx.mission._id } });
    await ageSession(ctx.models, s.body.attemptId);
    return ctx.call('POST', '/missionAttempts', { token: fx.tokens.ana, body: { attemptId: s.body.attemptId, studentId: fx.ana._id, missionId: fx.mission._id, answers: { choices } } });
  };
  test('a valid id scores its points, whatever position the card was shown in', async () => {
    const r = await play({ s1: 'good' });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.score, 100);
  });
  test('an unknown id, or a position instead of an id, earns nothing', async () => {
    for (const bad of ['0', '1', 'c9', 'nope']) {
      const r = await play({ s1: bad });
      assert.equal(r.status, 201);
      assert.equal(r.body.score, 0, `"${bad}" must not score`);
      assert.equal(r.body.breakdown.results[0].choiceId, null);
    }
  });
});

/* ── The audio manager, with a fake Web Audio context ── */
class Param {
  constructor(v) { this.value = v; }
  setTargetAtTime(v) { this.value = v; }
  setValueAtTime(v) { this.value = v; }
  exponentialRampToValueAtTime(v) { this.value = v; }
  cancelScheduledValues() {}
}
function fakeContext(log) {
  const node = () => ({ connect() {}, disconnect() {} });
  return {
    state: 'running',
    currentTime: 0,
    destination: {},
    createGain: () => ({ ...node(), gain: new Param(1) }),
    createBufferSource() {
      const s = {
        ...node(),
        buffer: null,
        loop: false,
        onended: null,
        start() { log.push(['play', s.buffer?.url, s.loop]); },
        stop() { log.push(['stop', s.buffer?.url]); s.onended?.(); },
      };
      return s;
    },
    decodeAudioData: (data) => Promise.resolve({ url: data.url, duration: 1.5 }),
    resume: () => Promise.resolve(),
    suspend: () => Promise.resolve(),
    close: () => Promise.resolve(),
  };
}
function setup(files = []) {
  const log = [];
  const calls = [];
  const synth = {
    SFX_GENERATORS: new Proxy({}, { get: (_, name) => () => calls.push(`sfx:${String(name)}`) }),
    startMusic: (c, g, mood) => { calls.push(`music:${mood}`); return { stop: () => calls.push(`stop-music:${mood}`) }; },
    startAmbience: (c, g, type) => (type === 'crowd' ? null : { stop: () => calls.push(`stop-amb:${type}`) }),
    blip: () => calls.push('blip'),
  };
  const audio = createAudioManager({
    createContext: () => fakeContext(log),
    fetchFile: async (url) => (files.includes(url) ? { url } : null),
    synth,
    speech: null,
  });
  audio.unlock();
  return { audio, log, calls };
}
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('the scenario audio manager', () => {
  test('nothing exists before the first tap; unlock creates the audio', () => {
    const audio = createAudioManager({ createContext: () => fakeContext([]), fetchFile: async () => null, synth: {}, speech: null });
    assert.equal(audio.state.started, false);
    audio.sfx('click');
    assert.equal(audio.state.started, false);
    audio.unlock();
    assert.equal(audio.state.started, true);
  });

  test('a sound effect uses its file when present, the generated sound otherwise', async () => {
    const { audio, log, calls } = setup([urls.sfx('correct')]);
    audio.preload([urls.sfx('correct'), urls.sfx('wrong')]);
    await flush();
    await flush();
    audio.sfx('correct');
    audio.sfx('wrong');
    assert.ok(log.some(([k, u]) => k === 'play' && u === urls.sfx('correct')), 'the recorded file played');
    assert.ok(calls.includes('sfx:wrong'), 'the missing one was generated');
    assert.ok(!calls.includes('sfx:correct'));
  });

  test('music and ambience: file, generated, or silent', async () => {
    const { audio, log, calls } = setup([urls.music('calm')]);
    audio.preload([urls.music('calm')]);
    await flush();
    await flush();
    audio.setMood('calm');
    assert.equal(audio.state.music.source, 'file');
    assert.ok(log.some(([k, u, loop]) => k === 'play' && u === urls.music('calm') && loop));
    audio.setMood('tense');
    assert.equal(audio.state.music.source, 'generated');
    assert.ok(calls.includes('music:tense'));
    audio.setAmbience('crowd');
    assert.equal(audio.state.ambience.source, 'silent');
    audio.setAmbience('rain');
    assert.equal(audio.state.ambience.source, 'generated');
  });

  test('music ducks while a voice line plays, and comes back after', async () => {
    const line = urls.voice('l1-s1', 1);
    const { audio } = setup([line]);
    audio.preload([line]);
    await flush();
    await flush();
    assert.equal(audio.state.duck, 1);
    const h = audio.playVoice(line);
    assert.ok(h, 'the recorded line plays');
    assert.equal(audio.state.duck, DUCK_LEVEL);
    audio.stopVoice();
    await h.ended;
    assert.equal(audio.state.duck, 1);
    assert.equal(audio.playVoice(urls.voice('l1-s1', 2)), null, 'no file: nothing plays (the game uses blips instead)');
  });

  test('voices never overlap: a new line stops the one before', async () => {
    const a = urls.voice('l1-s1', 1);
    const b = urls.voice('l1-s1', 2);
    const { audio, log } = setup([a, b]);
    audio.preload([a, b]);
    await flush();
    await flush();
    audio.playVoice(a);
    audio.playVoice(b);
    assert.equal(audio.state.voices, 1);
    assert.ok(log.some(([k, u]) => k === 'stop' && u === a), 'the first line was stopped');
  });

  test('the global mute silences everything; each layer has its own volume', () => {
    const { audio, log, calls } = setup();
    audio.setMasterVolume(0.5);
    assert.equal(audio.state.masterGain, 0.5);
    audio.setMix({ music: 0.2, voice: 0.9, ambience: 0.1, sfx: 0.6 });
    assert.deepEqual(audio.state.busGains, { music: 0.2, voice: 0.9, ambience: 0.1, sfx: 0.6 });
    audio.setMuted(true);
    assert.equal(audio.state.masterGain, 0);
    const before = log.length + calls.length;
    audio.sfx('click');
    audio.blip({ freq: 300 }, 'a');
    assert.equal(log.length + calls.length, before, 'nothing plays while muted');
    audio.setMuted(false);
    assert.equal(audio.state.masterGain, 0.5);
  });

  test('closing stops music and ambience for good', () => {
    const { audio, calls } = setup();
    audio.setMood('calm');
    audio.setAmbience('wind');
    audio.close();
    assert.ok(calls.includes('stop-music:calm') && calls.includes('stop-amb:wind'));
    assert.equal(audio.state.closed, true);
    audio.setMood('happy');
    assert.equal(audio.state.music, null);
  });
});
