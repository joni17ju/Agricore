/**
 * Headless players for the IPM Farm Manager (utils/ipmFarm.js), used by
 * scripts/ipm-strategies.js and the tests to check that the rules reward
 * IPM and punish both extremes:
 *
 *   ipm         plan prevention, scout every plot weekly (more often near the
 *               ET), name each pest, act at the ET with non-chemical controls
 *               first, and use a selective product only when that is not
 *               enough, rotating modes of action, at the label dose, with PPE;
 *   sprayAll    no scouting: spray every plot with a broad-spectrum product
 *               every week (calendar spraying);
 *   nothing     never act;
 *   mixed       a reasonable but imperfect student: scouts every other week,
 *               names the pests, sprays a selective product at the ET and
 *               sometimes releases wasps; no plan, no rotation thinking.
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

function scoutAndName(farm, plot, m) {
  const r = farm.apply({ action: 'scout', plot: plot.id });
  if (!r.ok) return null;
  m.counts[plot.id] = { day: farm.state.day, counts: r.counts };
  for (const [id, n] of Object.entries(r.counts)) {
    if (n > 0 && !farm.state.identified.includes(id)) farm.apply({ action: 'diagnose', plot: plot.id, option: id });
  }
  return r.counts;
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
    const due = !last || day - last.day >= 7 || (lastRatio >= 0.5 && day - last.day >= 3);
    if (!due || (!last && day % 7 !== plot.index % 7 && day > 0)) continue;
    const counts = scoutAndName(farm, plot, m);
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
      if (ratio >= 1.3 && day - (m.nonChem[key] ?? -99) <= 14 && day - (m.chem[key] ?? -99) >= 10) {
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
    const counts = scoutAndName(farm, plot, m);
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

export const STRATEGIES = Object.freeze({ ipm, sprayAll, nothing: () => {}, mixed });

/** Plays one strategy on a level and seed. */
export const playStrategy = (scenarioData, seed, name) => playFarm(scenarioData, seed, STRATEGIES[name]);
