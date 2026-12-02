/**
 * Audio for the Module 1 scenario game: four layers (music, voice, ambience,
 * effects), each with its own volume, under one master that follows the
 * mission's global mute and volume (the speaker in the mission header).
 *
 * Every sound can come from a recorded file in /audio/module-1/... (used when
 * it exists) or from a generated Web Audio fallback (used until a file is
 * ready, or when there is none). Nothing plays before the first tap (unlock),
 * everything pauses while the tab is hidden, and close() stops it all when
 * the student leaves the mission.
 *
 * The browser parts are injectable (createContext, fetchFile, synth, speech)
 * so the rules can be tested in Node.
 */
import { hasAudio } from '../assetManifest.js';
import * as defaultSynth from './synth.js';

export const AUDIO_BASE = '/audio/module-1';
export const DEFAULT_MIX = Object.freeze({ music: 0.4, voice: 1, ambience: 0.35, sfx: 0.7 });
export const SFX_NAMES = Object.freeze(['deal', 'flip', 'hover', 'select', 'confirm', 'correct', 'wrong', 'xp', 'streak', 'transition', 'bubble', 'click', 'complete', 'whoosh', 'spray', 'sprout', 'buzz', 'gate']);
export const MUSIC_MOODS = Object.freeze(['calm', 'curious', 'tense', 'happy', 'victory', 'sad']);
export const AMBIENCE_TYPES = Object.freeze(['birds', 'wind', 'crowd', 'insects', 'water', 'crickets', 'rain']);
/** Music is lowered to this share of its volume while a character speaks. */
export const DUCK_LEVEL = 0.4;

export const urls = {
  voice: (scenarioKey, n) => `${AUDIO_BASE}/voice/${scenarioKey}-${n}.mp3`,
  outcome: (scenarioKey, decisionId) => `${AUDIO_BASE}/voice/${scenarioKey}-outcome-${decisionId}.mp3`,
  music: (mood) => `${AUDIO_BASE}/music/${mood}.mp3`,
  ambience: (type) => `${AUDIO_BASE}/ambience/${type}.mp3`,
  sfx: (name) => `${AUDIO_BASE}/sfx/${name}.mp3`,
};

/**
 * Fetches a file as an ArrayBuffer, or null when it is missing. Only files
 * listed in module-1-assets.json are requested (no failed requests for the
 * many files that are generated instead); an SPA fallback page is not audio.
 */
async function defaultFetchFile(url) {
  if (!(await hasAudio(url))) return null;
  try {
    const res = await fetch(url, { cache: 'force-cache' });
    if (!res.ok) return null;
    const type = res.headers.get('content-type') ?? '';
    if (type && !/audio|octet-stream|mpeg|ogg/.test(type)) return null;
    return await res.arrayBuffer();
  } catch {
    return null;
  }
}

const defaultContext = () => {
  const Ctx = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;
  return Ctx ? new Ctx() : null;
};

