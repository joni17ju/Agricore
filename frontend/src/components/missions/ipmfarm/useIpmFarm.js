import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CROPS, OPTIONS, PESTS, PRODUCTS, createFarm, evaluateFarm, evaluateChallenges, liveRating, checkObjectives } from '../../../utils/ipmFarm.js';
import { useMissionPaused } from '../exit/missionPause.js';
import { useMissionSound } from '../sound/MissionSound.jsx';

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
 */
export const SPEEDS = [0, 1, 2, 4];
const DAY_MS = 1400;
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

/** Latest scouting counts the student may see on a plot (named pests only). */
export function visibleCounts(farm, plot) {
  const scout = plot.lastScoutCounts;
  if (!scout) return null;
  const identified = farm.state.identified;
  const pests = Object.entries(scout.counts).map(([id, count]) => ({
    id,
    named: identified.includes(id),
    count,
    ratio: count / PESTS[id].et,
  }));
  return { day: scout.day, pests, enemies: scout.enemies, health: scout.health };
}

/** HUD pest pressure: the worst named pest against its ET, from scouting in the last 7 days. */
export function scoutedPressure(farm) {
  const day = farm.state.day;
  let worst = null;
  let fresh = 0;
  for (const plot of farm.plots) {
    const seen = visibleCounts(farm, plot);
    if (!seen || day - seen.day > 7) continue;
    fresh += 1;
    for (const x of seen.pests) if (x.named && (worst === null || x.ratio > worst)) worst = x.ratio;
  }
  return { ratio: worst, fresh, total: farm.plots.length };
}

