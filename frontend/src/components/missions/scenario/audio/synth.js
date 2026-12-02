/**
 * Generated sounds for the Module 1 scenario game (Web Audio only, no files):
 * the fallback used whenever a recorded file is missing. Soft and short;
 * never harsh. Every function takes (ctx, destinationNode, ...).
 */

const PENTA_MAJOR = [0, 2, 4, 7, 9];
const PENTA_MINOR = [0, 3, 5, 7, 10];
const midi = (n) => 440 * 2 ** ((n - 69) / 12);

function envelope(ctx, gainNode, t, attack, peak, decay) {
  gainNode.gain.cancelScheduledValues(t);
  gainNode.gain.setValueAtTime(0.0001, t);
  gainNode.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

function tone(ctx, out, { freq, type = 'sine', t = ctx.currentTime, attack = 0.005, peak = 0.2, decay = 0.15, glide = null, lowpass = null }) {
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (glide) osc.frequency.exponentialRampToValueAtTime(glide, t + attack + decay);
  let node = osc;
  if (lowpass) {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = lowpass;
    osc.connect(lp);
    node = lp;
  }
  node.connect(amp);
  amp.connect(out);
  envelope(ctx, amp, t, attack, peak, decay);
  osc.start(t);
  osc.stop(t + attack + decay + 0.05);
  return osc;
}

let noiseCache = null;
function noiseBuffer(ctx) {
  if (noiseCache && noiseCache.ctx === ctx) return noiseCache.buffer;
  const length = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  noiseCache = { ctx, buffer };
  return buffer;
}

function noise(ctx, out, { t = ctx.currentTime, duration = 0.2, type = 'bandpass', freq = 1200, q = 0.8, peak = 0.15, sweepTo = null, attack = 0.01 }) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.setValueAtTime(freq, t);
  if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, t + duration);
  filter.Q.value = q;
  const amp = ctx.createGain();
  src.connect(filter);
  filter.connect(amp);
  amp.connect(out);
  envelope(ctx, amp, t, attack, peak, duration);
  src.start(t, Math.random());
  src.stop(t + duration + 0.05);
}

/* ── Sound effects ── */
export const SFX_GENERATORS = {
  deal: (ctx, out) => noise(ctx, out, { duration: 0.22, freq: 600, sweepTo: 2400, peak: 0.12, q: 1.2 }),
  flip: (ctx, out) => {
    noise(ctx, out, { duration: 0.08, freq: 2600, peak: 0.1, q: 2 });
    tone(ctx, out, { freq: 900, type: 'triangle', peak: 0.05, decay: 0.06, t: ctx.currentTime + 0.03 });
  },
  hover: (ctx, out) => tone(ctx, out, { freq: 1500, type: 'sine', peak: 0.03, decay: 0.04 }),
  select: (ctx, out) => tone(ctx, out, { freq: 660, type: 'triangle', peak: 0.12, decay: 0.12, glide: 880 }),
  confirm: (ctx, out) => {
    const t = ctx.currentTime;
    tone(ctx, out, { freq: 523, type: 'triangle', peak: 0.12, decay: 0.1, t });
    tone(ctx, out, { freq: 784, type: 'triangle', peak: 0.12, decay: 0.16, t: t + 0.08 });
  },
  correct: (ctx, out) => {
    const t = ctx.currentTime;
    [72, 76, 79, 84].forEach((n, i) => tone(ctx, out, { freq: midi(n), type: 'triangle', peak: 0.13, decay: 0.22, t: t + i * 0.08 }));
    noise(ctx, out, { t: t + 0.1, duration: 0.5, freq: 3000, q: 0.5, peak: 0.04 }); // a soft "yay" shimmer
  },
  wrong: (ctx, out) => {
    const t = ctx.currentTime;
    tone(ctx, out, { freq: 330, type: 'sine', peak: 0.14, decay: 0.18, glide: 260, t });
    tone(ctx, out, { freq: 262, type: 'sine', peak: 0.12, decay: 0.26, glide: 200, t: t + 0.16 });
  },
  xp: (ctx, out) => {
    const t = ctx.currentTime;
    tone(ctx, out, { freq: 988, type: 'square', peak: 0.05, decay: 0.07, lowpass: 3000, t });
    tone(ctx, out, { freq: 1319, type: 'square', peak: 0.05, decay: 0.16, lowpass: 3000, t: t + 0.07 });
  },
  streak: (ctx, out) => {
    const t = ctx.currentTime;
    [84, 88, 91].forEach((n, i) => tone(ctx, out, { freq: midi(n), type: 'sine', peak: 0.08, decay: 0.3, t: t + i * 0.06 }));
  },
  transition: (ctx, out) => noise(ctx, out, { duration: 0.5, freq: 300, sweepTo: 3000, peak: 0.08, q: 0.7, attack: 0.15 }),
  bubble: (ctx, out) => tone(ctx, out, { freq: 500, type: 'sine', peak: 0.1, decay: 0.07, glide: 1100 }),
  click: (ctx, out) => tone(ctx, out, { freq: 1200, type: 'triangle', peak: 0.06, decay: 0.04 }),
  // The decision effects (one per kind of decision).
  whoosh: (ctx, out) => noise(ctx, out, { duration: 0.45, freq: 250, sweepTo: 2600, peak: 0.11, q: 0.9, attack: 0.12 }),
  spray: (ctx, out) => noise(ctx, out, { duration: 0.7, type: 'highpass', freq: 3200, peak: 0.07, q: 0.4, attack: 0.05 }),
  sprout: (ctx, out) => {
    const t = ctx.currentTime;
    [523, 659, 784].forEach((f, i) => tone(ctx, out, { t: t + i * 0.08, freq: f, type: 'triangle', peak: 0.09, decay: 0.16, glide: f * 1.5 }));
  },
  buzz: (ctx, out) => tone(ctx, out, { freq: 140, type: 'sawtooth', peak: 0.06, attack: 0.05, decay: 0.5, glide: 170, lowpass: 900 }),
  gate: (ctx, out) => {
    const t = ctx.currentTime;
    tone(ctx, out, { t, freq: 160, type: 'square', peak: 0.08, decay: 0.12, lowpass: 700 });
    noise(ctx, out, { t: t + 0.02, duration: 0.18, type: 'lowpass', freq: 500, peak: 0.12 });
  },
  complete: (ctx, out) => {
    const t = ctx.currentTime;
    [67, 72, 76, 79, 84, 79, 84].forEach((n, i) => tone(ctx, out, { freq: midi(n), type: 'triangle', peak: 0.12, decay: i === 6 ? 0.6 : 0.16, t: t + i * 0.11 }));
  },
};

