/**
 * Population simulator: a deterministic, day-by-day model of a pest
 * population in a crop field, and the scoring of a season played on it.
 *
 * IDENTICAL COPIES live in backend/utils/populationSim.js and
 * frontend/src/utils/populationSim.js (a test compares them byte for byte).
 * The browser runs it live while the student plays; the server replays the
 * student's actions with the same seed and scores the result itself.
 *
 * Determinism: the same scenario, seed and actions give exactly the same
 * season everywhere. The model uses only + − × ÷ (correctly rounded in every
 * JavaScript engine) and an integer random generator, never Math.exp, Math.log
 * or Math.random, whose results may differ between engines.
 *
 * Nothing here knows about a particular pest or crop: every number comes from
 * the mission's scenarioData.sim (see resolveScenario and
 * docs/population-simulator.md). No DOM, no imports: it runs unchanged in Node.
 *
 * A day, in order:
 *   1. the student's actions for that day (scout, spray), in the order taken;
 *      a spray kills its share of the pests after spray.delayDays (0: at once),
 *      because control needs time to work; natural enemies are hit at once;
 *   2. crop damage from the pests left after those actions;
 *   3. natural enemies eat a share of the pests;
 *   4. the pests grow (logistic, with seeded daily variation), migrants arrive;
 *   5. the natural enemies grow back toward their capacity.
 * The season ends at the harvest day (sim.days), when the crop is sold.
 */

export const ACTION_TYPES = Object.freeze({ SCOUT: 'scout', SPRAY: 'spray' });

/** Hard limits on any scenario and any action list. */
export const SIM_LIMITS = Object.freeze({ minDays: 10, maxDays: 120, maxActionsPerDay: 2 });

/** Defaults for every parameter, so older or partial scenarios still run. */
export const SIM_DEFAULTS = Object.freeze({
  days: 50,
  unit: 'pests per m²',
  initialDensity: 1,
  growthRate: 0.1,
  growthVariation: 0.3,
  carryingCapacity: 40,
  et: 7,
  eil: 10,
  budget: 20000,
  crop: Object.freeze({ potentialYield: 5000, yieldUnit: 'kg/ha', price: 20, currency: '₱' }),
  damage: Object.freeze({ lossBelowEil: 0.2, lossAboveEil: 6, maxLoss: 0.9 }),
  spray: Object.freeze({ cost: 1800, pestKill: 0.9, enemyKill: 0.6, maxSprays: 0, delayDays: 0 }),
  scout: Object.freeze({ cost: 150, noise: 0.25 }),
  enemies: Object.freeze({ enabled: false, initial: 2, growthRate: 0.05, capacity: 3, predationRate: 0.01 }),
  events: Object.freeze({
    enabled: false,
    rainChance: 0.5,
    rainDays: 7,
    rainGrowthFactor: 0.6,
    rainSprayFactor: 0.6,
    immigrationChance: 0.5,
    immigrationAmount: 3,
  }),
});

/** Weights of the score (they add up to 100) and its penalties. */
export const SIM_SCORING = Object.freeze({
  profitPoints: 60,
  timingPoints: 40,
  latePenaltyPerDay: 3,
  latePenaltyMax: 24,
  oversprayPenalty: 8,
  // Sprays allowed beyond the spray-at-the-ET reference before the penalty starts.
  spareSprays: 1,
  // A spray at this share of the ET (or less) earns no timing credit; full credit from `fullFrom`.
  earlyZero: 0.5,
  fullFrom: 0.8,
  // Above the EIL, credit falls to zero at this multiple of the EIL.
  lateZero: 2,
});

// ── Small helpers ──

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const num = (v, fallback) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const round = (v, places) => {
  const f = places === 0 ? 1 : places === 1 ? 10 : places === 2 ? 100 : 1000;
  return Math.round(v * f) / f;
};
const SQRT3 = 1.7320508075688772;

