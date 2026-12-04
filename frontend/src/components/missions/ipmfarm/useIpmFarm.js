import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CROPS, OPTIONS, PESTS, createFarm, evaluateFarm, evaluateChallenges, liveRating, checkObjectives } from '../../../utils/ipmFarm.js';
import { useMissionPaused } from '../exit/missionPause.js';
import { useMissionSound } from '../sound/MissionSound.jsx';
import { POND_RECT, PEST_SPRITE } from './farmArt.js';
import { actionEffects, dayEffects, messageEffects, snapFarm } from './landEffects.js';

/**
 * The live season of the IPM Farm Manager.
 *
 * It drives the same engine the server replays (utils/ipmFarm.js) with the
 * attempt's seed, on a fixed tick: one farm day per tick, paused while the tab
 * is hidden or the page goes to the background. Animation runs separately
 * (FarmMap's requestAnimationFrame); the game logic never reads a clock or
 * Math.random. What is sent at the end is only the action log.
 *
 * Practice: while the tutorial runs, the game shows a separate practice farm
 * (same level, its own fixed seed, a few days in so pests are there). Nothing
 * done on it is logged, saved or scored, and the real season waits untouched.
 *
 * Autosave: after every change the real farm's log and day are kept in
 * localStorage under `autosave.key`, so a refresh can resume the same attempt.
 *
 * Pacing: a farm day takes DAY_MS at normal speed (half at 2×, a quarter at
 * 4×). Quiet days (no event, nothing scouted near the action line this week)
 * run twice as fast by themselves, so the season does not drag.
 *
 * Effects: every action and every day is compared before and after
 * (landEffects.js); the pictures, floating words and sounds come only from
 * what really changed.
 */
export const SPEEDS = [0, 1, 2, 4];
const DAY_MS = 1000;
/** How long each effect picture lasts (ms at normal speed; faster with the clock). */
const LIFE = { float: 1700, mist: 1600, helpersUp: 1600, swarm: 1800, waterPolluted: 2000, waterClean: 1800, money: 1500, coinsUp: 1400 };
const MAX_EFFECTS = 48;
/** Helper sprites by the option that brought them. */
const HELPER_SPRITES = { trichogramma: ['wasp'], ducks: ['duck'], releasePredators: ['ladybug', 'spider'], flowerStrip: ['bee', 'ladybug', 'wasp'] };
const AUTOSAVE_VERSION = 1;
const PRACTICE_SEED = 424242;
const PRACTICE_DAYS = 3;

/** A seed for previews (no server attempt): the preview is never submitted. */
export const previewSeed = () => Math.floor(Math.random() * 2147483646) + 1;

/** Rebuilds a saved run: the same actions on the same days, then the same number of days. */
function buildFarm(scenarioData, seed, resume) {
  const fresh = () => createFarm(scenarioData, seed);
  if (!resume || !Array.isArray(resume.log) || !Number.isInteger(resume.day)) return { farm: fresh(), resumed: false };
  try {
    const farm = createFarm(scenarioData, seed);
    let i = 0;
    while (!farm.state.done && farm.state.day <= resume.day) {
      const day = farm.state.day;
      while (i < resume.log.length && resume.log[i].day === day) {
        if (!farm.apply(resume.log[i]).ok) return { farm: fresh(), resumed: false };
        i += 1;
      }
      if (day === resume.day) break;
      farm.advance();
    }
    if (i !== resume.log.length) return { farm: fresh(), resumed: false };
    return { farm, resumed: true };
  } catch {
    return { farm: fresh(), resumed: false };
  }
}

function buildPractice(scenarioData) {
  const farm = createFarm(scenarioData, PRACTICE_SEED);
  for (let d = 0; d < PRACTICE_DAYS && !farm.state.done; d += 1) farm.advance();
  return farm;
}

/** The latest scouting counts on a plot: every pest found, with its count against the action line. */
export function visibleCounts(farm, plot) {
  const scout = plot.lastScoutCounts;
  if (!scout) return null;
  const pests = Object.entries(scout.counts).map(([id, count]) => ({ id, count, ratio: count / PESTS[id].et }));
  return { day: scout.day, pests, enemies: scout.enemies, health: scout.health };
}

