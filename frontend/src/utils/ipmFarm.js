/**
 * IPM Farm Manager: the rules, the day-by-day farm model, the replay and the
 * scoring of the Module 5 strategy game.
 *
 * IDENTICAL COPIES live in backend/utils/ipmFarm.js and
 * frontend/src/utils/ipmFarm.js (a test compares them byte for byte). The
 * browser runs the farm live while the student plays; the server replays the
 * student's action log with the attempt's seed and scores the season itself,
 * so a score sent by the browser is never trusted.
 *
 * Determinism: the same scenario, seed and log give exactly the same season
 * in every JavaScript engine. Only + − × ÷, Math.round/floor/min/max and an
 * integer random generator (mulberry32, as in populationSim.js) are used:
 * never Math.random, Math.exp, Math.pow or Math.log.
 *
 * No DOM and no imports: it runs unchanged in Node.
 *
 * Everything the season needs is either in this file (the rule book: pests,
 * crops, control options, products, scoring weights) or in the mission's
 * scenarioData.farm (the level: weeks, budget, plots and their pests, which
 * tools and events are on, the objectives). See docs/ipm-farm.md.
 *
 * A day, in order:
 *   1. the student's actions for that day, in the order taken;
 *   2. the day's events (rain, outbreak, drift, market, inspection, pollinators);
 *   3. crop damage from the pests on each plot;
 *   4. natural enemies, parasitoids, ducks and traps remove pests; pests grow;
 *      migrants arrive; natural enemies recover;
 *   5. the farm's water, soil and pollinators move toward their normal level.
 * The season ends at harvest (weeks × 7 days), when every plot is sold.
 *
 * Version 2 removed naming pests as a task: a scouted plot shows every pest
 * with its name and count. Old logs may still hold "diagnose" entries; they
 * are accepted and ignored, so a season started before the change still
 * loads, finishes and replays.
 */

export const IPM_FARM_VERSION = 2;
export const FARM_GRID = Object.freeze({ cols: 24, rows: 16 });
export const IPM_LIMITS = Object.freeze({ minWeeks: 2, maxWeeks: 16, maxPlots: 8, maxPestsPerPlot: 3, maxActionsPerDay: 12, maxLog: 2500, maxHints: 5 });

export const ACTIONS = Object.freeze({
  PLAN: 'plan',
  SCOUT: 'scout',
  /** Legacy (version 1 logs): naming a pest. Accepted and ignored. */
  DIAGNOSE: 'diagnose',
  PRACTICE: 'practice',
  TRAP: 'trap',
  BIO: 'bio',
  SPRAY: 'spray',
  CLEAR: 'clear',
  HINT: 'hint',
});
const ACTION_SET = new Set(Object.values(ACTIONS));

/** The toolbar, in order. Each tool opens the control options of one kind. */
export const TOOLS = Object.freeze(['scout', 'practice', 'trap', 'bio', 'spray', 'clear']);
export const TOOL_INFO = Object.freeze({
  scout: { label: 'Scout', category: 'monitoring', icon: 'search' },
  practice: { label: 'Practice', category: 'cultural', icon: 'sprout' },
  trap: { label: 'Traps', category: 'mechanical', icon: 'net' },
  bio: { label: 'Bio Control', category: 'biological', icon: 'bug' },
  spray: { label: 'Spray', category: 'chemical', icon: 'spray' },
  clear: { label: 'Move or Clear', category: 'cultural', icon: 'axe' },
});

export const DOSES = Object.freeze({
  low: { label: 'Below label', kill: 0.55, enemy: 0.8, cost: 0.6, resistance: 2 },
  label: { label: 'Label rate', kill: 1, enemy: 1, cost: 1, resistance: 1 },
  high: { label: 'Above label', kill: 1.08, enemy: 1.15, cost: 1.5, resistance: 1 },
});
export const PPE_COST = 60;
export const SCOUT_COST = 50;

/** Crops: potential harvest per plot and the base farm-gate price. */
export const CROPS = Object.freeze({
  rice: { name: 'Rice', yield: 1500, unit: 'kg', price: 22, veg: false },
  corn: { name: 'Corn', yield: 1300, unit: 'kg', price: 18, veg: false },
  eggplant: { name: 'Eggplant', yield: 1000, unit: 'kg', price: 34, veg: true },
  tomato: { name: 'Tomato', yield: 950, unit: 'kg', price: 36, veg: true },
});

/**
 * Pests. Densities are per sample unit; ET (action threshold) and EIL are
 * hypothetical teaching values (the lesson: real thresholds come from local
 * recommendations). Rates are per day.
 *   r          growth rate; K the most the plot can hold
 *   predation  share eaten per day per unit of natural enemies
 *   parasitoid true if Trichogramma wasps attack its eggs
 *   inflow     migrants arriving per day (× ET)
 *   rain       growth multiplier on rainy days
 *   loss       yield lost per day: below × (N/EIL, up to 1) + above × (N/EIL − 1 when above)
 */
export const PESTS = Object.freeze({
  stemBorer: {
    name: 'Rice stem borer', sci: 'Scirpophaga incertulas', crops: ['rice'], feeding: 'boring', sprite: 'moth',
    unit: 'egg masses / 10 hills', et: 3, eil: 5, K: 25, r: 0.1, predation: 0.007, parasitoid: true, inflow: 0.012, rain: 1,
    loss: { below: 0.0012, above: 0.014 },
    symptoms: 'Dead central shoots (deadhearts); later, white empty panicles (whiteheads).',
    signs: 'Small holes and frass at the stem base; egg masses near leaf tips; pale moths at night.',
  },
  planthopper: {
    name: 'Brown planthopper', sci: 'Nilaparvata lugens', crops: ['rice'], feeding: 'piercing-sucking', sprite: 'hopper',
    unit: 'per hill', et: 10, eil: 15, K: 120, r: 0.15, predation: 0.0095, parasitoid: false, inflow: 0.012, rain: 1.15,
    loss: { below: 0.0012, above: 0.016 }, resurgence: 1.5,
    symptoms: 'Yellowing, then circular patches of dried, brown plants (hopperburn).',
    signs: 'Brown hoppers crowded at the base of the tillers; honeydew and sooty mould.',
  },
  snail: {
    name: 'Golden apple snail', sci: 'Pomacea canaliculata', crops: ['rice'], feeding: 'chewing', sprite: 'snail',
    unit: 'per m²', et: 2, eil: 4, K: 14, r: 0.07, predation: 0.002, parasitoid: false, inflow: 0.012, rain: 1.6,
    loss: { below: 0.0015, above: 0.018 }, activeUntil: 42,
    symptoms: 'Missing hills and cut young seedlings in patches, worst in deep water.',
    signs: 'Pink egg clusters on stems and bunds; snails in standing water.',
  },
  armyworm: {
    name: 'Fall armyworm', sci: 'Spodoptera frugiperda', crops: ['corn'], feeding: 'chewing', sprite: 'caterpillar',
    unit: 'larvae / 10 plants', et: 3, eil: 6, K: 30, r: 0.12, predation: 0.006, parasitoid: true, inflow: 0.012, rain: 1,
    loss: { below: 0.0012, above: 0.014 },
    symptoms: 'Ragged holes and "windowpane" feeding on whorl leaves.',
    signs: 'Sawdust-like frass in the whorl; larvae with an inverted "Y" on the head.',
  },
  efsb: {
    name: 'Eggplant fruit and shoot borer', sci: 'Leucinodes orbonalis', crops: ['eggplant'], feeding: 'boring', sprite: 'borer',
    unit: '% shoots infested', et: 5, eil: 9, K: 40, r: 0.11, predation: 0.004, parasitoid: true, inflow: 0.012, rain: 1,
    loss: { below: 0.0013, above: 0.015 },
    symptoms: 'Wilting, drooping shoot tips; bored fruits that cannot be sold.',
    signs: 'Entry holes plugged with frass on shoots and fruits; pink larvae inside.',
  },
  aphid: {
    name: 'Aphids', sci: 'Aphis gossypii', crops: ['tomato', 'eggplant'], feeding: 'piercing-sucking', sprite: 'aphid',
    unit: 'per leaf', et: 20, eil: 40, K: 220, r: 0.2, predation: 0.0125, parasitoid: false, inflow: 0.012, rain: 0.6,
    loss: { below: 0.001, above: 0.012 },
    symptoms: 'Curled, yellowing leaves; stunted shoots.',
    signs: 'Clusters of small soft insects under the leaves; sticky honeydew and ants.',
  },
});

/** Natural enemies and other beneficials (the game's guide reads these too). */
export const BENEFICIALS = Object.freeze({
  spiders: { name: 'Spiders and lady beetles', role: 'General predators already in the field. Broad-spectrum sprays and drift kill them.' },
  wasps: { name: 'Trichogramma wasps', role: 'Tiny parasitoids that lay their eggs inside moth eggs (stem borer, armyworm, fruit and shoot borer).' },
  ducks: { name: 'Ducks', role: 'Eat golden apple snails and planthoppers in flooded rice. Harmed by sprays.' },
  frogs: { name: 'Frogs', role: 'Eat insects on the bunds and near water. Need clean water.' },
  pollinators: { name: 'Bees and other pollinators', role: 'Needed for fruit set in eggplant and tomato. Killed by broad-spectrum sprays.' },
});

/*
 * Control options other than pesticides. `tool` is the toolbar button that
 * lists it; `plan` options are set once, before the season starts, in the
 * Season Plan. Effects:
 *   kill      share of the target pests removed at once
 *   daily     share removed every day for `days` (traps, ducks)
 *   growth    multiplier on the targets' growth rate for `days`
 *   inflow    multiplier on migrants for `days`
 *   start     multiplier on the targets' starting numbers (plan only)
 *   enemies   natural enemies added; wasps: parasitoids added
 *   health    crop health given up (removing infested plants)
 */
