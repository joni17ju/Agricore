/**
 * Easy words for the IPM Farm Manager: every tool, control option, spray and
 * pest, written for first-year students (short sentences, the lesson term
 * kept in brackets where it matters). The numbers and rules stay in the
 * shared rule book (utils/ipmFarm.js); this file only says them simply.
 *
 * Each control option has:
 *   icon     the pixel icon (PixelIcon.jsx)
 *   kind     prevent | trap | helpers | chemical (the coloured badge)
 *   safety   good | careful | risky, for helpful insects and the environment
 *   does     "What it does"
 *   goodFor  "Good for"
 *   watch    "Watch out"
 */
import { OPTIONS, PRODUCTS } from '../../../utils/ipmFarm.js';

/** The toolbar: label, icon and the tooltip (same words as the Guide). */
export const TOOL_TEXT = {
  scout: { label: 'Scout', short: 'Scout', icon: 'scout', tip: 'Count the pests on a plot. Always do this first.' },
  practice: { label: 'Practice', short: 'Practice', icon: 'practice', tip: 'Farm habits that stop pests early, like clean fields and good water.' },
  trap: { label: 'Traps', short: 'Traps', icon: 'trap', tip: 'Catch or pick off pests by hand, with traps or nets.' },
  bio: { label: 'Helpers', short: 'Helpers', icon: 'bio', tip: 'Bring in living helpers, like wasps, ladybugs and ducks, or natural sprays.' },
  spray: { label: 'Spray', short: 'Spray', icon: 'spray', tip: 'Chemical spray. Use it last, with full protective gear.' },
  clear: { label: 'Clear', short: 'Clear', icon: 'clear', tip: 'Pull out sick plants and clear weeds where pests hide.' },
  plan: { label: 'Season Plan', short: 'Plan', icon: 'plan', tip: 'Choose prevention before day 1 ends.' },
  guide: { label: 'Guide', short: 'Guide', icon: 'guide', tip: 'Pests, helpers and every control, in easy words.' },
};

/** The four kinds of control, as coloured badges (with words, never colour alone). */
export const KIND = {
  prevent: { label: 'Prevent', icon: 'shield' },
  trap: { label: 'Trap', icon: 'trap' },
  helpers: { label: 'Helpers', icon: 'bio' },
  chemical: { label: 'Chemical', icon: 'spray' },
};

/** Safety for helpful insects and the environment: a leaf, a warning or a skull-free X. */
export const SAFETY = {
  good: { label: 'Good', long: 'Safe for helpers and nature', icon: 'leaf' },
  careful: { label: 'Careful', long: 'Some harm to helpers or nature', icon: 'alert' },
  risky: { label: 'Risky', long: 'Kills helpers and bees, pollutes water', icon: 'x-circle' },
};

/** Column headings: friendly words, the lesson term in brackets. */
export const HEADINGS = {
  option: 'Option',
  targets: 'Works on',
  cost: 'Cost',
  what: 'What it does',
  helpers: 'Harm to helpful insects (beneficials)',
  resistance: 'Pests may stop dying (resistance risk)',
  line: 'Action line (ET)',
  loss: 'Money-loss line (EIL)',
};

