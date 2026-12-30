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
import { CONTROL_TEXT, PEST_TEXT, PRODUCT_TEXT } from '../../../utils/ipmFarmText.js';

// The words of the controls, sprays and pests live in the shared file, because a level may change them.
export { CONTROL_TEXT, PEST_TEXT, PRODUCT_TEXT };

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