const SEASON = 999;
export const OPTIONS = Object.freeze({
  // ── Season Plan (prevention, set on day 0) ──
  resistantVariety: { tool: 'plan', category: 'cultural', name: 'Resistant or tolerant variety', scope: 'plot', crops: ['rice', 'corn', 'eggplant', 'tomato'], cost: 500, preventive: true,
    targets: ['planthopper', 'stemBorer', 'armyworm', 'aphid'], growth: 0.6, days: SEASON, text: 'Pests multiply much more slowly on this plot all season.' },
  rotation: { tool: 'plan', category: 'cultural', name: 'Crop rotation (non-host before this crop)', scope: 'plot', crops: ['rice', 'corn', 'eggplant', 'tomato'], cost: 200, preventive: true,
    targets: ['stemBorer', 'armyworm', 'efsb', 'snail'], start: 0.5, text: 'Breaks the pest cycle: half as many pests to start with.' },
  spacing: { tool: 'plan', category: 'cultural', name: 'Proper spacing', scope: 'plot', crops: ['rice', 'corn', 'eggplant', 'tomato'], cost: 150, preventive: true,
    targets: ['planthopper', 'aphid'], growth: 0.85, days: SEASON, text: 'Air and light reach the base of the plants: hoppers and aphids build up more slowly.' },
  balancedFertilizer: { tool: 'plan', category: 'cultural', name: 'Balanced fertilizer (no excess nitrogen)', scope: 'farm', cost: 400, preventive: true,
    targets: ['planthopper', 'aphid'], growth: 0.85, days: SEASON, soil: 8, text: 'Lush, over-fertilized plants feed sucking pests. Also improves the soil score.' },
  certifiedSeed: { tool: 'plan', category: 'regulatory', name: 'Certified, clean planting material', scope: 'farm', cost: 300, preventive: true,
    targets: ['stemBorer', 'armyworm', 'efsb', 'aphid', 'planthopper', 'snail'], start: 0.8, text: 'Fewer pests carried in with the seed and seedlings.' },
  recordBook: { tool: 'plan', category: 'monitoring', name: 'Keep a field record book', scope: 'farm', cost: 0, preventive: true, targets: [], records: true,
    text: 'Write down every scouting count, action, product and date. Inspectors and buyers ask for it.' },
  // ── Practice (cultural and preventive, any time) ──
  sanitation: { tool: 'practice', category: 'cultural', name: 'Field sanitation', scope: 'plot', crops: ['rice', 'corn', 'eggplant', 'tomato'], cost: 250, preventive: true,
    targets: ['stemBorer', 'efsb', 'armyworm'], kill: 0.2, inflow: 0.7, days: 21, text: 'Remove stubble, fallen fruit and crop residue where pests hide.' },
  waterManagement: { tool: 'practice', category: 'cultural', name: 'Water management (drain, then shallow flooding)', scope: 'plot', crops: ['rice'], cost: 200, preventive: true,
    targets: ['snail', 'planthopper'], kill: 0.25, growth: 0.7, days: 14, text: 'Draining the paddy strands snails and slows planthoppers.' },
  flowerStrip: { tool: 'practice', category: 'biological', name: 'Plant a flower strip (habitat for natural enemies)', scope: 'farm', cost: 800, preventive: true, once: true,
    targets: [], habitat: true, text: 'Nectar and shelter: more spiders, wasps and pollinators all season. Takes about 2 weeks to bloom.' },
  // ── Traps (mechanical and physical) ──
  handpick: { tool: 'trap', category: 'mechanical', name: 'Hand-pick pests and egg masses', scope: 'plot', crops: ['rice', 'corn', 'eggplant', 'tomato'], cost: 250,
    targets: ['snail', 'armyworm', 'stemBorer', 'efsb'], kill: 0.4, text: 'Labour-intensive but harmless to natural enemies.' },
  pheromoneTrap: { tool: 'trap', category: 'mechanical', name: 'Pheromone traps', scope: 'plot', crops: ['rice', 'corn', 'eggplant'], cost: 350,
    targets: ['efsb', 'armyworm', 'stemBorer'], daily: 0.05, days: 28, text: 'Catch male moths for 4 weeks; fewer eggs are laid.' },
  stickyTrap: { tool: 'trap', category: 'mechanical', name: 'Yellow sticky traps', scope: 'plot', crops: ['eggplant', 'tomato'], cost: 200,
    targets: ['aphid'], daily: 0.06, days: 21, text: 'Catch winged aphids for 3 weeks.' },
  lightTrap: { tool: 'trap', category: 'mechanical', name: 'Light trap (whole farm)', scope: 'farm', cost: 900, once: true,
    targets: ['stemBorer', 'armyworm'], daily: 0.035, days: SEASON, enemyLoss: 0.003, text: 'Catches night-flying moths on every plot; also a monitoring tool. Catches a few beneficial insects too.' },
  insectNet: { tool: 'trap', category: 'mechanical', name: 'Insect net cover', scope: 'plot', crops: ['eggplant', 'tomato'], cost: 700, once: true,
    targets: ['efsb', 'aphid'], inflow: 0.15, growth: 0.85, days: SEASON, text: 'A physical barrier: blocks most moths and winged aphids for the rest of the season.' },
  // ── Bio Control ──
  trichogramma: { tool: 'bio', category: 'biological', name: 'Release Trichogramma wasps', scope: 'plot', crops: ['rice', 'corn', 'eggplant'], cost: 450,
    targets: ['stemBorer', 'armyworm', 'efsb'], wasps: 6, text: 'Parasitoids destroy moth eggs for about 3 weeks. Do not spray broad-spectrum after releasing.' },
  releasePredators: { tool: 'bio', category: 'biological', name: 'Release lady beetles and earwigs', scope: 'plot', crops: ['rice', 'corn', 'eggplant', 'tomato'], cost: 450,
    targets: ['aphid', 'planthopper', 'armyworm'], enemies: 4, text: 'Adds predators to this plot (augmentation).' },
  ducks: { tool: 'bio', category: 'biological', name: 'Herd ducks into the paddy', scope: 'plot', crops: ['rice'], cost: 600,
    targets: ['snail', 'planthopper'], daily: 0.12, days: 28, ducks: true, text: 'Ducks eat snails and hoppers for 4 weeks. Never spray while they are in.' },
  bt: { tool: 'bio', category: 'biological', name: 'Bt biopesticide (Bacillus thuringiensis)', scope: 'plot', crops: ['rice', 'corn', 'eggplant'], cost: 600,
    targets: ['armyworm', 'efsb', 'stemBorer'], kill: 0.6, rainSensitive: true, text: 'A microbial insecticide for caterpillars only; spares natural enemies and bees.' },
  metarhizium: { tool: 'bio', category: 'biological', name: 'Metarhizium (fungal biopesticide)', scope: 'plot', crops: ['rice', 'eggplant', 'tomato'], cost: 600,
    targets: ['planthopper', 'aphid'], kill: 0.55, text: 'A fungus that infects hoppers and aphids; spares most natural enemies.' },
  // ── Move or Clear ──
  rogue: { tool: 'clear', category: 'mechanical', name: 'Remove infested plants and shoots', scope: 'plot', crops: ['rice', 'corn', 'eggplant', 'tomato'], cost: 200,
    targets: ['efsb', 'stemBorer', 'armyworm', 'aphid'], kill: 0.35, health: 0.01, text: 'Cut out wilted shoots, bored fruits and deadhearts, and destroy them. Costs a few plants.' },
  clearWeeds: { tool: 'clear', category: 'cultural', name: 'Clear weeds and residues around the plot', scope: 'plot', crops: ['rice', 'corn', 'eggplant', 'tomato'], cost: 200, preventive: true,
    targets: ['armyworm', 'planthopper', 'snail', 'aphid'], inflow: 0.5, days: 21, text: 'Weeds host pests between crops; fewer migrants for 3 weeks.' },
});

/**
 * Pesticides (Spray). moa = mode-of-action group (IRAC). A broad-spectrum
 * product also kills natural enemies and pollinators; phi = pre-harvest
 * interval in days; hazard is the toxicity class shown on the label.
 */
export const PRODUCTS = Object.freeze({
  diamide: { name: 'Chlorantraniliprole', group: 'Diamide', moa: '28', selective: true, hazard: 'low', cost: 1300, phi: 3,
    targets: ['stemBorer', 'armyworm', 'efsb'], kill: 0.85, enemyKill: 0.06, pollinators: 1, water: 1 },
  spinetoram: { name: 'Spinetoram', group: 'Spinosyn', moa: '5', selective: true, hazard: 'low', cost: 1100, phi: 7,
    targets: ['armyworm', 'efsb', 'stemBorer'], kill: 0.78, enemyKill: 0.12, pollinators: 3, water: 1 },
  pymetrozine: { name: 'Pymetrozine', group: 'Pyridine azomethine', moa: '9B', selective: true, hazard: 'low', cost: 1100, phi: 7,
    targets: ['planthopper', 'aphid'], kill: 0.8, enemyKill: 0.08, pollinators: 1, water: 1 },
  flonicamid: { name: 'Flonicamid', group: 'Flonicamid (feeding blocker)', moa: '29', selective: true, hazard: 'low', cost: 1000, phi: 7,
    targets: ['aphid', 'planthopper'], kill: 0.75, enemyKill: 0.08, pollinators: 1, water: 1 },
  cypermethrin: { name: 'Cypermethrin', group: 'Pyrethroid', moa: '3A', selective: false, hazard: 'moderate', cost: 650, phi: 7,
    targets: ['stemBorer', 'armyworm', 'efsb', 'aphid', 'planthopper'], kill: 0.85, enemyKill: 0.8, pollinators: 14, water: 6 },
  chlorpyrifos: { name: 'Chlorpyrifos', group: 'Organophosphate', moa: '1B', selective: false, hazard: 'high', cost: 550, phi: 14,
    targets: ['stemBorer', 'armyworm', 'efsb', 'aphid', 'planthopper'], kill: 0.85, enemyKill: 0.85, pollinators: 18, water: 8 },
  niclosamide: { name: 'Niclosamide (molluscicide)', group: 'Molluscicide', moa: 'snail', selective: false, hazard: 'moderate', cost: 600, phi: 14,
    targets: ['snail'], kill: 0.8, enemyKill: 0.25, pollinators: 0, water: 14 },
});

/** Score weights (they add up to 100) and the hint penalty. */
export const IPM_SCORING = Object.freeze({
  yield: 25,
  profit: 20,
  environment: 20,
  decisions: 25,
  records: 10,
  hintPenalty: 2,
});

/** The lenient targets the guided objectives use. */
export const OBJECTIVE_TARGETS = Object.freeze({
  health: 0.6,
  helpers: 0.4,
  profit: 0.25,
  planPractices: 2,
  weeksShare: 0.6,
  lineGood: 0.6,
  lineEarly: 0.4,
});

/**
 * Guided objectives a level can list: a short title and a one-line hint, in
 * easy words. checkObjectives decides them from the farm, live during play
 * and finally at harvest. The first ten are the ones the four levels use;
 * the rest are older, stricter goals an instructor may still choose.
 */
export const OBJECTIVES = Object.freeze({
  scoutAll: { title: 'Scout every plot', hint: 'Pick Scout, then tap each plot once.' },
  scoutMost: { title: 'Scout most weeks', hint: 'In most weeks, scout at least half of your plots.' },
  keepRecord: { title: 'Keep a record by scouting', hint: 'Scout some plots in most weeks. Each trip goes in your record.' },
  actAtLine: { title: 'Act at the action line', hint: 'Use a control when a count reaches the action line (ET), not long before.' },
  planSet: { title: 'Set the Season Plan', hint: 'Before day 1 ends, add 2 practices in the Season Plan.' },
  nonChemFirst: { title: 'Try a non-chemical control first', hint: 'Use a practice, trap or helper before your first spray.' },
  ppe: { title: 'Wear full protective gear', hint: 'Keep "Wear full protective gear" ticked every time you spray.' },
  healthy: { title: 'Finish with healthy crops', hint: 'Keep crop health at 60% or more until harvest.' },
  helpersAlive: { title: 'Keep some helpers alive', hint: 'Finish with helpful insects at 40% or more. Avoid strong sprays.' },
  healthyProfit: { title: 'Healthy crops and a profit', hint: 'Finish with crop health 60% or more and a fair profit.' },
  scoutWeekly: { title: 'Scout every week', hint: 'Scout each plot about once a week.' },
  thresholdOnly: { title: 'Spray only at the action line', hint: 'Spray only when a count is at the action line (ET).' },
  noResurgence: { title: 'No strong sprays on rice', hint: 'Strong (broad-spectrum) sprays make hoppers come back stronger.' },
  beneficials: { title: 'Protect helpful insects', hint: 'Keep helpful insects at 60% or more on average.' },
  prevention: { title: 'Plan 3 prevention practices', hint: 'Add at least 3 practices in the Season Plan.' },
  nonChemical: { title: 'Use all three non-chemical kinds', hint: 'Use a practice, a trap and a helper.' },
  chemicalLast: { title: 'Spray last', hint: 'Spray only after a non-chemical control, or in an emergency.' },
  rotate: { title: 'Change spray types', hint: 'Switch spray type (mode of action) so pests do not stop dying.' },
  records: { title: 'Keep a record book', hint: 'Add the field record book in the Season Plan.' },
  phi: { title: 'Wait before harvest', hint: 'Wait the safe days after a spray before harvest (PHI).' },
  health: { title: 'Very healthy crops', hint: 'Harvest with crop health of 85% or more.' },
  profit: { title: 'Big profit', hint: 'Earn at least 75% of the possible harvest value.' },
});

/**
 * Optional challenges. They are worked out from the action log, the daily
 * history and the final farm by evaluateChallenges, so the server's replay
 * decides them. They give stars only: they never change the score, the pass
 * mark or the XP. A level lists its own in scenarioData.farm.challenges, as
 * ids or { id, pct } (Thrifty Farmer's share of the budget to keep).
 */
