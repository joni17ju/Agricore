/**
 * The suggested Activity practice of every lesson: the type that fits what the
 * lesson teaches (docs/improve-2027-01.md, section 5), and its cards. Every
 * item names the words of the lesson it comes from; the script
 * scripts/suggest-activity-types.js checks them and makes drafts only.
 */
import { seededShuffle } from '../utils/photoLabelling.js';

const slug = (index) => String.fromCharCode(97 + index);
const evidence = (quotes) => [...new Set(quotes)].join('\n');
const base = (id, heading, prompt, explanation, source) => ({ id, heading, prompt, explanation, sourceAnchor: source, feedbackCorrect: 'Correct! Nice work.' });

/** The same mixed order every time (from the prompt), so the stored list does not give the answer. */
function mixed(list, seedText) {
  const seed = [...seedText].reduce((sum, letter) => (sum * 31 + letter.codePointAt(0)) >>> 0, 7);
  return seededShuffle(list, seed);
}

/** groups: [[label, [[card, quote], ...]], ...] */
function sort(id, heading, prompt, source, groups, explanation) {
  const cards = mixed(groups.flatMap(([, items], group) => items.map((item) => ({ group, item }))), prompt);
  return {
    ...base(id, heading, prompt, explanation, source),
    kind: 'sort',
    groups: groups.map(([label], g) => ({ id: `g${g + 1}`, label })),
    cards: cards.map(({ item }, i) => ({ id: `c${i + 1}`, text: item[0] })),
    sortKey: cards.map(({ group }, i) => ({ card: `c${i + 1}`, group: `g${group + 1}` })),
    answerEvidence: evidence(cards.map(({ item }) => item[1])),
  };
}

/** steps: [[step, quote], ...] in the right order. Stored in another order; the key holds the right one. */
function order(id, heading, prompt, source, steps, explanation) {
  const made = steps.map(([text], i) => ({ id: `s${slug(i)}`, text }));
  const shown = mixed(made, prompt);
  // Never the right order by chance.
  if (shown.every((step, i) => step === made[i])) shown.reverse();
  return {
    ...base(id, heading, prompt, explanation, source),
    kind: 'order',
    steps: shown,
    orderKey: made.map((step) => step.id),
    answerEvidence: evidence(steps.map(([, quote]) => quote)),
  };
}

/** pairs: [[term, meaning, quote], ...] */
function match(id, heading, prompt, source, pairs, explanation) {
  return {
    ...base(id, heading, prompt, explanation, source),
    kind: 'match',
    left: pairs.map(([term], i) => ({ id: `l${i + 1}`, text: term })),
    right: pairs.map(([, meaning], i) => ({ id: `r${i + 1}`, text: meaning })),
    matchKey: pairs.map((_, i) => ({ left: `l${i + 1}`, right: `r${i + 1}` })),
    answerEvidence: evidence(pairs.map(([, , quote]) => quote)),
  };
}

/** One True or False card. */
function idea(id, statement, isTrue, source, quote, explanation) {
  return {
    ...base(id, 'Right or wrong?', statement, explanation, source),
    type: 'choice',
    options: [{ id: 'true', text: 'True' }, { id: 'false', text: 'False' }],
    correctOptionId: isTrue ? 'true' : 'false',
    answerEvidence: quote,
  };
}

/** The names students and teachers see for each type used here. */
export const TYPE_NAMES = Object.freeze({ sort: 'Sort into groups', order: 'Put in order', match: 'Match the pairs', 'true-false': 'True or False' });

/** Title and opening text of each type. The cards show their own line on how to tap. */
export const TYPE_TEXTS = Object.freeze({
  sort: { title: 'Sort into groups', intro: 'Let us warm up. Put each card in the group where it belongs. You can try again if you miss.' },
  order: { title: 'Put in order', intro: 'Let us warm up. Put the steps in the right order. You can try again if you miss.' },
  match: { title: 'Match the pairs', intro: 'Let us warm up. Connect each word to its partner. You can try again if you miss.' },
  'true-false': { title: 'True or False', intro: 'Let us warm up. Read each idea. Is it right or wrong? You can try again if you miss.' },
});

