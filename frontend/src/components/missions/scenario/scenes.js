/*
 * Module 1 scenes and how each scenario uses one.
 *
 * A scene is a stack of layers, back to front: [part, props]. Each layer is
 * drawn in code (sceneParts.jsx) unless an image file replaces it:
 *   frontend/public/images/scenes/module-1/{sceneId}/{layerName}.webp (or .png)
 * where layerName is the layer's `name` (or the part name). Image layers fill
 * the 16:9 stage like the drawn ones (cover, anchored at the bottom).
 *
 * music: the mood of the background music (files in /audio/module-1/music/{mood}.mp3,
 * generated otherwise); ambience: the looping background sound
 * (/audio/module-1/ambience/{type}.mp3, generated or silent otherwise).
 */
export const SCENES = {
  'village-market': {
    title: 'A crowded village market',
    music: 'curious', ambience: 'crowd', variants: ['day', 'sunset'],
    layers: [['sky'], ['clouds'], ['hills'], ['village', { huts: 4 }], ['ground', { color: '#d9c08a', y: 640 }], ['market'], ['crowd', { n: 14, y: 830 }], ['birds', { n: 3 }]],
  },
  'rice-pests': {
    title: 'Pests swarming a rice field',
    music: 'tense', ambience: 'insects', variants: ['cloudy', 'day'],
    layers: [['sky'], ['clouds'], ['hills'], ['village', { huts: 1, palms: true }], ['ground', { color: '#86c46a' }], ['rice', { flooded: false, rows: 5 }], ['bugs', { kind: 'planthopper', n: 14, more: 10, area: [120, 520, 1360, 320] }], ['bugs', { name: 'rats', kind: 'rat', n: 2, more: 2, area: [300, 820, 1000, 40], crawl: true }]],
  },
  'tomato-disease': {
    title: 'Leaf spots spreading in a tomato field',
    music: 'curious', ambience: 'birds', variants: ['day', 'sunset'],
    layers: [['sky'], ['clouds'], ['hills'], ['windmill', { x: 1420, y: 580 }], ['ground', { color: '#9ccd6e' }], ['garden', { fruit: 'tomato', spots: true, rows: 2 }], ['birds', { n: 2 }], ['foreground']],
  },
  storehouse: {
    title: 'Moldy corn in a humid storehouse',
    music: 'tense', ambience: 'rain', variants: ['cloudy'],
    layers: [['sky'], ['clouds'], ['hills'], ['ground', { color: '#a59a7a' }], ['storehouse', { mold: true }], ['bugs', { name: 'rats', kind: 'rat', n: 2, more: 3, area: [460, 840, 700, 30], crawl: true }], ['rain', { n: 36 }], ['foreground', { kind: 'mud' }]],
  },
  'eggplant-garden': {
    title: 'Lady beetles on eggplant leaves',
    music: 'calm', ambience: 'birds', variants: ['day'],
    layers: [['sky'], ['clouds'], ['hills'], ['village', { huts: 2 }], ['ground', { color: '#94cb6a' }], ['garden', { fruit: 'eggplant', rows: 2 }], ['bugs', { name: 'helpers', kind: 'ladybug', n: 7, more: 0, area: [160, 600, 1300, 160], pests: false, crawl: true }], ['bugs', { name: 'aphids', kind: 'aphid', n: 12, more: 8, area: [160, 590, 1300, 170] }], ['foreground']],
  },
  'snail-paddy': {
    title: 'Golden apple snails in a flooded paddy',
    music: 'tense', ambience: 'water', variants: ['sunset', 'day'],
    layers: [['sky'], ['clouds'], ['hills'], ['village', { huts: 1 }], ['rice', { flooded: true, rows: 3 }], ['bugs', { name: 'snails', kind: 'snail', n: 6, more: 5, area: [120, 700, 1360, 150], scale: 1.8, crawl: true }], ['birds', { n: 2 }]],
  },
  'banana-lab': {
    title: 'A field school beside a wilting banana farm',
    music: 'curious', ambience: 'wind', variants: ['day', 'cloudy'],
    layers: [['sky'], ['clouds'], ['hills'], ['ground', { color: '#8cc46a' }], ['banana', { wilt: true }], ['lab'], ['foreground']],
  },
  'farmers-meeting': {
    title: 'A farmers’ meeting in the village plaza',
    music: 'calm', ambience: 'crowd', variants: ['sunset', 'dusk'],
    layers: [['sky'], ['clouds'], ['hills'], ['village', { huts: 3 }], ['ground', { color: '#c9b07a', y: 640 }], ['board'], ['crowd', { n: 9, y: 820 }], ['fireflies', { n: 8 }]],
  },
  'corn-field': {
    title: 'Weeds choking a corn field',
    music: 'calm', ambience: 'wind', variants: ['day', 'sunset', 'cloudy'],
    layers: [['sky'], ['clouds'], ['hills'], ['windmill', { x: 240, y: 560 }], ['ground', { color: '#8fc56a' }], ['corn', { weeds: true }], ['birds', { n: 3 }], ['bugs', { name: 'moths', kind: 'moth', n: 6, more: 6, area: [200, 400, 1200, 250] }]],
  },
  'harvest-festival': {
    title: 'A full granary at harvest time',
    music: 'victory', ambience: 'birds', variants: ['day', 'sunset'],
    layers: [['sky'], ['clouds'], ['hills', { tone: 'gold' }], ['ground', { color: '#d9c25a' }], ['rice', { rows: 3 }], ['granary', { full: true }], ['crowd', { n: 10, y: 840, speech: false }], ['birds', { n: 3 }]],
  },
};

