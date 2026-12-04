/**
 * A light guard against password guessing, kept in process memory (the API
 * runs as one instance on Render; a restart simply clears it).
 *
 * Only FAILED sign-ins count:
 *   - per account (the email or school ID typed): 10 failures within 15
 *     minutes pause that account's sign-in for 5 minutes;
 *   - per network address: 50 failures within 15 minutes pause sign-ins from
 *     that address for 5 minutes (higher, because a whole computer lab can
 *     share one address).
 * A successful sign-in clears the account's count. While paused, the answer
 * is 429 "Too many attempts. Try again in a few minutes." whatever the
 * password, so nobody learns whether the email or the password was wrong.
 */
export const LOGIN_LIMITS = Object.freeze({
  perAccount: 10,
  perAddress: 50,
  windowMs: 15 * 60 * 1000,
  pauseMs: 5 * 60 * 1000,
});

export const TOO_MANY_ATTEMPTS = 'Too many attempts. Try again in a few minutes.';

export function createLoginGuard(limits = LOGIN_LIMITS) {
  const entries = new Map();
  const guard = {
    /** The clock (tests move it forward). */
    now: () => Date.now(),
    /** Seconds until sign-in is allowed again for this account or address, or 0. */
    blockedFor(accountKey, address) {
      const t = guard.now();
      const waits = [`a:${accountKey}`, `i:${address}`].map((k) => entries.get(k)).filter(Boolean).map((e) => e.pausedUntil - t).filter((ms) => ms > 0);
      return waits.length ? Math.ceil(Math.max(...waits) / 1000) : 0;
    },
    failed(accountKey, address) {
      const t = guard.now();
      for (const [key, max] of [[`a:${accountKey}`, limits.perAccount], [`i:${address}`, limits.perAddress]]) {
        const e = entries.get(key) ?? { fails: [], pausedUntil: 0 };
        e.fails = e.fails.filter((at) => t - at < limits.windowMs);
        e.fails.push(t);
        if (e.fails.length >= max) {
          e.pausedUntil = t + limits.pauseMs;
          e.fails = [];
        }
        entries.set(key, e);
      }
    },
    succeeded(accountKey) {
      entries.delete(`a:${accountKey}`);
    },
    reset() {
      entries.clear();
    },
  };
  // Forget old entries now and then, so memory stays small.
  const sweep = setInterval(() => {
    const t = guard.now();
    for (const [key, e] of entries) if (e.pausedUntil <= t && !e.fails.some((at) => t - at < limits.windowMs)) entries.delete(key);
  }, limits.windowMs);
  sweep.unref?.();
  return guard;
}

/** The one guard the API uses. */
export const loginGuard = createLoginGuard();

/** How an account is keyed: what the person typed, trimmed and lowercased. */
export const accountKeyOf = (identifier) => String(identifier ?? '').trim().toLowerCase();