/** A hint about what to do next, from the farm as the student can see it. */
export function nextHint(farm) {
  const s = farm.state;
  const p = farm.params;
  const name = (id) => farm.plotDef(id).name;
  if (p.seasonPlan && !s.started && s.planned.length < 3) {
    return 'Start with prevention: open the Season Plan and add resistant varieties, rotation, clean seed or balanced fertilizer before the first day ends. They cost little and work all season.';
  }
  const stale = farm.plots.filter((x) => s.day - x.lastScout > 7);
  if (stale.length) {
    const x = stale[0];
    return `${name(x.id)} has ${x.lastScout < 0 ? 'never been scouted' : `not been scouted for ${s.day - x.lastScout} days`}. Choose Scout, then tap it: you cannot decide without counts.`;
  }
  for (const x of farm.plots) {
    const seen = visibleCounts(farm, x);
    const unknown = seen?.pests.find((q) => !q.named && q.count > 0);
    if (unknown) {
      return `Something is feeding on ${name(x.id)}: "${PESTS[unknown.id].symptoms}" Open its Scouting Report and name the pest. Think about the feeding type.`;
    }
  }
  for (const x of farm.plots) {
    const seen = visibleCounts(farm, x);
    const high = seen?.pests.filter((q) => q.named && q.ratio >= 1).sort((a, b) => b.ratio - a.ratio)[0];
    if (high) {
      const option = Object.entries(OPTIONS).find(([id, o]) => p.options.includes(id) && o.tool !== 'plan' && o.targets.includes(high.id) && (!o.crops || o.crops.includes(x.crop)));
      return `${PESTS[high.id].name} on ${name(x.id)} is at ${Math.round(high.ratio * 100)}% of the ET: time to act. Try a non-chemical control first${option ? `, for example "${option[1].name}"` : ''}; keep a selective spray for when that is not enough.`;
    }
  }
  const streak = Object.entries(s.chemStreak ?? {}).find(([, v]) => v.count >= 1);
  if (streak) return `Your last spray against ${PESTS[streak[0]].name} used mode of action group ${streak[1].moa}. If you must spray again, choose a different group.`;
  return 'Every count is below the action threshold. Keep scouting each plot weekly and let the natural enemies work: doing nothing is right only while counts stay below the ET.';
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
  const effects = useRef([]);
  const flash = useRef({});
  const seenMessages = useRef({ farm: null, count: 0 });
  const lostChallenges = useRef(new Set());
  const toastId = useRef(0);

  const ended = !isPractice && built.farm.state.done;

  const toast = useCallback((text, tone = 'info') => {
    toastId.current += 1;
    const id = toastId.current;
    setToasts((list) => [...list.slice(-3), { id, text, tone }]);
    window.setTimeout(() => setToasts((list) => list.filter((x) => x.id !== id)), tone === 'error' ? 9000 : 6500);
  }, []);

  const effect = useCallback((type, plotId, extra = {}) => {
    const def = plotId && plotId !== 'farm' ? farm.plotDef(plotId) : null;
    const rects = def ? [def.rect] : farm.params.plots.map((x) => x.rect);
    const now = performance.now();
    for (const rect of rects) effects.current.push({ type, rect, start: now, life: type === 'coin' ? 1300 : type === 'drift' ? 1800 : 1100, ...extra });
    effects.current = effects.current.filter((e) => now - e.start < e.life + 200).slice(-40);
  }, [farm]);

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

  /** New engine messages (events, diagnoses, poisoning...) become toasts, sounds and effects. */
  const readMessages = useCallback(() => {
    if (seenMessages.current.farm !== farm) seenMessages.current = { farm, count: farm.messages.length };
    const fresh = farm.messages.slice(seenMessages.current.count);
    seenMessages.current.count = farm.messages.length;
    for (const m of fresh) {
      toast(m.text, m.tone);
      if (m.kind === 'drift') {
        for (const id of m.plots ?? []) effect('drift', id);
        sound.alert?.();
      } else if (m.kind === 'outbreak') {
        flash.current[m.plot] = performance.now();
        sound.alert?.();
      } else if (m.kind === 'resistance' || m.kind === 'poison' || m.kind === 'ducks') sound.wrong();
      else if (m.kind === 'inspection') (m.tone === 'ok' ? sound.correct : sound.wrong)();
      else if (m.kind === 'diagnose') sound.correct();
      else if (m.kind === 'misdiagnose') sound.wrong();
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
  }, [farm, isPractice, toast, effect, sound]);

  // Messages already on a resumed farm are not replayed as toasts; challenges already lost are not re-announced.
  useEffect(() => {
    seenMessages.current = { farm, count: farm.messages.length };
    if (!isPractice) for (const c of evaluateChallenges(farm)) if (c.failed) lostChallenges.current.add(c.id);
  }, [farm, isPractice]);

  const step = useCallback(() => {
    if (farm.state.done || isPractice) return;
    const before = Object.fromEntries(farm.plots.map((x) => [x.id, x.health]));
    farm.advance();
    const now = performance.now();
    for (const x of farm.plots) if (before[x.id] - x.health > 0.006) flash.current[x.id] = now;
    readMessages();
    if (farm.state.done) setSpeedState(0);
    save();
    refresh();
  }, [farm, isPractice, readMessages, save, refresh]);

  // The season clock: a fixed tick per farm day; never during practice, nor while the exit dialog is open.
  const exitOpen = useMissionPaused();
  useEffect(() => {
    if (!started || ended || isPractice || speed === 0 || exitOpen) return undefined;
    const id = window.setInterval(step, DAY_MS / speed);
    return () => window.clearInterval(id);
  }, [started, ended, isPractice, speed, step, exitOpen]);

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

  /** Takes one action; returns the engine's answer. */
  const act = useCallback((action) => {
    const r = farm.apply(action);
    if (!r.ok) {
      sound.wrong();
      toast(r.reason, 'warn');
      return r;
    }
    const plot = action.plot;
    const cost = action.action === 'spray'
      ? farm.sprayCost(action.option, action.dose, action.ppe)
      : action.action === 'scout' ? 50 : OPTIONS[action.option]?.cost ?? 0;
    if (action.action === 'scout') {
      effect('scout', plot);
      sound.pickup();
    } else if (action.action === 'spray') {
      effect('spray', plot, { broad: !PRODUCTS[action.option].selective });
      sound.spray?.();
    } else if (action.action === 'bio') {
      effect('release', plot);
      sound.correct();
    } else if (action.action === 'trap' || action.action === 'clear') {
      effect('catch', plot);
      sound.drop();
    } else if (action.action === 'practice' || action.action === 'plan') {
      effect('release', plot);
      sound.drop();
    } else sound.click();
    if (cost > 0) effect('coin', plot, { text: `-${farm.params.currency}${cost.toLocaleString()}` });
    readMessages();
    save();
    refresh();
    return r;
  }, [farm, sound, toast, effect, readMessages, save, refresh]);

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
