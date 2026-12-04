/**
 * Headless players for the IPM Farm Manager (utils/ipmFarm.js), used by
 * scripts/ipm-strategies.js and the tests to check that the rules reward
 * IPM and punish both extremes:
 *
 *   ipm         plan prevention, scout every plot weekly (more often near the
 *               ET), act at the ET with non-chemical controls first, and use
 *               a selective product only when that is not enough, rotating
 *               modes of action, at the label dose, with PPE;
 *   sprayAll    no scouting: spray every plot with a broad-spectrum product
 *               every week (calendar spraying);
 *   nothing     never act;
 *   mixed       a chemical-minded student: scouts weekly, sprays a selective
 *               product at the ET and sometimes releases wasps; no plan;
 *   imperfect   a reasonable but imperfect IPM student: a small season plan,
 *               scouts most plots most weeks, usually tries a non-chemical
 *               control first, sometimes acts a little early or forgets the
 *               protective gear;
 *   casual      a first-time student: scouts some plots in most weeks, acts
 *               on what it sees with mistakes (too early, any product, no
 *               gear now and then).
 *
 * imperfect and casual draw their choices from a generator seeded by the
 * farm's seed, so the same seed always plays the same season.
 *
 * The players see only what a student sees: scouting counts, never the true
 * numbers. Each returns the farm, whose log can be replayed or submitted.
 */
import { OPTIONS, PESTS, PRODUCTS, playFarm } from './ipmFarm.js';

const NON_CHEMICAL = {
  stemBorer: ['trichogramma', 'pheromoneTrap', 'bt', 'handpick', 'rogue'],
  armyworm: ['trichogramma', 'bt', 'handpick', 'pheromoneTrap'],
  efsb: ['rogue', 'pheromoneTrap', 'trichogramma', 'bt', 'sanitation'],
  planthopper: ['metarhizium', 'releasePredators', 'waterManagement', 'ducks'],
  snail: ['handpick', 'waterManagement', 'ducks'],
  aphid: ['releasePredators', 'metarhizium', 'stickyTrap'],
};
const SELECTIVE = {
  stemBorer: ['diamide', 'spinetoram'],
  armyworm: ['diamide', 'spinetoram'],
  efsb: ['diamide', 'spinetoram'],
  planthopper: ['pymetrozine', 'flonicamid'],
  aphid: ['pymetrozine', 'flonicamid'],
  snail: ['niclosamide'],
};

const tryApply = (farm, action) => (farm.whyNot(action) === null ? farm.apply(action).ok : false);

function scout(farm, plot, m) {
  const r = farm.apply({ action: 'scout', plot: plot.id });
  if (!r.ok) return null;
  m.counts ??= {};
  m.counts[plot.id] = { day: farm.state.day, counts: r.counts };
  return r.counts;
}

/** A small seeded generator (mulberry32) for the imperfect and casual players. */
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