export const CONTROL_TEXT = {
  // ── Season Plan ──
  resistantVariety: { icon: 'seedShield', kind: 'prevent', safety: 'good', name: 'Strong seed variety',
    does: 'Plants that pests find hard to eat.', goodFor: 'Hoppers, borers, armyworms, aphids.', watch: 'Costs more. Choose it before day 1.' },
  rotation: { icon: 'rotation', kind: 'prevent', safety: 'good', name: 'Crop rotation',
    does: 'A different crop came before, so fewer pests wait here.', goodFor: 'Half as many borers, armyworms and snails.', watch: 'Only works if set before day 1.' },
  spacing: { icon: 'spacing', kind: 'prevent', safety: 'good', name: 'Good spacing',
    does: 'Air and sun reach the base of the plants.', goodFor: 'Hoppers and aphids grow slower.', watch: 'A small effect on its own.' },
  balancedFertilizer: { icon: 'fertilizer', kind: 'prevent', safety: 'good', name: 'Balanced fertilizer',
    does: 'Feeds plants without too much nitrogen.', goodFor: 'Fewer sap-sucking pests. Better soil too.', watch: 'Covers the whole farm, so it costs more.' },
  certifiedSeed: { icon: 'seedCheck', kind: 'prevent', safety: 'good', name: 'Clean, certified seed',
    does: 'Seed and seedlings with no pests hiding in them.', goodFor: 'A smaller start for every pest.', watch: 'Only helps at the start of the season.' },
  recordBook: { icon: 'notebook', kind: 'prevent', safety: 'good', name: 'Field record book',
    does: 'Write down every count, spray and date.', goodFor: 'Inspectors and buyers. Free.', watch: 'Does not kill pests by itself.' },
  // ── Practice ──
  sanitation: { icon: 'cleanTools', kind: 'prevent', safety: 'good', name: 'Clean the field',
    does: 'Removes stubble, fallen fruit and old crop where pests hide.', goodFor: 'Borers and armyworms. Fewer come back for 3 weeks.', watch: 'Removes only some of the pests now.' },
  waterManagement: { icon: 'water', kind: 'prevent', safety: 'good', name: 'Drain, then shallow water',
    does: 'Drains the rice paddy for a while.', goodFor: 'Snails get stranded. Hoppers grow slower.', watch: 'Rice only. Lasts 2 weeks.' },
  flowerStrip: { icon: 'flowers', kind: 'helpers', safety: 'good', name: 'Flower strip for helpers',
    does: 'Flowers give food and shelter to helpful insects.', goodFor: 'More spiders, wasps and bees all season.', watch: 'Takes about 2 weeks to bloom. Costly.' },
  // ── Traps ──
  handpick: { icon: 'hand', kind: 'trap', safety: 'good', name: 'Hand-pick pests',
    does: 'Pick off snails, caterpillars and egg masses by hand.', goodFor: 'Snails, armyworms, borers. Safe for helpers.', watch: 'Hard work. Removes some, not all.' },
  pheromoneTrap: { icon: 'pheromone', kind: 'trap', safety: 'good', name: 'Scent trap (pheromone)',
    does: 'A smell lure catches male moths for 4 weeks.', goodFor: 'Borer and armyworm moths. Fewer eggs.', watch: 'Works slowly. Set it early.' },
  stickyTrap: { icon: 'stickyTrap', kind: 'trap', safety: 'good', name: 'Yellow sticky trap',
    does: 'Yellow cards catch flying aphids for 3 weeks.', goodFor: 'Aphids on tomato and eggplant.', watch: 'Works slowly. Vegetables only.' },
  lightTrap: { icon: 'lightTrap', kind: 'trap', safety: 'careful', name: 'Light trap (whole farm)',
    does: 'A lamp catches night-flying moths on every plot.', goodFor: 'Stem borer and armyworm moths.', watch: 'Also catches a few helpful insects.' },
  insectNet: { icon: 'net', kind: 'trap', safety: 'good', name: 'Insect net',
    does: 'A fine net keeps moths and aphids out.', goodFor: 'Fruit borers and aphids, all season.', watch: 'Costly. Vegetables only.' },
  // ── Helpers ──
  trichogramma: { icon: 'wasp', kind: 'helpers', safety: 'good', name: 'Release tiny wasps',
    does: 'Tiny wasps (Trichogramma) destroy moth eggs for 3 weeks.', goodFor: 'Borers and armyworms.', watch: 'Do not use strong sprays after releasing.' },
  releasePredators: { icon: 'ladybug', kind: 'helpers', safety: 'good', name: 'Release ladybugs',
    does: 'Adds ladybugs and earwigs that eat pests.', goodFor: 'Aphids, hoppers and armyworms.', watch: 'Strong sprays kill them too.' },
  ducks: { icon: 'duck', kind: 'helpers', safety: 'good', name: 'Ducks in the paddy',
    does: 'Ducks eat snails and hoppers for 4 weeks.', goodFor: 'Snails and hoppers in rice.', watch: 'Never spray while the ducks are in.' },
  bt: { icon: 'bt', kind: 'helpers', safety: 'good', name: 'Bt natural spray',
    does: 'A natural germ (Bt) that kills caterpillars only.', goodFor: 'Armyworms and borers. Safe for bees.', watch: 'Rain washes half of it off.' },
  metarhizium: { icon: 'fungus', kind: 'helpers', safety: 'good', name: 'Fungus spray (Metarhizium)',
    does: 'A natural fungus that makes hoppers and aphids sick.', goodFor: 'Hoppers and aphids.', watch: 'Works on sap-suckers only.' },
  // ── Clear ──
  rogue: { icon: 'removePlant', kind: 'prevent', safety: 'good', name: 'Remove sick plants',
    does: 'Cut out wilted shoots and bored fruit, then destroy them.', goodFor: 'Borers, armyworms and aphids.', watch: 'You lose a few plants.' },
  clearWeeds: { icon: 'weeds', kind: 'prevent', safety: 'good', name: 'Clear weeds',
    does: 'Clears weeds and old plants around the plot.', goodFor: 'Fewer pests move in for 3 weeks.', watch: 'Does not kill pests already there.' },
};

