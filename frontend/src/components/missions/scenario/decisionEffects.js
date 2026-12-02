/*
 * What the scene acts out when a decision card is confirmed (about 2.5 s),
 * per Module 1 decision, keyed "{scenarioKey}:{decisionId}" (for example
 * "l1-s1:c1"). Each effect combines:
 *   props      animated pieces drawn over the scene (EffectLayer.jsx), each { type, ...options };
 *   particles  sparkles | leaves | coins | dust | rain | swarm (pest dots);
 *   light      bright | dim | warm; camera: push | shake;
 *   react      how the characters react: cheer | worry | think | jump;
 *   sound      the effect sound: sprout | spray | whoosh | buzz | click | gate;
 *   banner     the word shown in the display font.
 * Whether it ends well or badly comes from the decision's points (the best
 * choice ends in the bright happy state), never from this file, so the
 * scoring stays where it is. Decisions not listed here (edited or new
 * scenarios) use the effect of their kind (by the card's icon).
 */
export const DECISION_EFFECTS = {
  // Level 1 · the food shortage (village market)
  'l1-s1:c1': { kind: 'increase', banner: 'GROWING!', camera: 'push', light: 'bright', props: [{ type: 'tractor' }, { type: 'sprouts' }, { type: 'stallsFill' }], particles: 'sparkles', react: 'cheer', sound: 'sprout' },
  'l1-s1:c2': { kind: 'nothing', banner: 'NOT ENOUGH!', light: 'dim', props: [{ type: 'clock' }, { type: 'crowdGrow' }], particles: 'dust', react: 'worry', sound: 'click' },
  'l1-s1:c3': { kind: 'stop', banner: 'STOPPED', camera: 'shake', light: 'dim', props: [{ type: 'stopSign' }, { type: 'fieldShrink' }, { type: 'stallsEmpty' }, { type: 'crowdHungry' }], particles: 'dust', react: 'worry', sound: 'gate' },
  // Level 1 · 30% of the rice lost to pests
  'l1-s2:c1': { kind: 'expand', banner: 'SAME LOSSES', camera: 'shake', light: 'dim', props: [{ type: 'treesFall' }, { type: 'swarmGrow' }], particles: 'dust', react: 'worry', sound: 'whoosh' },
  'l1-s2:c2': { kind: 'control', banner: 'SAVED!', camera: 'push', light: 'bright', props: [{ type: 'shield' }, { type: 'swarmFlee' }, { type: 'sprouts', gold: true }], particles: 'sparkles', react: 'cheer', sound: 'sprout' },
  'l1-s2:c3': { kind: 'trade', banner: 'COSTLY', light: 'warm', props: [{ type: 'ship' }, { type: 'coinsAway' }], particles: 'coins', react: 'think', sound: 'whoosh' },
  // Level 2 · leaf spots on tomatoes
  'l2-s1:c1': { kind: 'nothing', banner: 'SPREADING!', light: 'dim', props: [{ type: 'mark', symbol: 'eye-off' }, { type: 'spotsSpread' }], particles: 'leaves', react: 'worry', sound: 'buzz' },
  'l2-s1:c2': { kind: 'monitor', banner: 'PROTECTED!', camera: 'push', light: 'bright', props: [{ type: 'magnifier' }, { type: 'sprayMist', gentle: true }, { type: 'spotsShrink' }], particles: 'sparkles', react: 'cheer', sound: 'spray' },
  'l2-s1:c3': { kind: 'stop', banner: 'TOO EARLY', light: 'warm', props: [{ type: 'basket' }, { type: 'coinsAway', few: true }], particles: 'leaves', react: 'think', sound: 'click' },
  // Level 2 · moldy corn in storage
  'l2-s2:c1': { kind: 'store', banner: 'SAFE & DRY!', camera: 'push', light: 'bright', props: [{ type: 'heatDry' }, { type: 'fan' }, { type: 'sacksClean' }], particles: 'sparkles', react: 'cheer', sound: 'whoosh' },
  'l2-s2:c2': { kind: 'trade', banner: 'UNSAFE!', light: 'dim', props: [{ type: 'truck' }, { type: 'mark', symbol: 'x' }], particles: 'dust', react: 'worry', sound: 'click' },
  'l2-s2:c3': { kind: 'mix', banner: 'IT SPREADS!', camera: 'shake', light: 'dim', props: [{ type: 'moldSpread' }], particles: 'dust', react: 'worry', sound: 'buzz' },
  // Level 3 · lady beetles on eggplant
  'l3-s1:c1': { kind: 'control', banner: 'OOPS!', camera: 'shake', light: 'dim', props: [{ type: 'sprayMist' }, { type: 'ladybugsFall' }, { type: 'swarmGrow', aphids: true }], particles: 'leaves', react: 'worry', sound: 'spray' },
  'l3-s1:c2': { kind: 'monitor', banner: 'FRIENDS!', camera: 'push', light: 'bright', props: [{ type: 'magnifier', bug: true }, { type: 'ladybugsIn' }, { type: 'swarmFlee', aphids: true }], particles: 'sparkles', react: 'cheer', sound: 'sprout' },
  'l3-s1:c3': { kind: 'hand', banner: 'WASTED TIME', light: 'warm', props: [{ type: 'handPick' }, { type: 'clock', small: true }], particles: 'leaves', react: 'think', sound: 'click' },
  // Level 3 · golden apple snails
  'l3-s2:c1': { kind: 'identify', banner: 'PESTS!', camera: 'push', light: 'bright', props: [{ type: 'mark', symbol: 'check' }, { type: 'snailsBucket' }, { type: 'sprouts' }], particles: 'sparkles', react: 'cheer', sound: 'sprout' },
  'l3-s2:c2': { kind: 'nothing', banner: 'OOPS!', camera: 'shake', light: 'dim', props: [{ type: 'mark', symbol: 'x' }, { type: 'snailsMore' }], particles: 'leaves', react: 'worry', sound: 'buzz' },
  'l3-s2:c3': { kind: 'question', banner: 'NOT QUITE', light: 'warm', props: [{ type: 'mark', symbol: 'help' }, { type: 'snailsMore', few: true }], particles: 'leaves', react: 'think', sound: 'click' },
  // Level 5 · wilting bananas
  'l5-s1:c1': { kind: 'expert', banner: 'DIAGNOSED!', camera: 'push', light: 'bright', props: [{ type: 'microscope' }, { type: 'mark', symbol: 'check', small: true }], particles: 'sparkles', react: 'cheer', sound: 'sprout' },
  'l5-s1:c2': { kind: 'expert', banner: 'WRONG EXPERT', light: 'warm', props: [{ type: 'bugLens' }, { type: 'mark', symbol: 'help', small: true }], particles: 'leaves', react: 'think', sound: 'click' },
  'l5-s1:c3': { kind: 'trade', banner: 'NOT YET', light: 'dim', props: [{ type: 'calculator' }, { type: 'coinsIn', few: true }], particles: 'leaves', react: 'think', sound: 'click' },
  // Level 5 · spraying every week
  'l5-s2:c1': { kind: 'train', banner: 'LEARNING!', camera: 'push', light: 'bright', props: [{ type: 'training' }, { type: 'birdsReturn' }], particles: 'sparkles', react: 'cheer', sound: 'sprout' },
  'l5-s2:c2': { kind: 'chem', banner: 'MORE SPRAY!', camera: 'shake', light: 'dim', props: [{ type: 'flask' }, { type: 'sprayMist' }], particles: 'dust', react: 'worry', sound: 'spray' },
  'l5-s2:c3': { kind: 'breed', banner: 'SLOW FIX', light: 'warm', props: [{ type: 'seedlings' }, { type: 'sprayMist', gentle: true }], particles: 'leaves', react: 'think', sound: 'sprout' },
};