/** Whether the season can run faster by itself: no plot scouted near the action line this week. */
export function isQuiet(farm) {
  const day = farm.state.day;
  if (day < 7 || farm.messages.some((m) => m.day >= day - 1)) return false;
  return farm.plots.every((x) => {
    const seen = visibleCounts(farm, x);
    return !seen || day - seen.day > 7 || seen.pests.every((q) => q.ratio < 0.6);
  });
}

/** HUD pest pressure: the worst pest against its action line, from scouting in the last 7 days. */
export function scoutedPressure(farm) {
  const day = farm.state.day;
  let worst = null;
  let fresh = 0;
  for (const plot of farm.plots) {
    const seen = visibleCounts(farm, plot);
    if (!seen || day - seen.day > 7) continue;
    fresh += 1;
    for (const x of seen.pests) if (worst === null || x.ratio > worst) worst = x.ratio;
  }
  return { ratio: worst, fresh, total: farm.plots.length };
}

/** A hint about what to do next, from the farm as the student can see it. */
export function nextHint(farm) {
  const s = farm.state;
  const p = farm.params;
  const name = (id) => farm.plotDef(id).name;
  if (p.seasonPlan && !s.started && s.planned.length < 3) {
    return 'Start with prevention: open the Season Plan and add 2 practices, like clean seed or a strong variety, before day 1 ends. They work all season.';
  }
  const stale = farm.plots.filter((x) => s.day - x.lastScout > 7);
  if (stale.length) {
    const x = stale[0];
    return `${name(x.id)} has ${x.lastScout < 0 ? 'never been scouted' : `not been scouted for ${s.day - x.lastScout} days`}. Choose Scout, then tap it. You need counts to decide.`;
  }
  for (const x of farm.plots) {
    const seen = visibleCounts(farm, x);
    const high = seen?.pests.filter((q) => q.ratio >= 1).sort((a, b) => b.ratio - a.ratio)[0];
    if (high) {
      const option = Object.entries(OPTIONS).find(([id, o]) => p.options.includes(id) && o.tool !== 'plan' && o.targets.includes(high.id) && (!o.crops || o.crops.includes(x.crop)));
      return `${PESTS[high.id].name} on ${name(x.id)} has reached the action line (ET). Time to act. Try a non-chemical control first${option ? `, like "${option[1].name}"` : ''}. Keep a gentle spray for when that is not enough.`;
    }
  }
  const streak = Object.entries(s.chemStreak ?? {}).find(([, v]) => v.count >= 1);
  if (streak) return `Your last spray on ${PESTS[streak[0]].name} was spray type ${streak[1].moa}. If you spray again, pick a different type.`;
  return 'Every count is below the action line (ET). Keep scouting and let the helpers work. Doing nothing is right while counts stay low.';
}

/**
 * The game state for the components. `autosave` = { key, attemptId } (none in
 * the instructor's preview). `practice` switches to the tutorial's practice farm.
 */