/** Sprays: selective ones are "Careful", broad-spectrum ones are "Risky". */
export const PRODUCT_TEXT = {
  diamide: { does: 'Kills most borers and caterpillars.', goodFor: 'Borers and armyworms. Gentle on helpers.', watch: 'Costly. Wait 3 days before harvest.' },
  spinetoram: { does: 'Kills most caterpillars and borers.', goodFor: 'Armyworms and borers.', watch: 'Some harm to bees. Wait 7 days before harvest.' },
  pymetrozine: { does: 'Stops hoppers and aphids from feeding.', goodFor: 'Hoppers and aphids. Gentle on helpers.', watch: 'Wait 7 days before harvest.' },
  flonicamid: { does: 'Stops aphids and hoppers from feeding.', goodFor: 'Aphids and hoppers. Gentle on helpers.', watch: 'Wait 7 days before harvest.' },
  cypermethrin: { does: 'A strong spray (broad-spectrum) that kills almost every insect.', goodFor: 'Cheap and quick.', watch: 'Kills helpers and bees. Hoppers come back stronger.' },
  chlorpyrifos: { does: 'A strong, toxic spray (broad-spectrum).', goodFor: 'Cheap and quick.', watch: 'Very toxic to people, bees and water. Wait 14 days.' },
  niclosamide: { does: 'A strong snail poison (molluscicide).', goodFor: 'Golden apple snails.', watch: 'Pollutes water badly. Harms frogs and fish.' },
};

/** The icon, kind, safety and three lines for any Control Options row. */
export function controlInfo(row) {
  if (row.kind === 'product') {
    const p = row.product ?? PRODUCTS[row.id];
    const t = PRODUCT_TEXT[row.id] ?? {};
    return {
      icon: !p.selective ? (row.id === 'niclosamide' ? 'snailBait' : 'sprayBroad') : 'spraySelective',
      kind: 'chemical',
      safety: p.selective ? 'careful' : 'risky',
      name: `${p.name}${p.selective ? '' : ' (strong)'}`,
      group: `Spray type (mode of action) ${p.moa}`,
      does: t.does ?? '',
      goodFor: t.goodFor ?? '',
      watch: t.watch ?? '',
    };
  }
  const t = CONTROL_TEXT[row.id];
  const o = row.option ?? OPTIONS[row.id];
  return t ? { ...t } : { icon: 'practice', kind: 'prevent', safety: 'good', name: o?.name ?? row.id, does: o?.text ?? '', goodFor: '', watch: '' };
}