/** Effects by kind, for decisions not listed above. */
export const KIND_EFFECTS = {
  increase: { props: [{ type: 'tractor' }, { type: 'sprouts' }], particles: 'sparkles', camera: 'push', sound: 'sprout' },
  expand: { props: [{ type: 'treesFall' }], particles: 'dust', camera: 'shake', sound: 'whoosh' },
  monitor: { props: [{ type: 'magnifier' }], particles: 'sparkles', camera: 'push', sound: 'click' },
  control: { props: [{ type: 'sprayMist' }, { type: 'swarmFlee' }], particles: 'sparkles', sound: 'spray' },
  biological: { props: [{ type: 'ladybugsIn' }, { type: 'swarmFlee', aphids: true }], particles: 'sparkles', sound: 'sprout' },
  nothing: { props: [{ type: 'clock' }, { type: 'swarmGrow' }], particles: 'dust', sound: 'buzz' },
  stop: { props: [{ type: 'stopSign' }], particles: 'dust', camera: 'shake', sound: 'gate' },
  train: { props: [{ type: 'training' }], particles: 'sparkles', sound: 'sprout' },
  store: { props: [{ type: 'heatDry' }, { type: 'sacksClean' }], particles: 'sparkles', sound: 'whoosh' },
  trade: { props: [{ type: 'coinsIn' }], particles: 'coins', sound: 'click' },
  expert: { props: [{ type: 'microscope' }], particles: 'sparkles', sound: 'click' },
  identify: { props: [{ type: 'mark', symbol: 'check' }], particles: 'sparkles', sound: 'click' },
  question: { props: [{ type: 'mark', symbol: 'help' }], particles: 'leaves', sound: 'click' },
};

const KIND_BY_ICON = {
  tractor: 'increase', sprout: 'increase', basket: 'stop', axe: 'expand',
  search: 'monitor', eye: 'monitor', microscope: 'expert', calculator: 'trade', flask: 'expert',
  spray: 'control', shield: 'control', hand: 'control', bug: 'biological',
  'eye-off': 'nothing', clock: 'nothing', x: 'nothing', layers: 'nothing',
  ban: 'stop', users: 'train', sun: 'store', coins: 'trade', ship: 'trade', check: 'identify', help: 'question',
};
export const kindOf = (choice) => KIND_BY_ICON[choice?.icon] ?? 'monitor';

/** The effect for a confirmed decision; `good` comes from the decision's points. */
export function effectFor(scenarioKey, choice, good) {
  const own = DECISION_EFFECTS[`${scenarioKey}:${choice?.id}`];
  const kind = own?.kind ?? kindOf(choice);
  const base = own ?? KIND_EFFECTS[kind] ?? KIND_EFFECTS.monitor;
  return {
    kind,
    camera: null,
    light: good ? 'bright' : 'dim',
    react: good ? 'cheer' : 'worry',
    sound: 'click',
    particles: good ? 'sparkles' : 'leaves',
    ...base,
    banner: own?.banner ?? (good ? 'GREAT CHOICE!' : 'OOPS!'),
    tone: good ? 'good' : 'bad',
    props: base.props ?? [],
  };
}
