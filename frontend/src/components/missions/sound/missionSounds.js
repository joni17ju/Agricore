/**
 * Mission sound effects, synthesised with the Web Audio API.
 *
 * Every sound is generated in code from simple tones (no audio files, so
 * nothing to download and no licensing). Sounds are short and soft, under a
 * master volume, and they cannot pile up into noise:
 *   - at most MAX_VOICES sounds play at once (extra short sounds are dropped),
 *   - a click is skipped when a result sound (correct, wrong, fanfare…) has
 *     just started, so feedback stays clear.
 *
 * The AudioContext is created only by unlock(), which is called from a user
 * tap or click inside a mission — browsers (and iOS in particular) block audio
 * before a user gesture, and nothing should sound on page load.
 */
import { startAmbience, startMusic } from '../scenario/audio/synth.js';

const MAX_VOICES = 6;
const RESULT_SOUNDS = new Set(['correct', 'wrong', 'chime', 'buzz', 'victory', 'fail', 'badge', 'start', 'combo', 'harvest', 'alert', 'jingle', 'stamp', 'whir', 'sniff', 'squish', 'flip', 'scribble', 'lift', 'cut']);

const NOTE = { C4: 261.63, E4: 329.63, G4: 392.0, C5: 523.25, E5: 659.25, G5: 783.99, A5: 880, C6: 1046.5, E6: 1318.5, G6: 1568 };