function ipm(farm, m) {
  const p = farm.params;
  const day = farm.state.day;
  m.counts ??= {};
  m.nonChem ??= {};
  m.chem ??= {};
  m.lastMoa ??= {};
  if (day === 0) {
    if (p.seasonPlan) {
      tryApply(farm, { action: 'plan', plot: 'farm', option: 'recordBook' });
      tryApply(farm, { action: 'plan', plot: 'farm', option: 'certifiedSeed' });
      tryApply(farm, { action: 'plan', plot: 'farm', option: 'balancedFertilizer' });
      for (const plot of farm.plots) {
        if (plot.crop === 'rice') tryApply(farm, { action: 'plan', plot: plot.id, option: 'resistantVariety' });
        else tryApply(farm, { action: 'plan', plot: plot.id, option: 'rotation' });
      }
    }
    if (p.options.includes('flowerStrip')) tryApply(farm, { action: 'practice', plot: 'farm', option: 'flowerStrip' });
  }
  for (const plot of farm.plots) {
    const last = m.counts[plot.id];
    const lastRatio = last ? Math.max(0, ...Object.entries(last.counts).map(([id, n]) => n / PESTS[id].et)) : 0;
    // An outbreak message ("scout it") sends it back to that plot at once, as the lessons say.
    const alerted = farm.messages.some((x) => x.kind === 'outbreak' && x.plot === plot.id && x.day >= day - 1) && (!last || last.day < day - 1);
    const due = !last || alerted || day - last.day >= 7 || (lastRatio >= 0.5 && day - last.day >= 3);
    if (!due || (!last && day % 7 !== plot.index % 7 && day > 0)) continue;
    const counts = scout(farm, plot, m);
    if (!counts) continue;
    for (const [id, n] of Object.entries(counts)) {
      const ratio = n / PESTS[id].et;
      const key = `${plot.id}:${id}`;
      if (ratio >= 0.7 && day - (m.nonChem[key] ?? -99) >= 10) {
        const option = NON_CHEMICAL[id].find((o) => p.options.includes(o) && tryApply(farm, { action: OPTIONS[o].tool, plot: plot.id, option: o }));
        if (option) {
          m.nonChem[key] = day;
          continue;
        }
      }
      const daysLeft = p.days - day;
      // In an emergency (twice the action line or more) it may treat again after 5 days, with another spray type.
      if (ratio >= 1.3 && day - (m.nonChem[key] ?? -99) <= 14 && day - (m.chem[key] ?? -99) >= (ratio >= 2 ? 5 : 10)) {
        const product = SELECTIVE[id]
          .filter((x) => p.products.includes(x) && PRODUCTS[x].phi < daysLeft)
          .sort((a, b) => (PRODUCTS[a].moa === m.lastMoa[id]) - (PRODUCTS[b].moa === m.lastMoa[id]))[0];
        if (product && tryApply(farm, { action: 'spray', plot: plot.id, option: product, dose: 'label', ppe: true })) {
          m.chem[key] = day;
          m.lastMoa[id] = PRODUCTS[product].moa;
        }
      }
    }
  }
}

function sprayAll(farm) {
  const p = farm.params;
  const day = farm.state.day;
  if (day % 7 !== 1) return;
  for (const plot of farm.plots) {
    const product = ['cypermethrin', 'chlorpyrifos', 'niclosamide'].find((x) => p.products.includes(x) && PRODUCTS[x].targets.some((t) => plot.pests[t] !== undefined));
    if (product) tryApply(farm, { action: 'spray', plot: plot.id, option: product, dose: 'label', ppe: true });
  }
}

function mixed(farm, m) {
  const p = farm.params;
  const day = farm.state.day;
  m.counts ??= {};
  m.chem ??= {};
  if (day % 7 !== 2) return;
  for (const plot of farm.plots) {
    const counts = scout(farm, plot, m);
    if (!counts) continue;
    for (const [id, n] of Object.entries(counts)) {
      const ratio = n / PESTS[id].et;
      if (ratio >= 1) {
        // Rotates products (it read that part of the lesson), but never tries a non-chemical control first.
        m.lastMoa ??= {};
        const options = SELECTIVE[id].filter((x) => p.products.includes(x));
        const product = options.find((x) => PRODUCTS[x].moa !== m.lastMoa[id]) ?? options[0] ?? 'cypermethrin';
        if (tryApply(farm, { action: 'spray', plot: plot.id, option: product, dose: 'label', ppe: true })) m.lastMoa[id] = PRODUCTS[product].moa;
      } else if (ratio >= 0.6 && PESTS[id].parasitoid) {
        tryApply(farm, { action: 'bio', plot: plot.id, option: 'trichogramma' });
      }
    }
  }
}