export function useIpmFarm({ scenarioData, seed, resume, autosave, started, practice = 0 }) {
  const sound = useMissionSound();
  const built = useMemo(() => buildFarm(scenarioData, seed, resume), [scenarioData, seed, resume]);
  // A fresh practice farm for every tutorial run (practice is a counter, 0 = off).
  const practiceFarm = useMemo(() => (practice ? buildPractice(scenarioData) : null), [practice, scenarioData]);
  const isPractice = Boolean(practiceFarm);
  const farm = practiceFarm ?? built.farm;
  const [, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  const [speed, setSpeedState] = useState(0);
  const [toasts, setToasts] = useState([]);
  const [celebrate, setCelebrate] = useState(null);
  const [effectWords, setEffectWords] = useState('');
  const [effectChips, setEffectChips] = useState({ id: 0, list: [] });
  const chipTimer = useRef(0);
  const effects = useRef([]);
  const flash = useRef({});
  const seenMessages = useRef({ farm: null, count: 0 });
  const lostChallenges = useRef(new Set());
  const doneObjectives = useRef({ farm: null, ids: new Set() });
  const toastId = useRef(0);

  const ended = !isPractice && built.farm.state.done;

  const toast = useCallback((text, tone = 'info') => {
    toastId.current += 1;
    const id = toastId.current;
    setToasts((list) => [...list.slice(-3), { id, text, tone }]);
    window.setTimeout(() => setToasts((list) => list.filter((x) => x.id !== id)), tone === 'error' ? 9000 : 6500);
  }, []);

  /** Where an effect plays: a plot, the pond, or the middle of the farm. */
  const rectOf = useCallback((plotId, anim) => {
    if (anim === 'waterPolluted' || anim === 'waterClean') return POND_RECT;
    const def = plotId && plotId !== 'farm' ? farm.plotDef(plotId) : null;
    return def ? def.rect : [9, 6, 6, 4];
  }, [farm]);

  const pushEffects = useCallback((list) => {
    const now = performance.now();
    effects.current = [...effects.current.filter((e) => now - e.start < e.life + 400), ...list].slice(-MAX_EFFECTS);
  }, []);

  /** A low-level picture (scouting ring, cost coin...) on a plot. */
  const effect = useCallback((type, plotId, extra = {}) => {
    pushEffects([{ type, rect: rectOf(plotId, type), start: performance.now(), life: type === 'coin' ? 1300 : type === 'drift' ? 1800 : 1100, ...extra }]);
  }, [pushEffects, rectOf]);

  /** Plays a list of land effects (landEffects.js): each picture, then up to 3 floating words per place. */
  const showEffects = useCallback((list, context = {}) => {
    if (!list.length) return;
    const now = performance.now();
    const rows = new Map();
    const out = [];
    // Bad news first, so it is never hidden behind good news.
    const sorted = [...list].sort((a, b) => (a.tone === 'bad' ? 0 : 1) - (b.tone === 'bad' ? 0 : 1));
    for (const e of sorted) {
      const live = e.plot && e.plot !== 'farm' ? farm.plots.find((x) => x.id === e.plot) : null;
      const pestSprites = live ? Object.keys(live.pests).filter((id) => live.pests[id] > 0).map((id) => PEST_SPRITE[id]) : [];
      const sprites = e.anim === 'helpersUp' ? HELPER_SPRITES[context.option] ?? ['ladybug', 'spider']
        : e.anim === 'pestsDown' || e.anim === 'resistGlow' ? (e.pests ?? []).map((id) => PEST_SPRITE[id]).concat(pestSprites)
          : e.anim === 'helpersDown' ? ['ladybug', 'spider', 'wasp'] : [];
      out.push({ type: e.anim, rect: rectOf(e.plot, e.anim), start: now, life: LIFE[e.anim] ?? 1300, tone: e.tone, broad: e.broad, drift: e.drift, sprites });
      if (e.text) {
        const key = e.plot ?? 'farm';
        const row = rows.get(key) ?? 0;
        if (row < 3) {
          out.push({ type: 'float', rect: rectOf(e.plot, 'float'), start: now + row * 260, life: LIFE.float, tone: e.tone, text: e.text, row });
          rows.set(key, row + 1);
        }
      }
    }
    pushEffects(out);
    // Screen readers hear the same words the land shows.
    const words = [...new Set(sorted.filter((e) => e.text).map((e) => e.text))];
    if (words.length) {
      setEffectWords(`${words.join('. ')}.`);
      // The same words as chips under the map, readable even where the map is covered.
      const list = sorted.filter((e) => e.text).filter((e, i, all) => all.findIndex((x) => x.text === e.text) === i).slice(0, 4).map((e) => ({ text: e.text, tone: e.tone }));
      setEffectChips((c) => ({ id: c.id + 1, list }));
      window.clearTimeout(chipTimer.current);
      chipTimer.current = window.setTimeout(() => setEffectChips((c) => ({ ...c, list: [] })), 3200);
    }
  }, [farm, pushEffects, rectOf]);

  const save = useCallback(() => {
    if (!autosave?.key || isPractice) return;
    const real = built.farm;
    try {
      window.localStorage.setItem(autosave.key, JSON.stringify({
        v: AUTOSAVE_VERSION,
        attemptId: autosave.attemptId,
        seed,
        log: real.log,
        day: real.state.day,
        week: Math.floor(real.state.day / 7) + 1,
        savedAt: Date.now(),
      }));
    } catch {
      // Storage full or blocked: the run continues, it just cannot be resumed.
    }
  }, [autosave, built.farm, isPractice, seed]);
  // Saved from the first moment of the real season, so "Your progress is saved" is true even on day 0.
  useEffect(() => {
    if (started && !isPractice) save();
  }, [started, isPractice, save]);

  /** An objective ticked during play: a toast, a sound and a short highlight (once each). */
  const checkCelebrations = useCallback(() => {
    if (doneObjectives.current.farm !== farm) doneObjectives.current = { farm, ids: new Set(checkObjectives(farm).filter((o) => o.done).map((o) => o.id)) };
    for (const o of checkObjectives(farm)) {
      if (!o.done || doneObjectives.current.ids.has(o.id)) continue;
      doneObjectives.current.ids.add(o.id);
      if (isPractice) continue;
      toast(`Objective done: ${o.title}!`, 'ok');
      sound.badge();
      setCelebrate(o.id);
      window.setTimeout(() => setCelebrate((id) => (id === o.id ? null : id)), 2500);
    }
  }, [farm, isPractice, toast, sound]);

  /** New engine messages (events, poisoning...) become toasts, sounds and effects. */
  const readMessages = useCallback(() => {
    if (seenMessages.current.farm !== farm) seenMessages.current = { farm, count: farm.messages.length };
    const fresh = farm.messages.slice(seenMessages.current.count);
    seenMessages.current.count = farm.messages.length;
    for (const m of fresh) {
      toast(m.text, m.tone);
      showEffects(messageEffects(m));
      if (m.kind === 'drift') {
        for (const id of m.plots ?? []) effect('drift', id);
        sound.buzz?.();
      } else if (m.kind === 'outbreak') {
        flash.current[m.plot] = performance.now();
        sound.alert?.();
      } else if (m.kind === 'resistance' || m.kind === 'poison' || m.kind === 'ducks') sound.wrong();
      else if (m.kind === 'inspection') (m.tone === 'ok' ? sound.correct : sound.wrong)();
      else if (m.kind === 'pollinators' || m.kind === 'market') (m.tone === 'ok' || /up/.test(m.text) ? sound.chime : sound.buzz)?.();
      else if (m.kind === 'harvest') sound.harvest?.();
    }
    // A challenge that can no longer be met is announced once (real season only).
    if (!isPractice) {
      for (const c of evaluateChallenges(farm)) {
        if (c.failed && !lostChallenges.current.has(c.id)) {
          lostChallenges.current.add(c.id);
          toast(`Challenge missed: ${c.name}.`, 'warn');
        }
      }
    }
    checkCelebrations();
  }, [farm, isPractice, toast, effect, showEffects, sound, checkCelebrations]);

  // Messages already on a resumed farm are not replayed as toasts; challenges already lost are not re-announced.
  useEffect(() => {
    seenMessages.current = { farm, count: farm.messages.length };
    doneObjectives.current = { farm, ids: new Set(checkObjectives(farm).filter((o) => o.done).map((o) => o.id)) };
    if (!isPractice) for (const c of evaluateChallenges(farm)) if (c.failed) lostChallenges.current.add(c.id);
  }, [farm, isPractice]);

  const step = useCallback(() => {
    if (farm.state.done || isPractice) return;
    const before = snapFarm(farm);
    farm.advance();
    const after = snapFarm(farm);
    const now = performance.now();
    for (const x of farm.plots) if (before.plots[x.id].health - x.health > 0.006) flash.current[x.id] = now;
    showEffects(dayEffects(farm, before, after));
    readMessages();
    if (farm.state.done) setSpeedState(0);
    save();
    refresh();
  }, [farm, isPractice, readMessages, showEffects, save, refresh]);

  // The season clock: one farm day per tick (quiet days twice as fast); never during practice, nor while the exit dialog is open.
  const exitOpen = useMissionPaused();
  const [quietDay, setQuiet] = useState(false);
  const running = started && !ended && !isPractice && speed > 0 && !exitOpen;
  const quiet = running && quietDay;
  useEffect(() => {
    if (!running) return undefined;
    let timer = 0;
    const tick = () => {
      step();
      const calm = isQuiet(farm);
      setQuiet(calm);
      timer = window.setTimeout(tick, DAY_MS / speed / (calm ? 2 : 1));
    };
    timer = window.setTimeout(tick, DAY_MS / speed / (isQuiet(farm) ? 2 : 1));
    return () => window.clearTimeout(timer);
  }, [running, speed, step, farm]);

  // Pause while the tab is hidden or the page goes to the background, and when practice starts.
  useEffect(() => {
    const pause = () => setSpeedState(0);
    const onHide = () => document.hidden && pause();
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', pause);
    document.addEventListener('freeze', pause);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', pause);
      document.removeEventListener('freeze', pause);
    };
  }, []);
  useEffect(() => {
    if (isPractice) setSpeedState(0);
  }, [isPractice]);

  /** Takes one action; returns the engine's answer. `quietly` skips the sound (Scout all plays one). */
  const act = useCallback((action, { quietly = false } = {}) => {
    const before = snapFarm(farm);
    const r = farm.apply(action);
    if (!r.ok) {
      sound.wrong();
      toast(r.reason, 'warn');
      return r;
    }
    const after = snapFarm(farm);
    const plot = action.plot;
    const cost = before.money - after.money;
    const list = actionEffects(farm, before, after, action, r);
    if (action.action === 'scout') effect('scout', plot);
    else if (action.action === 'trap' || action.action === 'clear') effect('catch', plot);
    else if (action.action === 'bio' || action.action === 'practice' || action.action === 'plan') effect('release', plot);
    showEffects(list, { option: action.option });
    const bad = list.some((e) => e.tone === 'bad');
    const good = list.some((e) => e.tone === 'good');
    if (!quietly) {
      if (action.action === 'scout') sound.pickup();
      else if (action.action === 'spray') {
        sound.spray?.();
        window.setTimeout(() => (bad ? sound.buzz : good ? sound.chime : () => {})?.(), 450);
      } else if (bad) sound.buzz?.();
      else if (good) sound.chime?.();
      else sound.drop();
    }
    if (cost > 0) effect('coin', plot, { text: `-${farm.params.currency}${Math.round(cost).toLocaleString()}` });
    readMessages();
    save();
    refresh();
    return r;
  }, [farm, sound, toast, effect, showEffects, readMessages, save, refresh]);

  /** Scouts every plot not scouted today, in one tap (one scouting trip per plot, each logged and paid). */
  const scoutAll = useCallback(() => {
    const todo = farm.plots.filter((x) => x.lastScout !== farm.state.day);
    let n = 0;
    for (const x of todo) {
      if (farm.whyNot({ action: 'scout', plot: x.id }) !== null) break;
      if (act({ action: 'scout', plot: x.id }, { quietly: true }).ok) n += 1;
    }
    if (n) sound.pickup();
    return n;
  }, [farm, act, sound]);

  const setSpeed = useCallback((value) => {
    setSpeedState(isPractice ? 0 : SPEEDS.includes(value) ? value : 0);
    sound.click();
  }, [sound, isPractice]);

  /** Plays the rest of the season with no more actions (the student chose to stop managing). */
  const finishSeason = useCallback(() => {
    if (isPractice) return;
    while (!farm.state.done) farm.advance();
    readMessages();
    setSpeedState(0);
    save();
    refresh();
  }, [farm, isPractice, readMessages, save, refresh]);

  // Local preview of the result: the same rules the server replays (which decides).
  const preview = useMemo(() => (ended ? evaluateFarm(built.farm) : null), [ended, built.farm]);
  const answers = useCallback(() => ({
    log: built.farm.log.map((a) => ({ ...a })),
    claimed: {
      score: preview?.score ?? null,
      challenges: (preview?.breakdown.challenges ?? []).filter((c) => c.done).map((c) => c.id),
    },
  }), [built.farm, preview]);

  const s = farm.state;
  // The HUD shows the farm as it is now (a spray's effect at once), not the start-of-day snapshot.
  const last = {
    ...farm.history[farm.history.length - 1],
    health: farm.plots.length ? farm.plots.reduce((sum, x) => sum + x.health, 0) / farm.plots.length : 1,
    enemies: farm.enemiesShare(),
    pollinators: s.pollinators,
    water: s.water,
    soil: s.soil,
  };
  const potential = farm.plots.reduce((sum, x) => sum + CROPS[x.crop].yield * CROPS[x.crop].price, 0);
  return {
    farm,
    realFarm: built.farm,
    isPractice,
    params: farm.params,
    state: s,
    last,
    resumed: built.resumed,
    speed,
    setSpeed,
    step,
    act,
    finishSeason,
    scoutAll,
    quiet,
    celebrate,
    effectWords,
    effectChips,
    ended,
    preview,
    answers,
    toasts,
    toast,
    effects,
    flash,
    rating: liveRating(farm),
    objectives: checkObjectives(farm),
    challenges: evaluateChallenges(farm),
    pressure: scoutedPressure(farm),
    potential,
    environment: Math.round(100 * (0.4 * last.enemies + 0.2 * (last.pollinators / 100) + 0.25 * (last.water / 100) + 0.15 * (last.soil / 100))),
  };
}