export const CHALLENGES = Object.freeze({
  soloFarmer: { name: 'On Your Own', stars: 1, icon: 'lightbulb', text: 'Finish without using a hint, with crop health of 85% or more.' },
  scoutFirst: { name: 'Scout Before You Act', stars: 1, icon: 'search', text: 'Scout every plot before your first control.' },
  fullHarvest: { name: 'Full Harvest', stars: 1, icon: 'basket', text: 'Harvest with crop health above 90%.' },
  safeOperator: { name: 'Safe Sprayer', stars: 1, icon: 'shield', text: 'Spray at least once, always with full gear and the label dose.' },
  zeroSpray: { name: 'Zero Spray', stars: 2, icon: 'ban', text: 'No chemical spray at all, and crop health of 85% or more.' },
  beeFriendly: { name: 'Bee Friendly', stars: 2, icon: 'bug', text: 'Keep helpful insects and bees at 60% or more all season, and crop health at 85% or more.' },
  thresholdMaster: { name: 'Action Line Master', stars: 2, icon: 'target', text: 'Act only when a count has reached the action line (ET), never below it.' },
  thrifty: { name: 'Thrifty Farmer', stars: 2, icon: 'coins', text: 'Keep at least {pct}% of your budget, with crop health of 85% or more.' },
  rotationPro: { name: 'Spray Switcher', stars: 2, icon: 'refresh', text: 'Use 2 or more spray types, never the same type twice in a row on a pest.' },
  recordKeeper: { name: 'Record Keeper', stars: 2, icon: 'clipboard', text: 'Scout every plot every week.' },
  speedRun: { name: 'Hands Off', stars: 2, icon: 'fast-forward', text: 'Take no action in the last week and still harvest above 90% health.' },
  perfectIpm: { name: 'Perfect IPM', stars: 3, icon: 'award', text: 'Scout Before You Act, Action Line Master, Bee Friendly and Full Harvest together, with no strong (broad-spectrum) spray and no hint.' },
});

// ── Small helpers ──

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const num = (v, fallback) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const round1 = (v) => Math.round(v * 10) / 10;
const round2 = (v) => Math.round(v * 100) / 100;
const round3 = (v) => Math.round(v * 1000) / 1000;
const SQRT3 = 1.7320508075688772;
const WEEK = 7;