/** [module, lesson, title, type, reason, cards] */
export const ACTIVITIES = [
  {
    module: 1, lesson: 1, title: 'World Population and Food Supply', type: 'true-false',
    reason: 'The lesson corrects common ideas about food supply and pests, so students judge ideas.',
    questions: [
      idea('w1', 'Pest outbreaks can cause sudden food shortages.', true, 'Four dimensions of food security', 'Pest outbreaks and epidemics cause sudden shortfalls', 'Pest outbreaks and epidemics cause sudden shortfalls, so the food supply is not stable.'),
      idea('w2', 'A crop with high yield potential does well even when nobody protects it.', false, 'Closing the food gap: the options', 'Higher yield potential only pays off if the crop is protected', 'Higher yield potential only pays off if the crop is protected.'),
      idea('w3', 'Insects, rodents and moulds in storage are a major cause of loss after harvest.', true, 'Closing the food gap: the options', 'Storage pests (insects, rodents, moulds) are a major source of post-harvest loss', 'Storage pests are a major source of post-harvest loss.'),
      idea('w4', 'Pests and diseases never change how safe food is.', false, 'Four dimensions of food security', 'contaminate food (e.g., with fungal toxins)', 'Pests and diseases can lower the quality of food and can put fungal toxins in it.'),
    ],
  },
  {
    module: 1, lesson: 2, title: 'Role of Crop Protection', type: 'sort',
    reason: 'The lesson puts control methods into strategies, so students sort examples into groups.',
    questions: [
      sort('w1', 'Which strategy is it?', 'Put each example in its crop protection strategy.', 'Strategy of crop protection', [
        ['Cultural', [['Crop rotation', 'Crop rotation, field sanitation, planting date'], ['Field sanitation', 'Crop rotation, field sanitation, planting date']]],
        ['Biological', [['Predators', 'Predators, parasitoids, beneficial microbes'], ['Helpful microbes', 'Predators, parasitoids, beneficial microbes']]],
        ['Physical and mechanical', [['Hand weeding', 'Hand weeding, traps, nets, heat treatment'], ['Nets', 'Hand weeding, traps, nets, heat treatment']]],
      ], 'Cultural methods make the farm less suitable for pests. Biological methods use living things. Physical methods remove, block or kill pests directly.'),
    ],
  },
  {
    module: 1, lesson: 3, title: 'Definition of Pests', type: 'true-false',
    reason: 'What counts as a pest is often misunderstood, so students judge right and wrong ideas.',
    questions: [
      idea('w1', 'A pest can be an animal, a pathogen or a plant.', true, 'Definition of pest', 'any organism (animal, pathogen or plant)', 'A pest is any organism (animal, pathogen or plant) that interferes with crops.'),
      idea('w2', 'A species that is a pest in one place is a pest everywhere and at all times.', false, 'Characteristics of pests', 'a status defined by time, place, population, and human valuation', 'Being a pest is a status. It depends on the time, the place, the number of pests and what people value.'),
      idea('w3', 'Preventing a pest problem works better than curing it.', true, 'Characteristics of pests', 'prevention is far more effective than cure', 'Prevention is far more effective than cure.'),
      idea('w4', 'A potential pest is already causing great damage today.', false, 'Pest status: not every pest matters equally', 'Potential pests are present but harmless under current practice', 'Potential pests are present but harmless now. A change in the crop or its care could turn them into problems.'),
    ],
  },
  {
    module: 1, lesson: 4, title: 'Economic Importance of Pests', type: 'sort',
    reason: 'The lesson splits the costs of pests into two groups: direct and indirect effects.',
    questions: [
      sort('w1', 'Direct or indirect?', 'How does each problem cost money? Put it in the right group.', 'Pests cost money in direct and indirect ways', [
        ['Direct effect', [['Less harvest per hectare', 'Less produce per hectare'], ['Lower grade of fruit', 'Lower grade, price, or storability'], ['Money for weeding and replanting', 'Money and labor for pesticides, equipment, weeding, and replanting']]],
        ['Indirect effect', [['Export is rejected', 'Export rejection, quarantine restrictions, and lost markets'], ['Food prices go up', 'Lower farm income, higher food prices'], ['Water gets contaminated', 'Pesticide misuse, residues, water contamination']]],
      ], 'Direct effects hit the crop and its costs. Indirect effects reach markets, families, health and the environment.'),
    ],
  },
  {
    module: 1, lesson: 5, title: 'Various Disciplines Involved in Crop Protection', type: 'match',
    reason: 'Each discipline has its own work: real pairs of a name and what it does.',
    questions: [
      match('w1', 'Who does this work?', 'Connect each discipline to its work.', 'Core pest-management disciplines', [
        ['Entomology', 'Identifies insect pests and helpful insects', 'Identifying pests and beneficial insects'],
        ['Plant pathology', 'Forecasts diseases and tests resistance', 'Diagnosis, disease cycles, resistance screening, disease forecasting'],
        ['Weed science', 'Studies competition and herbicide use', 'Weed identification, competition studies, herbicide use'],
        ['Nematology', 'Takes soil samples to find tiny worms', 'Diagnosis, soil sampling, resistant varieties, rotation and soil management'],
      ], 'Each discipline looks at one kind of pest. Together they protect the crop.'),
    ],
  },
  {
    module: 2, lesson: 1, title: 'Plant Pathology', type: 'order',
    reason: 'The lesson teaches one fixed order for checking a plant.',
    questions: [
      order('w1', 'Check a plant step by step', 'You visit a sick field. Put the steps in the order you use every time.', 'Telling a healthy plant from a diseased plant', [
        ['Identify the crop, its variety and growth stage', 'Identify the host (crop, variety, growth stage)'],
        ['Look at the whole field', 'Look at the whole field or plot'],
        ['Examine all plant parts', 'Examine all plant parts: leaves (both sides), stems, roots'],
        ['Describe the symptoms, then look for signs', 'Describe the symptoms with the correct terms, then look for signs'],
        ['Decide: living or non-living cause', 'biotic or abiotic?'],
      ], 'Start with the host and the whole field, then look closer. Decide on the cause only at the end.'),
    ],
  },
  {
    module: 2, lesson: 2, title: 'Concepts of Plant Diseases', type: 'sort',
    reason: 'The lesson separates two groups that students often mix: symptoms and signs.',
    questions: [
      sort('w1', 'Symptom or sign?', 'A symptom is a change in the plant. A sign is a part of the pathogen you can see. Sort the cards.', 'Symptoms vs signs', [
        ['Symptom', [['Plant droops in moist soil', 'Plant droops although soil is moist'], ['Yellow or mosaic leaves', 'mosaic or mottled leaves'], ['Stunted plant with small leaves', 'Stunting, small leaves']]],
        ['Sign', [['Milky ooze from a cut stem', 'Sticky or milky liquid from cut or diseased tissue'], ['Powdery fungal growth on the leaf', 'Cottony, felty or powdery growth on the surface'], ['Hard resting bodies of a fungus', 'Hard resting bodies of fungi']]],
      ], 'Drooping, yellow leaves and stunting are changes in the plant. Ooze, fungal growth and resting bodies belong to the pathogen.'),
    ],
  },
  {
    module: 2, lesson: 3, title: 'Causes of Plant Diseases', type: 'match',
    reason: 'Every cause has its own description: real pairs of a term and its meaning.',
    questions: [
      match('w1', 'Who is it?', 'Connect each cause of disease to its description.', 'Biotic causes', [
        ['Viruses', 'Tiny particles inside plant cells', 'Tiny particles that live inside plant cells'],
        ['Bacteria', 'Single cells that like wet conditions', 'Single-celled organisms that cause leaf spots, blights, wilts and soft rots, especially in wet conditions'],
        ['Fungi', 'Threads that spread by spores', 'Thread-like organisms that cause spots, rusts, mildews, rots and wilts, and they spread by spores'],
        ['Nematodes', 'Very small worms that attack roots', 'Microscopic worms that attack roots'],
      ], 'Knowing what each cause looks like helps you choose the right control.'),
    ],
  },
  {
    module: 2, lesson: 4, title: 'Disease Cycle', type: 'order',
    reason: 'The disease cycle is a row of stages.',
    questions: [
      order('w1', 'Build the disease cycle', 'Put the stages of the disease cycle in order.', 'The disease cycle', [
        ['Inoculation: a spore or cell reaches the plant', 'can start an infection when it reaches a host'],
        ['Penetration: it gets inside', 'Penetration is when the pathogen gets inside the plant'],
        ['Infection: it settles in the tissue', 'sets up a parasitic relationship with the host'],
        ['Colonization: it grows in the plant', 'The pathogen grows within the host'],
        ['Reproduction: new spores or cells form', 'New spores, cells or particles are produced'],
        ['Dissemination: wind, water or insects spread them', 'carry inoculum to new hosts'],
      ], 'The cycle starts when the pathogen reaches the plant and ends when it spreads to new plants. Then it can start again.'),
    ],
  },
  {
    module: 2, lesson: 5, title: 'Disease Epidemiology', type: 'sort',
    reason: 'The elements of an epidemic form groups: host, pathogen and environment.',
    questions: [
      sort('w1', 'What feeds an epidemic?', 'Put each factor in its group.', 'Elements of an epidemic', [
        ['Host', [['Crop density', 'level of resistance, genetic uniformity, age, crop density'], ['Age of the plant', 'level of resistance, genetic uniformity, age, crop density']]],
        ['Pathogen', [['Virulence', 'virulence, amount of initial inoculum, reproduction rate'], ['Reproduction rate', 'virulence, amount of initial inoculum, reproduction rate']]],
        ['Environment', [['Rainfall', 'temperature, rainfall, humidity, wind, soil'], ['Humidity', 'temperature, rainfall, humidity, wind, soil']]],
      ], 'An epidemic grows when the host, the pathogen and the environment all help it.'),
    ],
  },
  {
    module: 2, lesson: 6, title: 'Variability of Plant Pathogens', type: 'true-false',
    reason: 'Students often think a resistant variety works forever, so they judge right and wrong ideas.',
    questions: [
      idea('w1', 'A variety that resists one race can still get sick from another race.', true, 'Variability in plant pathogens', 'A variety that resists one race may be susceptible to another', 'Races differ in which resistant varieties they overcome.'),
      idea('w2', 'A resistant variety works forever.', false, 'Why it matters for management', 'A resistant variety can stop working when a new race of the pathogen appears', 'It can stop working when a new race of the pathogen appears or becomes common.'),
      idea('w3', 'Farmers should plant the same variety every season.', false, 'Why it matters for management', 'rotate varieties rather than plant the same one every season', 'Farmers are advised to rotate varieties.'),
      idea('w4', 'It is best to use resistant varieties together with other practices.', true, 'Why it matters for management', 'The best approach is to combine resistant varieties with other practices', 'Then no single tactic has to do all the work.'),
    ],
  },
  {
    module: 3, lesson: 1, title: 'Arthropod Pests', type: 'sort',
    reason: 'The lesson tells two groups apart by their body: insects, and mites and spiders.',
    questions: [
      sort('w1', 'Insect, or mite and spider?', 'Put each body feature in its group.', 'Arthropods: the larger group', [
        ['Insect', [['6 legs', '6 legs; 1 pair of antennae'], ['1 pair of antennae', '6 legs; 1 pair of antennae'], ['3 clear body regions', 'three distinct regions means insect']]],
        ['Mite or spider', [['8 legs', '8 legs in adults; no antennae; no wings'], ['No antennae', '8 legs in adults; no antennae; no wings'], ['Never has wings', '8 legs in adults; no antennae; no wings']]],
      ], 'Count the legs first: six means insect, eight means mite or spider.'),
    ],
  },
  {
    module: 3, lesson: 2, title: 'Why Insects Succeed and How They Affect People', type: 'order',
    reason: 'Insects grow in life stages that follow each other.',
    questions: [
      order('w1', 'From egg to moth', 'A moth has complete metamorphosis. Put its life stages in order.', 'Growth and development of insects', [
        ['Egg', 'The insect passes through egg, larva, pupa and adult'],
        ['Larva', 'The insect passes through egg, larva, pupa and adult'],
        ['Pupa', 'during the pupal stage the body is rebuilt'],
        ['Adult', 'The insect passes through egg, larva, pupa and adult'],
      ], 'Complete metamorphosis has four stages: egg, larva, pupa and adult. The larva looks very different from the adult.'),
      order('w2', 'How a grasshopper grows', 'A grasshopper has gradual metamorphosis. Put its growth in order.', 'Growth and development of insects', [
        ['Small nymph without wings', 'The immature stage is a nymph that looks like a small, wingless adult'],
        ['Nymph with growing wing buds', 'wing buds appear and grow with each molt'],
        ['Adult with wings', 'wing buds appear and grow with each molt'],
      ], 'The nymph already looks like a small adult. Its wing buds grow with each molt.'),
    ],
  },
  {
    module: 3, lesson: 3, title: 'Recognizing Insect Orders', type: 'match',
    reason: 'Each insect order has its own key feature: real pairs.',
    questions: [
      match('w1', 'Name the order', 'Connect each insect order to its key feature.', 'A simplified recognition guide', [
        ['Coleoptera', 'Hard front wings like a shell', 'Hard, shell-like front wings'],
        ['Lepidoptera', 'Wings covered with fine scales', 'Wings covered with fine scales'],
        ['Diptera', 'Only one pair of wings', 'Only one pair of wings'],
        ['Orthoptera', 'Large hind legs for jumping', 'large hind legs for jumping'],
      ], 'The wings are one of the best clues for the order of an insect.'),
    ],
  },
  {
    module: 3, lesson: 4, title: 'Representative Insect Pests and Principles of Insect Pest Management', type: 'sort',
    reason: 'The management toolbox puts tactics into groups.',
    questions: [
      sort('w1', 'Fill the toolbox', 'Put each example in its part of the toolbox.', 'The management toolbox', [
        ['Cultural', [['Planting at the same time', 'Synchronous planting, crop rotation, field sanitation'], ['Removing volunteer plants', 'removing volunteer plants']]],
        ['Mechanical or physical', [['Light traps', 'Light traps, removing egg masses'], ['Removing egg masses', 'Light traps, removing egg masses']]],
        ['Biological', [['Parasitoid wasps', 'Parasitoid wasps, predatory spiders and bugs'], ['Predatory spiders', 'Parasitoid wasps, predatory spiders and bugs']]],
      ], 'Cultural tactics change how the crop is grown. Mechanical tactics remove or trap pests. Biological tactics use natural enemies.'),
    ],
  },
  {
    module: 3, lesson: 5, title: 'Vertebrate Pests', type: 'true-false',
    reason: 'Many beliefs about rats and birds are wrong, so students judge ideas.',
    questions: [
      idea('w1', 'Most birds you see in a rice field eat the rice.', false, 'Birds', 'most birds seen in rice fields do not eat rice', 'Most birds seen in rice fields do not eat rice. Target only the birds that cause real damage.'),
      idea('w2', 'The Asian house rat is the main rodent pest of rice and coconut in the Philippines.', true, 'Pest species', 'is the main rodent pest of rice and coconut in the Philippines', 'The Asian house rat (Rattus tanezumi) is the main rodent pest of both crops.'),
      idea('w3', 'One farm can control rats well on its own.', false, 'Importance of vertebrate pests', 'control must be planned at the community level, not just on a single farm', 'Rats move from field to field, so control must be planned by the whole community.'),
      idea('w4', 'Rodents also spoil grain that is already in storage.', true, 'Importance of vertebrate pests', 'Rodents eat and contaminate stored grain', 'Rodents eat and contaminate stored grain, so food that was already produced is wasted.'),
    ],
  },
  {
    module: 3, lesson: 6, title: 'Natural Enemies of Insects and Vertebrate Pests', type: 'sort',
    reason: 'Natural enemies come in three groups: predators, parasitoids and pathogens.',
    questions: [
      sort('w1', 'Which kind of natural enemy?', 'Put each natural enemy in its group.', 'Natural enemies and biological control', [
        ['Predator', [['Ladybird beetle', 'plus ants, ladybird beetles and others'], ['Earwig', 'earwigs and the egg-larval parasitoid Chelonus formosanus']]],
        ['Parasitoid', [['Trichogramma wasp', 'egg parasitoid Trichogramma'], ['Chelonus wasp', 'the egg-larval parasitoid Chelonus formosanus']]],
        ['Pathogen', [['Metarhizium fungus', 'the fungus Metarhizium'], ['Oryctes virus', 'green muscardine fungus and the Oryctes nudivirus']]],
      ], 'Predators eat pests, parasitoids grow in or on them, and pathogens make them sick.'),
    ],
  },
  {
    module: 4, lesson: 1, title: 'Weed Science', type: 'match',
    reason: 'The same plant is a weed in one place and useful in another: real pairs of a plant and its use.',
    questions: [
      match('w1', 'A weed here, useful there', 'Connect each plant to the place or use where people want it.', 'What is a weed?', [
        ['Common purslane', 'Eaten as a vegetable', 'Eaten as a vegetable in many places'],
        ['Water hyacinth', 'Dried stems for handicrafts', 'Dried stems are used in handicrafts'],
        ['Cogon', 'Roof thatch', 'Used for roof thatch'],
        ['Volunteer rice', 'The main crop of a rice field', 'It is the main crop in a rice field'],
      ], 'A weed is a plant growing where it is not wanted. The same plant can be useful somewhere else.'),
    ],
  },
  {
    module: 4, lesson: 2, title: 'Classification of Weeds', type: 'sort',
    reason: 'The lesson puts weeds into three groups: grasses, sedges and broadleaves.',
    questions: [
      sort('w1', 'Grass, sedge or broadleaf?', 'Put each feature or weed in its group.', 'Classification by botanical group (morphology)', [
        ['Grass', [['Round, hollow stem with nodes', 'Round, usually hollow, jointed with nodes'], ['Cogon', 'Imperata cylindrica (cogon)']]],
        ['Sedge', [['Solid stem with three sides', 'Triangular and solid, no nodes'], ['Globe fringerush', 'Fimbristylis miliacea (globe fringerush)']]],
        ['Broadleaf', [['Wide leaf with netted veins', 'Expanded blade, netted veins'], ['Gooseweed', 'Sphenoclea zeylanica (gooseweed)']]],
      ], 'Look at the stem first: round and hollow is a grass, three sides and solid is a sedge. Wide leaves with netted veins are broadleaves.'),
    ],
  },
  {
    module: 4, lesson: 3, title: 'Effects of Weeds on Human Affairs', type: 'true-false',
    reason: 'Weeds have harmful and helpful effects, and many ideas about them are wrong.',
    questions: [
      idea('w1', 'Weeds are always bad.', false, 'Beneficial effects', 'Weeds are not always bad', 'Weeds are not always bad. Some protect the soil or feed people and animals.'),
      idea('w2', 'Weeds that cover the ground can reduce soil erosion.', true, 'Beneficial effects', 'ground cover reduces erosion and runoff', 'Ground cover reduces erosion and runoff between crops or on fallow land.'),
      idea('w3', 'Weeds can shelter pests and pathogens of the crop.', true, 'Harmful effects', 'Weeds can shelter pathogens and pests', 'Weeds can shelter pathogens and pests, which then move to the crop.'),
      idea('w4', 'Weed control is only a very small part of the production cost.', false, 'Harmful effects', 'Weed control takes a large share of production cost', 'Weed control takes a large share of the production cost.'),
    ],
  },
  {
    module: 4, lesson: 4, title: 'Reproduction and Establishment of Weeds', type: 'sort',
    reason: 'The ways weed seeds travel form groups.',
    questions: [
      sort('w1', 'How do the seeds travel?', 'Put each way of spreading in its group.', 'Dispersal', [
        ['Wind and water', [['Light, hairy seeds', 'light, winged or hairy seeds'], ['Seeds in an irrigation canal', 'irrigation and flood water carry seeds']]],
        ['Animals', [['Seeds that cling to fur', 'seeds that cling to fur'], ['Seeds that were eaten', 'are eaten and passed through the gut']]],
        ['People and machines', [['Weed seeds mixed in crop seed', 'contaminated crop seed'], ['Mud on boots and tractors', 'farm tools, tractors, footwear and clothing']]],
      ], 'Clean seed and clean tools stop the spread by people. Wind, water and animals carry seeds on their own.'),
    ],
  },
  {
    module: 4, lesson: 5, title: 'Crop-Weed Competition', type: 'true-false',
    reason: 'Timing of weed control is often misunderstood, so students judge ideas.',
    questions: [
      idea('w1', 'Weeds that come up together with the crop do the most damage.', true, 'Factors affecting the severity of competition', 'Weeds that emerge with the crop are the most damaging', 'Weeds that emerge later are less damaging.'),
      idea('w2', 'The longer weeds stay with the crop, the greater the loss.', true, 'Factors affecting the severity of competition', 'The longer weeds stay with the crop, the greater the loss', 'Competition for the whole season does the most damage.'),
      idea('w3', 'It is fine to wait until the crop is old before you remove weeds.', false, 'Implications for management', 'Control weeds early, before or at crop emergence', 'Control weeds early, so the crop starts ahead of the weeds.'),
      idea('w4', 'One good control method is enough for all weeds.', false, 'Implications for management', 'no single weed control method is effective for all weeds', 'No single method works for all weeds, so combine methods.'),
    ],
  },
  {
    module: 4, lesson: 6, title: 'Change in Weed Population', type: 'sort',
    reason: 'Farm practices form two groups: those that cause a weed shift and those that prevent it.',
    questions: [
      sort('w1', 'Cause or prevention?', 'Does this practice cause a weed shift, or help prevent it?', 'Management implications', [
        ['Can cause a weed shift', [['The same herbicide every year', 'Do not rely on one tactic or one herbicide mode of action year after year'], ['Changing from disking to mowing', 'Changing from disking to mowing favored grasses'], ['Moving to direct-seeded rice', 'the widespread move from transplanting to direct-seeding of rice']]],
        ['Helps prevent it', [['Rotating crops', 'Rotate crops and vary tillage, planting date and control methods'], ['Changing the planting date', 'Rotate crops and vary tillage, planting date and control methods'], ['Scouting and keeping records', 'Scout fields and keep records of which weeds are present']]],
      ], 'Doing the same thing every year favors the weeds that survive it. Changing methods and keeping records prevents a shift.'),
    ],
  },
  {
    module: 4, lesson: 7, title: 'Invasive Species', type: 'order',
    reason: 'A biological invasion happens in stages.',
    questions: [
      order('w1', 'How an invasion happens', 'Put the stages of a biological invasion in order.', 'The stages of a biological invasion', [
        ['Transport: people move a species', 'move a species outside its natural range'],
        ['Introduction: it arrives in a new place', 'The species arrives at a location outside its natural range'],
        ['Establishment: it lives and breeds there', 'The alien species produces a viable, self-sustaining population'],
        ['Spread: it moves to more areas', 'The species disperses, possibly spreading into further new areas'],
        ['Impact: it harms nature or people', 'The species causes negative effects on biodiversity, ecosystems or people'],
      ], 'It is easiest to stop an invasion in the first stages, while there are only a few.'),
    ],
  },
  {
    module: 5, lesson: 1, title: 'Pest Problem Diagnosis', type: 'order',
    reason: 'Diagnosis is a step by step procedure.',
    questions: [
      order('w1', 'Diagnose step by step', 'Step 1 is done: you know what a healthy plant looks like. Put the next steps in order.', 'A step-by-step approach to diagnosis', [
        ['Look closely at all plant parts', 'Examine roots, stems, leaves, flowers and fruits'],
        ['Ask about the history of the field', 'Ask about variety, planting date, fertilizer, irrigation'],
        ['Decide: living or non-living cause', 'Biotic or abiotic?'],
        ['Look for symptoms and signs', 'Cut open stems, split roots, look at the soil around roots'],
        ['Identify the cause with a guide', 'Use keys, photo guides and extension references'],
        ['Confirm and write it down', 'Re-check on more plants, take dated photos, and keep written records'],
      ], 'Look and ask first. Name the cause only after you have the clues, then confirm and record it.'),
    ],
  },
  {
    module: 5, lesson: 2, title: 'Pest Management Concepts', type: 'match',
    reason: 'The lesson defines key terms: real pairs of a term and its meaning.',
    questions: [
      match('w1', 'Know the terms', 'Connect each term to its meaning.', 'Definition of Terms', [
        ['Resistance', 'The pest survives a dose that used to work', 'The inherited ability of a pest population to survive a pesticide dose that formerly controlled it'],
        ['Resurgence', 'The pest comes back in higher numbers after spraying', 'A pest population that rebounds to higher levels after a pesticide application'],
        ['Secondary pest outbreak', 'A minor pest becomes serious', 'A formerly minor pest becomes serious'],
        ['Natural enemy', 'A living thing that keeps pests low', 'A predator, parasitoid or pathogen that suppresses pest populations'],
      ], 'These terms explain why spraying again and again can make pest problems worse.'),
    ],
  },
  {
    module: 5, lesson: 3, title: 'Pest Management Strategies', type: 'sort',
    reason: 'The toolbox puts tactics into groups.',
    questions: [
      sort('w1', 'Sort the tactics', 'Put each tactic in its group.', 'The IPM toolbox and the tactics pyramid', [
        ['Cultural', [['Intercropping', 'Crop rotation, intercropping, planting dates'], ['Mulching', 'quality seed, mulching, balanced nutrition']]],
        ['Biological', [['Releasing predators', 'Conserving or releasing predators, parasitoids and pathogens'], ['Ducks or fish in rice', 'ducks or fish in rice systems']]],
        ['Regulatory', [['Quarantine', 'Quarantine, certified planting material'], ['Certified planting material', 'Quarantine, certified planting material']]],
      ], 'Cultural tactics change how the crop is grown, biological tactics use living things, and regulatory tactics keep pests out.'),
    ],
  },
  {
    module: 5, lesson: 4, title: 'Planning Pest Management Programs', type: 'true-false',
    reason: 'Safe pesticide use is full of risky wrong ideas, so students judge ideas.',
    questions: [
      idea('w1', 'A little more than the label dose gives better protection.', false, 'Safety of the pest control operations', 'Never apply more or less than the label states', 'Never apply more or less than the label states.'),
      idea('w2', 'Do not eat, drink or smoke while you spray.', true, 'Safety of the pest control operations', 'Do not eat, drink or smoke', 'Eating, drinking or smoking can bring the pesticide into your body.'),
      idea('w3', 'A washed pesticide container is fine for drinking water.', false, 'Safety of the pest control operations', 'never reuse containers for food or water', 'Never reuse pesticide containers for food or water.'),
      idea('w4', 'Keep pesticides locked and away from children, pets and food.', true, 'Safety of the pest control operations', 'Keep pesticides locked, away from children, pets and food', 'Locked storage prevents accidents at home.'),
    ],
  },
];

/** Lessons where a type is the same as its neighbour because only one type fits (none today). */
export const SAME_AS_NEIGHBOUR = Object.freeze([]);