/* ── Character voice blips ── */
/** One short "talking" blip for a typed letter; the pitch moves a little with the letter and the punctuation. */
export function blip(ctx, out, profile, letter = 'a') {
  const base = profile?.freq ?? 320;
  const code = String(letter).toLowerCase().charCodeAt(0) || 97;
  const lift = letter === '?' ? 1.25 : letter === '!' ? 1.15 : letter === '.' ? 0.85 : 1 + ((code % 7) - 3) * 0.025;
  tone(ctx, out, { freq: base * lift, type: profile?.wave ?? 'triangle', peak: 0.07, attack: 0.004, decay: 0.05, lowpass: profile?.lowpass ?? 2400 });
}

/* ── Background music (procedural) ── */
export const MOODS = {
  calm: { bpm: 84, root: 60, scale: PENTA_MAJOR, lead: 'triangle', pad: 'sine', shaker: 0.015, density: 0.55 },
  curious: { bpm: 96, root: 62, scale: PENTA_MAJOR, lead: 'sine', pad: 'triangle', shaker: 0.02, density: 0.65 },
  tense: { bpm: 108, root: 57, scale: PENTA_MINOR, lead: 'triangle', pad: 'sine', shaker: 0.03, density: 0.7 },
  happy: { bpm: 112, root: 67, scale: PENTA_MAJOR, lead: 'triangle', pad: 'triangle', shaker: 0.025, density: 0.75 },
  victory: { bpm: 120, root: 60, scale: PENTA_MAJOR, lead: 'square', pad: 'triangle', shaker: 0.03, density: 0.85 },
  sad: { bpm: 72, root: 57, scale: PENTA_MINOR, lead: 'sine', pad: 'sine', shaker: 0, density: 0.45 },
};

/**
 * A gentle looping tune: a pentatonic melody over soft pad chords and a light
 * shaker, scheduled a little ahead with a timer. Returns { stop() }.
 */