/** mulberry32 (as in populationSim.js): a small 32-bit generator, integer operations only. */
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
function mix(a, b) {
  let h = Math.imul((a >>> 0) ^ 0x9e3779b9, 0x85ebca6b) ^ (b >>> 0);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
const gauss = (rand) => (rand() + rand() + rand() + rand() - 2) * SQRT3;

/** Any whole number (or numeric text) from 0 to 2^32 − 1 becomes a seed; anything else is refused. */
export function toSeed(seed) {
  const n = typeof seed === 'string' && /^\d{1,10}$/.test(seed) ? Number(seed) : seed;
  if (!Number.isInteger(n) || n < 0 || n > 4294967295) return null;
  return n >>> 0;
}

/** Whether a pest in the rule book can live on a crop. */
const pestOnCrop = (pestId, crop) => Boolean(PESTS[pestId]?.crops.includes(crop));

/**
 * The level with defaults filled in and values kept in bounds, so even a bad
 * document cannot make the model misbehave. Unknown plots, pests and options
 * are dropped (validateFarmScenario reports them to the instructor).
 */
export function resolveFarm(scenarioData) {
  const f = isObj(scenarioData?.farm) ? scenarioData.farm : {};
  const weeks = clamp(Math.round(num(f.weeks, 6)), IPM_LIMITS.minWeeks, IPM_LIMITS.maxWeeks);
  const days = weeks * WEEK;
  const plots = (Array.isArray(f.plots) ? f.plots : [])
    .filter((p) => isObj(p) && typeof p.id === 'string' && CROPS[p.crop])
    .slice(0, IPM_LIMITS.maxPlots)
    .map((p, index) => ({
      id: p.id.slice(0, 24),
      index,
      name: typeof p.name === 'string' && p.name ? p.name.slice(0, 40) : `${CROPS[p.crop].name} plot`,
      crop: p.crop,
      rect: Array.isArray(p.rect) && p.rect.length === 4 && p.rect.every(Number.isInteger) ? p.rect.slice() : [0, 0, 4, 3],
      edge: p.edge === true,
      pests: (Array.isArray(p.pests) ? p.pests : [])
        .filter((x) => isObj(x) && pestOnCrop(x.id, p.crop))
        .slice(0, IPM_LIMITS.maxPestsPerPlot)
        .map((x) => ({
          id: x.id,
          initial: clamp(num(x.initial, 0.3), 0, 5) * PESTS[x.id].et,
          arrives: clamp(Math.round(num(x.arrives, 0)), 0, days - 1),
        })),
    }));
  const ev = isObj(f.events) ? f.events : {};
  const tools = Array.isArray(f.tools) ? TOOLS.filter((t) => f.tools.includes(t)) : TOOLS.slice();
  const allOptions = Object.keys(OPTIONS);
  const options = Array.isArray(f.options) ? allOptions.filter((o) => f.options.includes(o)) : allOptions;
  const products = Array.isArray(f.products) ? Object.keys(PRODUCTS).filter((p) => f.products.includes(p)) : Object.keys(PRODUCTS);
  return {
    weeks,
    days,
    budget: clamp(num(f.budget, 15000), 0, 10_000_000),
    currency: typeof f.currency === 'string' && f.currency ? f.currency.slice(0, 4) : '₱',
    tutorial: f.tutorial === true,
    seasonPlan: f.seasonPlan === true,
    tools,
    options,
    products,
    plots,
    enemies: { start: clamp(num(f.enemies?.start, 5), 0, 10), cap: clamp(num(f.enemies?.cap, 8), 1, 10) },
    events: {
      rain: ev.rain === true,
      outbreaks: clamp(Math.round(num(ev.outbreaks, 0)), 0, 4),
      drift: ev.drift === true,
      market: ev.market === true,
      inspection: ev.inspection === true,
      pollinatorVisit: ev.pollinatorVisit === true,
    },
    objectives: (Array.isArray(f.objectives) ? f.objectives : []).filter((o) => typeof o === 'string' && OBJECTIVES[o]).slice(0, 8),
    // A missing or unreadable list means no challenges in this level.
    challenges: (Array.isArray(f.challenges) ? f.challenges : [])
      .map((c) => (typeof c === 'string' ? { id: c } : isObj(c) ? c : {}))
      .filter((c) => CHALLENGES[c.id])
      .slice(0, 6)
      .map((c) => ({ id: c.id, pct: clamp(Math.round(num(c.pct, 40)), 5, 95) })),
  };
}

/**
 * Everything the seed decides, drawn once in a fixed order before day 0: the
 * events, then one growth variation per day, plot and pest slot. The
 * student's actions never draw from this stream.
 */
function planSeason(p, seed) {
  const rand = generator(mix(seed, 7));
  const draws = [];
  for (let i = 0; i < 16; i += 1) draws.push(rand());
  const at = (i, lo, hi) => lo + Math.floor(draws[i] * Math.max(1, hi - lo + 1));
  const events = [];
  const rain = new Array(p.days).fill(false);
  if (p.events.rain) {
    const start = at(0, 7, Math.max(7, p.days - 10));
    for (let d = start; d < Math.min(p.days, start + WEEK); d += 1) rain[d] = true;
    events.push({ day: start, type: 'rain' });
  }
  const pestSlots = [];
  p.plots.forEach((plot) => plot.pests.forEach((x) => pestSlots.push({ plot: plot.id, pest: x.id, arrives: x.arrives })));
  for (let k = 0; k < p.events.outbreaks && pestSlots.length; k += 1) {
    const slot = pestSlots[Math.floor(draws[1 + k] * pestSlots.length) % pestSlots.length];
    const lo = Math.max(slot.arrives + 4, 8 + k * Math.floor(p.days / (p.events.outbreaks + 1)));
    const day = Math.min(p.days - 6, at(5 + k, lo, lo + 8));
    events.push({ day, type: 'outbreak', plot: slot.plot, pest: slot.pest, amount: round2(0.9 + draws[9] * 0.5) });
  }
  if (p.events.drift) {
    const edgePlots = p.plots.filter((x) => x.edge);
    events.push({ day: at(10, 14, Math.max(14, p.days - 21)), type: 'drift', plots: (edgePlots.length ? edgePlots : p.plots.slice(-1)).map((x) => x.id) });
  }
  if (p.events.market && p.plots.length) {
    const crops = [...new Set(p.plots.map((x) => x.crop))];
    const crop = crops[Math.floor(draws[11] * crops.length) % crops.length];
    events.push({ day: at(12, Math.floor(p.days / 2), p.days - 8), type: 'market', crop, factor: round2(draws[13] < 0.5 ? 0.85 : 1.2) });
  }
  if (p.events.inspection) events.push({ day: at(14, Math.floor(p.days / 2) + 4, p.days - 4), type: 'inspection' });
  if (p.events.pollinatorVisit) events.push({ day: at(15, 21, Math.max(21, p.days - 14)), type: 'pollinators' });
  events.sort((a, b) => a.day - b.day);
  const variation = [];
  for (let d = 0; d < p.days; d += 1) {
    const row = [];
    for (let i = 0; i < p.plots.length; i += 1) {
      const slots = [];
      for (let j = 0; j < IPM_LIMITS.maxPestsPerPlot; j += 1) slots.push(gauss(rand));
      row.push(slots);
    }
    variation.push(row);
  }
  return { events, rain, variation };
}

/** A scouting count: the true density with seeded noise. Same seed, day and plot, same count. */
function scoutCount(seed, day, plotIndex, slot, density, et) {
  const rand = generator(mix(seed, 50000 + day * 64 + plotIndex * 4 + slot));
  const factor = Math.max(0.2, 1 + 0.18 * gauss(rand));
  return et >= 10 ? Math.round(density * factor) : round1(density * factor);
}

/** What one control option or product would do on a plot, for the Control Options table. */
function optionTargetsOn(option, plot) {
  if (option.scope === 'farm') return option.targets;
  return option.targets.filter((t) => plot.pests[t] !== undefined);
}

/**
 * A farm that advances one day at a time. The game drives it live; replay
 * drives it from the action log.
 */
export function createFarm(scenarioData, seedValue) {
  const seed = toSeed(seedValue);
  if (seed === null) throw new Error('The farm needs a whole-number seed.');
  const p = resolveFarm(scenarioData);
  const plan = planSeason(p, seed);
  const ecap = p.enemies.cap;

  const plots = p.plots.map((def) => ({
    id: def.id,
    index: def.index,
    crop: def.crop,
    health: 1,
    pests: Object.fromEntries(def.pests.map((x) => [x.id, x.arrives === 0 ? x.initial : 0])),
    arrives: Object.fromEntries(def.pests.map((x) => [x.id, x.arrives])),
    initial: Object.fromEntries(def.pests.map((x) => [x.id, x.initial])),
    enemies: p.enemies.start,
    wasps: 0,
    ducksUntil: -1,
    effects: [],
    lastScout: -99,
    lastScoutCounts: null,
    nonChemOn: {},
    plan: [],
    chemDays: [],
    lastChemDay: -99,
    lastPhi: 0,
    resurgenceUntil: -1,
    damaged: false,
  }));
  const plotById = Object.fromEntries(plots.map((x) => [x.id, x]));
  const defById = Object.fromEntries(p.plots.map((x) => [x.id, x]));

  const s = {
    day: 0,
    started: false,
    done: false,
    money: p.budget,
    spent: 0,
    pollinators: 70,
    water: 90,
    soil: 70,
    flowerStrip: -1,
    lightTrap: false,
    recordBook: false,
    planned: [],
    resistance: {},
    chemStreak: {},
    priceFactor: {},
    hints: 0,
    fines: 0,
    inspection: null,
    duckHarm: 0,
    noPpe: 0,
    poisoned: 0,
    resurgences: 0,
    resistanceEvents: 0,
    actionsToday: 0,
  };
  const log = [];
  const decisions = [];
  const history = [];
  const messages = [];
  const say = (text, tone = 'info', extra = {}) => messages.push({ day: s.day, text, tone, ...extra });

  const pressureOf = (plot) => {
    let worst = 0;
    for (const [id, n] of Object.entries(plot.pests)) worst = Math.max(worst, n / PESTS[id].et);
    return worst;
  };
  const enemiesShare = () => (plots.length ? plots.reduce((sum, x) => sum + Math.min(1, x.enemies / ecap), 0) / plots.length : 1);
  const snapshot = () => ({
    day: s.day,
    money: s.money,
    health: plots.length ? plots.reduce((sum, x) => sum + x.health, 0) / plots.length : 1,
    pressure: plots.length ? plots.reduce((sum, x) => sum + pressureOf(x), 0) / plots.length : 0,
    worst: plots.reduce((m, x) => Math.max(m, pressureOf(x)), 0),
    enemies: enemiesShare(),
    pollinators: s.pollinators,
    water: s.water,
    soil: s.soil,
    rain: s.day < p.days ? plan.rain[s.day] : false,
    plots: plots.map((x) => ({
      id: x.id,
      health: round3(x.health),
      pressure: round2(pressureOf(x)),
      enemies: round2(x.enemies),
      aboveEil: Object.entries(x.pests).some(([id, n]) => n >= PESTS[id].eil && !(PESTS[id].activeUntil && s.day > PESTS[id].activeUntil)),
    })),
    acts: { monitoring: 0, cultural: 0, mechanical: 0, biological: 0, chemical: 0 },
  });
  history.push(snapshot());

  const spend = (amount) => {
    s.money -= amount;
    s.spent += amount;
  };
  const countToday = (cat) => {
    const h = history[history.length - 1];
    if (h && h.day === s.day && h.acts[cat] !== undefined) h.acts[cat] += 1;
  };

  /** Ratio of the worst target pest to its ET on a plot (true numbers), for scoring the timing. */
  const targetRatio = (plot, targets) => {
    let worst = 0;
    for (const id of targets) if (plot.pests[id] !== undefined) worst = Math.max(worst, plot.pests[id] / PESTS[id].et);
    return worst;
  };

  function optionCost(id) {
    return OPTIONS[id]?.cost ?? 0;
  }
  function sprayCost(productId, dose, ppe) {
    return Math.round(PRODUCTS[productId].cost * DOSES[dose].cost) + (ppe ? PPE_COST : 0);
  }

  // ── Why an action cannot be taken now (null when it can) ──
  function whyNot(a) {
    if (s.done) return 'The season is over.';
    if (!isObj(a) || !ACTION_SET.has(a.action)) return 'Unknown action.';
    // Legacy naming entries (version 1 logs) are accepted and ignored.
    if (a.action === ACTIONS.DIAGNOSE) return null;
    if (s.actionsToday >= IPM_LIMITS.maxActionsPerDay) return `That is enough work for one day (${IPM_LIMITS.maxActionsPerDay} jobs). Move to the next day.`;
    const plot = a.plot && a.plot !== 'farm' ? plotById[a.plot] : null;
    if (a.plot && a.plot !== 'farm' && !plot) return 'That plot does not exist.';
    switch (a.action) {
      case ACTIONS.HINT:
        return s.hints >= IPM_LIMITS.maxHints ? 'No more hints this season.' : null;
      case ACTIONS.SCOUT:
        if (!plot) return 'Choose a plot to scout.';
        if (!p.tools.includes('scout')) return 'Scouting is not available in this level.';
        if (plot.lastScout === s.day) return 'You already scouted this plot today.';
        if (s.money < SCOUT_COST) return 'Not enough money left to scout.';
        return null;
      case ACTIONS.PLAN: {
        const o = OPTIONS[a.option];
        if (!p.seasonPlan) return 'This level has no season plan.';
        if (s.started) return 'The season plan is set before the first day ends.';
        if (!o || o.tool !== 'plan' || !p.options.includes(a.option)) return 'That is not a season plan practice here.';
        if (o.scope === 'plot' && !plot) return 'Choose a plot for this practice.';
        if (o.scope === 'farm' && plot) return 'This practice covers the whole farm.';
        if (plot && o.crops && !o.crops.includes(plot.crop)) return `Not used on ${CROPS[plot.crop].name.toLowerCase()}.`;
        const key = `${a.option}:${plot ? plot.id : 'farm'}`;
        if (s.planned.includes(key)) return 'Already in the plan.';
        if (s.money < o.cost) return 'Not enough budget for this practice.';
        return null;
      }
      case ACTIONS.SPRAY: {
        const pr = PRODUCTS[a.option];
        if (!p.tools.includes('spray')) return 'Spraying is not available in this level.';
        if (!pr || !p.products.includes(a.option)) return 'That product is not available.';
        if (!plot) return 'Choose a plot to spray.';
        if (!DOSES[a.dose]) return 'Choose a dose.';
        if (typeof a.ppe !== 'boolean') return 'Say whether PPE is worn.';
        if (!pr.targets.some((t) => plot.pests[t] !== undefined)) return `${pr.name} does not control any pest of ${CROPS[plot.crop].name.toLowerCase()}.`;
        if (plot.chemDays.includes(s.day)) return 'This plot was already sprayed today.';
        if (s.money < sprayCost(a.option, a.dose, a.ppe)) return 'Not enough money left for this spray.';
        return null;
      }
      default: {
        const o = OPTIONS[a.option];
        if (!o || o.tool !== a.action || !p.options.includes(a.option)) return 'That option is not available here.';
        if (!p.tools.includes(a.action)) return 'That tool is not available in this level.';
        if (o.scope === 'plot' && !plot) return 'Choose a plot.';
        if (o.scope === 'farm' && plot) return 'This covers the whole farm.';
        if (plot && o.crops && !o.crops.includes(plot.crop)) return `Not used on ${CROPS[plot.crop].name.toLowerCase()}.`;
        if (o.once && a.option === 'flowerStrip' && s.flowerStrip >= 0) return 'The flower strip is already planted.';
        if (o.once && a.option === 'lightTrap' && s.lightTrap) return 'The light trap is already up.';
        if (o.once && plot && plot.effects.some((e) => e.source === a.option)) return 'Already in place on this plot.';
        if (o.ducks && plot && plot.ducksUntil >= s.day) return 'The ducks are already in this paddy.';
        if (plot && o.targets.length && !o.preventive && !o.targets.some((t) => plot.pests[t] !== undefined)) return `Does not target any pest of ${CROPS[plot.crop].name.toLowerCase()}.`;
        if (s.money < o.cost) return 'Not enough money left for this.';
        return null;
      }
    }
  }

  // ── Effects ──
  function addEffect(plot, source, o) {
    const until = o.days === SEASON ? p.days : s.day + (o.days ?? 0);
    plot.effects.push({ source, targets: o.targets, growth: o.growth ?? 1, inflow: o.inflow ?? 1, daily: o.daily ?? 0, enemyLoss: o.enemyLoss ?? 0, until });
  }
  function killOn(plot, targets, share) {
    for (const t of targets) if (plot.pests[t] !== undefined) plot.pests[t] *= 1 - share;
  }

  /** Records how good a control decision was (used for the IPM decisions part of the score). */
  function judge(plot, a, category, targets, extra = {}) {
    const present = plot ? targets.filter((t) => plot.pests[t] !== undefined && s.day >= plot.arrives[t]) : targets;
    const ratio = plot ? targetRatio(plot, present) : plots.reduce((m, x) => Math.max(m, targetRatio(x, targets)), 0);
    const scouted = plot ? s.day - plot.lastScout <= WEEK : plots.some((x) => s.day - x.lastScout <= WEEK);
    const preventive = Boolean(extra.preventive);
    let timing;
    if (preventive) timing = 1;
    else if (category === 'chemical') timing = ratio >= 0.8 ? (ratio > 3 ? 0.5 : 1) : ratio >= 0.5 ? 0.4 : 0;
    else timing = ratio >= 0.5 ? 1 : ratio >= 0.25 ? 0.6 : 0.2;
    // Acting on a pest that is not there is guessing (Lesson 1).
    const target = preventive ? 1 : present.length === 0 ? 0 : 1;
    let method = 1;
    const notes = [];
    if (category === 'chemical') {
      const pr = PRODUCTS[a.option];
      const triedFirst = present.some((t) => (plot.nonChemOn[t] ?? -99) >= s.day - 14);
      const emergency = ratio >= 1.6;
      const leastToxic = pr.selective && (triedFirst || emergency);
      if (!pr.selective) notes.push('broad');
      if (!(triedFirst || emergency)) notes.push('notLast');
      if (extra.rotated === false) notes.push('notRotated');
      if (a.dose !== 'label') notes.push('dose');
      if (!a.ppe) notes.push('noPpe');
      method = (leastToxic ? 1 : pr.selective ? 0.6 : 0.3) * (extra.rotated === false ? 0.5 : 1) * (a.dose === 'label' ? 1 : 0.6) * (a.ppe ? 1 : 0.8);
    }
    if (!scouted) notes.push('notScouted');
    if (!preventive && category === 'chemical' && ratio < 0.8) notes.push('early');
    if (!preventive && ratio > 3) notes.push('late');
    const quality = 0.3 * (scouted ? 1 : 0) + 0.2 * target + 0.3 * timing + 0.2 * method;
    decisions.push({ day: s.day, plot: plot ? plot.id : 'farm', option: a.option, category, ratio: round2(ratio), scouted, quality: round3(quality), notes });
    return quality;
  }

  function apply(input) {
    const a = {
      day: s.day,
      action: input?.action,
      plot: typeof input?.plot === 'string' ? input.plot : null,
      option: typeof input?.option === 'string' ? input.option : null,
      ...(input?.action === ACTIONS.SPRAY ? { product: input.option, dose: input.dose, ppe: input.ppe } : {}),
    };
    const reason = whyNot(a);
    if (reason) return { ok: false, reason };
    // A legacy naming entry changes nothing and is not logged again.
    if (a.action === ACTIONS.DIAGNOSE) return { ok: true, ignored: true };
    const plot = a.plot && a.plot !== 'farm' ? plotById[a.plot] : null;
    s.actionsToday += 1;
    let result = { ok: true };

    switch (a.action) {
      case ACTIONS.HINT:
        s.hints += 1;
        break;
      case ACTIONS.SCOUT: {
        spend(SCOUT_COST);
        plot.lastScout = s.day;
        const counts = {};
        Object.keys(plot.pests).forEach((id, slot) => {
          if (s.day < plot.arrives[id]) counts[id] = 0;
          else counts[id] = scoutCount(seed, s.day, plot.index, slot, plot.pests[id], PESTS[id].et);
        });
        plot.lastScoutCounts = { day: s.day, counts, enemies: round1(plot.enemies), health: round3(plot.health) };
        countToday('monitoring');
        result = { ok: true, counts, enemies: round1(plot.enemies) };
        break;
      }
      case ACTIONS.PLAN: {
        const o = OPTIONS[a.option];
        spend(o.cost);
        s.planned.push(`${a.option}:${plot ? plot.id : 'farm'}`);
        const targetsPlots = plot ? [plot] : plots;
        for (const x of targetsPlots) {
          if (o.start) for (const t of o.targets) if (x.initial[t] !== undefined) {
            x.initial[t] *= o.start;
            if (s.day >= x.arrives[t]) x.pests[t] *= o.start;
          }
          if (o.growth || o.inflow) addEffect(x, a.option, o);
          x.plan.push(a.option);
        }
        if (o.soil) s.soil = clamp(s.soil + o.soil, 0, 100);
        if (o.records) s.recordBook = true;
        break;
      }
      case ACTIONS.SPRAY: {
        const pr = PRODUCTS[a.option];
        const dose = DOSES[a.dose];
        const cost = sprayCost(a.option, a.dose, a.ppe);
        spend(cost);
        const present = pr.targets.filter((t) => plot.pests[t] !== undefined);
        // Resistance: the same mode of action twice in a row against a pest selects resistant ones.
        let rotated = true;
        const resisted = [];
        for (const t of present) {
          const last = s.chemStreak[t];
          if (last && last.moa === pr.moa) {
            rotated = false;
            last.count += dose.resistance;
          } else s.chemStreak[t] = { moa: pr.moa, count: dose.resistance };
          const key = `${t}:${pr.moa}`;
          if (s.chemStreak[t].count >= 2 && !s.resistance[key]) {
            s.resistance[key] = 1;
            s.resistanceEvents += 1;
            resisted.push(t);
          }
        }
        const quality = judge(plot, a, 'chemical', present, { rotated });
        const rain = plan.rain[s.day] ? 0.5 : 1;
        for (const t of present) {
          const res = s.resistance[`${t}:${pr.moa}`] ? 0.6 : 1;
          killOn(plot, [t], Math.min(0.97, pr.kill * dose.kill * rain * res));
        }
        plot.enemies *= 1 - Math.min(0.95, pr.enemyKill * dose.enemy);
        plot.wasps *= pr.selective ? 0.85 : 0.15;
        if (!pr.selective && plot.ducksUntil >= s.day) {
          s.duckHarm += 1;
          plot.ducksUntil = s.day - 1;
          say('The ducks were poisoned by the spray and had to be taken out of the paddy.', 'error', { kind: 'ducks' });
        }
        s.pollinators = clamp(s.pollinators - pr.pollinators * dose.enemy * (CROPS[plot.crop].veg ? 1 : 0.5), 0, 100);
        s.water = clamp(s.water - pr.water * dose.enemy, 0, 100);
        if (!pr.selective) s.soil = clamp(s.soil - 1, 0, 100);
        if (!pr.selective && plot.pests.planthopper !== undefined) {
          plot.resurgenceUntil = s.day + 14;
          s.resurgences += 1;
        }
        plot.chemDays.push(s.day);
        plot.lastChemDay = s.day;
        plot.lastPhi = pr.phi + (a.dose === 'high' ? 7 : 0);
        if (!a.ppe) {
          s.noPpe += 1;
          if (pr.hazard === 'high' || a.dose === 'high') {
            s.poisoned += 1;
            const bill = Math.min(s.money, 1500);
            spend(bill);
            say(`The sprayer felt dizzy and nauseous: pesticide poisoning without PPE. Clinic bill ${p.currency}${bill.toLocaleString()}.`, 'error', { kind: 'poison' });
          }
        }
        for (const t of resisted) say(`${PESTS[t].name} survived better this time: resistance to ${pr.group} (group ${pr.moa}). Rotate to another mode of action.`, 'error', { kind: 'resistance' });
        countToday('chemical');
        result = { ok: true, quality, rotated, resisted };
        break;
      }
      default: {
        const o = OPTIONS[a.option];
        spend(o.cost);
        const targetPlots = plot ? [plot] : plots;
        const quality = judge(plot, a, o.category, plot ? optionTargetsOn(o, plot) : o.targets, { preventive: o.preventive });
        for (const x of targetPlots) {
          const rain = o.rainSensitive && plan.rain[s.day] ? 0.5 : 1;
          if (o.kill) killOn(x, o.targets, o.kill * rain);
          if (o.growth || o.inflow || o.daily) addEffect(x, a.option, o);
          if (o.enemies) x.enemies = Math.min(ecap * 1.5, x.enemies + o.enemies);
          if (o.wasps) x.wasps += o.wasps;
          if (o.ducks) x.ducksUntil = s.day + (o.days ?? 28);
          if (o.health) x.health = Math.max(0, x.health - o.health);
          for (const t of o.targets) if (x.pests[t] !== undefined) x.nonChemOn[t] = s.day;
        }
        if (o.habitat) s.flowerStrip = s.day;
        if (a.option === 'lightTrap') s.lightTrap = true;
        countToday(o.category === 'regulatory' ? 'cultural' : o.category);
        result = { ok: true, quality };
      }
    }
    const entry = { day: a.day, action: a.action };
    if (a.plot) entry.plot = a.plot;
    if (a.option) entry.option = a.option;
    if (a.action === ACTIONS.SPRAY) {
      entry.product = a.option;
      entry.dose = a.dose;
      entry.ppe = a.ppe;
    }
    log.push(entry);
    return result;
  }

  // ── Events ──
  function runEvents(d) {
    for (const e of plan.events) {
      if (e.day !== d) continue;
      if (e.type === 'rain') say('A rainy week begins: sprays and Bt wash off (half strength), snails and hoppers thrive, aphids are knocked down.', 'info', { kind: 'rain' });
      else if (e.type === 'outbreak') {
        const plot = plotById[e.plot];
        if (plot && plot.pests[e.pest] !== undefined) {
          const factor = plot.effects.filter((x) => x.until >= d && x.targets.includes(e.pest)).reduce((m, x) => m * x.inflow, 1);
          plot.pests[e.pest] = Math.min(PESTS[e.pest].K, plot.pests[e.pest] + e.amount * PESTS[e.pest].et * factor);
          say(`Outbreak: ${PESTS[e.pest].name} moving into ${defById[e.plot].name}. Scout it.`, 'warn', { kind: 'outbreak', plot: e.plot });
        }
      } else if (e.type === 'drift') {
        const shield = s.flowerStrip >= 0 ? 0.5 : 1;
        for (const id of e.plots) {
          const plot = plotById[id];
          if (plot) plot.enemies *= 1 - 0.45 * shield;
        }
        s.pollinators = clamp(s.pollinators - 12 * shield, 0, 100);
        say(`A neighbour's spray drifted onto ${e.plots.map((id) => defById[id]?.name).join(' and ')}: natural enemies and bees were killed${shield < 1 ? ' (the flower strip and hedgerow caught part of it)' : ''}.`, 'error', { kind: 'drift', plots: e.plots });
      } else if (e.type === 'market') {
        s.priceFactor[e.crop] = e.factor;
        say(`Market news: ${CROPS[e.crop].name.toLowerCase()} prices are ${e.factor > 1 ? 'up' : 'down'} ${Math.round(Math.abs(e.factor - 1) * 100)}%. ${e.factor > 1 ? 'Each kilo saved is worth more: the EIL drops.' : 'Control is worth less: the EIL rises.'}`, 'info', { kind: 'market' });
      } else if (e.type === 'inspection') {
        const issues = [];
        if (!s.recordBook && plots.filter((x) => x.lastScout >= 0).length < plots.length) issues.push('no field records');
        if (s.noPpe > 0) issues.push('spraying without PPE');
        if (plots.some((x) => x.chemDays.length >= 4)) issues.push('calendar spraying');
        const passed = issues.length === 0;
        if (!passed) {
          const fine = Math.min(s.money, 1000);
          spend(fine);
          s.fines += fine;
        }
        s.inspection = { day: d, passed, issues };
        say(passed
          ? 'The agriculture office inspected the farm: records, spraying and safety are in order.'
          : `The agriculture office inspected the farm and found: ${issues.join(', ')}. Fine ${p.currency}1,000.`, passed ? 'ok' : 'error', { kind: 'inspection' });
      } else if (e.type === 'pollinators') {
        const good = s.pollinators >= 65;
        for (const x of plots) if (CROPS[x.crop].veg && good) x.health = Math.min(1, x.health + 0.03);
        say(good ? 'Bees are visiting the eggplant and tomato flowers: better fruit set (+3% on vegetable plots).' : 'Few bees came to the vegetable flowers: sprays and drift have driven the pollinators away.', good ? 'ok' : 'warn', { kind: 'pollinators' });
      }
    }
  }

  /** Ends the day: events, damage, pests, natural enemies, the farm. Returns the new day's snapshot. */
  function advance() {
    if (s.done) return history[history.length - 1];
    const d = s.day;
    s.started = true;
    runEvents(d);
    const rain = plan.rain[d];
    const habitat = s.flowerStrip >= 0 && d - s.flowerStrip >= 14;
    const cap = ecap * (habitat ? 1.35 : 1);
    for (const plot of plots) {
      const def = defById[plot.id];
      // Damage from today's pests.
      let loss = 0;
      for (const [id, n] of Object.entries(plot.pests)) {
        const pest = PESTS[id];
        if (d < plot.arrives[id] || (pest.activeUntil && d > pest.activeUntil)) continue;
        const x = n / pest.eil;
        loss += pest.loss.below * Math.min(1, x) + pest.loss.above * Math.max(0, x - 1);
      }
      plot.health = Math.max(0.1, plot.health - loss);
      if (loss > 0.004) plot.damaged = true;
      // Pests.
      const active = plot.effects.filter((e) => e.until >= d);
      const ducks = plot.ducksUntil >= d;
      def.pests.forEach((slot, j) => {
        const id = slot.id;
        const pest = PESTS[id];
        if (d < plot.arrives[id]) return;
        if (d === plot.arrives[id] && plot.pests[id] === 0) plot.pests[id] = plot.initial[id];
        let n = plot.pests[id];
        let growth = pest.r * (1 + 0.25 * plan.variation[d][plot.index][j]);
        if (rain) growth *= pest.rain;
        if (pest.resurgence && plot.resurgenceUntil >= d) growth *= pest.resurgence;
        let inflow = pest.inflow * pest.et;
        let removed = Math.min(0.45, pest.predation * plot.enemies);
        if (pest.parasitoid) removed += Math.min(0.35, 0.045 * plot.wasps);
        if (ducks && (id === 'snail' || id === 'planthopper')) removed += id === 'snail' ? 0.12 : 0.06;
        for (const e of active) {
          if (!e.targets.includes(id)) continue;
          growth *= e.growth;
          inflow *= e.inflow;
          removed += e.daily;
        }
        if (s.lightTrap && (id === 'stemBorer' || id === 'armyworm') && !active.some((e) => e.source === 'lightTrap')) removed += OPTIONS.lightTrap.daily;
        growth = Math.max(-0.1, growth);
        n = n + growth * n * (1 - n / pest.K) - Math.min(0.8, removed) * n + inflow;
        plot.pests[id] = clamp(n, 0, pest.K);
      });
      // Natural enemies, parasitoids.
      const inflowE = habitat ? 0.06 : 0.03;
      let e = plot.enemies;
      e = e + 0.08 * e * (1 - e / cap) + inflowE;
      for (const x of active) e -= x.enemyLoss * e;
      if (s.lightTrap) e -= OPTIONS.lightTrap.enemyLoss * e;
      plot.enemies = clamp(e, 0, ecap * 1.5);
      plot.wasps = plot.wasps * 0.9;
    }
    // The farm recovers slowly toward its normal state.
    const pollTarget = s.flowerStrip >= 0 && d - s.flowerStrip >= 14 ? 90 : 72;
    s.pollinators = clamp(s.pollinators + (pollTarget - s.pollinators) * 0.04, 0, 100);
    s.water = clamp(s.water + (90 - s.water) * 0.02, 0, 100);
    s.day = d + 1;
    s.actionsToday = 0;
    if (s.day >= p.days) {
      s.done = true;
      say('Harvest time! The season is over.', 'ok', { kind: 'harvest' });
    }
    const snap = snapshot();
    history.push(snap);
    return snap;
  }

  /** Harvest value per plot, with price changes, residue at harvest and pollination. */
  function harvest() {
    return plots.map((x) => {
      const crop = CROPS[x.crop];
      const residue = x.lastChemDay >= 0 && p.days - x.lastChemDay < x.lastPhi;
      const price = crop.price * (s.priceFactor[x.crop] ?? 1) * (residue ? 0.5 : 1);
      const kg = crop.yield * x.health;
      return { id: x.id, crop: x.crop, kg: Math.round(kg), price: round2(price), value: Math.round(kg * price), residue, potential: Math.round(crop.yield * crop.price) };
    });
  }

  return {
    params: p,
    seed,
    plan: { events: plan.events.map((e) => ({ ...e })), rainDays: plan.rain.map((r, d) => (r ? d : -1)).filter((d) => d >= 0) },
    get state() {
      return { ...s, planned: s.planned.slice() };
    },
    plots,
    plotDef: (id) => defById[id],
    history,
    log,
    decisions,
    messages,
    whyNot: (a) => whyNot({ ...a, day: s.day }),
    apply,
    advance,
    harvest,
    pressureOf,
    enemiesShare,
    isRainy: (d = s.day) => Boolean(plan.rain[d]),
    sprayCost: (product, dose, ppe) => (PRODUCTS[product] && DOSES[dose] ? sprayCost(product, dose, ppe) : null),
    optionCost,
  };
}

/**
 * Checks an action log's shape before it is replayed: a list of entries with
 * days inside the season and in order, known actions, plots and options, and
 * no more than the daily limit. (Whether each action was allowed and
 * affordable is checked by the replay itself.)
 */
export function validateFarmLog(scenarioData, log) {
  const p = resolveFarm(scenarioData);
  if (!Array.isArray(log)) return { ok: false, error: 'The action log must be a list.' };
  if (log.length > IPM_LIMITS.maxLog) return { ok: false, error: `The action log is too long (${log.length}).` };
  const plotIds = new Set(p.plots.map((x) => x.id));
  const clean = [];
  let lastDay = 0;
  let sameDay = 0;
  for (let i = 0; i < log.length; i += 1) {
    const a = log[i];
    const at = `Entry ${i + 1}`;
    if (!isObj(a)) return { ok: false, error: `${at} is not readable.` };
    if (!Number.isInteger(a.day) || a.day < 0 || a.day >= p.days) return { ok: false, error: `${at} has a day outside the season (0 to ${p.days - 1}).` };
    if (a.day < lastDay) return { ok: false, error: `${at} is out of order (day ${a.day} after day ${lastDay}).` };
    sameDay = a.day === lastDay ? sameDay + 1 : 1;
    if (sameDay > IPM_LIMITS.maxActionsPerDay) return { ok: false, error: `${at}: too many actions on day ${a.day}.` };
    lastDay = a.day;
    if (!ACTION_SET.has(a.action)) return { ok: false, error: `${at} has an unknown action.` };
    if (a.plot !== undefined && a.plot !== 'farm' && !plotIds.has(a.plot)) return { ok: false, error: `${at} names a plot that does not exist.` };
    if (a.action === ACTIONS.SPRAY) {
      if (!PRODUCTS[a.option] || (a.product !== undefined && a.product !== a.option)) return { ok: false, error: `${at} names an unknown product.` };
      if (!DOSES[a.dose]) return { ok: false, error: `${at} has an unknown dose.` };
      if (typeof a.ppe !== 'boolean') return { ok: false, error: `${at} does not say whether PPE was worn.` };
    } else if (a.action === ACTIONS.DIAGNOSE) {
      // Version 1 naming entry: still readable, but it no longer does anything, so the replay skips it.
      if (!PESTS[a.option]) return { ok: false, error: `${at} names an unknown pest.` };
      continue;
    } else if (a.action !== ACTIONS.SCOUT && a.action !== ACTIONS.HINT && !OPTIONS[a.option]) {
      return { ok: false, error: `${at} names an unknown option.` };
    }
    const entry = { day: a.day, action: a.action };
    if (typeof a.plot === 'string') entry.plot = a.plot;
    if (typeof a.option === 'string') entry.option = a.option;
    if (a.action === ACTIONS.SPRAY) {
      entry.product = a.option;
      entry.dose = a.dose;
      entry.ppe = a.ppe;
    }
    clean.push(entry);
  }
  return { ok: true, log: clean };
}

/**
 * Plays a whole season from a log. Every entry must be allowed at its moment
 * (money, identification, season plan only on day 0...), or the whole log is
 * refused. Returns { ok: true, farm } or { ok: false, error }.
 */
export function replayFarm(scenarioData, seed, log) {
  const checked = validateFarmLog(scenarioData, log);
  if (!checked.ok) return checked;
  if (toSeed(seed) === null) return { ok: false, error: 'This attempt has no valid seed.' };
  const farm = createFarm(scenarioData, seed);
  const list = checked.log;
  let i = 0;
  while (!farm.state.done) {
    const day = farm.state.day;
    while (i < list.length && list[i].day === day) {
      const r = farm.apply(list[i]);
      if (!r.ok) return { ok: false, error: `Day ${day + 1}: ${r.reason}` };
      i += 1;
    }
    farm.advance();
  }
  return { ok: true, farm };
}

/** Plays a season with a policy called at the start of each day (tests and reference runs). */
export function playFarm(scenarioData, seed, policy) {
  const farm = createFarm(scenarioData, seed);
  const memory = {};
  while (!farm.state.done) {
    policy(farm, memory);
    farm.advance();
  }
  return farm;
}

/**
 * Objective checks, from the farm as it stands: live in the checklist during
 * play, final in the season report. Each objective returns
 *   { id, title, text, hint, done, failed, status, progress }
 *   status    'done' | 'failed' | 'track' (on track, decided at harvest) | 'risk' | 'todo'
 *   progress  a short line such as "2 of 3 plots scouted", or null
 * `text` repeats the title (older reports read it). `done` is final for
 * goals reached during play (scout every plot...) and decided at harvest for
 * goals about the end of the season (healthy crops, profit...).
 */
export function checkObjectives(farm) {
  const p = farm.params;
  const s = farm.state;
  const h = farm.history;
  const d = farm.decisions;
  const T = OBJECTIVE_TARGETS;
  const final = s.done;
  const chem = d.filter((x) => x.category === 'chemical');
  const weeksSoFar = Math.max(1, Math.ceil(s.day / WEEK));
  const scoutedWeeks = scoutingShare(farm);
  const avgEnemies = h.reduce((sum, x) => sum + x.enemies, 0) / h.length;
  const cats = new Set(d.map((x) => x.category));
  const prevention = s.planned.filter((k) => !k.startsWith('recordBook')).length;
  const health = farm.plots.length ? farm.plots.reduce((sum, x) => sum + x.health, 0) / farm.plots.length : 1;
  const enemiesNow = farm.enemiesShare();
  const harvestValue = farm.harvest();
  const potential = harvestValue.reduce((sum, x) => sum + x.potential, 0);
  const profit = harvestValue.reduce((sum, x) => sum + x.value, 0) - s.spent;
  const pct = (v) => `${Math.round(v * 100)}%`;

  // Weeks with scouting: per week, how many different plots were scouted.
  const perWeek = new Array(p.weeks).fill(null).map(() => new Set());
  for (const a of farm.log) if (a.action === ACTIONS.SCOUT) perWeek[Math.min(p.weeks - 1, Math.floor(a.day / WEEK))].add(a.plot);
  const currentWeek = Math.min(p.weeks - 1, Math.floor(s.day / WEEK));
  const weeksNeeded = Math.ceil(p.weeks * T.weeksShare);
  const weekGoal = (enough) => {
    const count = perWeek.filter((set) => enough(set.size)).length;
    // Weeks that can still count: the later ones, and this one if it does not count yet.
    const canStillCount = final ? 0 : p.weeks - currentWeek - 1 + (enough(perWeek[currentWeek].size) ? 0 : 1);
    return { count, done: count >= weeksNeeded, failed: count + canStillCount < weeksNeeded };
  };
  const halfPlots = Math.max(1, Math.ceil(farm.plots.length / 2));

  // Controls aimed at pests (not prevention): how many at the action line, how many far too early.
  const curative = d.filter((x) => x.category !== 'monitoring' && !OPTIONS[x.option]?.preventive);
  const atLine = curative.filter((x) => x.ratio >= T.lineGood).length;
  const early = curative.filter((x) => x.ratio < T.lineEarly).length;
  const everAtLine = h.some((x) => x.worst >= 1);

  // The order of the first non-chemical control and the first spray.
  const firstNonChem = farm.log.findIndex((a) => CONTROL_ACTIONS.has(a.action) && a.action !== ACTIONS.SPRAY);
  const firstSpray = farm.log.findIndex((a) => a.action === ACTIONS.SPRAY);
  const planned = s.planned.length;
  const endGoal = (ok, now) => ({ done: final && ok, failed: final && !ok, status: final ? (ok ? 'done' : 'failed') : ok ? 'track' : 'risk', progress: now });

  const rules = {
    scoutAll: () => {
      const n = farm.plots.filter((x) => x.lastScout >= 0).length;
      const ok = n === farm.plots.length;
      return { done: ok, failed: final && !ok, progress: `${n} of ${farm.plots.length} plots scouted` };
    },
    scoutMost: () => {
      const g = weekGoal((n) => n >= halfPlots);
      return { done: g.done, failed: !g.done && g.failed, progress: `${g.count} of ${weeksNeeded} weeks` };
    },
    keepRecord: () => {
      const g = weekGoal((n) => n >= 1);
      return { done: g.done, failed: !g.done && g.failed, progress: `${g.count} of ${weeksNeeded} weeks with scouting` };
    },
    actAtLine: () => {
      const ok = early <= 1 && (atLine >= 1 || (final && curative.length === 0 && !everAtLine));
      const failed = early >= 2 || (final && !ok);
      return { done: ok && !failed, failed, progress: curative.length ? `${atLine} at the line${early ? `, ${early} too early` : ''}` : 'No control used yet' };
    },
    planSet: () => {
      const ok = planned >= T.planPractices;
      return { done: ok, failed: !ok && s.started, progress: `${Math.min(planned, T.planPractices)} of ${T.planPractices} practices` };
    },
    nonChemFirst: () => {
      const ok = firstNonChem >= 0 && (firstSpray < 0 || firstNonChem < firstSpray);
      const failed = !ok && (firstSpray >= 0 || final);
      return { done: ok, failed, progress: ok ? 'Done before any spray' : firstSpray >= 0 ? 'A spray came first' : 'Not yet' };
    },
    ppe: () => {
      const bad = s.noPpe > 0;
      return { done: final && !bad, failed: bad, status: bad ? 'failed' : final ? 'done' : 'track', progress: chem.length ? `${chem.length - s.noPpe} of ${chem.length} sprays with gear` : 'No spray yet' };
    },
    healthy: () => endGoal(health >= T.health, `Crop health ${pct(health)} now`),
    helpersAlive: () => endGoal(enemiesNow >= T.helpers, `Helpful insects ${pct(enemiesNow)} now`),
    healthyProfit: () => {
      const share = potential > 0 ? profit / potential : 0;
      return endGoal(health >= T.health && share >= T.profit, `Health ${pct(health)}, profit ${pct(Math.max(0, share))} of the best harvest`);
    },
    // Older, stricter goals.
    scoutWeekly: () => ({ done: weeksSoFar >= 1 && scoutedWeeks >= 0.7 }),
    thresholdOnly: () => ({ done: chem.every((x) => x.ratio >= 0.8) }),
    noResurgence: () => ({ done: s.resurgences === 0 }),
    beneficials: () => ({ done: avgEnemies >= 0.6 }),
    prevention: () => ({ done: prevention >= 3 }),
    nonChemical: () => ({ done: ['cultural', 'mechanical', 'biological'].every((c) => cats.has(c)) }),
    chemicalLast: () => ({ done: chem.every((x) => !x.notes.includes('notLast')) }),
    rotate: () => ({ done: s.resistanceEvents === 0 }),
    records: () => ({ done: s.recordBook }),
    phi: () => ({ done: harvestValue.every((x) => !x.residue) }),
    health: () => ({ done: health >= 0.85 }),
    profit: () => ({ done: potential > 0 && profit >= 0.75 * potential }),
  };
  return p.objectives.map((id) => {
    const r = rules[id]();
    const done = Boolean(r.done);
    const failed = !done && Boolean(r.failed);
    const status = r.status ?? (done ? 'done' : failed ? 'failed' : 'todo');
    return { id, title: OBJECTIVES[id].title, text: OBJECTIVES[id].title, hint: OBJECTIVES[id].hint, done, failed, status, progress: r.progress ?? null };
  });
}

const CONTROL_ACTIONS = new Set([ACTIONS.PRACTICE, ACTIONS.TRAP, ACTIONS.BIO, ACTIONS.SPRAY, ACTIONS.CLEAR]);

/**
 * The level's challenges against the farm as it stands. `final` is true at
 * harvest; before that, a challenge is either already lost (`failed`) or
 * still open. Returns [{ id, name, text, stars, icon, done, failed }].
 */
export function evaluateChallenges(farm, { final = farm.state.done } = {}) {
  const p = farm.params;
  const s = farm.state;
  const hist = farm.history;
  const log = farm.log;
  const d = farm.decisions;
  const health = hist[hist.length - 1].health;
  const chem = d.filter((x) => x.category === 'chemical');
  const curative = d.filter((x) => !OPTIONS[x.option]?.preventive);
  const broad = chem.some((x) => !PRODUCTS[x.option]?.selective);

  // Scout Before You Act: every plot scouted before the first control in the log.
  const firstControl = log.findIndex((a) => CONTROL_ACTIONS.has(a.action) && !OPTIONS[a.option]?.preventive);
  const scoutedFirst = firstControl < 0 ? null
    : farm.plots.every((x) => log.slice(0, firstControl).some((a) => a.action === ACTIONS.SCOUT && a.plot === x.id));
  // Record Keeper: every plot scouted in every week finished so far (all weeks at harvest).
  const weeksDone = final ? p.weeks : Math.floor(s.day / WEEK);
  let weekMissed = false;
  for (let w = 0; w < weeksDone && !weekMissed; w += 1) {
    for (const x of farm.plots) {
      if (!log.some((a) => a.action === ACTIONS.SCOUT && a.plot === x.id && Math.floor(a.day / WEEK) === w)) weekMissed = true;
    }
  }
  const minEnemies = hist.reduce((m, x) => Math.min(m, x.enemies), 1);
  const minBees = hist.reduce((m, x) => Math.min(m, x.pollinators), 100);
  const moas = chem.map((x) => PRODUCTS[x.option]?.moa).filter(Boolean);

  const results = {};
  const rule = (id, done, failed) => { results[id] = { done: Boolean(final && done && !failed), failed: Boolean(failed) }; };
  rule('soloFarmer', health >= 0.85, s.hints > 0);
  rule('scoutFirst', scoutedFirst === true, scoutedFirst === false);
  rule('fullHarvest', health > 0.9, health < 0.88);
  rule('safeOperator', chem.length > 0, chem.some((x) => x.notes.includes('noPpe') || x.notes.includes('dose')));
  rule('zeroSpray', health >= 0.85, chem.length > 0);
  rule('beeFriendly', health >= 0.85, minEnemies < 0.6 || minBees < 60);
  rule('thresholdMaster', curative.length > 0, curative.some((x) => x.ratio < 0.8));
  const keep = (pct) => s.money >= (pct / 100) * p.budget;
  rule('rotationPro', new Set(moas).size >= 2, chem.some((x) => x.notes.includes('notRotated')));
  rule('recordKeeper', true, weekMissed);
  rule('speedRun', health > 0.9, log.some((a) => a.day >= p.days - WEEK && a.action !== ACTIONS.HINT));
  const parts = ['soloFarmer', 'scoutFirst', 'thresholdMaster', 'beeFriendly', 'fullHarvest'];
  rule('perfectIpm', parts.every((id) => results[id].done), broad || parts.some((id) => results[id].failed));

  return p.challenges.map((c) => {
    const def = CHALLENGES[c.id];
    const r = c.id === 'thrifty'
      ? { done: Boolean(final && keep(c.pct) && health >= 0.85), failed: !keep(c.pct) }
      : results[c.id];
    return { id: c.id, name: def.name, text: def.text.replace('{pct}', String(c.pct)), stars: def.stars, icon: def.icon, done: r.done, failed: r.failed && !r.done };
  });
}

/** Share of (plot, week) pairs with at least one scouting trip, over the weeks played so far. */
function scoutingShare(farm) {
  const weeks = Math.max(1, Math.ceil(farm.state.day / WEEK));
  const scouted = new Set(farm.log.filter((a) => a.action === ACTIONS.SCOUT).map((a) => `${a.plot}:${Math.floor(a.day / WEEK)}`));
  const total = farm.plots.length * weeks;
  return total ? Math.min(1, scouted.size / total) : 1;
}

/** A live 0–100 farm rating for the HUD (like a park rating): health, money, environment and decisions so far. */
export function liveRating(farm) {
  const h = farm.history[farm.history.length - 1];
  const p = farm.params;
  const env = (0.4 * h.enemies + 0.2 * (h.pollinators / 100) + 0.25 * (h.water / 100) + 0.15 * (h.soil / 100));
  const money = p.budget > 0 ? clamp(farm.state.money / p.budget, 0, 1) : 1;
  const q = farm.decisions.length ? farm.decisions.reduce((sum, x) => sum + x.quality, 0) / farm.decisions.length : 0.8;
  return Math.round(100 * (0.35 * clamp((h.health - 0.5) / 0.5, 0, 1) + 0.15 * money + 0.25 * env + 0.25 * q));
}

/**
 * The score of a finished season (0 to 100) and the season report.
 *
 *   yield        25  average crop health at harvest (55% → 0, 95% → full)
 *   profit       20  harvest value − spending, against the potential harvest
 *   environment  20  natural enemies over the season, pollinators, water, soil
 *   decisions    25  each control action: scouted first, a pest really there,
 *                    timing against the ET, least-toxic method (selective,
 *                    non-chemical first, rotated, label dose, PPE); minus
 *                    days that plots spent above the EIL
 *   records      10  scouting every plot every week, the season plan and the
 *                    record book (scouting alone, in a level without a plan)
 *   minus 2 per hint.
 * (Version 1 also took points for wrong pest names and gave part of records
 * for naming pests; naming is no longer a task, and that share of records
 * now comes from scouting.)
 */
export function evaluateFarm(farm) {
  const p = farm.params;
  const s = farm.state;
  const k = IPM_SCORING;
  const hist = farm.history;
  const harvest = farm.harvest();
  const potential = harvest.reduce((sum, x) => sum + x.potential, 0) || 1;
  const value = harvest.reduce((sum, x) => sum + x.value, 0);
  const profit = value - s.spent;
  const health = hist[hist.length - 1].health;

  const yieldShare = clamp((health - 0.6) / 0.35, 0, 1);
  const profitShare = clamp((profit - 0.45 * potential) / (0.4 * potential), 0, 1);
  const enemies = hist.reduce((sum, x) => sum + x.enemies, 0) / hist.length;
  const pollinators = hist.reduce((sum, x) => sum + x.pollinators, 0) / hist.length / 100;
  const envShare = clamp(0.4 * Math.min(1, enemies / 0.85) + 0.2 * Math.min(1, pollinators / 0.7) + 0.25 * (s.water / 90) + 0.15 * Math.min(1, s.soil / 70), 0, 1)
    - Math.min(0.3, 0.1 * s.duckHarm);

  // Days plots spent above the EIL of one of their pests.
  let plotDaysAboveEil = 0;
  for (let i = 1; i < hist.length; i += 1) {
    for (const snap of hist[i].plots) if (snap.aboveEil) plotDaysAboveEil += 1;
  }
  const controls = farm.decisions;
  const everAboveEt = hist.some((x) => x.worst >= 1);
  let decisionShare;
  if (controls.length === 0) decisionShare = everAboveEt ? 0 : 1;
  else decisionShare = controls.reduce((sum, x) => sum + x.quality, 0) / controls.length;
  const lateFactor = 1 - Math.min(0.6, plotDaysAboveEil / Math.max(1, farm.plots.length * 10));
  decisionShare = clamp(decisionShare * lateFactor, 0, 1);

  const scouting = scoutingShare(farm);
  const prevention = s.planned.filter((key) => !key.startsWith('recordBook')).length;
  const recordsShare = p.seasonPlan
    ? 0.5 * scouting + 0.3 * Math.min(1, prevention / 3) + 0.2 * (s.recordBook ? 1 : 0)
    : scouting;

  const hintPenalty = s.hints * k.hintPenalty;
  const parts = {
    yield: round1(yieldShare * k.yield),
    profit: round1(profitShare * k.profit),
    environment: round1(clamp(envShare, 0, 1) * k.environment),
    decisions: round1(decisionShare * k.decisions),
    records: round1(recordsShare * k.records),
    hintPenalty,
  };
  const raw = parts.yield + parts.profit + parts.environment + parts.decisions + parts.records - hintPenalty;
  const score = clamp(Math.round(raw), 0, 100);

  // Weekly chart: pest pressure (share of ET, plot average and worst) against the actions taken.
  const weekly = [];
  for (let w = 0; w < p.weeks; w += 1) {
    const days = hist.filter((x) => x.day >= w * WEEK && x.day < (w + 1) * WEEK);
    const acts = { monitoring: 0, cultural: 0, mechanical: 0, biological: 0, chemical: 0 };
    for (const x of days) for (const c of Object.keys(acts)) acts[c] += x.acts[c];
    const last = hist.find((x) => x.day === Math.min((w + 1) * WEEK, p.days)) ?? hist[hist.length - 1];
    weekly.push({
      week: w + 1,
      pressure: round2(days.reduce((m, x) => Math.max(m, x.pressure), 0)),
      worst: round2(days.reduce((m, x) => Math.max(m, x.worst), 0)),
      health: round3(last.health),
      enemies: round2(last.enemies),
      acts,
      rain: days.some((x) => x.rain),
    });
  }

  const d = farm.decisions;
  const chem = d.filter((x) => x.category === 'chemical');
  const flags = {
    scouting: scouting >= 0.6,
    threshold: chem.every((x) => x.ratio >= 0.8) && d.filter((x) => x.category !== 'chemical' && x.ratio < 0.25 && !OPTIONS[x.option]?.preventive).length <= 2,
    selective: chem.every((x) => !x.notes.includes('broad')),
    nonChemFirst: chem.every((x) => !x.notes.includes('notLast')),
    rotation: s.resistanceEvents === 0,
    beneficials: enemies >= 0.6,
    prevention: !p.seasonPlan || prevention >= 3,
    records: !p.seasonPlan || s.recordBook,
    phi: harvest.every((x) => !x.residue),
    ppe: s.noPpe === 0,
    dose: chem.every((x) => !x.notes.includes('dose')),
    onTime: plotDaysAboveEil <= farm.plots.length * 3,
    yield: health >= 0.85,
    profit: profitShare >= 0.6,
  };
  const LINES = {
    scouting: ['You scouted the plots regularly before deciding.', 'You did not scout often enough: decisions were made without counts.'],
    threshold: ['You acted when pests reached the action threshold, not at the first pest.', 'Some controls came before the pests reached the action threshold (ET).'],
    selective: ['Every pesticide you used was a selective product.', 'Broad-spectrum sprays killed natural enemies and pollinators.'],
    nonChemFirst: ['Pesticides came last, after non-chemical controls or in an emergency.', 'Pesticides were used before trying cultural, mechanical or biological controls.'],
    rotation: ['You rotated modes of action: no resistance developed.', 'Using the same mode of action twice in a row made a pest resistant.'],
    beneficials: ['Natural enemies stayed strong all season.', 'Natural enemies were wiped out for much of the season.'],
    prevention: ['Your season plan started with prevention.', 'The season plan had fewer than 3 preventive practices.'],
    records: ['You kept a field record book.', 'No field record book was kept.'],
    phi: ['Every pre-harvest interval was respected: no residue at harvest.', 'A plot was sprayed too close to harvest: residue above the MRL halved its price.'],
    ppe: ['PPE was worn for every spray.', 'Spraying without PPE put the operator at risk.'],
    dose: ['Every spray was at the label rate.', 'Some sprays were below or above the label rate.'],
    onTime: ['Pests were kept below the economic injury level (EIL).', 'Plots spent many days above the EIL: control came too late.'],
    yield: ['The harvest was healthy (85% or more of the potential).', 'Pest damage cut the harvest well below its potential.'],
    profit: ['The farm made a good profit after pest management costs.', 'Profit was low: too much spent, or too much crop lost.'],
  };
  // Only what applied to this season: no spray lines without sprays, no plan lines without a plan.
  const CHEM_KEYS = ['selective', 'nonChemFirst', 'rotation', 'phi', 'ppe', 'dose'];
  const applies = (key) => (CHEM_KEYS.includes(key) ? chem.length > 0 : key === 'prevention' || key === 'records' ? p.seasonPlan : true);
  const report = Object.entries(flags).filter(([key]) => applies(key)).map(([key, ok]) => ({ key, ok, text: LINES[key][ok ? 0 : 1] }));
  if (chem.length === 0 && controls.length > 0) report.push({ key: 'noChemical', ok: true, text: 'You managed the pests without any pesticide.' });
  const TIPS = [
    ['scouting', 'Lessons 1 and 2: look first. Scout every plot about once a week, read the signs in the Scouting Report, and compare each count with the action line (ET).'],
    ['threshold', 'Lesson 2 (thresholds): act at the action threshold (ET), not at the first pest. Below the ET, control costs more than the damage it prevents.'],
    ['onTime', 'Lesson 2 (ET and EIL): the ET sits below the EIL because control needs time to work. Scout more often when counts approach the ET, so you act before the EIL.'],
    ['selective', 'Lesson 2 (resurgence and secondary pests): broad-spectrum products kill spiders, lady beetles and wasps, and pests rebound. Choose a selective product.'],
    ['rotation', 'Lesson 2 (resistance): rotate modes of action. The same group twice in a row selects resistant pests.'],
    ['prevention', 'Lesson 3 (the tactics pyramid): start with prevention: resistant varieties, rotation, spacing, balanced fertilizer and clean seed.'],
    ['nonChemFirst', 'Lesson 3: use cultural, mechanical and biological controls first (sanitation, traps, Trichogramma, Bt, ducks) and keep chemicals as the last resort.'],
    ['beneficials', 'Lesson 3 (biological control): conserve natural enemies. A flower strip and selective products keep them working for free.'],
    ['phi', 'Lesson 4 (consumer): respect the pre-harvest interval on the label so residues stay below the MRL.'],
    ['ppe', 'Lesson 4 (operator safety): wear the full PPE every time you spray.'],
    ['dose', 'Lesson 4: never apply more or less than the label states. Under-dosing breeds resistance; over-dosing wastes money and leaves residue.'],
    ['records', 'Lesson 4: keep records of every count, product, dose and date. Inspectors and buyers ask for them.'],
    ['profit', 'Lesson 4 (partial budget): compare what a control costs with the crop it saves. A higher yield is not always a higher profit.'],
    ['yield', 'Lesson 2: doing nothing is not IPM either. When counts pass the ET, act with the least-toxic control that works.'],
  ];
  const failing = TIPS.filter(([key]) => flags[key] === false);
  const tips = (failing.length ? failing : [
    ['next', 'Lesson 4 (planning): try a season with fewer sprays and more prevention, then compare the partial budget with this one.'],
    ['next2', 'Lesson 3: a flower strip set early in the season pays back through natural enemies and pollinators.'],
  ]).slice(0, 3).map(([key, text]) => ({ key, text }));

  const objectives = checkObjectives(farm);
  const challenges = evaluateChallenges(farm, { final: true }).map(({ id, name, text, stars, icon, done }) => ({ id, name, text, stars, icon, done }));
  return {
    score,
    breakdown: {
      version: IPM_FARM_VERSION,
      weeks: p.weeks,
      currency: p.currency,
      parts,
      stats: {
        health: round3(health),
        harvestValue: value,
        potential,
        spent: s.spent,
        profit,
        moneyLeft: s.money,
        budget: p.budget,
        enemies: round2(enemies),
        pollinators: round1(pollinators * 100),
        water: round1(s.water),
        soil: round1(s.soil),
        scoutingShare: round2(scouting),
        scouts: farm.log.filter((a) => a.action === ACTIONS.SCOUT).length,
        sprays: chem.length,
        nonChemical: d.filter((x) => x.category !== 'chemical').length,
        resistance: s.resistanceEvents,
        resurgences: s.resurgences,
        hints: s.hints,
        plotDaysAboveEil,
        fines: s.fines,
        inspection: s.inspection,
        planned: s.planned,
      },
      harvest,
      weekly,
      report,
      tips,
      objectives,
      // Optional challenges: stars only, never part of the score.
      challenges,
      stars: challenges.filter((c) => c.done).reduce((sum, c) => sum + c.stars, 0),
      starsMax: challenges.reduce((sum, c) => sum + c.stars, 0),
      decisions: d.slice(0, 300),
    },
  };
}

/**
 * Scores a submitted season. Answers: { log: [...], claimed?: { score } }.
 * The seed comes from the server's attempt, never from the answers. A log
 * that could not have been played, or a claimed score that differs from the
 * replay, is refused (score 0, breakdown.invalid).
 */
export function scoreIpmFarm(scenarioData, answers, seed) {
  const played = replayFarm(scenarioData, seed, answers?.log ?? []);
  if (!played.ok) return { score: 0, breakdown: { invalid: true, error: played.error } };
  const result = evaluateFarm(played.farm);
  // A season played on an older page (its log still names pests) was previewed under the
  // version 1 rules: its claim is not compared, and the replay alone decides the score.
  const legacy = Array.isArray(answers?.log) && answers.log.some((a) => a?.action === ACTIONS.DIAGNOSE);
  const claimed = legacy ? undefined : answers?.claimed;
  if (isObj(claimed) && claimed.score !== undefined && claimed.score !== result.score) {
    return { score: 0, breakdown: { invalid: true, error: `The season replays to ${result.score}, not the ${claimed.score} that was sent.` } };
  }
  // Challenges are decided by the replay; a claim that differs is refused like a wrong score.
  if (isObj(claimed) && claimed.challenges !== undefined) {
    const real = result.breakdown.challenges.filter((c) => c.done).map((c) => c.id).sort().join(',');
    const sent = Array.isArray(claimed.challenges) ? claimed.challenges.map(String).sort().join(',') : null;
    if (sent !== real) {
      return { score: 0, breakdown: { invalid: true, error: `The season replays to the challenges [${real || 'none'}], not [${sent ?? 'unreadable'}].` } };
    }
  }
  return result;
}

/**
 * The Control Options rows for one plot and tool: every option or product,
 * whether it applies, and why not. Used by the side panel.
 */
export function controlOptions(farm, plotId, tool) {
  const p = farm.params;
  const plot = farm.plots.find((x) => x.id === plotId) ?? null;
  if (tool === 'spray') {
    return p.products.map((id) => {
      const pr = PRODUCTS[id];
      const targets = plot ? pr.targets.filter((t) => plot.pests[t] !== undefined) : [];
      return { id, kind: 'product', name: `${pr.name} (${pr.group})`, product: pr, targets, cost: pr.cost };
    });
  }
  return p.options
    .filter((id) => OPTIONS[id].tool === tool)
    .map((id) => {
      const o = OPTIONS[id];
      const targets = o.scope === 'farm' || !plot ? o.targets : o.targets.filter((t) => plot.pests[t] !== undefined);
      return { id, kind: 'option', name: o.name, option: o, targets, cost: o.cost };
    });
}

/**
 * Checks a level's scenarioData.farm for the mission editor and the API.
 * Returns { errors: [{ path, message }], warnings: [...] }.
 */
export function validateFarmScenario(data) {
  const errors = [];
  const warnings = [];
  const err = (path, message) => errors.push({ path, message });
  const f = data?.farm;
  if (!isObj(f)) {
    err('farm', 'The farm settings are missing.');
    return { errors, warnings };
  }
  if (!Number.isInteger(f.weeks) || f.weeks < IPM_LIMITS.minWeeks || f.weeks > IPM_LIMITS.maxWeeks) err('farm.weeks', `The season must be ${IPM_LIMITS.minWeeks} to ${IPM_LIMITS.maxWeeks} whole weeks.`);
  if (typeof f.budget !== 'number' || !Number.isFinite(f.budget) || f.budget < 0 || f.budget > 10_000_000) err('farm.budget', 'The budget must be a number from 0 to 10,000,000.');
  if (!Array.isArray(f.plots) || f.plots.length === 0) err('farm.plots', 'Add at least one plot.');
  else if (f.plots.length > IPM_LIMITS.maxPlots) err('farm.plots', `At most ${IPM_LIMITS.maxPlots} plots.`);
  const ids = new Set();
  (Array.isArray(f.plots) ? f.plots : []).forEach((plot, i) => {
    const at = `farm.plots.${i}`;
    if (!isObj(plot)) return err(at, `Plot ${i + 1} is not readable.`);
    if (typeof plot.id !== 'string' || !/^[a-z0-9-]{1,24}$/i.test(plot.id)) err(`${at}.id`, `Plot ${i + 1} needs a short id (letters, digits, dashes).`);
    else if (ids.has(plot.id)) err(`${at}.id`, `Two plots share the id "${plot.id}".`);
    else ids.add(plot.id);
    if (!CROPS[plot.crop]) err(`${at}.crop`, `Plot ${i + 1}'s crop must be one of: ${Object.keys(CROPS).join(', ')}.`);
    if (typeof plot.name !== 'string' || !plot.name.trim() || plot.name.length > 40) err(`${at}.name`, `Plot ${i + 1} needs a name (up to 40 characters).`);
    const r = plot.rect;
    if (!Array.isArray(r) || r.length !== 4 || !r.every(Number.isInteger) || r[0] < 0 || r[1] < 0 || r[2] < 2 || r[3] < 2 || r[0] + r[2] > FARM_GRID.cols || r[1] + r[3] > FARM_GRID.rows) {
      err(`${at}.rect`, `Plot ${i + 1}'s rect [x, y, w, h] must fit the ${FARM_GRID.cols}×${FARM_GRID.rows} map (at least 2×2).`);
    }
    if (!Array.isArray(plot.pests) || plot.pests.length > IPM_LIMITS.maxPestsPerPlot) err(`${at}.pests`, `Plot ${i + 1} needs a list of up to ${IPM_LIMITS.maxPestsPerPlot} pests.`);
    else plot.pests.forEach((x, j) => {
      if (!isObj(x) || !PESTS[x.id]) err(`${at}.pests.${j}`, `Plot ${i + 1}, pest ${j + 1}: unknown pest (one of: ${Object.keys(PESTS).join(', ')}).`);
      else if (CROPS[plot.crop] && !pestOnCrop(x.id, plot.crop)) err(`${at}.pests.${j}`, `${PESTS[x.id].name} does not attack ${plot.crop}.`);
      if (isObj(x) && x.initial !== undefined && !(typeof x.initial === 'number' && x.initial >= 0 && x.initial <= 5)) err(`${at}.pests.${j}.initial`, 'The starting level is a share of the ET from 0 to 5.');
      if (isObj(x) && x.arrives !== undefined && !(Number.isInteger(x.arrives) && x.arrives >= 0)) err(`${at}.pests.${j}.arrives`, 'The arrival day must be a whole number from 0.');
    });
  });
  if (f.tools !== undefined && (!Array.isArray(f.tools) || f.tools.some((t) => !TOOLS.includes(t)))) err('farm.tools', `Tools must be from: ${TOOLS.join(', ')}.`);
  if (f.options !== undefined && (!Array.isArray(f.options) || f.options.some((o) => !OPTIONS[o]))) err('farm.options', 'One of the options is not in the rule book.');
  if (f.products !== undefined && (!Array.isArray(f.products) || f.products.some((o) => !PRODUCTS[o]))) err('farm.products', 'One of the products is not in the rule book.');
  if (f.objectives !== undefined && (!Array.isArray(f.objectives) || f.objectives.some((o) => !OBJECTIVES[o]))) err('farm.objectives', `Objectives must be from: ${Object.keys(OBJECTIVES).join(', ')}.`);
  if (f.challenges !== undefined) {
    if (!Array.isArray(f.challenges) || f.challenges.length > 6) err('farm.challenges', 'Challenges must be a list of up to 6.');
    else f.challenges.forEach((c, i) => {
      const id = typeof c === 'string' ? c : c?.id;
      if (!CHALLENGES[id]) err(`farm.challenges.${i}`, `Unknown challenge (one of: ${Object.keys(CHALLENGES).join(', ')}).`);
      if (isObj(c) && c.pct !== undefined && !(Number.isInteger(c.pct) && c.pct >= 5 && c.pct <= 95)) err(`farm.challenges.${i}.pct`, 'The share of the budget to keep must be a whole number from 5 to 95.');
    });
  }
  if (f.events !== undefined && !isObj(f.events)) err('farm.events', 'The events section is not readable.');
  if (Array.isArray(f.tools) && !f.tools.includes('scout')) warnings.push({ path: 'farm.tools', message: 'Without the Scout tool, students cannot see pest counts.' });
  if (Array.isArray(f.objectives) && (f.objectives.length < 3 || f.objectives.length > 4)) warnings.push({ path: 'farm.objectives', message: 'A level reads best with 3 or 4 objectives.' });
  return { errors, warnings };
}