function imperfect(farm, m) {
  const p = farm.params;
  const day = farm.state.day;
  m.r ??= generator((farm.seed ^ 0x5bd1e995) >>> 0);
  const r = m.r;
  m.nonChem ??= {};
  m.lastMoa ??= {};
  if (day === 0) {
    m.scoutDay = {};
    if (p.seasonPlan) {
      tryApply(farm, { action: 'plan', plot: 'farm', option: 'recordBook' });
      tryApply(farm, { action: 'plan', plot: 'farm', option: 'certifiedSeed' });
      const rice = farm.plots.find((x) => x.crop === 'rice');
      if (rice && r() < 0.5) tryApply(farm, { action: 'plan', plot: rice.id, option: 'resistantVariety' });
    }
  }
  const week = Math.floor(day / 7);
  if (m.scoutDay[week] === undefined) m.scoutDay[week] = week * 7 + Math.floor(r() * 4);
  if (day !== m.scoutDay[week] && m.recheck !== day) return;
  m.recheck = null;
  for (const plot of farm.plots) {
    if (r() > 0.85) continue;
    const counts = scout(farm, plot, m);
    if (!counts) continue;
    for (const [id, n] of Object.entries(counts)) {
      const ratio = n / PESTS[id].et;
      const key = `${plot.id}:${id}`;
      // Usually waits for the action line; now and then acts a little early.
      if (ratio < (r() < 0.15 ? 0.5 : 0.85)) {
        if (ratio >= 0.5) m.recheck = day + 3;
        continue;
      }
      if (day - (m.nonChem[key] ?? -99) >= 10 && r() < 0.8) {
        const option = NON_CHEMICAL[id].find((o) => p.options.includes(o) && tryApply(farm, { action: OPTIONS[o].tool, plot: plot.id, option: o }));
        if (option) {
          m.nonChem[key] = day;
          continue;
        }
      }
      if (ratio >= 1.1) {
        const choices = SELECTIVE[id].filter((x) => p.products.includes(x) && PRODUCTS[x].phi < p.days - day);
        const product = (r() < 0.6 ? choices.find((x) => PRODUCTS[x].moa !== m.lastMoa[id]) : null) ?? choices[0];
        if (product && tryApply(farm, { action: 'spray', plot: plot.id, option: product, dose: 'label', ppe: r() < 0.93 })) m.lastMoa[id] = PRODUCTS[product].moa;
      }
    }
  }
}

function casual(farm, m) {
  const p = farm.params;
  const day = farm.state.day;
  m.r ??= generator((farm.seed ^ 0x27d4eb2f) >>> 0);
  const r = m.r;
  if (day === 0) {
    m.scoutDay = {};
    if (p.seasonPlan) {
      for (const o of ['recordBook', 'certifiedSeed', 'balancedFertilizer', 'resistantVariety', 'rotation'].filter((x) => p.options.includes(x))) {
        if (r() > 0.55) continue;
        if (OPTIONS[o].scope === 'farm') tryApply(farm, { action: 'plan', plot: 'farm', option: o });
        else for (const x of farm.plots) if (r() < 0.6) tryApply(farm, { action: 'plan', plot: x.id, option: o });
      }
    }
  }
  const week = Math.floor(day / 7);
  if (m.scoutDay[week] === undefined) m.scoutDay[week] = r() < 0.8 ? week * 7 + Math.floor(r() * 5) : -1;
  if (day !== m.scoutDay[week]) return;
  for (const plot of farm.plots) {
    if (r() > 0.65) continue;
    const counts = scout(farm, plot, m);
    if (!counts) continue;
    for (const [id, n] of Object.entries(counts)) {
      if (n <= 0) continue;
      const ratio = n / PESTS[id].et;
      if (ratio < (r() < 0.25 ? 0.5 : 0.9)) continue;
      if (r() < 0.5) {
        const opts = Object.entries(OPTIONS).filter(([o, d]) => d.tool !== 'plan' && p.options.includes(o) && d.targets.includes(id));
        const pick = opts[Math.floor(r() * opts.length)];
        if (pick && tryApply(farm, { action: pick[1].tool, plot: pick[1].scope === 'farm' ? 'farm' : plot.id, option: pick[0] })) continue;
      }
      const products = p.products.filter((x) => PRODUCTS[x].targets.includes(id));
      const product = products[Math.floor(r() * products.length)];
      if (product) tryApply(farm, { action: 'spray', plot: plot.id, option: product, dose: r() < 0.85 ? 'label' : 'high', ppe: r() < 0.7 });
    }
  }
}

export const STRATEGIES = Object.freeze({ ipm, sprayAll, nothing: () => {}, mixed, imperfect, casual });

/** Plays one strategy on a level and seed. */
export const playStrategy = (scenarioData, seed, name) => playFarm(scenarioData, seed, STRATEGIES[name]);
