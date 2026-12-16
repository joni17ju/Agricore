/**
 * A light guard against password guessing, kept in process memory (the API
 * runs as one instance on Render; a restart simply clears it, which only
 * ever unlocks people, never locks them).
 *
 * Only FAILED sign-ins count, and a successful one clears its count:
 *   - per normalized account, across all addresses: LOGIN_MAX_FAILED failures
 *     (default 10) within LOGIN_WINDOW_MINUTES (default 15) pause that account
 *     for 5 minutes;
 *   - per account and address pair, preserving the existing same-network
 *     protection at the same threshold;
 *   - per network address only, a much higher ceiling to stop mass guessing:
 *     LOGIN_IP_MAX_FAILED failures (default 100) in the same window pause
 *     sign-ins from that address.
 * While paused the answer is 429 "Too many attempts. Please try again in N
 * minutes." with a Retry-After header, whatever the password, and the same
 * for unknown emails, so nobody learns whether an account exists.
 *
 * DEMO_SKIP_LOGIN_LIMIT=true (default off) skips this guard for seed/demo
 * accounts only (isSeedData). It is for user testing; real accounts are never
 * affected. Set it back to false before real classes begin.
 */
const positive = (value, fallback) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
};

/** The limits, from the environment, with safe defaults. */
export function loginLimitsFrom(env = process.env) {
  return Object.freeze({
    perAccount: positive(env.LOGIN_MAX_FAILED, 10),
    perAddress: positive(env.LOGIN_IP_MAX_FAILED, 100),
    windowMs: positive(env.LOGIN_WINDOW_MINUTES, 15) * 60 * 1000,
    pauseMs: 5 * 60 * 1000,
  });
}

export const LOGIN_LIMITS = loginLimitsFrom();

/** True only when DEMO_SKIP_LOGIN_LIMIT is exactly "true". */
export const demoSkipEnabled = (env = process.env) => String(env.DEMO_SKIP_LOGIN_LIMIT ?? '').trim().toLowerCase() === 'true';

/** The 429 message, with the real minutes left (at least 1). */
export function tooManyAttemptsMessage(seconds) {
  const minutes = Math.max(1, Math.ceil(Number(seconds) / 60));
  return `Too many attempts. Please try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`;
}

/** Most entries kept at once; past this the oldest are dropped, so memory never grows without end. */
export const MAX_ENTRIES = 50000;

export function createLoginGuard(limits = LOGIN_LIMITS) {
  const entries = new Map();
  const normalized = (account) => accountKeyOf(account);
  const accountKey = (account) => `a:${normalized(account)}`;
  const pairKey = (account, address) => `p:${normalized(account)}|${address}`;
  const addressKey = (address) => `i:${address}`;
  const live = (e, t) => e.pausedUntil > t || e.fails.some((at) => t - at < limits.windowMs);
  const guard = {
    /** The clock (tests move it forward). */
    now: () => Date.now(),
    /** Seconds until sign-in is allowed again for this account on this address, or 0. */
    blockedFor(account, address) {
      const t = guard.now();
      const waits = [accountKey(account), pairKey(account, address), addressKey(address)].map((k) => entries.get(k)).filter(Boolean).map((e) => e.pausedUntil - t).filter((ms) => ms > 0);
      return waits.length ? Math.ceil(Math.max(...waits) / 1000) : 0;
    },
    failed(account, address) {
      const t = guard.now();
      for (const [key, max] of [[accountKey(account), limits.perAccount], [pairKey(account, address), limits.perAccount], [addressKey(address), limits.perAddress]]) {
        const e = entries.get(key) ?? { fails: [], pausedUntil: 0 };
        e.fails = e.fails.filter((at) => t - at < limits.windowMs);
        e.fails.push(t);
        if (e.fails.length >= max) {
          e.pausedUntil = t + limits.pauseMs;
          e.fails = [];
        }
        entries.delete(key);
        entries.set(key, e); // newest last, so the oldest are dropped first
      }
      guard.sweep(MAX_ENTRIES);
    },
    /** Counts toward the per address limit only (a right password at the wrong login). */
    failedAddress(address) {
      const t = guard.now();
      const key = addressKey(address);
      const e = entries.get(key) ?? { fails: [], pausedUntil: 0 };
      e.fails = e.fails.filter((at) => t - at < limits.windowMs);
      e.fails.push(t);
      if (e.fails.length >= limits.perAddress) {
        e.pausedUntil = t + limits.pauseMs;
        e.fails = [];
      }
      entries.delete(key);
      entries.set(key, e);
    },
    /** A successful sign-in clears that account's count on that address. */
    succeeded(account, address) {
      entries.delete(accountKey(account));
      entries.delete(pairKey(account, address));
    },
    /** Forgets old entries; above `cap`, also the oldest ones. */
    sweep(cap = Infinity) {
      const t = guard.now();
      if (entries.size <= cap && cap !== Infinity) return;
      for (const [key, e] of entries) if (!live(e, t)) entries.delete(key);
      for (const key of entries.keys()) {
        if (entries.size <= cap) break;
        entries.delete(key);
      }
    },
    size: () => entries.size,
    reset() {
      entries.clear();
    },
  };
  const timer = setInterval(() => guard.sweep(), Math.min(limits.windowMs, 5 * 60 * 1000));
  timer.unref?.();
  return guard;
}

/** The one guard the API uses. */
export const loginGuard = createLoginGuard();

/** How an account is keyed: what the person typed, trimmed and lowercased. */
export const accountKeyOf = (identifier) => String(identifier ?? '').trim().toLowerCase();