export function createAudioManager({
  createContext = defaultContext,
  fetchFile = defaultFetchFile,
  synth = defaultSynth,
  speech = typeof window !== 'undefined' ? window.speechSynthesis : null,
  // Development and tests only: told about every sound that actually plays.
  onEvent = null,
} = {}) {
  const emit = (type, detail) => onEvent?.({ type, detail, at: Date.now() });
  let ctx = null;
  let master = null;
  const bus = {};
  let duckNode = null;
  let muted = false;
  let masterVolume = 1;
  const mix = { ...DEFAULT_MIX };
  let closed = false;
  // url → Promise<AudioBuffer|null>, and the settled results (for instant "is it ready?" checks).
  const loading = new Map();
  const ready = new Map();
  let music = null; // { mood, gain, handle }
  let ambience = null;
  let voice = null; // { stop() }
  let lastHover = 0;
  const live = { voices: 0 }; // for tests: never more than one voice at a time

  const now = () => (ctx ? ctx.currentTime : 0);
  const ramp = (param, value, time = 0.08) => {
    if (!param) return;
    if (typeof param.setTargetAtTime === 'function') param.setTargetAtTime(value, now(), time);
    else param.value = value;
  };
  const masterLevel = () => (muted ? 0 : masterVolume);
  const applyLevels = () => {
    if (!ctx) return;
    ramp(master.gain, masterLevel());
    for (const k of Object.keys(DEFAULT_MIX)) ramp(bus[k].gain, mix[k]);
  };

  function unlock() {
    if (closed) return false;
    if (!ctx) {
      ctx = createContext();
      if (!ctx) return false;
      master = ctx.createGain();
      master.gain.value = masterLevel();
      master.connect(ctx.destination);
      for (const k of Object.keys(DEFAULT_MIX)) {
        bus[k] = ctx.createGain();
        bus[k].gain.value = mix[k];
      }
      // Music goes through the duck node, so voice can lower it without touching the slider.
      duckNode = ctx.createGain();
      duckNode.gain.value = 1;
      bus.music.connect(duckNode);
      duckNode.connect(master);
      bus.voice.connect(master);
      bus.ambience.connect(master);
      bus.sfx.connect(master);
      if (muted) ctx.suspend?.().catch?.(() => {});
    }
    const hidden = typeof document !== 'undefined' && document.hidden;
    // Muted stays paused (setMuted(false) resumes it).
    if (ctx.state === 'suspended' && !hidden && !muted) ctx.resume?.().catch?.(() => {});
    return true;
  }

  /** Loads (once) and decodes a file; resolves null when it is missing or cannot be decoded. */
  function load(url) {
    if (loading.has(url)) return loading.get(url);
    const p = (async () => {
      const data = await fetchFile(url);
      if (!data || !ctx) return null;
      try {
        return await ctx.decodeAudioData(data);
      } catch {
        return null;
      }
    })().then((buffer) => {
      ready.set(url, buffer);
      return buffer;
    });
    loading.set(url, p);
    return p;
  }
  /** Starts loading several files (the current and next scenario); never blocks. */
  function preload(list) {
    if (!ctx) return;
    list.filter(Boolean).forEach((u) => load(u));
  }
  const bufferFor = (url) => ready.get(url) ?? null;

  function playBuffer(buffer, out, { loop = false } = {}) {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = loop;
    src.connect(out);
    src.start?.();
    return src;
  }

  function sfx(name) {
    if (!ctx || closed || muted) return;
    if (name === 'hover') {
      const t = Date.now();
      if (t - lastHover < 90) return; // rate limited
      lastHover = t;
    }
    const buffer = bufferFor(urls.sfx(name));
    if (buffer) playBuffer(buffer, bus.sfx);
    else synth.SFX_GENERATORS?.[name]?.(ctx, bus.sfx);
    emit('sfx', buffer ? `${name}:file` : name);
  }

  function duck(on) {
    if (duckNode) ramp(duckNode.gain, on ? DUCK_LEVEL : 1, 0.15);
    emit('duck', on);
  }

  /** A looping layer that crossfades: the file when it is loaded, otherwise the generated one (or silence). */
  function swapLoop(current, key, url, makeGenerated, outBus) {
    if (current?.key === key) return current;
    if (current) {
      ramp(current.gain.gain, 0, 0.4);
      const old = current;
      setTimeout(() => old.handle?.stop?.(), 1600);
    }
    if (!ctx || key === null) return null;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(outBus);
    const entry = { key, gain, handle: null };
    const buffer = bufferFor(url);
    if (buffer) {
      const src = playBuffer(buffer, gain, { loop: true });
      entry.handle = { stop: () => src.stop?.() };
      entry.source = 'file';
    } else {
      entry.handle = makeGenerated(gain);
      entry.source = entry.handle ? 'generated' : 'silent';
      // When the file finishes loading later, switch to it.
      load(url).then((b) => {
        if (b && !closed && (outBus === bus.music ? music : ambience) === entry) {
          entry.handle?.stop?.();
          const src = playBuffer(b, gain, { loop: true });
          entry.handle = { stop: () => src.stop?.() };
          entry.source = 'file';
        }
      });
    }
    ramp(gain.gain, 1, 0.5);
    return entry;
  }

  // What should loop now; while muted nothing is started (it starts on unmute).
  const wanted = { mood: null, ambience: null };
  function setMood(mood) {
    wanted.mood = mood;
    if (!ctx || closed) return;
    if (muted) {
      music = swapLoop(music, null, null, () => null, bus.music);
      return;
    }
    music = swapLoop(music, mood, mood ? urls.music(mood) : null, (g) => synth.startMusic?.(ctx, g, mood) ?? null, bus.music);
  }
  function setAmbience(type) {
    wanted.ambience = type;
    if (!ctx || closed) return;
    if (muted) {
      ambience = swapLoop(ambience, null, null, () => null, bus.ambience);
      return;
    }
    ambience = swapLoop(ambience, type, type ? urls.ambience(type) : null, (g) => synth.startAmbience?.(ctx, g, type) ?? null, bus.ambience);
  }

  function stopVoice() {
    if (voice) {
      voice.stop();
      voice = null;
    }
    if (speech && typeof speech.cancel === 'function') speech.cancel();
    duck(false);
  }

  /**
   * Plays a recorded line (if its file is loaded). Returns a handle with
   * `ended` (a promise) or null when there is no file. A new line always
   * stops the one before: voices never overlap.
   */
  function playVoice(url) {
    if (!ctx || closed) return null;
    const buffer = bufferFor(url);
    if (!buffer) return null;
    stopVoice();
    const src = playBuffer(buffer, bus.voice);
    live.voices += 1;
    emit('voice', url);
    duck(true);
    let done;
    const ended = new Promise((r) => { done = r; });
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      live.voices -= 1;
      if (voice?.src === src) {
        voice = null;
        duck(false);
      }
      done();
    };
    src.onended = finish;
    voice = { src, stop: () => { try { src.stop?.(); } catch { /* stopped */ } finish(); } };
    return { ended, duration: buffer.duration };
  }

  /** "Read aloud" with the browser's speech (off by default). Resolves when done; never throws. */
  function speak(text, profile = {}) {
    if (!speech || typeof window === 'undefined' || typeof window.SpeechSynthesisUtterance !== 'function' || muted) return null;
    stopVoice();
    const u = new window.SpeechSynthesisUtterance(text);
    u.pitch = profile.pitch ?? 1;
    u.rate = profile.rate ?? 1;
    u.volume = Math.min(1, masterLevel() * mix.voice);
    duck(true);
    const ended = new Promise((resolve) => {
      u.onend = () => { duck(false); resolve(); };
      u.onerror = () => { duck(false); resolve(); };
    });
    try {
      speech.speak(u);
    } catch {
      duck(false);
      return null;
    }
    voice = { stop: () => speech.cancel() };
    return { ended };
  }

  function blip(profile, letter) {
    if (!ctx || closed || muted) return;
    synth.blip?.(ctx, bus.voice, profile, letter);
    emit('blip', letter);
  }

  return {
    unlock,
    load,
    preload,
    has: (url) => Boolean(bufferFor(url)),
    sfx,
    setMood,
    setAmbience,
    playVoice,
    speak,
    blip,
    stopVoice,
    duck,
    setMuted(value) {
      muted = Boolean(value);
      applyLevels();
      if (muted) {
        stopVoice();
        // Muted: stop the loops and pause the audio altogether (no silent notes keep being made).
        setMood(wanted.mood);
        setAmbience(wanted.ambience);
        ctx?.suspend?.().catch?.(() => {});
      } else if (ctx && !closed) {
        if (!(typeof document !== 'undefined' && document.hidden)) ctx.resume?.().catch?.(() => {});
        setMood(wanted.mood);
        setAmbience(wanted.ambience);
      }
      emit('muted', muted);
    },
    setMasterVolume(value) {
      masterVolume = Math.max(0, Math.min(1, Number(value) || 0));
      applyLevels();
    },
    setMix(partial) {
      for (const [k, v] of Object.entries(partial ?? {})) if (k in mix) mix[k] = Math.max(0, Math.min(1, Number(v) || 0));
      applyLevels();
    },
    suspend() {
      stopVoice();
      ctx?.suspend?.().catch?.(() => {});
    },
    resume() {
      if (ctx && !closed) ctx.resume?.().catch?.(() => {});
    },
    close() {
      if (closed) return;
      closed = true;
      stopVoice();
      music?.handle?.stop?.();
      ambience?.handle?.stop?.();
      music = null;
      ambience = null;
      if (ctx) {
        ramp(master.gain, 0, 0.05);
        setTimeout(() => ctx?.close?.().catch?.(() => {}), 200);
      }
    },
    /** Read-only state for tests and the settings panel. */
    get state() {
      return {
        started: Boolean(ctx),
        muted,
        masterVolume,
        mix: { ...mix },
        masterGain: master?.gain.value,
        busGains: Object.fromEntries(Object.keys(DEFAULT_MIX).map((k) => [k, bus[k]?.gain.value])),
        duck: duckNode?.gain.value,
        music: music ? { key: music.key, source: music.source } : null,
        ambience: ambience ? { key: ambience.key, source: ambience.source } : null,
        voices: live.voices,
        closed,
      };
    },
  };
}