export function createMissionSoundEngine() {
  let ctx = null;
  let master = null;
  let volume = 0.4;
  let muted = false;
  let voices = 0;
  let lastResultAt = -Infinity;
  // The tap being handled, and whether a result sound started while handling it.
  let tapToken = 0;
  let resultOnTap = -1;
  let tapOpen = false;

  const now = () => (ctx ? ctx.currentTime : 0);
  // A quiet background bed (music and ambience) some games ask for: { music, ambience } names.
  let bedWanted = null;
  let bed = null;
  function stopBed() {
    bed?.music?.stop();
    bed?.ambience?.stop?.();
    bed?.gain?.disconnect();
    bed = null;
  }
  function startBed() {
    if (!ctx || !master || !bedWanted || bed) return;
    const gain = ctx.createGain();
    gain.gain.value = 0.45;
    gain.connect(master);
    bed = { gain, music: bedWanted.music ? startMusic(ctx, gain, bedWanted.music) : null, ambience: bedWanted.ambience ? startAmbience(ctx, gain, bedWanted.ambience) : null };
  }

  /** One enveloped tone. Returns its end time. */
  function tone({ freq, type = 'sine', start = 0, duration = 0.12, gain = 0.3, attack = 0.005, slideTo = null, filter = null }) {
    const t0 = now() + start;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + duration);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    let node = osc;
    if (filter) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = filter;
      osc.connect(lp);
      node = lp;
    }
    node.connect(amp);
    amp.connect(master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
    voices += 1;
    osc.onended = () => {
      voices = Math.max(0, voices - 1);
      osc.disconnect();
      amp.disconnect();
    };
    return t0 + duration;
  }

  /** A burst of filtered noise (the hiss of a sprayer), made in code like the tones. */
  function hiss({ start = 0, duration = 0.6, gain = 0.12, from = 2600, to = 900 }) {
    const t0 = now() + start;
    const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) samples[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 0.8;
    band.frequency.setValueAtTime(from, t0);
    band.frequency.exponentialRampToValueAtTime(to, t0 + duration);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.05);
    amp.gain.setValueAtTime(gain, t0 + duration * 0.6);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    source.connect(band);
    band.connect(amp);
    amp.connect(master);
    source.start(t0);
    source.stop(t0 + duration + 0.02);
    voices += 1;
    source.onended = () => {
      voices = Math.max(0, voices - 1);
      source.disconnect();
      amp.disconnect();
    };
  }

  const SOUNDS = {
    click: () => tone({ freq: 880, type: 'triangle', duration: 0.045, gain: 0.18 }),
    pickup: () => tone({ freq: 480, slideTo: 820, type: 'triangle', duration: 0.09, gain: 0.2 }),
    drop: () => {
      tone({ freq: 700, slideTo: 380, type: 'triangle', duration: 0.1, gain: 0.2 });
      tone({ freq: 140, type: 'sine', duration: 0.08, gain: 0.18, start: 0.05 });
    },
    correct: () => {
      tone({ freq: NOTE.C6, duration: 0.18, gain: 0.22 });
      tone({ freq: NOTE.E6, duration: 0.3, gain: 0.2, start: 0.09 });
      tone({ freq: NOTE.G6, duration: 0.18, gain: 0.06, start: 0.09 });
    },
    wrong: () => {
      tone({ freq: 196, slideTo: 150, type: 'square', duration: 0.22, gain: 0.12, filter: 650 });
    },
    combo: (level = 2) => {
      const step = Math.min(8, Math.max(2, level)) - 2;
      const base = 520 * 2 ** ((step * 2) / 12);
      tone({ freq: base, slideTo: base * 1.5, duration: 0.16, gain: 0.16, start: 0.18 });
    },
    tick: () => tone({ freq: 1250, type: 'sine', duration: 0.03, gain: 0.12 }),
    // Bug Lab clock: a dry woodblock knock of about 30 ms (a body tone and an
    // off-key overtone, both damped fast); a little higher in the last 5 seconds.
    woodblock: (urgent = false) => {
      const base = urgent ? 1180 : 960;
      tone({ freq: base, type: 'triangle', duration: 0.03, gain: 0.16, attack: 0.002, filter: 3200 });
      tone({ freq: base * 2.76, type: 'sine', duration: 0.018, gain: 0.05, attack: 0.001 });
    },
    // Bug Lab time's up: a gentle two-note chime, falling.
    timeup: () => {
      tone({ freq: NOTE.E5, type: 'sine', duration: 0.45, gain: 0.12, attack: 0.01 });
      tone({ freq: NOTE.C5, type: 'sine', start: 0.22, duration: 0.7, gain: 0.11, attack: 0.01 });
    },
    start: () => {
      [NOTE.C5, NOTE.E5, NOTE.G5].forEach((f, i) => tone({ freq: f, type: 'triangle', start: i * 0.09, duration: 0.14, gain: 0.2 }));
      tone({ freq: NOTE.C6, type: 'triangle', start: 0.27, duration: 0.3, gain: 0.18 });
    },
    victory: () => {
      [NOTE.G4, NOTE.C5, NOTE.E5].forEach((f, i) => tone({ freq: f, type: 'triangle', start: i * 0.12, duration: 0.16, gain: 0.2 }));
      tone({ freq: NOTE.G5, type: 'triangle', start: 0.36, duration: 0.55, gain: 0.22 });
      tone({ freq: NOTE.C5, type: 'sine', start: 0.36, duration: 0.6, gain: 0.1 });
      tone({ freq: NOTE.E5, type: 'sine', start: 0.36, duration: 0.6, gain: 0.08 });
    },
    fail: () => {
      tone({ freq: NOTE.E4, type: 'triangle', duration: 0.22, gain: 0.16 });
      tone({ freq: NOTE.C4, type: 'triangle', start: 0.2, duration: 0.4, gain: 0.14 });
    },
    // Population simulator: the pump stroke and hiss of a knapsack sprayer.
    spray: () => {
      tone({ freq: 120, slideTo: 80, type: 'triangle', duration: 0.12, gain: 0.14 });
      hiss({ start: 0.08, duration: 0.7, gain: 0.1 });
    },
    // Harvest day: a bright rising arpeggio with a soft bell on top.
    harvest: () => {
      [NOTE.C5, NOTE.E5, NOTE.G5, NOTE.C6].forEach((f, i) => tone({ freq: f, type: 'triangle', start: i * 0.1, duration: 0.18, gain: 0.18 }));
      tone({ freq: NOTE.E6, type: 'sine', start: 0.42, duration: 0.7, gain: 0.08 });
    },
    // IPM Farm: a soft chime for a good effect on the land, a gentle low buzz for harm.
    chime: () => {
      tone({ freq: NOTE.G5, type: 'sine', duration: 0.22, gain: 0.12 });
      tone({ freq: NOTE.C6, type: 'sine', start: 0.08, duration: 0.35, gain: 0.1 });
    },
    buzz: () => {
      tone({ freq: 130, slideTo: 110, type: 'sawtooth', duration: 0.32, gain: 0.06, filter: 420 });
      tone({ freq: 98, type: 'sine', start: 0.05, duration: 0.3, gain: 0.08 });
    },
    // A warning (pests near the EIL): two short falling beeps.
    alert: () => {
      tone({ freq: 880, slideTo: 660, type: 'square', duration: 0.12, gain: 0.08, filter: 1800 });
      tone({ freq: 880, slideTo: 660, type: 'square', start: 0.18, duration: 0.12, gain: 0.08, filter: 1800 });
    },
    // Plant Clinic tools: the zoom scope's whir, a sniff, a squish, a page flip, a pen scribble, a stamp, a lift.
    whir: () => tone({ freq: 300, slideTo: 900, type: 'sawtooth', duration: 0.28, gain: 0.05, filter: 1400 }),
    sniff: () => {
      hiss({ duration: 0.18, gain: 0.07, from: 3000, to: 4200 });
      hiss({ start: 0.24, duration: 0.22, gain: 0.08, from: 3000, to: 4600 });
    },
    squish: () => tone({ freq: 220, slideTo: 90, type: 'sine', duration: 0.18, gain: 0.2, filter: 600 }),
    flip: () => hiss({ duration: 0.22, gain: 0.07, from: 1800, to: 5000 }),
    scribble: () => [0, 0.07, 0.14, 0.21].forEach((t) => hiss({ start: t, duration: 0.06, gain: 0.05, from: 4200, to: 2600 })),
    stamp: () => {
      tone({ freq: 110, type: 'sine', duration: 0.14, gain: 0.3 });
      hiss({ duration: 0.08, gain: 0.08, from: 900, to: 400 });
    },
    lift: () => tone({ freq: 260, slideTo: 520, type: 'triangle', duration: 0.22, gain: 0.12 }),
    // Stem & Roots: a quick snip of the stem.
    cut: () => {
      hiss({ duration: 0.09, gain: 0.09, from: 5200, to: 3000 });
      tone({ freq: 1400, slideTo: 700, type: 'triangle', start: 0.04, duration: 0.07, gain: 0.07 });
    },
    jingle: () => {
      [NOTE.C5, NOTE.E5, NOTE.G5, NOTE.C6, NOTE.G5, NOTE.C6].forEach((f, i) => tone({ freq: f, type: 'triangle', start: i * 0.1, duration: i === 5 ? 0.5 : 0.14, gain: 0.18 }));
    },
    badge: () => {
      [2093, 2637, 3136, 2637, 3520].forEach((f, i) => tone({ freq: f, start: i * 0.06, duration: 0.12, gain: 0.08 }));
    },
  };

  return {
    /** Create (first time) and resume the audio context. Call from a user gesture. */
    unlock() {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!ctx) {
        ctx = new AudioCtx();
        master = ctx.createGain();
        master.gain.value = muted ? 0 : volume;
        master.connect(ctx.destination);
        // iOS: a silent buffer played inside the gesture unlocks output.
        const buffer = ctx.createBuffer(1, 1, 22050);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        source.start(0);
      }
      if (ctx.state === 'suspended' && !muted) ctx.resume().catch(() => {});
      if (!muted) startBed();
    },
    /** Background music and ambience for this game (null stops it). Starts once the audio is unlocked. */
    setBed(wanted) {
      bedWanted = wanted;
      stopBed();
      if (ctx && !muted) startBed();
    },
    play(name, arg) {
      if (!ctx || muted || ctx.state !== 'running' || !SOUNDS[name]) return;
      // Never while the tab is hidden (the audio is suspended then too).
      if (typeof document !== 'undefined' && document.hidden) return;
      const t = performance.now();
      if (name === 'click' && t - lastResultAt < 250) return;
      if (voices >= MAX_VOICES && !RESULT_SOUNDS.has(name)) return;
      if (RESULT_SOUNDS.has(name)) lastResultAt = t;
      // Any feedback sound (result, pick-up, drop…) replaces the click for the same tap.
      // (The clock's tick is not feedback for a tap, so it never replaces one.)
      if (name !== 'click' && name !== 'woodblock') resultOnTap = tapToken;
      try {
        SOUNDS[name](arg);
      } catch {
        // A failed sound must never break the game.
      }
    },
    /**
     * A tap's click sound. Called when the tap starts; the click is played just
     * after the game has handled the tap, and skipped if that produced a result
     * sound (correct, wrong…) — the result is the feedback that matters.
     */
    /** A tap begins (pointer down): sounds from here on belong to this tap. */
    beginTap() {
      tapToken += 1;
      tapOpen = true;
    },
    tapClick() {
      // Keyboard activation has no pointer-down, so it starts its own tap here.
      if (!tapOpen) tapToken += 1;
      tapOpen = false;
      const token = tapToken;
      window.setTimeout(() => {
        if (resultOnTap !== token) this.play('click');
      }, 0);
    },
    setVolume(value) {
      volume = value;
      if (master && ctx && !muted) master.gain.setTargetAtTime(value, ctx.currentTime, 0.02);
    },
    setMuted(value) {
      muted = value;
      if (!ctx) return;
      master.gain.setTargetAtTime(value ? 0 : volume, ctx.currentTime, 0.02);
      if (value) {
        ctx.suspend().catch(() => {});
        stopBed();
      } else {
        ctx.resume().catch(() => {});
        startBed();
      }
    },
    /** Silence immediately (tab hidden). */
    suspend() {
      ctx?.suspend().catch(() => {});
    },
    resume() {
      if (ctx && !muted && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    /** Stop everything and release the audio hardware (leaving the mission). */
    close() {
      stopBed();
      if (!ctx) return;
      ctx.close().catch(() => {});
      ctx = null;
      master = null;
      voices = 0;
    },
  };
}
