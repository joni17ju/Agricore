/**
 * The in-game guide's lists, read from the shared rule book
 * (utils/ipmFarm.js) so the guide always matches the game. The easy words
 * for each pest, control and rule are in ipmText.js.
 */
import { OPTIONS, PESTS, PRODUCTS } from '../../../utils/ipmFarm.js';

/** What works against a pest, from the rule book. */
export function controlsFor(pestId) {
  const options = Object.entries(OPTIONS)
    .filter(([, o]) => o.targets.includes(pestId))
    .map(([id, o]) => ({ id, name: o.name, category: o.category }));
  const products = Object.entries(PRODUCTS)
    .filter(([, p]) => p.targets.includes(pestId))
    .map(([id, p]) => ({ id, name: `${p.name} (${p.group}, group ${p.moa})`, selective: p.selective }));
  return { options, products };
}

export const PEST_LIST = Object.entries(PESTS).map(([id, p]) => ({ id, ...p }));
