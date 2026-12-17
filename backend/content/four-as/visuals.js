/**
 * Visual and game cards for the 4 A's Activity and Analysis steps ("Added
 * visuals to Activity and Analysis"). Each entry REPLACES one existing card
 * of a lesson and may REMOVE another one whose case it now covers, so a step
 * never has more cards than before. Only the lesson's own pictures are used.
 * Every card names its source anchor (a heading or figure of the lesson) and
 * an evidence quote from the lesson text; the terms on its cards are the
 * lesson's own words. Checked by scripts/check-lesson-4as.js and applied by
 * scripts/migrate-lesson-visuals.js.
 *
 * Match cards are built from two existing cards: each case is that card's
 * situation (its prompt without the question), each term is its right answer
 * in the lesson's words, and the explanation joins both explanations.
 *
 * Shape: { module, lesson, stage, replaces, removes?, card, confirm? }
 */
import module1 from './module-1.js';
import module2 from './module-2.js';
import module3 from './module-3.js';
import module4 from './module-4.js';
import module5 from './module-5.js';

const MODULES = { 1: module1, 2: module2, 3: module3, 4: module4, 5: module5 };
const cardOf = (module, lesson, stage, id) => MODULES[module].lessons.find((item) => item.lessonNumber === lesson)?.[stage]?.find((card) => card.id === id);
/** The situation of a choice card: its prompt without the closing question. */
const caseOf = (prompt) => prompt.replace(/\s*(Which|What|When|Why|How|Is it|Harm or help)[^.?]*\?\s*$/, '').trim();

/**
 * A match card from two Activity cards: [[cardId, term], [cardId, term]].
 * The first card is replaced, the second is removed (its case is in the game).
 */
function match(module, lesson, pairs, { picture = null, confirm = '' } = {}) {
  const cards = pairs.map(([id]) => cardOf(module, lesson, 'activity', id));
  const [first, second] = cards;
  if (!first || !second) return { module, lesson, stage: 'activity', replaces: pairs[0][0], removes: pairs[1][0], card: null };
  // The right side is in the other order, so the answer is not "straight across".
  const right = pairs.map(([id], index) => ({ id: `r${index + 1}`, text: caseOf(cards[index].prompt) })).reverse();
  return {
    module,
    lesson,
    stage: 'activity',
    replaces: first.id,
    removes: second.id,
    confirm,
    card: {
      id: `${first.id}m`,
      heading: 'Match each case to the right term',
      prompt: 'Tap a term, then tap the case it goes with.',
      kind: 'match',
      ...(picture ? { picture } : {}),
      left: pairs.map(([, term], index) => ({ id: `l${index + 1}`, text: term })),
      right,
      matchKey: pairs.map((_, index) => ({ left: `l${index + 1}`, right: `r${index + 1}` })),
      explanation: cards.map((card) => card.explanation).join(' '),
      sourceAnchor: first.sourceAnchor,
      answerEvidence: first.answerEvidence,
    },
  };
}