/** mulberry32: a small 32-bit generator; integer operations only. */
function generator(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Mixes two integers into one 32-bit seed (for independent random streams). */
function mix(a, b) {
  let h = Math.imul((a >>> 0) ^ 0x9e3779b9, 0x85ebca6b) ^ (b >>> 0);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** An approximately normal number (mean 0, sd 1, never beyond ±3.47) from four uniforms. */
function gauss(rand) {
  return (rand() + rand() + rand() + rand() - 2) * SQRT3;
}

/** Any number or numeric text becomes a 32-bit seed; anything else is refused. */
export function toSeed(seed) {
  const n = typeof seed === 'string' && /^\d{1,10}$/.test(seed) ? Number(seed) : seed;
  if (!Number.isInteger(n) || n < 0 || n > 4294967295) return null;
  return n >>> 0;
}

/**
 * The scenario's parameters with defaults filled in and values kept within
 * safe bounds, so even a bad document cannot make the model misbehave.
 */
export function resolveScenario(scenarioData) {
  const sim = isObj(scenarioData?.sim) ? scenarioData.sim : {};
  const D = SIM_DEFAULTS;
  const part = (key) => (isObj(sim[key]) ? sim[key] : {});
  const crop = part('crop');
  const damage = part('damage');
  const spray = part('spray');
  const scout = part('scout');
  const enemies = part('enemies');
  const events = part('events');
  const days = clamp(Math.round(num(sim.days, D.days)), SIM_LIMITS.minDays, SIM_LIMITS.maxDays);
  const capacity = clamp(num(sim.carryingCapacity, D.carryingCapacity), 0.1, 100000);
  const eil = clamp(num(sim.eil, D.eil), 0.01, capacity);
  return {
    days,
    unit: typeof sim.unit === 'string' && sim.unit ? sim.unit : D.unit,
    initialDensity: clamp(num(sim.initialDensity, D.initialDensity), 0, capacity),
    growthRate: clamp(num(sim.growthRate, D.growthRate), 0, 2),
    growthVariation: clamp(num(sim.growthVariation, D.growthVariation), 0, 1),
    carryingCapacity: capacity,
    et: clamp(num(sim.et, D.et), 0.01, eil),
    eil,
    budget: clamp(num(sim.budget, D.budget), 0, 1e9),
    crop: {
      potentialYield: clamp(num(crop.potentialYield, D.crop.potentialYield), 1, 1e9),
      yieldUnit: typeof crop.yieldUnit === 'string' && crop.yieldUnit ? crop.yieldUnit : D.crop.yieldUnit,
      price: clamp(num(crop.price, D.crop.price), 0, 1e9),
      currency: typeof crop.currency === 'string' && crop.currency ? crop.currency : D.crop.currency,
    },
    damage: {
      lossBelowEil: clamp(num(damage.lossBelowEil, D.damage.lossBelowEil), 0, 1e9),
      lossAboveEil: clamp(num(damage.lossAboveEil, D.damage.lossAboveEil), 0, 1e9),
      maxLoss: clamp(num(damage.maxLoss, D.damage.maxLoss), 0, 1),
    },
    spray: {
      cost: clamp(num(spray.cost, D.spray.cost), 0, 1e9),
      pestKill: clamp(num(spray.pestKill, D.spray.pestKill), 0, 1),
      enemyKill: clamp(num(spray.enemyKill, D.spray.enemyKill), 0, 1),
      maxSprays: clamp(Math.round(num(spray.maxSprays, D.spray.maxSprays)), 0, SIM_LIMITS.maxDays),
      delayDays: clamp(Math.round(num(spray.delayDays, D.spray.delayDays)), 0, 10),
    },
    scout: {
      cost: clamp(num(scout.cost, D.scout.cost), 0, 1e9),
      noise: clamp(num(scout.noise, D.scout.noise), 0, 1),
    },
    enemies: {
      enabled: enemies.enabled === true,
      initial: clamp(num(enemies.initial, D.enemies.initial), 0, 100000),
      growthRate: clamp(num(enemies.growthRate, D.enemies.growthRate), 0, 2),
      capacity: clamp(num(enemies.capacity, D.enemies.capacity), 0.01, 100000),
      predationRate: clamp(num(enemies.predationRate, D.enemies.predationRate), 0, 1),
    },
    events: {
      enabled: events.enabled === true,
      rainChance: clamp(num(events.rainChance, D.events.rainChance), 0, 1),
      rainDays: clamp(Math.round(num(events.rainDays, D.events.rainDays)), 1, 30),
      rainGrowthFactor: clamp(num(events.rainGrowthFactor, D.events.rainGrowthFactor), 0, 3),
      rainSprayFactor: clamp(num(events.rainSprayFactor, D.events.rainSprayFactor), 0, 1),
      immigrationChance: clamp(num(events.immigrationChance, D.events.immigrationChance), 0, 1),
      immigrationAmount: clamp(num(events.immigrationAmount, D.events.immigrationAmount), 0, capacity),
    },
  };
}

/**
 * Everything the seed decides, drawn once at the start in a fixed order: the
 * weather and migration events, then one variation per day. The student's
 * actions never draw from this stream, so the same seed gives the same
 * weather whatever the student does.
 */
function planSeason(p, seed) {
  const rand = generator(mix(seed, 1));
  // Always the same four draws, so switching events on or off moves nothing else.
  const rainRoll = rand();
  const rainStartRoll = rand();
  const migrantRoll = rand();
  const migrantDayRoll = rand();
  const rain = new Array(p.days).fill(false);
  let rainStart = -1;
  let migrantDay = -1;
  if (p.events.enabled) {
    if (rainRoll < p.events.rainChance) {
      const span = Math.max(1, p.days - 5 - p.events.rainDays);
      rainStart = 5 + Math.floor(rainStartRoll * span);
      for (let d = rainStart; d < Math.min(p.days, rainStart + p.events.rainDays); d += 1) rain[d] = true;
    }
    if (migrantRoll < p.events.immigrationChance && p.events.immigrationAmount > 0) {
      migrantDay = Math.min(p.days - 1, 8 + Math.floor(migrantDayRoll * Math.max(1, p.days - 16)));
    }
  }
  const variation = [];
  for (let d = 0; d < p.days; d += 1) variation.push(gauss(rand));
  return { rain, rainStart, migrantDay, variation };
}

/** A scouting estimate: the true density with seeded noise, rounded to 0.1. Same seed and day, same estimate. */
function estimateFor(seed, day, density, noise) {
  const rand = generator(mix(seed, 100003 + day));
  const factor = Math.max(0.1, 1 + noise * gauss(rand));
  return round(density * factor, 1);
}

/**
 * A season that advances one day at a time. The game drives it live; replay
 * and the reference strategies drive it from a list of actions.
 */
export function createSimulation(scenarioData, seedValue) {
  const seed = toSeed(seedValue);
  if (seed === null) throw new Error('The simulation needs a whole-number seed.');
  const p = resolveScenario(scenarioData);
  const plan = planSeason(p, seed);
  const s = {
    day: 0,
    density: p.initialDensity,
    enemies: p.enemies.enabled ? p.enemies.initial : 0,
    lossUnits: 0,
    costs: 0,
    sprays: 0,
    scouts: 0,
    scoutedToday: false,
    sprayedToday: false,
    done: false,
  };
  const history = [];
  const actions = [];
  // Sprays still working: { day, kill } applied at the start of that day's damage.
  const pending = [];
  const lossFraction = () => Math.min(p.damage.maxLoss, s.lossUnits / p.crop.potentialYield);

  const snapshot = () => ({
    day: s.day,
    density: s.density,
    enemies: s.enemies,
    health: 1 - lossFraction(),
    costs: s.costs,
    money: p.budget - s.costs,
    sprays: s.sprays,
    rain: s.day < p.days ? plan.rain[s.day] : false,
    migrants: s.day === plan.migrantDay + 1 ? p.events.immigrationAmount : 0,
  });
  history.push(snapshot());

  const whyNotScout = () => {
    if (s.done) return 'The season is over.';
    if (s.scoutedToday) return 'You already scouted today.';
    if (p.budget - s.costs < p.scout.cost) return 'Not enough money left to scout.';
    return null;
  };
  const whyNotSpray = () => {
    if (s.done) return 'The season is over.';
    if (s.sprayedToday) return 'You already sprayed today.';
    if (p.spray.maxSprays > 0 && s.sprays >= p.spray.maxSprays) return `You have used all ${p.spray.maxSprays} sprays allowed this season.`;
    if (p.budget - s.costs < p.spray.cost) return 'Not enough money left to spray.';
    return null;
  };

  function scout() {
    const reason = whyNotScout();
    if (reason) return { ok: false, reason };
    const estimate = estimateFor(seed, s.day, s.density, p.scout.noise);
    s.costs += p.scout.cost;
    s.scouts += 1;
    s.scoutedToday = true;
    actions.push({ day: s.day, type: ACTION_TYPES.SCOUT, estimate, density: s.density });
    return { ok: true, estimate };
  }

  function spray() {
    const reason = whyNotSpray();
    if (reason) return { ok: false, reason };
    const before = s.density;
    const kill = p.spray.pestKill * (plan.rain[s.day] ? p.events.rainSprayFactor : 1);
    if (p.spray.delayDays === 0) s.density *= 1 - kill;
    else pending.push({ day: s.day + p.spray.delayDays, kill });
    s.enemies *= 1 - p.spray.enemyKill;
    s.costs += p.spray.cost;
    s.sprays += 1;
    s.sprayedToday = true;
    actions.push({ day: s.day, type: ACTION_TYPES.SPRAY, density: before, worksOn: s.day + p.spray.delayDays });
    return { ok: true, before, worksOn: s.day + p.spray.delayDays };
  }

  /** Ends the day: damage, natural enemies, growth. Returns the new day's snapshot. */
  function advance() {
    if (s.done) return history[history.length - 1];
    const d = s.day;
    for (let i = pending.length - 1; i >= 0; i -= 1) {
      if (pending[i].day === d) {
        s.density *= 1 - pending[i].kill;
        pending.splice(i, 1);
      }
    }
    const n = s.density;
    s.lossUnits += p.damage.lossBelowEil * Math.min(n, p.eil) + p.damage.lossAboveEil * Math.max(0, n - p.eil);
    const eaten = Math.min(0.6, p.enemies.predationRate * s.enemies);
    const rate = Math.max(-0.2, p.growthRate * (plan.rain[d] ? p.events.rainGrowthFactor : 1) * (1 + p.growthVariation * plan.variation[d]));
    let next = n + rate * n * (1 - n / p.carryingCapacity) - eaten * n;
    if (d === plan.migrantDay) next += p.events.immigrationAmount;
    s.density = clamp(next, 0, p.carryingCapacity);
    if (p.enemies.enabled) {
      const e = s.enemies;
      s.enemies = clamp(e + p.enemies.growthRate * e * (1 - e / p.enemies.capacity), 0, p.enemies.capacity * 2);
    }
    s.day = d + 1;
    s.scoutedToday = false;
    s.sprayedToday = false;
    if (s.day >= p.days) s.done = true;
    const snap = snapshot();
    history.push(snap);
    return snap;
  }

  function summary() {
    const loss = lossFraction();
    const cropValue = p.crop.potentialYield * p.crop.price * (1 - loss);
    const firstAbove = (level) => {
      const hit = history.find((h) => h.density >= level);
      return hit ? hit.day : null;
    };
    return {
      done: s.done,
      day: s.day,
      lossFraction: loss,
      yieldSaved: 1 - loss,
      cropValue,
      costs: s.costs,
      profit: cropValue - s.costs,
      sprays: s.sprays,
      scouts: s.scouts,
      peakDensity: history.reduce((m, h) => Math.max(m, h.density), 0),
      firstDayAtEt: firstAbove(p.et),
      firstDayAtEil: firstAbove(p.eil),
      daysAboveEil: history.filter((h) => h.day < p.days && h.density > p.eil).length,
    };
  }

  return {
    params: p,
    seed,
    plan: { rainStart: plan.rainStart, rainDays: plan.rainStart >= 0 ? p.events.rainDays : 0, migrantDay: plan.migrantDay },
    get state() {
      return { ...s };
    },
    history,
    actions,
    canScout: () => whyNotScout() === null,
    canSpray: () => whyNotSpray() === null,
    whyNotScout,
    whyNotSpray,
    scout,
    spray,
    advance,
    summary,
  };
}

/**
 * Checks an action list's shape before it is replayed: an array of
 * { day, type }, days whole numbers inside the season and in order, at most
 * one scout and one spray per day, and not more sprays than allowed.
 * (Whether each action was affordable is checked during the replay.)
 * Returns { ok: true, actions } with a clean copy, or { ok: false, error }.
 */
export function validateActions(scenarioData, actions) {
  const p = resolveScenario(scenarioData);
  if (!Array.isArray(actions)) return { ok: false, error: 'The actions must be a list.' };
  const max = p.days * SIM_LIMITS.maxActionsPerDay;
  if (actions.length > max) return { ok: false, error: `Too many actions (${actions.length}; at most ${max} in a ${p.days}-day season).` };
  const clean = [];
  const seen = new Set();
  let lastDay = 0;
  let sprays = 0;
  for (let i = 0; i < actions.length; i += 1) {
    const a = actions[i];
    if (!isObj(a)) return { ok: false, error: `Action ${i + 1} is not readable.` };
    if (!Number.isInteger(a.day) || a.day < 0 || a.day >= p.days) return { ok: false, error: `Action ${i + 1} has a day outside the season (0 to ${p.days - 1}).` };
    if (a.type !== ACTION_TYPES.SCOUT && a.type !== ACTION_TYPES.SPRAY) return { ok: false, error: `Action ${i + 1} is not a scout or a spray.` };
    if (a.day < lastDay) return { ok: false, error: `Action ${i + 1} is out of order (day ${a.day} after day ${lastDay}).` };
    const key = `${a.day}:${a.type}`;
    if (seen.has(key)) return { ok: false, error: `Action ${i + 1} repeats a ${a.type} on day ${a.day}.` };
    seen.add(key);
    if (a.type === ACTION_TYPES.SPRAY) sprays += 1;
    lastDay = a.day;
    clean.push({ day: a.day, type: a.type });
  }
  if (p.spray.maxSprays > 0 && sprays > p.spray.maxSprays) return { ok: false, error: `Too many sprays (${sprays}; the limit is ${p.spray.maxSprays}).` };
  return { ok: true, actions: clean };
}

/**
 * Plays a whole season from an action list. Returns { ok: false, error } for
 * an invalid or impossible list, otherwise { ok: true, sim, summary }.
 */
export function replaySeason(scenarioData, seed, actions) {
  const checked = validateActions(scenarioData, actions);
  if (!checked.ok) return checked;
  if (toSeed(seed) === null) return { ok: false, error: 'This attempt has no valid seed.' };
  const sim = createSimulation(scenarioData, seed);
  let i = 0;
  const list = checked.actions;
  while (!sim.state.done) {
    const day = sim.state.day;
    while (i < list.length && list[i].day === day) {
      const done = list[i].type === ACTION_TYPES.SPRAY ? sim.spray() : sim.scout();
      if (!done.ok) return { ok: false, error: `Day ${day}: ${done.reason}` };
      i += 1;
    }
    sim.advance();
  }
  return { ok: true, sim, summary: sim.summary() };
}

/** Plays a season with a policy called once at the start of each day. */
function playPolicy(scenarioData, seed, policy) {
  const sim = createSimulation(scenarioData, seed);
  while (!sim.state.done) {
    policy(sim);
    sim.advance();
  }
  return sim;
}

/**
 * Simple reference strategies, played on the same seed as the student, that
 * set the scale of the score:
 *   never   never spray;
 *   weekly  spray every 7 days, whatever the pests are doing;
 *   et      spray whenever the (true) density reaches the ET — the lesson's rule.
 * Each returns its action list as well, so tests and tools can replay it.
 */
export function referenceStrategies(scenarioData, seed) {
  const pick = (sim) => ({ actions: sim.actions.map((a) => ({ day: a.day, type: a.type })), summary: sim.summary() });
  const never = pick(playPolicy(scenarioData, seed, () => {}));
  const weekly = pick(playPolicy(scenarioData, seed, (sim) => {
    if (sim.state.day > 0 && sim.state.day % 7 === 0 && sim.canSpray()) sim.spray();
  }));
  const et = pick(playPolicy(scenarioData, seed, (sim) => {
    if (sim.state.density >= sim.params.et && sim.canSpray()) sim.spray();
  }));
  return { never, weekly, et };
}

/**
 * Timing credit (0 to 1) for one spray, from the density when it was applied:
 * nothing at half the ET or less, full credit from 0.8 × ET to halfway between
 * the ET and the EIL (acting at the ET, as the lesson says), half credit at the
 * EIL (control came late), and nothing at twice the EIL.
 */
function sprayTiming(density, p) {
  const k = SIM_SCORING;
  const ratio = density / p.et;
  if (ratio <= k.earlyZero) return 0;
  if (ratio < k.fullFrom) return (ratio - k.earlyZero) / (k.fullFrom - k.earlyZero);
  const fullTo = p.et + (p.eil - p.et) / 2;
  if (density <= fullTo) return 1;
  if (density <= p.eil) return 1 - (0.5 * (density - fullTo)) / Math.max(1e-9, p.eil - fullTo);
  const zeroAt = p.eil * k.lateZero;
  return density >= zeroAt ? 0 : (0.5 * (zeroAt - density)) / (zeroAt - p.eil);
}

/**
 * The score of a played season (0 to 100) and everything the result screen
 * explains. Answers: { actions: [{ day, type }], quitDay? }. The seed comes
 * from the server's attempt, never from the answers.
 *
 *   profit  up to 60: profit between the worst (never or weekly spraying)
 *           and the best (spraying at the ET) reference on the same seed;
 *   timing  up to 40: sprays applied at about the ET score fully, at the EIL
 *           half, far too early or too late nothing; no spray at all is right
 *           only if the pests never reached the ET;
 *   minus 3 points per day the pests spent above the EIL (at most 24), and
 *   8 points per spray beyond the ET reference's count + 1.
 */
export function scorePopulationSim(scenarioData, answers, seed) {
  const played = replaySeason(scenarioData, seed, answers?.actions ?? []);
  if (!played.ok) return { score: 0, breakdown: { invalid: true, error: played.error } };
  const { sim, summary } = played;
  const p = sim.params;
  const k = SIM_SCORING;
  const refs = referenceStrategies(scenarioData, seed);
  const best = Math.max(refs.et.summary.profit, refs.never.summary.profit, refs.weekly.summary.profit);
  const worst = Math.min(refs.never.summary.profit, refs.weekly.summary.profit, refs.et.summary.profit);
  const span = best - worst;
  const profitShare = span < 1 ? (summary.profit >= best - 1 ? 1 : 0) : clamp((summary.profit - worst) / span, 0, 1);

  const sprays = sim.actions.filter((a) => a.type === ACTION_TYPES.SPRAY);
  let timing;
  if (sprays.length === 0) {
    timing = summary.firstDayAtEt === null ? 1 : summary.firstDayAtEil === null ? 0.5 : 0;
  } else {
    timing = sprays.reduce((sum, a) => sum + sprayTiming(a.density, p), 0) / sprays.length;
  }
  const latePenalty = Math.min(k.latePenaltyMax, summary.daysAboveEil * k.latePenaltyPerDay);
  const extraSprays = Math.max(0, sprays.length - (refs.et.summary.sprays + k.spareSprays));
  const oversprayPenalty = extraSprays * k.oversprayPenalty;
  const raw = profitShare * k.profitPoints + timing * k.timingPoints - latePenalty - oversprayPenalty;
  const score = clamp(Math.round(raw), 0, 100);

  const firstSpray = sprays[0] ?? null;
  const quitDay = Number.isInteger(answers?.quitDay) && answers.quitDay >= 0 && answers.quitDay < p.days ? answers.quitDay : null;
  return {
    score,
    breakdown: {
      days: p.days,
      unit: p.unit,
      et: p.et,
      eil: p.eil,
      currency: p.crop.currency,
      profit: Math.round(summary.profit),
      cropValue: Math.round(summary.cropValue),
      maxCropValue: Math.round(p.crop.potentialYield * p.crop.price),
      costs: Math.round(summary.costs),
      yieldSavedPercent: round(summary.yieldSaved * 100, 1),
      sprayCount: summary.sprays,
      scoutCount: summary.scouts,
      firstDayAtEt: summary.firstDayAtEt,
      firstDayAtEil: summary.firstDayAtEil,
      daysAboveEil: summary.daysAboveEil,
      firstSprayDay: firstSpray ? firstSpray.day : null,
      firstSprayShareOfEt: firstSpray ? round(firstSpray.density / p.et, 2) : null,
      sprays: sprays.map((a) => ({ day: a.day, density: round(a.density, 2), shareOfEt: round(a.density / p.et, 2), timing: round(sprayTiming(a.density, p), 2) })),
      scouts: sim.actions.filter((a) => a.type === ACTION_TYPES.SCOUT).map((a) => ({ day: a.day, estimate: a.estimate })),
      series: sim.history.map((h) => ({ day: h.day, density: round(h.density, 2), health: round(h.health, 3), enemies: round(h.enemies, 2) })),
      events: sim.plan,
      quitDay,
      parts: {
        profit: round(profitShare * k.profitPoints, 1),
        timing: round(timing * k.timingPoints, 1),
        latePenalty,
        oversprayPenalty,
      },
      references: Object.fromEntries(
        Object.entries(refs).map(([name, r]) => [name, { profit: Math.round(r.summary.profit), sprays: r.summary.sprays }]),
      ),
    },
  };
}
