/**
 * What the land shows after an action or a day: the short animations, the
 * floating words ("Pests down", "Bees hurt"...) and the lasting marks
 * (polluted water, pale plots, resistance warnings...).
 *
 * Everything here is read from the farm's real numbers before and after the
 * change, never guessed: a bad picture appears only when the simulation
 * really applied that harm (water went down, helpers died, a pest became
 * resistant...), and a good one only when the numbers really improved. The
 * pictures never change the numbers. Pure functions: no DOM, so the tests
 * can check the mapping in Node.
 */
import { OPTIONS, PESTS, PRODUCTS } from '../../../utils/ipmFarm.js';

/** The numbers the pictures are read from. */
export function snapFarm(farm) {
  const s = farm.state;
  return {
    day: s.day,
    money: s.money,
    pollinators: s.pollinators,
    water: s.water,
    soil: s.soil,
    duckHarm: s.duckHarm,
    poisoned: s.poisoned,
    noPpe: s.noPpe,
    resurgences: s.resurgences,
    flowerStrip: s.flowerStrip,
    decisions: farm.decisions.length,
    plots: Object.fromEntries(farm.plots.map((x) => [x.id, {
      pests: { ...x.pests },
      total: Object.entries(x.pests).reduce((sum, [id, n]) => sum + n / PESTS[id].et, 0),
      enemies: x.enemies,
      wasps: x.wasps,
      health: x.health,
      ducks: x.ducksUntil >= s.day,
      effects: x.effects.length,
    }])),
  };
}

/** Effect words, their tone and the picture each one plays. */
export const EFFECT_INFO = {
  pestsDown: { tone: 'good', text: 'Pests down', anim: 'pestsDown' },
  helpersUp: { tone: 'good', text: 'Helpers up', anim: 'helpersUp' },
  protected: { tone: 'good', text: 'Protected', anim: 'sparkle' },
  soilUp: { tone: 'good', text: 'Soil better', anim: 'soilGlow' },
  waterClean: { tone: 'good', text: 'Water clean again', anim: 'waterClean' },
  bloom: { tone: 'good', text: 'Flowers bloom: helpers up', anim: 'helpersUp' },
  beesUp: { tone: 'good', text: 'Bees help the fruit', anim: 'coinsUp' },
  pricesUp: { tone: 'good', text: 'Prices up', anim: 'coinsUp' },
  helpersDown: { tone: 'bad', text: 'Helpers hurt', anim: 'helpersDown' },
  beesHurt: { tone: 'bad', text: 'Bees hurt', anim: 'beesHurt' },
  waterPolluted: { tone: 'bad', text: 'Water polluted', anim: 'waterPolluted' },
  beesLittle: { tone: 'bad', text: 'Bees: a little harm', anim: 'beesHurt' },
  waterLittle: { tone: 'bad', text: 'Water: a little pollution', anim: 'pulse' },
  soilHurt: { tone: 'bad', text: 'Soil hurt', anim: 'soilFade' },
  ducksHurt: { tone: 'bad', text: 'Ducks poisoned', anim: 'ducksHurt' },
  poisoned: { tone: 'bad', text: 'Sprayer poisoned', anim: 'pulse' },
  noGear: { tone: 'bad', text: 'No protective gear', anim: 'pulse' },
  resurgence: { tone: 'bad', text: 'Pests will come back stronger', anim: 'swarm' },
  resistance: { tone: 'bad', text: 'Pests resisted the spray', anim: 'resistGlow' },
  wasted: { tone: 'bad', text: 'Too early: money wasted', anim: 'money' },
  cropCut: { tone: 'info', text: 'A few plants removed', anim: 'pulse' },
};

/** Smaller changes are rounding, not harm. */
const HARM_EPS = 0.05;

const effect = (type, plot, extra = {}) => ({ type, plot: plot ?? 'farm', tone: EFFECT_INFO[type].tone, text: EFFECT_INFO[type].text, anim: EFFECT_INFO[type].anim, ...extra });

/** Whether a control decision came well before the action line (wasted money). */
export function wasEarly(decision) {
  if (!decision || OPTIONS[decision.option]?.preventive) return false;
  if (decision.category === 'chemical') return decision.ratio < 0.8;
  return decision.ratio < 0.25;
}

/**
 * The pictures for one action, from the farm before and after it.
 * `result` is the engine's answer (resisted pests for a spray).
 */