export default [
  // Module 1
  match(1, 1, [['a1', 'Stability'], ['a3', 'Availability']]),
  match(1, 2, [['a1', 'Biological'], ['a3', 'Cultural']]),
  match(1, 3, [['a1', 'Vertebrates'], ['a3', 'Weeds']]),
  match(1, 4, [['a1', 'Yield loss'], ['a3', 'Post-harvest losses']]),
  match(1, 5, [['a1', 'Entomology'], ['a3', 'Vertebrate pest management']]),

  // Module 2
  match(2, 1, [['a1', 'Abiotic cause'], ['a2', 'Disease caused by pathogens']]),
  {
    module: 2,
    lesson: 1,
    stage: 'analysis',
    replaces: 'n3',
    confirm: 'Spot it: every leaf spot on the photo counts as a right tap; please confirm the regions.',
    card: {
      id: 'n3s',
      heading: 'Spot the symptom on the photo',
      prompt: 'Look at the leaf. Tap one leaf spot.',
      kind: 'spot',
      picture: { assetId: 'asset_2_1_a', ratio: 1.5 },
      // The spot in the middle, and the spots at the top left, left and right edges.
      spotRegions: [
        { cx: 0.53, cy: 0.46, rx: 0.14, ry: 0.2 },
        { cx: 0.18, cy: 0.07, rx: 0.12, ry: 0.12 },
        { cx: 0.04, cy: 0.47, rx: 0.08, ry: 0.13 },
      ],
      explanation: 'The round brown spot is a symptom: the plant\'s reaction. The tiny dark dots of fungal growth on it are signs of the pathogen. Describe the symptoms with the correct terms, then look for signs with a hand lens (10x).',
      sourceAnchor: 'Telling a healthy plant from a diseased plant (figure: Symptoms and signs)',
      answerEvidence: 'Describe the symptoms with the correct terms, then look for signs with a hand lens (10x).',
    },
  },
  match(2, 2, [['a2', 'Wilting'], ['a3', 'Over-growth']]),
  match(2, 3, [['a1', 'Nematodes'], ['a3', 'Parasitic plants']]),
  match(2, 4, [['a1', 'Dissemination'], ['a3', 'Survival']]),
  {
    module: 2,
    lesson: 4,
    stage: 'analysis',
    replaces: 'n3',
    card: {
      id: 'n3o',
      heading: 'Put the disease cycle in order',
      prompt: 'Tap the stages of the disease cycle from first to last.',
      kind: 'order',
      steps: [
        { id: 's3', text: 'Infection' },
        { id: 's1', text: 'Inoculation' },
        { id: 's5', text: 'Dissemination' },
        { id: 's2', text: 'Penetration' },
        { id: 's4', text: 'Reproduction' },
      ],
      orderKey: ['s1', 's2', 's3', 's4', 's5'],
      explanation: 'Inoculum reaches the host (inoculation), the pathogen gets inside (penetration), sets up a parasitic relationship (infection), grows and makes new spores, cells or particles (reproduction), and these are carried to new hosts (dissemination). In polycyclic diseases these steps repeat within a season.',
      sourceAnchor: 'The disease cycle (figure: The disease cycle)',
      answerEvidence: 'Secondary cycles repeat steps 1 to 6 within a season in polycyclic diseases',
    },
  },
  match(2, 5, [['a1', 'Host factors'], ['a2', 'Environmental factors']], { picture: { assetId: 'asset_2_4_a', ratio: 1 } }),

  // Module 3
  match(3, 1, [['a2', 'Diplopoda'], ['a3', 'Spider mites']]),
  match(3, 2, [['a1', 'Chewing'], ['a3', 'Rasping-sucking']]),
  match(3, 3, [['a1', 'Coleoptera'], ['a3', 'Lepidoptera']]),
  match(3, 4, [['a1', 'Brown planthopper'], ['a3', 'Coconut rhinoceros beetle']]),

  // Module 4
  match(4, 1, [['a2', 'Water hyacinth'], ['a3', 'Cogon']]),
  match(4, 2, [['a1', 'Sedge'], ['a3', 'Broadleaf']]),
  match(4, 3, [['a1', 'Harmful effects'], ['a2', 'Beneficial effects']]),
  match(4, 4, [['a1', 'Water'], ['a2', 'Animals']]),
  match(4, 6, [['a1', 'Tillage'], ['a2', 'Selection pressure']]),
  match(4, 7, [['a1', 'Golden apple snail'], ['a3', 'Giant African snail']]),
  {
    module: 4,
    lesson: 7,
    stage: 'analysis',
    replaces: 'n2',
    card: {
      id: 'n2o',
      heading: 'Put the invasion stages in order',
      prompt: 'Tap the four stages of a biological invasion from first to last.',
      kind: 'order',
      steps: [
        { id: 's3', text: 'Establishment' },
        { id: 's1', text: 'Transport' },
        { id: 's4', text: 'Spread' },
        { id: 's2', text: 'Introduction' },
      ],
      orderKey: ['s1', 's2', 's3', 's4'],
      explanation: 'Biological invasion is usually described in four stages: transport, introduction, establishment and spread.',
      sourceAnchor: 'The stages of a biological invasion',
      answerEvidence: 'transport, introduction, establishment and spread',
    },
  },

  // Module 5
  match(5, 1, [['a1', 'Abiotic'], ['a2', 'Biotic']]),
  match(5, 2, [['a1', 'Pest control'], ['a3', 'Pest management']]),
  match(5, 3, [['a1', 'Biological'], ['a3', 'Physical and mechanical']]),
  match(5, 4, [['a1', 'Consumer utilization of the product'], ['a3', 'Conservation of the environment']]),
];
