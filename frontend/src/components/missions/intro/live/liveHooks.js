/* The timing hooks shared by the live game previews (see LiveFrame.jsx). */
import { useEffect, useState } from 'react';

const reduce = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

export function useReducedMotion() {
  const [on, setOn] = useState(reduce);
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return undefined;
    const change = () => setOn(mq.matches);
    mq.addEventListener?.('change', change);
    return () => mq.removeEventListener?.('change', change);
  }, []);
  return on;
}

/**
 * A looping demo: [the current step, the number of loops so far]. Each step
 * lasts its duration (ms); the loop waits while paused, restarts when
 * `run` changes (a tap), and stays on `stillAt` under reduced motion.
 */
export function useDemo(durations, { paused, still, run, stillAt = 0 }) {
  const [state, setState] = useState({ step: 0, cycle: 0, run });
  if (state.run !== run) setState({ step: 0, cycle: state.cycle + 1, run });
  const { step } = state;
  useEffect(() => {
    if (paused || still) return undefined;
    const t = window.setTimeout(() => setState((s) => (s.step + 1 >= durations.length ? { ...s, step: 0, cycle: s.cycle + 1 } : { ...s, step: s.step + 1 })), durations[step] ?? 1000);
    return () => window.clearTimeout(t);
  }, [step, state.cycle, paused, still, durations]);
  return still ? [stillAt, 0] : [step, state.cycle];
}

/** Text typed out letter by letter, from the start again whenever `restart` changes (all at once under reduced motion). */
export function useTyped(text, { restart = 0, paused, still, speed = 32 }) {
  const [state, setState] = useState({ n: 0, restart, text });
  if (state.restart !== restart || state.text !== text) setState({ n: 0, restart, text });
  const { n } = state;
  useEffect(() => {
    if (paused || still || n >= text.length) return undefined;
    const t = window.setTimeout(() => setState((s) => ({ ...s, n: s.n + 1 })), speed);
    return () => window.clearTimeout(t);
  }, [n, paused, still, text, speed]);
  return still ? text : text.slice(0, n);
}