export function actionEffects(farm, before, after, action, result = {}) {
  const out = [];
  if (!action || !result.ok || result.ignored) return out;
  const plotIds = action.plot && action.plot !== 'farm' ? [action.plot] : Object.keys(after.plots);
  const kind = action.action;
  const isSpray = kind === 'spray';
  const broad = isSpray && !PRODUCTS[action.option]?.selective;

  if (isSpray) out.push({ type: 'mist', plot: action.plot, tone: broad ? 'bad' : 'info', anim: 'mist', broad, drift: false, text: null });

  for (const id of plotIds) {
    const b = before.plots[id];
    const a = after.plots[id];
    if (!a || !b) continue;
    if (b.total > 0.02 && a.total < b.total * 0.97) out.push(effect('pestsDown', id));
    if (a.enemies > b.enemies + 0.05 || a.wasps > b.wasps + 0.05 || (a.ducks && !b.ducks)) out.push(effect('helpersUp', id));
    if (a.enemies < b.enemies * 0.95 && b.enemies - a.enemies > 0.05) out.push(effect('helpersDown', id));
    if (a.health < b.health - 0.001) out.push(effect('cropCut', id));
    if (a.effects > b.effects && !out.some((e) => e.plot === id && e.type === 'pestsDown')) out.push(effect('protected', id));
  }
  const main = action.plot && action.plot !== 'farm' ? action.plot : 'farm';
  // Any real loss shows; a small one (a gentle spray) says so.
  const bees = before.pollinators - after.pollinators;
  const water = before.water - after.water;
  if (bees > HARM_EPS) out.push(effect(bees >= 2 ? 'beesHurt' : 'beesLittle', main, { kindOf: 'beesHurt' }));
  if (water > HARM_EPS) out.push(effect(water >= 2 ? 'waterPolluted' : 'waterLittle', main, { kindOf: 'waterPolluted' }));
  if (after.soil < before.soil - HARM_EPS) out.push(effect('soilHurt', main));
  if (after.soil > before.soil + HARM_EPS) out.push(effect('soilUp', main));
  if (after.duckHarm > before.duckHarm) out.push(effect('ducksHurt', main));
  if (after.poisoned > before.poisoned) out.push(effect('poisoned', main));
  else if (after.noPpe > before.noPpe) out.push(effect('noGear', main));
  if (after.resurgences > before.resurgences) out.push(effect('resurgence', main));
  if (Array.isArray(result.resisted) && result.resisted.length) out.push(effect('resistance', main, { pests: result.resisted.slice() }));
  if (after.decisions > before.decisions && wasEarly(farm.decisions[after.decisions - 1])) out.push(effect('wasted', main));
  // The spray mist drifts past the plot only when it really polluted the water or hurt the bees.
  const mist = out.find((e) => e.type === 'mist');
  if (mist) mist.drift = out.some((e) => e.type === 'waterPolluted' || e.type === 'beesHurt');
  return out;
}

/** The pictures for the day that just ended: things that changed by themselves. */
export function dayEffects(farm, before, after) {
  const out = [];
  if (before.water < 80 && after.water >= 80) out.push(effect('waterClean', 'farm'));
  if (after.flowerStrip >= 0 && after.day - after.flowerStrip === 14) out.push(effect('bloom', 'farm'));
  return out;
}

/** The pictures for an engine message (events). */
export function messageEffects(message) {
  if (message.kind === 'drift') {
    return (message.plots ?? []).flatMap((id) => [effect('helpersDown', id), { type: 'mist', plot: id, tone: 'bad', anim: 'mist', broad: true, drift: true, text: null }]).concat(effect('beesHurt', 'farm'));
  }
  if (message.kind === 'market' && /up/.test(message.text)) return [effect('pricesUp', 'farm')];
  if (message.kind === 'pollinators' && message.tone === 'ok') return [effect('beesUp', 'farm')];
  return [];
}

/**
 * The lasting look of the land, from the farm as it is now:
 *   pollution  0 (clean) to 1 (dark water), until the water recovers
 *   soilFade   0 to 1, as the soil score falls
 *   plots[id]  { pale 0–1 (weak crops), lush (healthy, few pests), helpers
 *              (many helpful insects), resistant (the last spray type used on
 *              one of its pests no longer works: until the type is changed) }
 */
export function landState(farm) {
  const s = farm.state;
  const cap = farm.params.enemies.cap;
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const plots = {};
  for (const x of farm.plots) {
    const pressure = farm.pressureOf(x);
    const resistant = Object.keys(x.pests).some((t) => s.chemStreak[t] && s.resistance[`${t}:${s.chemStreak[t].moa}`]);
    plots[x.id] = {
      pale: clamp01((0.8 - x.health) / 0.35),
      lush: x.health >= 0.93 && pressure < 0.6,
      helpers: x.enemies / cap >= 0.6,
      resistant,
    };
  }
  return { pollution: clamp01((85 - s.water) / 35), soilFade: clamp01((62 - s.soil) / 30), plots };
}