/** Pests in easy words: what it is, what it eats, the signs to look for. */
export const PEST_TEXT = {
  stemBorer: { what: 'A moth whose caterpillars live inside rice stems.', eats: 'The inside of the stem, so the middle shoot dies.', signs: 'Dead middle shoots, white empty grain heads, tiny holes at the stem base.' },
  planthopper: { what: 'A small brown hopper that sucks rice sap.', eats: 'Sap at the base of the plant.', signs: 'Yellow, then brown dry patches (hopperburn). Hoppers crowd at the stem base.' },
  snail: { what: 'A big snail that lives in flooded paddies.', eats: 'Young rice seedlings.', signs: 'Missing or cut seedlings. Pink egg clusters on stems.' },
  armyworm: { what: 'A caterpillar of a moth, with a "Y" on its head.', eats: 'Corn leaves inside the whorl.', signs: 'Ragged holes in leaves. Sawdust-like droppings in the whorl.' },
  efsb: { what: 'A moth whose pink caterpillars bore into eggplant.', eats: 'Shoot tips and fruits from the inside.', signs: 'Drooping shoot tips. Holes in fruit plugged with droppings.' },
  aphid: { what: 'Tiny soft insects that live in groups.', eats: 'Sap under the leaves.', signs: 'Curled yellow leaves. Sticky honeydew and ants.' },
};

/** Helpers (beneficials) in easy words. */
export const HELPER_TEXT = {
  spiders: { sprite: 'spider', name: 'Spiders and ladybugs', text: 'They hunt pests for free. Strong sprays kill them.' },
  wasps: { sprite: 'wasp', name: 'Tiny wasps (Trichogramma)', text: 'They lay their eggs in moth eggs, so no caterpillar hatches.' },
  ducks: { sprite: 'duck', name: 'Ducks', text: 'They eat snails and hoppers in flooded rice. Sprays poison them.' },
  frogs: { sprite: 'frog', name: 'Frogs', text: 'They eat insects near water. They need clean water.' },
  pollinators: { sprite: 'bee', name: 'Bees', text: 'They help eggplant and tomato make fruit. Strong sprays kill them.' },
};

/** The IPM rules of the game, short and simple. */
export const EASY_RULES = [
  { icon: 'scout', title: 'Look first', text: 'Scout a plot to see which pests are there and how many.' },
  { icon: 'target', title: 'Wait for the action line', text: 'Act when a count reaches the action line (ET). Below it, control costs more than it saves.' },
  { icon: 'shield', title: 'Prevent, then trap, then helpers', text: 'Use prevention, traps and helpers before any spray.' },
  { icon: 'spray', title: 'Spray last', text: 'If you must spray, pick a gentle (selective) one, the label dose and full gear.' },
  { icon: 'rotation', title: 'Change spray types', text: 'The same spray type again and again makes pests stop dying (resistance).' },
  { icon: 'ladybug', title: 'Protect your helpers', text: 'Strong (broad-spectrum) sprays kill helpers, and pests come back stronger (resurgence).' },
  { icon: 'ppe', title: 'Four things to check', text: 'Safe food (wait days), nature, the sprayer\'s safety (gear) and profit.' },
];

/** The map key: what the lasting marks on the land mean, in easy words. */
export const MAP_KEY = [
  { icon: 'lush', text: 'Bright green sparkles: healthy crops' },
  { icon: 'pale', text: 'Pale plot: weak crops' },
  { icon: 'ladybug', text: 'Ladybugs and spiders: helpers at work' },
  { icon: 'resist', text: 'Red warning: pests resist that spray. Switch spray type.' },
  { icon: 'pollution', text: 'Dark pond and sick fish: polluted water. It clears slowly.' },
  { icon: 'bee', text: 'Bees: pollinators visiting your vegetables' },
];