export function startMusic(ctx, out, moodName = 'calm') {
  const mood = MOODS[moodName] ?? MOODS.calm;
  const step = 60 / mood.bpm / 2; // eighth notes
  let next = ctx.currentTime + 0.1;
  let i = 0;
  let note = 2;
  let seed = 7;
  const rand = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  const chords = [0, 3, 4, 2];
  const timer = setInterval(() => {
    while (next < ctx.currentTime + 0.3) {
      const bar = Math.floor(i / 8) % chords.length;
      if (i % 8 === 0) {
        // Pad: the chord's root and fifth, long and quiet.
        const r = mood.root - 12 + mood.scale[chords[bar] % mood.scale.length];
        [0, 7].forEach((iv) => tone(ctx, out, { freq: midi(r + iv), type: mood.pad, peak: 0.05, attack: 0.4, decay: step * 7, t: next, lowpass: 1200 }));
      }
      if (rand() < mood.density) {
        note = Math.max(0, Math.min(9, note + Math.round(rand() * 4 - 2)));
        const n = mood.root + mood.scale[note % 5] + 12 * Math.floor(note / 5);
        tone(ctx, out, { freq: midi(n), type: mood.lead, peak: 0.06, attack: 0.01, decay: step * 1.6, t: next, lowpass: 2200 });
      }
      if (mood.shaker && i % 2 === 1) noise(ctx, out, { t: next, duration: 0.05, type: 'highpass', freq: 6000, peak: mood.shaker });
      next += step;
      i += 1;
    }
  }, 100);
  return { stop: () => clearInterval(timer) };
}

/* ── Ambience (procedural, only where it sounds natural) ── */
export const AMBIENCE_GENERATED = ['wind', 'rain', 'water', 'birds', 'crickets', 'insects'];

export function startAmbience(ctx, out, type) {
  const timers = [];
  const nodes = [];
  const loopNoise = (filterType, freq, q, level, lfoRate = 0, lfoDepth = 0) => {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx);
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.value = level;
    src.connect(f);
    f.connect(g);
    g.connect(out);
    if (lfoRate) {
      const lfo = ctx.createOscillator();
      const depth = ctx.createGain();
      lfo.frequency.value = lfoRate;
      depth.gain.value = lfoDepth;
      lfo.connect(depth);
      depth.connect(f.frequency);
      lfo.start();
      nodes.push(lfo);
    }
    src.start();
    nodes.push(src);
  };
  if (type === 'wind') loopNoise('bandpass', 500, 0.6, 0.25, 0.08, 250);
  else if (type === 'rain') loopNoise('highpass', 1500, 0.4, 0.18);
  else if (type === 'water') loopNoise('lowpass', 500, 0.5, 0.22, 0.2, 150);
  else if (type === 'insects') {
    const osc = ctx.createOscillator();
    const trem = ctx.createOscillator();
    const tremGain = ctx.createGain();
    const g = ctx.createGain();
    const bp = ctx.createBiquadFilter();
    osc.type = 'sawtooth';
    osc.frequency.value = 210;
    bp.type = 'bandpass';
    bp.frequency.value = 900;
    g.gain.value = 0.012;
    trem.frequency.value = 17;
    tremGain.gain.value = 0.01;
    trem.connect(tremGain);
    tremGain.connect(g.gain);
    osc.connect(bp);
    bp.connect(g);
    g.connect(out);
    osc.start();
    trem.start();
    nodes.push(osc, trem);
  } else if (type === 'birds') {
    loopNoise('bandpass', 400, 0.5, 0.05, 0.05, 100);
    timers.push(setInterval(() => {
      if (Math.random() < 0.55) {
        const t = ctx.currentTime;
        const f = 2200 + Math.random() * 1400;
        for (let k = 0; k < 2 + Math.floor(Math.random() * 3); k += 1) tone(ctx, out, { freq: f, glide: f * 1.3, type: 'sine', peak: 0.025, attack: 0.01, decay: 0.08, t: t + k * 0.12 });
      }
    }, 1800));
  } else if (type === 'crickets') {
    timers.push(setInterval(() => {
      const t = ctx.currentTime;
      for (let k = 0; k < 3; k += 1) tone(ctx, out, { freq: 4400, type: 'sine', peak: 0.012, attack: 0.005, decay: 0.03, t: t + k * 0.06 });
    }, 900));
  } else {
    return null; // crowd and others: silent unless a recorded file exists
  }
  return {
    stop: () => {
      timers.forEach(clearInterval);
      nodes.forEach((n) => {
        try {
          n.stop();
        } catch {
          // already stopped
        }
      });
    },
  };
}