/** Scene, time of day, who speaks and who listens, per scenario: "l{level}-{scenarioId}". */
export const SCENARIO_SCENES = {
  'l1-s1': { scene: 'village-market', variant: 'day', speaker: 'mila', listener: 'nena', mood: 'worried' },
  'l1-s2': { scene: 'rice-pests', variant: 'cloudy', speaker: 'ramon', listener: 'mila', mood: 'worried' },
  'l2-s1': { scene: 'tomato-disease', variant: 'day', speaker: 'jun', listener: 'mila', mood: 'worried' },
  'l2-s2': { scene: 'storehouse', variant: 'cloudy', speaker: 'nena', listener: 'mila', mood: 'shocked' },
  'l3-s1': { scene: 'eggplant-garden', variant: 'day', speaker: 'jun', listener: 'mila', mood: 'thinking' },
  'l3-s2': { scene: 'snail-paddy', variant: 'sunset', speaker: 'ramon', listener: 'mila', mood: 'worried' },
  'l5-s1': { scene: 'banana-lab', variant: 'day', speaker: 'ramon', listener: 'mila', mood: 'thinking' },
  'l5-s2': { scene: 'farmers-meeting', variant: 'sunset', speaker: 'nena', listener: 'mila', mood: 'worried' },
};
/** Scenes for scenarios not listed above, by their sceneKey. */
const BY_SCENE_KEY = {
  'farm-cornfield': 'corn-field', 'rice-paddy': 'rice-pests', 'tomato-farm': 'tomato-disease', warehouse: 'storehouse',
  'eggplant-field': 'eggplant-garden', 'banana-farm': 'banana-lab', village: 'farmers-meeting',
};

export const scenarioKey = (levelNumber, scenarioId) => `l${levelNumber}-${scenarioId}`;

export function sceneFor(levelNumber, scenario) {
  const key = scenarioKey(levelNumber, scenario.id);
  const set = SCENARIO_SCENES[key];
  if (set) return { key, ...set };
  return { key, scene: BY_SCENE_KEY[scenario.sceneKey] ?? 'corn-field', variant: 'day', speaker: 'mila', listener: 'ramon', mood: 'thinking' };
}

/**
 * The prompt in 1 to 3 speech bubbles, split at sentence ends, wording
 * unchanged (joined back, the bubbles are exactly the prompt).
 */
export function splitBubbles(text, maxChars = 120) {
  const t = String(text ?? '').trim();
  if (t.length <= maxChars) return [t];
  const sentences = t.match(/[^.!?]+[.!?]+["”’)]*\s*|[^.!?]+$/g) ?? [t];
  const parts = [];
  let cur = '';
  for (const s of sentences) {
    if (cur && (cur + s).trim().length > maxChars && parts.length < 2) {
      parts.push(cur.trim());
      cur = s;
    } else cur += s;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

/*
 * HUD meters: VISUAL ONLY. They make the story feel alive; they are not the
 * score. The real score is computed by the server from the decision ids sent
 * (utils/scoring.js scoreDecisionMaking) and shown on the result screen.
 */
export const METERS = [
  { id: 'food', label: 'Food Supply', icon: 'basket' },
  { id: 'income', label: 'Farm Income', icon: 'coins' },
  { id: 'health', label: 'Crop Health', icon: 'sprout' },
];
export function meterDelta(points) {
  if (points >= 100) return { food: 18, income: 14, health: 20 };
  if (points >= 40) return { food: 4, income: 2, health: 4 };
  if (points > 0) return { food: -6, income: -6, health: -8 };
  return { food: -14, income: -12, health: -16 };
}
