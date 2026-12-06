import { useCallback, useEffect, useRef, useState } from 'react';
import { remainingFrom, tickAt } from './clockRules.js';

/**
 * The Bug Lab clock in the browser. The server keeps the start time
 * (timerStartedAt) and decides the bonus; this asks it once on load (so a
 * reload or a resume shows the same clock), records Start once, then counts
 * down on this device. Exiting does not pause it.
 *
 * `timer(body)` is the server call (POST .../pest/timer) or, in the
 * instructor preview, a local stand-in.
 */
export function useLabClock({ timer, limitSeconds, active, frozen, sound, onStale }) {
  const [info, setInfo] = useState(null); // the server's answer, with this device's time it arrived
  const [loaded, setLoaded] = useState(!active);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const [pulse, setPulse] = useState(null);
  const [timeUp, setTimeUp] = useState(null); // 'live' (reached while playing) | 'resume' (already over on load) | null
  const lastSlot = useRef(null);
  const prevLeft = useRef(null);

  const take = useCallback((answer) => setInfo({ ...answer, at: Date.now() }), []);
  const fail = useCallback((err) => {
    if (err?.code === 'lab_stale') onStale?.();
    else setError(err?.message || 'The clock could not be reached. Try again.');
  }, [onStale]);

  useEffect(() => {
    if (!active) return undefined;
    let gone = false;
    timer({}).then((answer) => { if (!gone) take(answer); }).catch((err) => { if (!gone) fail(err); }).finally(() => { if (!gone) setLoaded(true); });
    return () => { gone = true; };
  }, [active, timer, take, fail]);

  const started = Boolean(info?.startedAt);
  const limit = info?.limitSeconds ?? limitSeconds;

  useEffect(() => {
    if (!started || frozen) return undefined;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [started, frozen]);

  const remaining = started ? remainingFrom(info, info.at, now) : limit;

  // Ticks in the last 10 seconds (sound only while the tab is visible), a chime at zero; the pill pulses at the same moments.
  useEffect(() => {
    if (!started || frozen) return;
    const before = prevLeft.current;
    prevLeft.current = remaining;
    if (remaining <= 0) {
      if (before === null) setTimeUp((t) => t ?? 'resume');
      else if (before > 0) {
        setTimeUp('live');
        setPulse({ slot: 0, key: Date.now() });
        if (!document.hidden) sound.timeUp?.();
      }
      return;
    }
    const tick = tickAt(remaining);
    if (!tick || tick.slot === lastSlot.current) return;
    const first = lastSlot.current === null;
    lastSlot.current = tick.slot;
    if (first && before === null) return; // a reload in the last seconds: no tick for the moment already passed
    setPulse({ slot: tick.slot, urgent: tick.urgent, key: Date.now() });
    if (!document.hidden) sound.clockTick?.(tick.urgent);
  }, [remaining, started, frozen, sound]);

  const start = useCallback(async () => {
    if (starting || started) return;
    setStarting(true);
    setError(null);
    try {
      take(await timer({ start: true }));
      sound.start?.();
    } catch (err) {
      fail(err);
    } finally {
      setStarting(false);
    }
  }, [starting, started, timer, take, fail, sound]);

  return { loaded, started, starting, error, limit, remaining, pulse, timeUp, dismissTimeUp: () => setTimeUp((t) => (t ? 'seen' : t)), start };
}
