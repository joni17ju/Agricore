/**
 * The in-game "Pest and Beneficial guide": short notes drawn from the Module 5
 * lessons (diagnosis, IPM concepts, strategies and planning). Pest names,
 * symptoms, signs and thresholds come from the shared rule book
 * (utils/ipmFarm.js) so the guide always matches the game.
 */
import { OPTIONS, PESTS, PRODUCTS } from '../../../utils/ipmFarm.js';

export const FEEDING_NOTES = {
  boring: 'Boring (Lesson 1): entry or exit holes, frass, wilting shoots, dead central shoots.',
  chewing: 'Chewing (Lesson 1): holes, ragged edges, cut seedlings, frass.',
  'piercing-sucking': 'Piercing-sucking (Lesson 1): yellowing, curling, stunting, hopperburn, honeydew with sooty mould.',
};

/** The IPM rules the game scores, in the lessons' words. */
export const IPM_RULES = [
  { title: 'Diagnose first', text: 'Control chosen without proper identification wastes time and money (Lesson 1). Scout, then name the pest from its symptoms and signs.' },
  { title: 'Monitor', text: 'Scout every plot on a regular schedule and record the counts (Lesson 2, the IPM decision cycle).' },
  { title: 'Act at the threshold', text: 'The action threshold (ET) sits below the economic injury level (EIL), so control has time to work. Below the ET, control costs more than it saves (Lesson 2).' },
  { title: 'Prevention, then the pyramid', text: 'Prevention first, then cultural, mechanical and biological controls; selective chemicals only when needed (Lesson 3).' },
  { title: 'Protect natural enemies', text: 'Broad-spectrum sprays kill spiders, lady beetles, wasps and bees, and pests come back stronger (resurgence) (Lesson 2).' },
  { title: 'Rotate modes of action', text: 'The same mode of action used again and again selects resistant pests (Lesson 2). Change group between sprays.' },
  { title: 'The four considerations', text: 'A plan must work for the consumer (PHI, residues), the environment, the operator\'s safety (PPE, label dose) and profit (Lesson 4).' },
];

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

/** Candidate names for an unknown pest on a crop: the crop's own pests plus look-alikes from other crops. */
export function diagnosisChoices(crop) {
  const own = PEST_LIST.filter((p) => p.crops.includes(crop));
  const others = PEST_LIST.filter((p) => !p.crops.includes(crop)).slice(0, 2);
  return [...own, ...others].sort((a, b) => a.name.localeCompare(b.name));
}

export const CATEGORY_LABEL = {
  cultural: 'Cultural',
  mechanical: 'Mechanical',
  biological: 'Biological',
  chemical: 'Chemical',
  regulatory: 'Regulatory',
  monitoring: 'Monitoring',
};
