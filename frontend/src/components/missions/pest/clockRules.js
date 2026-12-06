/**
 * The Bug Lab clock, as plain functions (no React), so the tests can check
 * it without a browser. The server is the judge of the speed bonus; this only
 * shows the clock that the server keeps (routes: POST .../pest/timer).
 *
 * - The bar is green, amber under 30% of the time left, red in the last 10 seconds.
 * - A soft tick once a second in the last 10 seconds, twice a second (a
 *   little higher) in the last 5. A gentle chime at zero.
 */
import { speedFactor } from '../../../utils/speedBonus.js';

export const LOW_SHARE = 0.3;
export const LAST_SECONDS = 10;
export const URGENT_SECONDS = 5;

/** mm:ss for a number of seconds (rounded up, so 00:01 shows until the very end). */
export function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(Number(seconds) || 0));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/** What the pill shows for a number of seconds left. */
export function clockView(remaining, limit) {
  const left = Math.max(0, Number(remaining) || 0);
  const total = Math.max(1, Number(limit) || 1);
  const tone = left <= 0 ? 'over' : left <= LAST_SECONDS ? 'last' : left <= LOW_SHARE * total ? 'low' : 'ok';
  const factor = speedFactor(total - left, total);
  return {
    tone,
    text: formatClock(left),
    barPercent: Math.round((left / total) * 1000) / 10,
    bonusPercent: Math.round(factor * 100),
  };
}

/**
 * The tick for this moment, or null. `slot` is a number that changes once per
 * tick (whole seconds in the last 10, half seconds in the last 5), so the
 * caller ticks only when it changes.
 */
export function tickAt(remaining) {
  const left = Number(remaining);
  if (!(left > 0) || left > LAST_SECONDS) return null;
  if (left <= URGENT_SECONDS) return { slot: Math.ceil(left * 2) / 2, urgent: true };
  return { slot: Math.ceil(left), urgent: false };
}

/** Seconds left, from the server's answer and this device's clock (the device clock may be off; serverNow corrects it). */
export function remainingFrom({ startedAt, serverNow, limitSeconds }, clientNowAtAnswer, clientNow) {
  if (!startedAt) return limitSeconds;
  const offset = new Date(serverNow).getTime() - clientNowAtAnswer;
  const elapsed = (clientNow + offset - new Date(startedAt).getTime()) / 1000;
  return Math.max(0, limitSeconds - elapsed);
}
