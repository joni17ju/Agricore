import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PASSING_SCORE } from '../../../constants/rules.js';
import { createSimulation, scorePopulationSim } from '../../../utils/populationSim.js';
import { useMissionPaused } from '../exit/missionPause.js';
import { useMissionSound } from '../sound/MissionSound.jsx';

/**
 * The live season of a population-simulator mission, shared by the 3D scene
 * and the simple (2D) view.
 *
 * It drives the same engine the server replays (utils/populationSim.js) with
 * the attempt's seed. The student never sees the true density: only scouting
 * estimates, the crop's condition and the bugs in the field. What is sent at
 * the end is only the list of actions with their day numbers.
 *
 * Speeds: 0 (paused), 1, 2 or 4 days per second. "Wait" steps one day.
 */
export const SPEEDS = [0, 1, 2, 4];
const DAY_MS = 1000;

/** A seed for previews (no server attempt): the preview is never submitted. */
export const previewSeed = () => Math.floor(Math.random() * 2147483646) + 1;

export function usePopulationGame({ scenarioData, seed, started, onFinish }) {
  const sound = useMissionSound();
  const sim = useMemo(() => createSimulation(scenarioData, seed), [scenarioData, seed]);
  const p = sim.params;
  const [, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  const [speed, setSpeedState] = useState(1);
  const [lastScout, setLastScout] = useState(null);
  const [message, setMessage] = useState(null);
  const [effects, setEffects] = useState({ spray: 0, scout: 0, kill: 0 });
  const [ended, setEnded] = useState(null);
  const warned = useRef({ et: false, eil: false, damage: false, stale: -1 });
  const lastDensity = useRef(sim.state.density);

  const state = sim.state;
  const today = sim.history[sim.history.length - 1];
  const done = state.done;

  const say = useCallback((text, tone = 'info') => setMessage({ text, tone, at: Date.now() }), []);

  /** Ends the day; reacts to what the field now shows. */
  const step = useCallback(() => {
    if (sim.state.done) return;
    const before = sim.state.density;
    const snap = sim.advance();
    // A spray that was still working has now hit the pests.
    if (snap.density < before * 0.6) setEffects((e) => ({ ...e, kill: e.kill + 1 }));
    lastDensity.current = snap.density;
    if (!warned.current.damage && snap.health < 0.97) {
      warned.current.damage = true;
      say('The crop is showing damage: dead hearts are appearing. Scout and decide.', 'warn');
      sound.wrong();
    }
    if (snap.rain && !sim.history[sim.history.length - 2]?.rain) say('A rainy week begins: sprays wash off and work less well.', 'info');
    if (snap.migrants > 0) say('Moths from nearby fields have arrived: pest numbers may jump.', 'warn');
    if (sim.state.done) {
      sound.harvest?.();
      setEnded({ day: snap.day, quit: false });
    }
    refresh();
  }, [sim, say, sound, refresh]);

  // The season clock (stopped while the exit dialog is open).
  const exitOpen = useMissionPaused();
  useEffect(() => {
    if (!started || done || ended || speed === 0 || exitOpen) return undefined;
    const id = window.setInterval(step, DAY_MS / speed);
    return () => window.clearInterval(id);
  }, [started, done, ended, speed, step, exitOpen]);

  // Pause while the tab is hidden.
  useEffect(() => {
    const onHide = () => document.hidden && setSpeedState(0);
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, []);

  const scout = useCallback(() => {
    const r = sim.scout();
    if (!r.ok) {
      say(r.reason, 'warn');
      sound.wrong();
      return;
    }
    const entry = { day: sim.state.day, estimate: r.estimate };
    setLastScout(entry);
    setEffects((e) => ({ ...e, scout: e.scout + 1 }));
    sound.pickup();
    if (r.estimate >= p.eil * 0.85) {
      say(`About ${r.estimate} ${p.unit}: close to the EIL (${p.eil}). Act now, a spray needs time to work.`, 'error');
      if (!warned.current.eil) sound.alert?.();
      warned.current.eil = true;
    } else if (r.estimate >= p.et) {
      say(`About ${r.estimate} ${p.unit}: the pests have reached the ET (${p.et}). This is the time to act.`, 'warn');
      if (!warned.current.et) sound.alert?.();
      warned.current.et = true;
    } else {
      say(`About ${r.estimate} ${p.unit}, below the ET (${p.et}). Control would cost more than it saves.`, 'ok');
    }
    refresh();
  }, [sim, p, say, sound, refresh]);

  const spray = useCallback(() => {
    const r = sim.spray();
    if (!r.ok) {
      say(r.reason, 'warn');
      sound.wrong();
      return;
    }
    setEffects((e) => ({ ...e, spray: e.spray + 1 }));
    sound.spray?.();
    const delay = p.spray.delayDays;
    say(`Sprayed (−${p.crop.currency}${p.spray.cost.toLocaleString()}).${delay ? ` It takes ${delay} day${delay === 1 ? '' : 's'} to work.` : ''}${p.enemies.enabled ? ' It also killed natural enemies.' : ''}`, 'info');
    if (p.spray.delayDays === 0) setEffects((e) => ({ ...e, kill: e.kill + 1 }));
    refresh();
  }, [sim, p, say, sound, refresh]);

  const wait = useCallback(() => {
    setSpeedState(0);
    step();
  }, [step]);

  const setSpeed = useCallback((value) => setSpeedState(SPEEDS.includes(value) ? value : 1), []);

  /** Stop managing the field now: the rest of the season plays out with no more actions. */
  const quit = useCallback(() => {
    if (sim.state.done) return;
    const quitDay = sim.state.day;
    while (!sim.state.done) sim.advance();
    sound.harvest?.();
    setEnded({ day: quitDay, quit: true });
    refresh();
  }, [sim, sound, refresh]);

  // Remind once when scouting has gone stale.
  useEffect(() => {
    if (!started || done) return;
    const since = lastScout ? state.day - lastScout.day : state.day;
    if (since >= 7 && warned.current.stale !== state.day && state.day % 7 === 0) {
      warned.current.stale = state.day;
      say(`No scouting for ${since} days: you cannot see the pest numbers without it.`, 'info');
    }
  }, [started, done, state.day, lastScout, say]);

  const answers = useCallback(
    () => ({ actions: sim.actions.map(({ day, type }) => ({ day, type })), ...(ended?.quit ? { quitDay: ended.day } : {}) }),
    [sim, ended],
  );

  // Local preview of the result, same rules as the server (which decides).
  const preview = useMemo(() => (ended ? scorePopulationSim(scenarioData, answers(), seed) : null), [ended, scenarioData, answers, seed]);

  const finish = useCallback(() => onFinish(answers(), (preview?.score ?? 0) >= PASSING_SCORE), [onFinish, answers, preview]);

  return {
    sim,
    params: p,
    state,
    today,
    done,
    ended,
    speed,
    setSpeed,
    scout,
    spray,
    wait,
    quit,
    finish,
    preview,
    lastScout,
    scouts: sim.actions.filter((a) => a.type === 'scout').map((a) => ({ day: a.day, estimate: a.estimate })),
    sprays: sim.actions.filter((a) => a.type === 'spray').map((a) => ({ day: a.day })),
    message,
    effects,
    canScout: sim.canScout(),
    canSpray: sim.canSpray(),
  };
}

/** The intro's "how to play" steps, from the scenario. */
export function howToPlay(data, p) {
  return [
    `Goal: ${data.goal ?? 'Protect the harvest without wasting money.'}`,
    `Scout to estimate the ${data.field?.pestPlural ?? 'pests'}: you never see the exact number, and estimates can be off.`,
    `${data.hint ?? 'Spray when pests reach the ET.'} ET ${p.et}, EIL ${p.eil} ${p.unit}.${p.spray.delayDays ? ` A spray takes ${p.spray.delayDays} days to work.` : ''}`,
    `The season runs by itself (pause, 1×, 2×, 4×), or step day by day with Wait. It ends at harvest on day ${p.days}.`,
  ];
}

/** Keyboard: S scout, X spray, W or → wait a day, Space pause/play, 1 2 4 speed. */
export function usePopulationKeys(game, enabled) {
  useEffect(() => {
    if (!enabled) return undefined;
    const onKey = (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const tag = event.target?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      const key = event.key.toLowerCase();
      if (game.ended) return;
      if (key === 's') game.scout();
      else if (key === 'x') game.spray();
      else if (key === 'w' || key === 'arrowright') game.wait();
      else if (key === ' ' && !(event.target instanceof HTMLButtonElement)) {
        event.preventDefault();
        game.setSpeed(game.speed === 0 ? 1 : 0);
      } else if (key === '1' || key === '2' || key === '4') game.setSpeed(Number(key));
      else return;
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [game, enabled]);
}
