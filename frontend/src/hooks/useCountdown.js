import { useEffect, useRef, useState } from 'react';
import { useMissionPaused } from '../components/missions/exit/missionPause.js';

/**
 * Countdown timer in whole seconds.
 * Calls `onExpire` once when it reaches zero. Pause by passing `isRunning: false`.
 */
export function useCountdown(totalSeconds, { isRunning = true, onExpire } = {}) {
  const [remaining, setRemaining] = useState(totalSeconds);
  // Also paused while a mission's exit dialog is open (the time never counts against the student).
  const paused = useMissionPaused();
  const running = isRunning && !paused;
  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;

  useEffect(() => {
    setRemaining(totalSeconds);
  }, [totalSeconds]);

  useEffect(() => {
    if (!running || !totalSeconds) return undefined;
    const interval = setInterval(() => {
      setRemaining((seconds) => {
        if (seconds <= 1) {
          clearInterval(interval);
          setTimeout(() => onExpireRef.current?.(), 0);
          return 0;
        }
        return seconds - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [running, totalSeconds]);

  return remaining;
}
