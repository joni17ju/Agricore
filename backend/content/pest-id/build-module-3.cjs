/**
 * Builds module-3.json: the six levels of the Module 3 Pest Identification
 * game. Edit the texts here (or the JSON directly), then run:
 *   node content/pest-id/build-module-3.cjs        (from backend/)
 *
 * Clue texts come from the Module 3 lessons (frontend/src/data/lessonContent/module3.js).
 * A text marked with C(...) is a basic, standard fact the lessons do not
 * state; every one is listed in docs/instructor-review.md for confirmation.
 * Clues never use colour as an identification clue.
 */
const fs = require('fs');
const path = require('path');

const review = [];
let current = '';
/** A fact not stated in the lessons: kept, and listed for the instructor. */
const C = (text) => {
  review.push({ specimen: current, text });
  return text;
};

const GROUP = [
  { id: 'insect', label: 'Insect' },
  { id: 'spider-mite', label: 'Spider or mite' },
  { id: 'other-arthropod', label: 'Other arthropod (millipede, centipede, crustacean)' },
  { id: 'vertebrate', label: 'Vertebrate (has a backbone)' },
];
const ORDERS = [
  ['orthoptera', 'Orthoptera'], ['coleoptera', 'Coleoptera'], ['lepidoptera', 'Lepidoptera'], ['diptera', 'Diptera'],
  ['hymenoptera', 'Hymenoptera'], ['hemiptera', 'Hemiptera'], ['thysanoptera', 'Thysanoptera'], ['blattodea', 'Blattodea'],
  ['dermaptera', 'Dermaptera'], ['neuroptera', 'Neuroptera'], ['odonata', 'Odonata'],
].map(([id, label]) => ({ id, label }));
const order = (...ids) => ORDERS.filter((o) => ids.includes(o.id));
const photo = (file) => ({ file: `${file}.webp`, thumb: `thumbs/${file}.webp` });

/** One specimen. */
function S(id, file, answer, clues, extra) {
  current = id;
  const c = typeof clues === 'function' ? clues() : clues;
  const e = typeof extra === 'function' ? extra() : extra;
  return { id, photo: photo(file), clues: c, answer, ...e };
}

/* ── Level 1: Arthropod or not? (Lesson 1: Arthropod Pests) ── */
const L1 = {
  title: 'Pest Identification: Arthropod or Not?',
  topic: 'Insects, spiders and mites, and other arthropods',
  lesson: 'Arthropod Pests',
  instructions: 'Look at each specimen and unlock clues. Choose its group, then its class: insects have 6 legs and 3 body regions; spiders and mites have 8 legs and no antennae.',
  stepCount: 2,
  freeClues: 2,
  cluePenalty: 0,
  background: 'field',
  options: {
    group: GROUP,
    order: [
      { id: 'insecta', label: 'Insecta (insects)' },
      { id: 'arachnida', label: 'Arachnida (spiders, mites)' },
      { id: 'diplopoda', label: 'Diplopoda (millipedes)' },
      { id: 'chilopoda', label: 'Chilopoda (centipedes)' },
      { id: 'crustacea', label: 'Crustacea (pill bugs, shrimps, crabs)' },
    ],
  },
  specimens: [
    S('l1-grasshopper', 'grasshopper', { group: 'insect', order: 'insecta' }, {
      wings: 'Two pairs of wings: narrow, leathery front wings over thin hind wings.',
      mouthparts: 'Chewing mouthparts that bite pieces out of leaves.',
      antennae: 'One pair of antennae on the head.',
      legs: 'Six legs on the thorax; the hind legs are large, for jumping. The body has three regions: head, thorax and abdomen.',
      lifecycle: 'Gradual metamorphosis: the young (nymphs) look like small adults without wings.',
      damage: 'Chews leaves of rice, corn and other grasses.',
    }, { keyClues: ['legs', 'antennae'], why: 'Six legs, one pair of antennae, wings and three body regions: an insect (class Insecta).', tip: 'Count the legs first: six means insect; eight means mite or spider.', dex: { id: 'grasshopper', common: 'Chinese rice grasshopper', scientific: 'Oxya chinensis', order: 'Orthoptera', keyClues: ['6 legs', '3 body regions', '1 pair of antennae', 'leathery front wings'], damage: 'Defoliates rice, corn and other grasses.', role: 'pest' } }),
    S('l1-wolf-spider', 'wolf-spider', { group: 'spider-mite', order: 'arachnida' }, () => ({
      wings: 'No wings.',
      mouthparts: C('Fangs that bite and hold its prey.'),
      antennae: 'No antennae.',
      legs: 'Eight legs. The body has two regions: the cephalothorax and the abdomen.',
      damage: 'It does not damage crops: spiders eat planthopper eggs and nymphs.',
      habitat: C('Hunts on the ground and at the base of rice plants.'),
    }), { keyClues: ['legs', 'antennae'], why: 'Eight legs, no antennae, no wings and two body regions: an arachnid, a spider.', tip: 'Spiders are natural enemies: conserve them instead of spraying.', dex: { id: 'wolf-spider', common: 'Wolf spider', scientific: 'Pardosa sp.', order: 'Araneae (class Arachnida)', keyClues: ['8 legs', 'no antennae', '2 body regions'], damage: 'None: a predator of planthoppers and other insects.', enemies: ['Planthopper eggs and nymphs'], tactics: ['Conserve spiders: avoid unnecessary insecticide sprays'], role: 'enemy' } }),
    S('l1-spider-mite', 'spider-mite', { group: 'spider-mite', order: 'arachnida' }, {
      wings: 'No wings.',
      mouthparts: 'Feeds on leaf cells, leaving a speckled (stippled), pale leaf surface.',
      antennae: 'No antennae.',
      legs: 'Adults have eight legs; the body looks like one oval part.',
      damage: 'Stippled, pale leaves; heavy infestations form fine webbing.',
      habitat: 'Hot, dry conditions favour spider mites.',
    }, { keyClues: ['legs', 'damage'], why: 'Eight legs, no antennae and one oval body: a mite, in class Arachnida like the spiders.', tip: 'Correct identification matters: a mistaken spray can remove predatory mites and make the problem worse.', dex: { id: 'spider-mite', common: 'Two-spotted spider mite', scientific: 'Tetranychus urticae', order: 'Acari (class Arachnida)', keyClues: ['8 legs', 'one oval body', 'stippled leaves and webbing'], damage: 'Feeds on leaf cells: stippling and fine webbing; worse in hot, dry weather.', enemies: ['Predatory mites'], tactics: ['Protect predatory mites: avoid unnecessary sprays'], role: 'pest' } }),
    S('l1-millipede', 'millipede', { group: 'other-arthropod', order: 'diplopoda' }, () => ({
      wings: 'No wings.',
      mouthparts: 'Chewing: millipedes may chew seedlings.',
      antennae: C('One pair of short antennae.'),
      legs: 'A head and many segments, with two pairs of legs on each body segment.',
      habitat: C('Damp soil and leaf litter.'),
    }), { keyClues: ['legs'], why: 'Many segments with two pairs of legs on each: a millipede (class Diplopoda).', tip: 'Not an insect: it has far more than six legs.', dex: { id: 'millipede', common: 'Millipede', scientific: 'Anoplodesmus saussurii', order: 'Polydesmida (class Diplopoda)', keyClues: ['2 pairs of legs per segment', 'many segments'], damage: 'May chew seedlings.', role: 'pest' } }),
    S('l1-centipede', 'centipede', { group: 'other-arthropod', order: 'chilopoda' }, () => ({
      wings: 'No wings.',
      mouthparts: 'Venomous fangs: centipedes are predators.',
      antennae: C('One pair of long antennae.'),
      legs: 'A head and many segments, with one pair of legs per segment.',
      habitat: C('Hides under stones, logs and leaf litter.'),
    }), { keyClues: ['legs', 'mouthparts'], why: 'One pair of legs per segment and venomous fangs: a centipede (class Chilopoda).', tip: 'Millipede or centipede? Two pairs of legs per segment, or one.', dex: { id: 'centipede', common: 'Giant centipede', scientific: 'Scolopendra subspinipes', order: 'Scolopendromorpha (class Chilopoda)', keyClues: ['1 pair of legs per segment', 'venomous fangs'], damage: 'None to crops: a predator.', role: 'other' } }),
    S('l1-pill-bug', 'pill-bug', { group: 'other-arthropod', order: 'crustacea' }, () => ({
      wings: 'No wings.',
      mouthparts: C('Chewing: it feeds mostly on decaying plant matter.'),
      antennae: 'Two pairs of antennae (one pair is very small).',
      legs: C('Many legs (seven pairs); it can roll into a ball.'),
      habitat: C('Damp places under pots, stones and mulch.'),
    }), { keyClues: ['antennae', 'legs'], why: 'Many legs and two pairs of antennae: a crustacean, like crabs and shrimps (class Crustacea).', tip: 'Insects have one pair of antennae; crustaceans have two.', dex: { id: 'pill-bug', common: 'Pill bug (woodlouse)', scientific: 'Armadillidium vulgare', order: 'Isopoda (class Crustacea)', keyClues: ['2 pairs of antennae', 'many legs', 'rolls into a ball'], damage: 'Mostly a decomposer.', role: 'other' } }),
  ],
};

/* ── Level 2: Name that order (Lesson 3: Recognizing Insect Orders) ── */
const L2 = {
  title: 'Pest Identification: Name That Order',
  topic: 'Recognize insect orders by their wings and mouthparts',
  lesson: 'Recognizing Insect Orders',
  instructions: 'Every specimen is an insect. Use the wings and mouthparts clues first: they decide the order.',
  stepCount: 2,
  freeClues: 2,
  cluePenalty: 0,
  background: 'field',
  options: { group: GROUP, order: ORDERS },
  specimens: [
    S('l2-locust', 'migratory-locust', { group: 'insect', order: 'orthoptera' }, {
      wings: 'Narrow, leathery front wings; membranous hind wings folded underneath.',
      mouthparts: 'Chewing mouthparts.',
      legs: 'Hind legs enlarged for jumping.',
      lifecycle: 'Gradual metamorphosis.',
      damage: 'Defoliates grasses, corn, rice and sugarcane; migratory locusts travel far.',
    }, { keyClues: ['wings', 'legs'], why: 'Narrow leathery front wings and large jumping hind legs: Orthoptera.', tip: 'Orthoptera: grasshoppers, locusts and crickets.', dex: { id: 'migratory-locust', common: 'Migratory locust', scientific: 'Locusta migratoria', order: 'Orthoptera', keyClues: ['leathery front wings', 'jumping hind legs', 'chewing'], damage: 'Defoliates grasses, corn, rice and sugarcane.', role: 'pest' } }),
    S('l2-weevil', 'rice-weevil', { group: 'insect', order: 'coleoptera' }, () => ({
      wings: 'Hard front wings (elytra) meeting in a straight line down the back.',
      mouthparts: C('Chewing mouthparts at the tip of a long snout.'),
      antennae: C('Elbowed antennae on the snout.'),
      lifecycle: 'Complete metamorphosis: egg, larva, pupa, adult.',
      damage: 'Weevils damage grain in storage.',
      habitat: 'Stored rice and corn grain.',
    }), { keyClues: ['wings', 'mouthparts'], why: 'Hard front wings meeting in a straight line: a beetle (Coleoptera), a weevil.', tip: 'Coleoptera is the largest order: beetles and weevils.', dex: { id: 'rice-weevil', common: 'Rice weevil', scientific: 'Sitophilus oryzae', order: 'Coleoptera', keyClues: ['hard front wings (elytra)', 'chewing', 'long snout'], damage: 'Damages stored grain.', role: 'pest' } }),
    S('l2-diamondback', 'diamondback-moth', { group: 'insect', order: 'lepidoptera' }, () => ({
      wings: 'Four wings covered with tiny scales.',
      mouthparts: 'The adult siphons with a coiled tongue; the larva (caterpillar) chews.',
      antennae: C('Long, thin antennae.'),
      lifecycle: 'Complete metamorphosis: the caterpillars are the stage that damages crops.',
      damage: C('Its caterpillars chew holes in cabbage and other crucifer leaves.'),
    }), { keyClues: ['wings', 'mouthparts'], why: 'Wings covered with scales and a coiled tongue: a moth (Lepidoptera).', tip: 'Control the larvae, not the adult moths.', dex: { id: 'diamondback-moth', common: 'Diamondback moth', scientific: 'Plutella xylostella', order: 'Lepidoptera', keyClues: ['scaly wings', 'siphoning adult', 'chewing larva'], damage: 'Caterpillars chew holes in cabbage leaves.', role: 'pest' } }),
    S('l2-fruit-fly', 'oriental-fruit-fly', { group: 'insect', order: 'diptera' }, {
      wings: 'Only one pair of wings; the hind pair is reduced to tiny knobs (halteres).',
      mouthparts: 'Sponging mouthparts.',
      lifecycle: 'Complete metamorphosis; the larvae (maggots) have no legs.',
      damage: 'Fruit flies damage fruits such as mango.',
    }, { keyClues: ['wings'], why: 'Only one pair of wings: a true fly (Diptera).', tip: 'One pair of wings means Diptera.', dex: { id: 'oriental-fruit-fly', common: 'Oriental fruit fly', scientific: 'Bactrocera dorsalis', order: 'Diptera', keyClues: ['one pair of wings', 'sponging mouthparts', 'legless maggots'], damage: 'Maggots damage fruits such as mango.', role: 'pest' } }),
    S('l2-thrips', 'thrips', { group: 'insect', order: 'thysanoptera' }, () => ({
      wings: 'Very narrow wings fringed with hairs.',
      mouthparts: 'Rasping-sucking mouthparts.',
      legs: C('An extremely small insect, smaller than a grain of rice.'),
      lifecycle: 'Gradual metamorphosis with resting stages.',
      damage: 'Silvery streaks, scarring and distorted leaves and flowers; thrips can spread viruses.',
    }), { keyClues: ['wings', 'mouthparts'], why: 'An extremely small insect with narrow, fringed wings: thrips (Thysanoptera).', tip: 'Thrips are monitored with sticky traps.', dex: { id: 'thrips', common: 'Western flower thrips', scientific: 'Frankliniella occidentalis', order: 'Thysanoptera', keyClues: ['narrow fringed wings', 'rasping-sucking', 'tiny'], damage: 'Silvery streaks, scarring and distortion; virus vector.', tactics: ['Monitor with sticky traps'], role: 'pest' } }),
    S('l2-termite', 'termite', { group: 'insect', order: 'blattodea' }, () => ({
      wings: 'Workers have no wings; reproductive termites have two equal pairs.',
      mouthparts: 'Chewing mouthparts.',
      antennae: C('Short, bead-like antennae.'),
      lifecycle: 'Gradual metamorphosis; termites live in colonies.',
      damage: 'Termites damage timber and some crops.',
    }), { keyClues: ['wings', 'lifecycle'], why: 'A colony insect whose reproductives have two equal pairs of wings: a termite (Blattodea, with the cockroaches).', tip: 'Termites live in colonies, like ants, but belong with the cockroaches.', dex: { id: 'termite', common: 'Subterranean termite', scientific: 'Coptotermes formosanus', order: 'Blattodea', keyClues: ['lives in colonies', 'two equal pairs of wings (reproductives)', 'chewing'], damage: 'Damages timber and some crops.', role: 'pest' } }),
    S('l2-earwig', 'earwig', { group: 'insect', order: 'dermaptera' }, () => ({
      wings: 'Short front wings; the hind wings are folded underneath.',
      mouthparts: 'Chewing mouthparts.',
      legs: 'A pair of pincer-like forceps (cerci) at the end of the abdomen.',
      lifecycle: 'Gradual metamorphosis.',
      damage: 'Earwigs are omnivores; some are predators used against fall armyworm.',
      habitat: C('Hides in soil, leaf litter and in the whorls of corn plants.'),
    }), { keyClues: ['legs', 'wings'], why: 'Forceps at the end of the abdomen and short front wings: an earwig (Dermaptera).', tip: 'The Department of Agriculture uses earwigs against fall armyworm.', dex: { id: 'earwig', common: 'Earwig', scientific: 'Forficula auricularia', order: 'Dermaptera', keyClues: ['forceps at the tail', 'short front wings'], damage: 'None to crops for predatory species.', enemies: ['Fall armyworm larvae'], role: 'enemy' } }),
    S('l2-rice-bug', 'rice-bug', { group: 'insect', order: 'hemiptera' }, () => ({
      wings: 'Front wings half-hard, half-membranous: a true bug.',
      mouthparts: 'A needle-like piercing-sucking beak.',
      antennae: C('Long antennae.'),
      lifecycle: 'Gradual metamorphosis: nymphs and adults both feed.',
      damage: C('Sucks the milky sap of developing rice grains, leaving empty or spotted grains.'),
    }), { keyClues: ['mouthparts', 'wings'], why: 'A piercing-sucking beak and half-hard front wings: a true bug (Hemiptera).', tip: 'Hemiptera includes major pests and virus vectors.', dex: { id: 'rice-bug', common: 'Rice bug', scientific: 'Leptocorisa oratoria', order: 'Hemiptera', keyClues: ['piercing-sucking beak', 'half-hard front wings'], damage: 'Sucks developing rice grains.', role: 'pest' } }),
  ],
};

/* ── Level 3: Pests in the field (Lesson 4: Representative Insect Pests; Lesson 2: mouthparts and damage) ── */
const SPECIES3 = [
  { id: 'brown-planthopper', label: 'Brown planthopper' }, { id: 'green-leafhopper', label: 'Green leafhopper' },
  { id: 'rice-bug', label: 'Rice bug' }, { id: 'whitefly', label: 'Whitefly' },
  { id: 'yellow-stem-borer', label: 'Yellow stem borer' }, { id: 'fall-armyworm', label: 'Fall armyworm' },
  { id: 'cutworm', label: 'Cutworm' }, { id: 'leaf-folder', label: 'Rice leaf folder' },
  { id: 'rhinoceros-beetle', label: 'Coconut rhinoceros beetle' }, { id: 'rice-weevil', label: 'Rice weevil' },
  { id: 'banana-aphid', label: 'Banana aphid' }, { id: 'mealybug', label: 'Mealybug' },
];
const BPH_DEX = { id: 'brown-planthopper', common: 'Brown planthopper', scientific: 'Nilaparvata lugens', order: 'Hemiptera', keyClues: ['piercing-sucking beak', 'wings held roof-like', 'short- and long-winged adults'], damage: 'Sucks sap at the base of rice plants: hopperburn; linked to grassy stunt and ragged stunt.', enemies: ['Spiders', 'Mirid bugs (eat its eggs and nymphs)'], tactics: ['Tolerant varieties', 'Avoid overlapping crops; remove volunteer plants', 'Conserve natural enemies; avoid unnecessary insecticides'], role: 'pest' };
const YSB_DEX = { id: 'yellow-stem-borer', common: 'Yellow stem borer', scientific: 'Scirpophaga incertulas', order: 'Lepidoptera', keyClues: ['scaly wings', 'larvae bore into tillers'], damage: 'Deadheart in the vegetative stage, whitehead (empty panicles) in the reproductive stage.', enemies: ['Egg parasitoid wasps', 'Ants', 'Ladybird beetles'], tactics: ['Resistant varieties; change varieties every 2–4 seasons', 'Conserve natural enemies', 'Harvest before populations peak'], role: 'pest' };
const FAW_DEX = { id: 'fall-armyworm', common: 'Fall armyworm', scientific: 'Spodoptera frugiperda', order: 'Lepidoptera', keyClues: ['chewing larva', 'young larvae feed in groups'], damage: 'Larvae feed on the leaves and other parts of corn, rice and other crops.', enemies: ['Trichogramma (egg parasitoid)', 'Metarhizium fungus', 'Earwigs', 'Chelonus formosanus (egg-larval parasitoid)'], tactics: ['Pheromone lures', 'Biological control: Trichogramma chilonis, Metarhizium, earwigs', 'Farmer training in IPM'], role: 'pest' };
const CRB_DEX = { id: 'rhinoceros-beetle', common: 'Coconut rhinoceros beetle', scientific: 'Oryctes rhinoceros', order: 'Coleoptera', keyClues: ['hard front wings', 'chewing', 'breeds in decaying coconut logs'], damage: 'V-shaped cuts on fronds and early nut fall.', enemies: ['Green muscardine fungus (Metarhizium)', 'Oryctes nudivirus'], tactics: ['Sanitation of breeding sites (decaying logs)', 'Green muscardine fungus and the Oryctes nudivirus', 'Pheromone traps baited with food'], role: 'pest' };
const L3 = {
  title: 'Pest Identification: Pests in the Field',
  topic: 'Insect pests of rice, corn, coconut and banana, and their damage',
  lesson: 'Representative Insect Pests and Principles of Insect Pest Management',
  instructions: 'Name the group, the order and the pest. The damage and habitat clues tell look-alikes apart. From now on, clues after the first two cost 2 points each.',
  stepCount: 3,
  introduces: 'species',
  freeClues: 2,
  cluePenalty: 2,
  background: 'field',
  options: { group: GROUP, order: order('orthoptera', 'coleoptera', 'lepidoptera', 'diptera', 'hemiptera', 'thysanoptera'), species: SPECIES3 },
  specimens: [
    S('l3-bph', 'brown-planthopper', { group: 'insect', order: 'hemiptera', species: 'brown-planthopper' }, () => ({
      wings: 'Wings held roof-like over the body; there are short-winged and long-winged adults.',
      mouthparts: 'A piercing-sucking beak.',
      antennae: C('Very short antennae.'),
      lifecycle: 'Winged adults arrive and lay eggs; the nymphs molt four to five times.',
      damage: 'Nymphs and adults suck sap at the base of rice plants; heavy infestations cause hopperburn: plants dry out and collapse.',
      habitat: 'The base of rice plants, from tillering to flowering.',
    }), { choices: { species: ['brown-planthopper', 'green-leafhopper', 'rice-bug', 'whitefly'] }, keyClues: ['damage', 'habitat'], why: 'A piercing-sucking hopper at the base of rice plants that causes hopperburn: the brown planthopper.', tip: 'Conserve spiders and mirid bugs that eat its eggs and nymphs; avoid unnecessary sprays.', dex: BPH_DEX }),
    S('l3-ysb', 'yellow-stem-borer', { group: 'insect', order: 'lepidoptera', species: 'yellow-stem-borer' }, {
      wings: 'Four wings covered with tiny scales.',
      mouthparts: 'The adult siphons; the larva chews.',
      lifecycle: 'Complete metamorphosis; the larvae bore into rice tillers.',
      damage: 'Larvae bore into tillers: deadheart in the vegetative stage, whitehead (whitish panicles with empty grains) in the reproductive stage.',
      habitat: 'Rice fields; like many moths, the adults are active at night.',
    }, { choices: { species: ['yellow-stem-borer', 'fall-armyworm', 'leaf-folder', 'cutworm'] }, keyClues: ['damage'], why: 'A scaly-winged rice moth whose larvae bore into tillers (deadheart, whitehead): the yellow stem borer.', tip: 'Resistant varieties, changed every two to four seasons; egg parasitoids attack its eggs.', dex: YSB_DEX }),
    S('l3-faw', 'fall-armyworm', { group: 'insect', order: 'lepidoptera', species: 'fall-armyworm' }, () => ({
      wings: 'No wings yet: this is a caterpillar, the larva of a moth.',
      mouthparts: 'Chewing mouthparts.',
      legs: C('Three pairs of true legs, plus fleshy prolegs on the abdomen.'),
      lifecycle: 'Complete metamorphosis: egg, larva, pupa, adult moth. Young armyworms feed in groups.',
      damage: 'The larva feeds on the leaves and other parts of corn, rice and other crops.',
      habitat: 'First reported in the Philippines in June 2019 in Piat, Cagayan; it later spread as far as Mindanao.',
    }), { choices: { species: ['fall-armyworm', 'cutworm', 'yellow-stem-borer', 'leaf-folder'] }, keyClues: ['damage', 'habitat'], why: 'A chewing caterpillar on corn, new to the Philippines since 2019: the fall armyworm (Lepidoptera).', tip: 'The DA uses pheromone lures, Trichogramma chilonis against its eggs and Metarhizium against its larvae.', dex: FAW_DEX }),
    S('l3-crb', 'rhinoceros-beetle', { group: 'insect', order: 'coleoptera', species: 'rhinoceros-beetle' }, () => ({
      wings: 'Hard front wings (elytra) meeting in a straight line down the back.',
      mouthparts: 'Chewing mouthparts.',
      antennae: C('Short, clubbed antennae.'),
      legs: C('Strong, spiny legs and a horn on the head.'),
      lifecycle: 'Complete metamorphosis (egg, larva, pupa, adult); it breeds in decaying coconut logs.',
      damage: 'V-shaped damage on coconut fronds and early nut fall.',
      habitat: 'Coconut palms: the most prevalent pest of coconut.',
    }), { choices: { species: ['rhinoceros-beetle', 'rice-weevil', 'mealybug', 'cutworm'] }, keyClues: ['damage', 'wings'], why: 'A large beetle (hard front wings) that cuts V-shapes in coconut fronds: the coconut rhinoceros beetle.', tip: 'Clean up its breeding sites, such as decaying coconut logs.', dex: CRB_DEX }),
    S('l3-glh', 'green-leafhopper', { group: 'insect', order: 'hemiptera', species: 'green-leafhopper' }, () => ({
      wings: 'Uniform wings held roof-like over the body.',
      mouthparts: 'A piercing-sucking beak.',
      antennae: C('Very short antennae.'),
      lifecycle: 'Gradual metamorphosis.',
      damage: 'Spreads tungro, a virus disease of rice.',
      habitat: C('On rice leaves.'),
    }), { choices: { species: ['green-leafhopper', 'brown-planthopper', 'rice-bug', 'whitefly'] }, keyClues: ['damage'], why: 'A hopper with roof-like wings that spreads tungro: the green leafhopper.', tip: 'Leafhopper-resistant rice varieties help against it.', dex: { id: 'green-leafhopper', common: 'Green leafhopper', scientific: 'Nephotettix virescens', order: 'Hemiptera', keyClues: ['piercing-sucking beak', 'roof-like wings'], damage: 'Vector of tungro virus in rice.', tactics: ['Leafhopper-resistant varieties'], role: 'pest' } }),
    S('l3-aphid', 'banana-aphid', { group: 'insect', order: 'hemiptera', species: 'banana-aphid' }, () => ({
      wings: C('Most are wingless; winged forms appear as the colony grows.'),
      mouthparts: 'A piercing-sucking beak.',
      legs: 'Small, soft-bodied insects that feed in groups.',
      lifecycle: 'Gradual metamorphosis; many generations per crop.',
      damage: 'Spreads banana bunchy top virus; honeydew leads to sooty mould.',
      habitat: C('Leaf bases and the stem of banana plants.'),
    }), { choices: { species: ['banana-aphid', 'mealybug', 'whitefly', 'brown-planthopper'] }, keyClues: ['damage', 'legs'], why: 'Small soft insects in groups on banana that spread bunchy top: banana aphids.', tip: 'Ants protect aphids from their natural enemies; lacewing larvae eat aphids.', dex: { id: 'banana-aphid', common: 'Banana aphid', scientific: 'Pentalonia nigronervosa', order: 'Hemiptera', keyClues: ['piercing-sucking beak', 'lives in groups'], damage: 'Vector of banana bunchy top; honeydew and sooty mould.', enemies: ['Lacewing larvae', 'Lady beetles'], role: 'pest' } }),
  ],
};

/* ── Level 4: Pick the tactic (Lesson 4: the management toolbox) ── */
const TACTICS = [
  { id: 'sanitation', label: 'Cultural: remove breeding sites such as decaying coconut logs' },
  { id: 'resistant', label: 'Host-plant resistance: grow resistant varieties, changed every 2–4 seasons' },
  { id: 'conserve', label: 'Biological: conserve spiders and mirid bugs; avoid unnecessary sprays' },
  { id: 'trichogramma', label: 'Biological: release Trichogramma egg parasitoids' },
  { id: 'metarhizium', label: 'Biological: apply Metarhizium fungus against the larvae' },
  { id: 'pheromone', label: 'Behavioral: pheromone lures and traps' },
  { id: 'sticky', label: 'Monitoring: sticky traps' },
  { id: 'quarantine', label: 'Regulatory: quarantine and inspection of planting material' },
  { id: 'calendar', label: 'Chemical: spray a broad-spectrum insecticide every week' },
];
const L4 = {
  title: 'Pest Identification: Pick the Tactic',
  topic: 'Identify each insect pest, then choose a fitting management tactic',
  lesson: 'Representative Insect Pests and Principles of Insect Pest Management',
  instructions: 'Name the group, order and pest, then the tactic from the lesson that fits this pest and this stage. Spraying on a calendar is never the answer: think of the three R\'s.',
  stepCount: 4,
  introduces: 'action',
  actionLabel: 'Best management tactic',
  freeClues: 2,
  cluePenalty: 2,
  background: 'field',
  options: { group: GROUP, order: order('coleoptera', 'lepidoptera', 'hemiptera', 'thysanoptera', 'orthoptera', 'diptera'), species: SPECIES3.concat([{ id: 'thrips', label: 'Thrips' }]), action: TACTICS },
  specimens: [
    S('l4-crb-grub', 'rhinoceros-beetle-grub', { group: 'insect', order: 'coleoptera', species: 'rhinoceros-beetle', action: 'sanitation' }, () => ({
      wings: 'No wings yet: a C-shaped grub, the larva of a beetle.',
      mouthparts: 'Chewing mouthparts.',
      legs: C('Three pairs of short legs near the head.'),
      lifecycle: 'Complete metamorphosis: egg, larva, pupa, adult. The abundance of breeding sites lets it increase fast.',
      damage: 'The adults it becomes cut V-shapes in coconut fronds and cause early nut fall.',
      habitat: 'Breeds in decaying coconut logs.',
    }), { choices: { species: ['rhinoceros-beetle', 'rice-weevil', 'cutworm', 'fall-armyworm'], action: ['sanitation', 'calendar', 'sticky', 'resistant'] }, keyClues: ['habitat', 'lifecycle'], why: 'The grub of the coconut rhinoceros beetle lives in decaying logs: removing those breeding sites (cultural control) stops it at the source.', tip: 'The PCA guide also uses green muscardine fungus, the Oryctes nudivirus and pheromone traps.', dex: CRB_DEX }),
    S('l4-faw-moth', 'fall-armyworm-moth', { group: 'insect', order: 'lepidoptera', species: 'fall-armyworm', action: 'pheromone' }, {
      wings: 'Four wings covered with tiny scales.',
      mouthparts: 'The adult siphons nectar; only the larvae damage plants.',
      lifecycle: 'Complete metamorphosis; females choose where to lay their eggs.',
      damage: 'Its larvae feed on corn, rice and other crops.',
      habitat: 'Corn fields; like many moths, it is active at night.',
    }, { choices: { species: ['fall-armyworm', 'yellow-stem-borer', 'leaf-folder', 'cutworm'], action: ['pheromone', 'calendar', 'sanitation', 'resistant'] }, keyClues: ['mouthparts', 'damage'], why: 'The adult moth does not damage plants; pheromone lures and traps catch the moths and show when they arrive.', tip: 'Control larvae, not adults: lures and traps help you time the action.', dex: FAW_DEX }),
    S('l4-faw-damage', 'fall-armyworm-damage', { group: 'insect', order: 'lepidoptera', species: 'fall-armyworm', action: 'metarhizium' }, {
      wings: 'The pest itself is hidden: the damage is done by caterpillars (larvae of a moth).',
      mouthparts: 'Chewed, ragged holes: chewing mouthparts.',
      lifecycle: 'Larvae feed for days in the whorl before they pupate.',
      damage: 'Ragged holes and damaged whorls on young corn plants.',
      habitat: 'A corn field: first found in the Philippines in 2019, in Cagayan.',
    }, { choices: { species: ['fall-armyworm', 'cutworm', 'rhinoceros-beetle', 'brown-planthopper'], action: ['metarhizium', 'calendar', 'quarantine', 'sticky'] }, keyClues: ['damage'], why: 'Ragged chewing damage in corn whorls by fall armyworm larvae: the DA uses the fungus Metarhizium against the larvae.', tip: 'Trichogramma chilonis attacks its eggs; earwigs and Chelonus formosanus help too.', dex: FAW_DEX }),
    S('l4-ysb', 'yellow-stem-borer-2', { group: 'insect', order: 'lepidoptera', species: 'yellow-stem-borer', action: 'resistant' }, {
      wings: 'Four wings covered with tiny scales.',
      mouthparts: 'The adult siphons; the larva chews inside the stem.',
      lifecycle: 'Larvae bore into tillers after hatching.',
      damage: 'Deadheart in young rice; whitehead (empty panicles) later.',
      habitat: 'Rice fields; some guides use egg-mass counts as an action threshold.',
    }, { choices: { species: ['yellow-stem-borer', 'fall-armyworm', 'leaf-folder', 'cutworm'], action: ['resistant', 'calendar', 'sticky', 'sanitation'] }, keyClues: ['damage'], why: 'Against the yellow stem borer the lesson lists resistant varieties, changed every two to four seasons, plus conserving natural enemies.', tip: 'Harvest before populations peak.', dex: YSB_DEX }),
    S('l4-bph', 'brown-planthopper', { group: 'insect', order: 'hemiptera', species: 'brown-planthopper', action: 'conserve' }, {
      wings: 'Wings held roof-like; short-winged and long-winged forms.',
      mouthparts: 'A piercing-sucking beak.',
      lifecycle: 'Nymphs molt four to five times; after harvest they move to grasses or new rice crops.',
      damage: 'Sucks sap at the plant base; hopperburn in heavy infestations.',
      habitat: 'The base of rice plants.',
    }, { choices: { species: ['brown-planthopper', 'green-leafhopper', 'rice-bug', 'whitefly'], action: ['conserve', 'calendar', 'pheromone', 'trichogramma'] }, keyClues: ['damage', 'habitat'], why: 'Spiders and mirid bugs eat brown planthopper eggs and nymphs; unnecessary sprays kill them and cause resurgence.', tip: 'Also: tolerant varieties, no overlapping crops, remove volunteer plants.', dex: BPH_DEX }),
    S('l4-thrips', 'thrips-2', { group: 'insect', order: 'thysanoptera', species: 'thrips', action: 'sticky' }, () => ({
      wings: 'Very narrow wings fringed with hairs.',
      mouthparts: 'Rasping-sucking mouthparts.',
      legs: C('An extremely small insect, smaller than a grain of rice.'),
      damage: 'Silvery streaks, scarring and distorted growth; can spread viruses.',
      habitat: C('Hides inside flowers and young leaves.'),
    }), { choices: { species: ['thrips', 'whitefly', 'banana-aphid', 'mealybug'], action: ['sticky', 'calendar', 'sanitation', 'metarhizium'] }, keyClues: ['wings', 'damage'], why: 'Thrips are tiny and hide in flowers: monitor them with sticky traps before deciding anything.', tip: 'Rasping-sucking damage looks silvery and scarred.', dex: { id: 'thrips', common: 'Western flower thrips', scientific: 'Frankliniella occidentalis', order: 'Thysanoptera', keyClues: ['narrow fringed wings', 'rasping-sucking', 'tiny'], damage: 'Silvery streaks, scarring and distortion; virus vector.', tactics: ['Monitor with sticky traps'], role: 'pest' } }),
  ],
};

/* ── Level 5: Rats and rice birds (Lesson 5: Vertebrate Pests) ── */
const VERT_ACTIONS = [
  { id: 'sync-plant', label: 'Plant and harvest within about two weeks of neighbouring farms' },
  { id: 'stubble', label: 'Manage the stubble after harvest and act as a community' },
  { id: 'vary-scare', label: 'Scare birds, changing the method often (bird boys, rattling cans, nets)' },
  { id: 'target', label: 'Target only the birds that really damage rice; protect the others' },
  { id: 'store-proof', label: 'Keep harvested grain in rodent-proof storage' },
  { id: 'spray', label: 'Spray an insecticide over the field' },
];
const RAT_TACTICS = ['Plant within about two weeks of neighbours', 'Proper stubble management after harvest', 'Community-level action (rats re-invade from nearby fields)'];
const ratClues = (extra) => () => ({
  wings: 'No wings.',
  mouthparts: C('Gnawing front teeth (incisors) that keep growing.'),
  antennae: 'No antennae: it is a vertebrate (it has a backbone).',
  legs: C('Four legs, fur and a long, scaly tail.'),
  lifecycle: 'A female can have as many as 120 young in a cropping season; pregnancy lasts about 21 days, and rat numbers rise at harvest.',
  ...extra,
});
const birdClues = (extra) => () => ({
  wings: 'Feathered wings.',
  mouthparts: C('A short, thick, cone-shaped beak for cracking seeds.'),
  antennae: 'No antennae: it is a vertebrate (it has a backbone).',
  legs: C('Two legs; the body is covered with feathers.'),
  damage: 'Eats rice mostly from the milky stage to early maturity of the crop.',
  ...extra,
});
const L5 = {
  title: 'Pest Identification: Rats and Rice Birds',
  topic: 'Vertebrate pests: rodents and rice-eating birds',
  lesson: 'Vertebrate Pests',
  instructions: 'Rats and birds are vertebrates. Name the group, the kind (order), the species, and the management the lesson recommends. Rats need planning at the community level.',
  stepCount: 4,
  actionLabel: 'Best management',
  freeClues: 2,
  cluePenalty: 3,
  background: 'field',
  options: {
    group: GROUP,
    order: [{ id: 'rodentia', label: 'Rodentia (rodents)' }, { id: 'aves', label: 'Aves (birds)' }, { id: 'insecta', label: 'Insecta (insects)' }, { id: 'reptilia', label: 'Reptilia (reptiles)' }],
    species: [
      { id: 'asian-house-rat', label: 'Asian house rat' }, { id: 'rice-field-rat', label: 'Rice-field rat' }, { id: 'polynesian-rat', label: 'Polynesian rat' }, { id: 'house-mouse', label: 'House mouse' },
      { id: 'tree-sparrow', label: 'Eurasian tree sparrow' }, { id: 'munia', label: 'Munia' }, { id: 'java-sparrow', label: 'Java sparrow' },
    ],
    action: VERT_ACTIONS,
  },
  specimens: [
    S('l5-house-rat', 'asian-house-rat', { group: 'vertebrate', order: 'rodentia', species: 'asian-house-rat', action: 'stubble' }, ratClues({
      damage: 'Eats and cuts rice and coconut; eats and contaminates stored grain; gnaws sacks, wires and buildings.',
      habitat: 'The main rodent pest of rice and coconut in the Philippines; in a Luzon study most nests were in coconut groves, about 22 m from the nearest rice field.',
    }), { choices: { species: ['asian-house-rat', 'rice-field-rat', 'polynesian-rat', 'house-mouse'], action: ['stubble', 'spray', 'vary-scare', 'target'] }, keyClues: ['habitat'], why: 'The Asian house rat is the main rodent pest of rice and coconut. Rats are mobile and re-invade, so stubble management and community action work best.', tip: 'Plan rat control at the community level, not on one farm.', dex: { id: 'asian-house-rat', common: 'Asian house rat', scientific: 'Rattus tanezumi', order: 'Rodentia', keyClues: ['gnawing incisors', 'fur and scaly tail', 'nests in coconut groves'], damage: 'Eats and cuts rice and coconut; damages stored grain and property; spreads diseases.', enemies: ['Barn owl (needs instructor confirmation)'], tactics: RAT_TACTICS, role: 'pest' } }),
    S('l5-field-rat', 'rice-field-rat', { group: 'vertebrate', order: 'rodentia', species: 'rice-field-rat', action: 'sync-plant' }, ratClues({
      damage: 'Eats and cuts rice plants in the field.',
      habitat: 'A rat of rice fields; in the Philippines it is not found on Luzon.',
    }), { choices: { species: ['rice-field-rat', 'asian-house-rat', 'polynesian-rat', 'house-mouse'], action: ['sync-plant', 'spray', 'vary-scare', 'store-proof'] }, keyClues: ['habitat'], why: 'Year-round planting extends rat breeding; planting within about two weeks of neighbours keeps rat numbers down.', tip: 'Synchronous planting helps against both rats and birds.', dex: { id: 'rice-field-rat', common: 'Rice-field rat', scientific: 'Rattus argentiventer', order: 'Rodentia', keyClues: ['gnawing incisors', 'lives in rice fields', 'not on Luzon'], damage: 'Eats and cuts rice in the field.', tactics: RAT_TACTICS, role: 'pest' } }),
    S('l5-polynesian-rat', 'polynesian-rat', { group: 'vertebrate', order: 'rodentia', species: 'polynesian-rat', action: 'stubble' }, ratClues({
      damage: 'One of the rodent pests of rice named in the lesson.',
      habitat: C('A small rat of fields and villages.'),
    }), { choices: { species: ['polynesian-rat', 'asian-house-rat', 'house-mouse', 'rice-field-rat'], action: ['stubble', 'spray', 'target', 'vary-scare'] }, keyClues: ['lifecycle'], why: 'Rattus exulans is another rodent pest; like all rats it breeds fast and moves between fields, so manage stubble and act together.', tip: 'Rats are intelligent and active at night: plan control with neighbours.', dex: { id: 'polynesian-rat', common: 'Polynesian rat', scientific: 'Rattus exulans', order: 'Rodentia', keyClues: ['gnawing incisors', 'small rat'], damage: 'Eats rice and stored food.', tactics: RAT_TACTICS, role: 'pest' } }),
    S('l5-mouse', 'house-mouse', { group: 'vertebrate', order: 'rodentia', species: 'house-mouse', action: 'store-proof' }, ratClues({
      legs: C('Four legs, fur and a long tail; much smaller than a rat.'),
      damage: 'Rodents eat and contaminate stored grain, so food already produced is wasted.',
      habitat: 'Houses and storage buildings.',
    }), () => ({ choices: { species: ['house-mouse', 'polynesian-rat', 'asian-house-rat', 'rice-field-rat'], action: ['store-proof', 'spray', 'vary-scare', 'sync-plant'] }, keyClues: ['damage', 'habitat'], why: C('The house mouse damages stored grain: keeping harvested grain in rodent-proof storage protects it.'), tip: 'Losses after harvest count too.', dex: { id: 'house-mouse', common: 'House mouse', scientific: 'Mus musculus', order: 'Rodentia', keyClues: ['gnawing incisors', 'small size', 'lives in buildings'], damage: 'Eats and contaminates stored grain.', tactics: ['Rodent-proof storage (needs instructor confirmation)'], role: 'pest' } })),
    S('l5-tree-sparrow', 'tree-sparrow', { group: 'vertebrate', order: 'aves', species: 'tree-sparrow', action: 'vary-scare' }, birdClues({
      habitat: 'One of the rice-eating birds called maya in the Philippines.',
      legs: C('Two legs; feathered body; a dark spot on each cheek.'),
    }), { choices: { species: ['tree-sparrow', 'munia', 'java-sparrow'], action: ['vary-scare', 'spray', 'store-proof', 'stubble'] }, keyClues: ['habitat', 'damage'], why: 'The Eurasian tree sparrow is a maya. Scaring works only if the method is changed often.', tip: 'Better still: plant and harvest with your neighbours and harvest early.', dex: { id: 'tree-sparrow', common: 'Eurasian tree sparrow', scientific: 'Passer montanus', order: 'Aves (Passeriformes)', keyClues: ['seed-eating beak', 'cheek spot'], damage: 'Eats rice from the milky stage to early maturity.', tactics: ['Vary scaring methods', 'Plant and harvest with neighbours; harvest early'], role: 'pest' } }),
    S('l5-munia', 'scaly-breasted-munia', { group: 'vertebrate', order: 'aves', species: 'munia', action: 'sync-plant' }, birdClues({
      habitat: 'Munias (Lonchura) are rice-eating birds called maya in the Philippines.',
      legs: C('Two legs; feathers with a scaly pattern on the breast.'),
    }), { choices: { species: ['munia', 'tree-sparrow', 'java-sparrow'], action: ['sync-plant', 'spray', 'store-proof', 'stubble'] }, keyClues: ['legs', 'habitat'], why: 'A munia: planting and harvesting at the same time as neighbouring farms (and harvesting early) shortens the time birds can feed.', tip: 'Most birds in rice fields do not eat rice: target only the ones that do.', dex: { id: 'munia', common: 'Scaly-breasted munia', scientific: 'Lonchura punctulata', order: 'Aves (Passeriformes)', keyClues: ['seed-eating beak', 'scaly breast pattern'], damage: 'Eats rice from the milky stage to early maturity.', tactics: ['Plant and harvest with neighbours; harvest early', 'Vary scaring methods'], role: 'pest' } }),
    S('l5-java-sparrow', 'java-sparrow', { group: 'vertebrate', order: 'aves', species: 'java-sparrow', action: 'target' }, birdClues({
      habitat: 'A specialised rice eater.',
      legs: C('Two legs; a large, thick beak and a large cheek patch.'),
    }), { choices: { species: ['java-sparrow', 'tree-sparrow', 'munia'], action: ['target', 'spray', 'store-proof', 'stubble'] }, keyClues: ['habitat'], why: 'The Java sparrow is a specialised rice eater; only four of more than 50 bird species at the IRRI farm ate rice, so target the real culprits and protect the rest.', tip: 'Protect the birds that eat weed seeds and insects.', dex: { id: 'java-sparrow', common: 'Java sparrow', scientific: 'Padda oryzivora', order: 'Aves (Passeriformes)', keyClues: ['large thick beak', 'specialised rice eater'], damage: 'Eats rice in the field.', tactics: ['Target only damaging birds', 'Vary scaring methods'], role: 'pest' } }),
  ],
};

/* ── Level 6: Friends of the farmer (Lesson 6: Natural Enemies) ── */
const L6 = {
  title: 'Pest Identification: Friends of the Farmer',
  topic: 'Natural enemies: predators, parasitoids, pathogens and a vertebrate predator',
  lesson: 'Natural Enemies of Insects and Vertebrate Pests',
  instructions: 'These are the farmer\'s friends. Name the group, the order or kind, the species, and what it attacks. Natural enemies are the basis of biological control.',
  stepCount: 4,
  actionLabel: 'What it attacks',
  freeClues: 2,
  cluePenalty: 3,
  background: 'lab',
  options: {
    group: GROUP.concat([{ id: 'pathogen', label: 'Pathogen (fungus or virus)' }]),
    order: [
      { id: 'coleoptera', label: 'Coleoptera' }, { id: 'neuroptera', label: 'Neuroptera' }, { id: 'hemiptera', label: 'Hemiptera' }, { id: 'hymenoptera', label: 'Hymenoptera' },
      { id: 'odonata', label: 'Odonata' }, { id: 'araneae', label: 'Araneae (spiders)' }, { id: 'lepidoptera', label: 'Lepidoptera' }, { id: 'diptera', label: 'Diptera' },
      { id: 'fungus', label: 'A fungus (not an animal)' }, { id: 'strigiformes', label: 'Strigiformes (owls)' },
    ],
    species: [
      { id: 'lady-beetle', label: 'Lady beetle' }, { id: 'lacewing', label: 'Green lacewing' }, { id: 'mirid', label: 'Mirid bug' }, { id: 'lynx-spider', label: 'Lynx spider' },
      { id: 'trichogramma', label: 'Trichogramma wasp' }, { id: 'metarhizium', label: 'Green muscardine fungus (Metarhizium)' }, { id: 'dragonfly', label: 'Dragonfly' }, { id: 'barn-owl', label: 'Barn owl' },
      { id: 'brown-planthopper', label: 'Brown planthopper' }, { id: 'earwig', label: 'Earwig' }, { id: 'rice-bug', label: 'Rice bug' },
    ],
    action: [
      { id: 'aphids', label: 'Aphids and other small, soft insects' },
      { id: 'bph', label: 'Brown planthopper eggs and nymphs' },
      { id: 'pest-eggs', label: 'Eggs of stem borers and fall armyworm' },
      { id: 'larvae', label: 'Fall armyworm larvae and rhinoceros beetle grubs' },
      { id: 'flying', label: 'Flying insects' },
      { id: 'rodents', label: 'Rats and mice' },
      { id: 'crops', label: 'Rice and corn plants (it is a pest)' },
    ],
  },
  specimens: [
    S('l6-lady-beetle', 'lady-beetle', { group: 'insect', order: 'coleoptera', species: 'lady-beetle', action: 'aphids' }, () => ({
      wings: 'Hard, shell-like front wings meeting in a straight line down the back.',
      mouthparts: 'Chewing mouthparts.',
      legs: C('Six short legs under a rounded, dome-shaped body.'),
      lifecycle: 'Complete metamorphosis: the larvae are predators too.',
      damage: C('None to crops: adults and larvae eat aphids and other small insects.'),
      habitat: 'FAO notes lady beetles and green lacewings as key components of IPM; ladybirds also attack stem borers.',
    }), { choices: { species: ['lady-beetle', 'rice-bug', 'earwig', 'mirid'], action: ['aphids', 'crops', 'rodents', 'flying'] }, keyClues: ['wings', 'habitat'], why: 'A beetle (hard front wings) that is a predator: the lady beetle, a key natural enemy in IPM.', tip: 'Conserve lady beetles: broad-spectrum sprays kill them and cause resurgence.', dex: { id: 'lady-beetle', common: 'Six-spotted lady beetle', scientific: 'Cheilomenes sexmaculata', order: 'Coleoptera', keyClues: ['hard front wings', 'dome-shaped body', 'predator'], damage: 'A predator: eats aphids and small insects (needs instructor confirmation for aphids).', enemies: ['Aphids', 'Small insects', 'Stem borers'], tactics: ['Conserve: avoid unnecessary sprays'], role: 'enemy' } }),
    S('l6-lacewing', 'green-lacewing', { group: 'insect', order: 'neuroptera', species: 'lacewing', action: 'aphids' }, () => ({
      wings: 'Four net-veined wings held roof-like over the body.',
      mouthparts: 'Chewing; the larvae suck the body fluids of their prey.',
      antennae: C('Long, thin antennae.'),
      lifecycle: 'Complete metamorphosis; the larvae are the predators.',
      damage: 'None to crops: its larvae are predators of aphids and small insects.',
    }), { choices: { species: ['lacewing', 'dragonfly', 'trichogramma', 'mirid'], action: ['aphids', 'crops', 'rodents', 'larvae'] }, keyClues: ['wings', 'lifecycle'], why: 'Four delicate net-veined wings held roof-like: a lacewing (Neuroptera); its larvae eat aphids.', tip: 'FAO notes green lacewings as key components of IPM.', dex: { id: 'lacewing', common: 'Green lacewing', scientific: 'Chrysopidae', order: 'Neuroptera', keyClues: ['net-veined wings held roof-like', 'predatory larvae'], damage: 'None: larvae eat aphids and small insects.', enemies: ['Aphids', 'Small insects'], tactics: ['Conserve: avoid unnecessary sprays'], role: 'enemy' } }),
    S('l6-mirid', 'mirid-bug', { group: 'insect', order: 'hemiptera', species: 'mirid', action: 'bph' }, () => ({
      wings: 'Front wings half-hard, half-membranous: a true bug.',
      mouthparts: 'A piercing-sucking beak.',
      antennae: C('Long antennae.'),
      lifecycle: 'Gradual metamorphosis.',
      damage: 'None to rice: mirid bugs eat brown planthopper eggs and nymphs.',
      habitat: 'At the base of rice plants, where planthoppers live.',
    }), { choices: { species: ['mirid', 'brown-planthopper', 'rice-bug', 'lady-beetle'], action: ['bph', 'crops', 'rodents', 'flying'] }, keyClues: ['damage', 'habitat'], why: 'A true bug that hunts planthopper eggs and nymphs: the mirid bug, a predator to conserve.', tip: 'Not every bug is a pest: correct identification first.', dex: { id: 'mirid', common: 'Mirid bug', scientific: 'Cyrtorhinus lividipennis', order: 'Hemiptera', keyClues: ['piercing-sucking beak', 'half-hard front wings', 'predator'], damage: 'None: eats planthopper eggs and nymphs.', enemies: ['Brown planthopper eggs and nymphs'], tactics: ['Conserve: avoid unnecessary sprays'], role: 'enemy' } }),
    S('l6-lynx-spider', 'lynx-spider', { group: 'spider-mite', order: 'araneae', species: 'lynx-spider', action: 'bph' }, () => ({
      wings: 'No wings.',
      mouthparts: C('Fangs that bite and hold its prey.'),
      antennae: 'No antennae.',
      legs: 'Eight spiny legs; two body regions.',
      damage: 'None to crops: spiders eat planthopper eggs and nymphs.',
      habitat: C('Hunts on rice and other crop leaves.'),
    }), { choices: { species: ['lynx-spider', 'mirid', 'lady-beetle', 'earwig'], action: ['bph', 'crops', 'rodents', 'pest-eggs'] }, keyClues: ['legs', 'antennae'], why: 'Eight legs and no antennae: a spider, one of the predators that eat brown planthoppers.', tip: 'Predatory spiders are part of biological control.', dex: { id: 'lynx-spider', common: 'Lynx spider', scientific: 'Oxyopes javanus', order: 'Araneae (class Arachnida)', keyClues: ['8 spiny legs', 'no antennae'], damage: 'None: a predator of planthoppers and other insects.', enemies: ['Planthoppers', 'Small insects'], tactics: ['Conserve: avoid unnecessary sprays'], role: 'enemy' } }),
    S('l6-trichogramma', 'trichogramma', { group: 'insect', order: 'hymenoptera', species: 'trichogramma', action: 'pest-eggs' }, () => ({
      wings: 'Two pairs of membranous wings; a very tiny wasp.',
      mouthparts: 'Chewing mouthparts.',
      antennae: C('Short, elbowed antennae.'),
      lifecycle: C('Its young develop inside the egg of another insect.'),
      damage: 'None to crops: an egg parasitoid. The DA uses Trichogramma chilonis against fall armyworm eggs.',
      habitat: 'Egg parasitoid wasps attack stem borer eggs in rice.',
    }), { choices: { species: ['trichogramma', 'lacewing', 'mirid', 'dragonfly'], action: ['pest-eggs', 'crops', 'rodents', 'aphids'] }, keyClues: ['damage', 'wings'], why: 'A tiny wasp (Hymenoptera) that lays its eggs inside pest eggs: Trichogramma, an egg parasitoid.', tip: 'Parasitoid wasps can be released (augmentation) as well as conserved.', dex: { id: 'trichogramma', common: 'Trichogramma wasp', scientific: 'Trichogramma chilonis', order: 'Hymenoptera', keyClues: ['two pairs of membranous wings', 'tiny', 'egg parasitoid'], damage: 'None: kills pest eggs from the inside.', enemies: ['Fall armyworm eggs', 'Stem borer eggs'], tactics: ['Release (augmentation) and conserve'], role: 'enemy' } }),
    S('l6-metarhizium', 'metarhizium', { group: 'pathogen', order: 'fungus', species: 'metarhizium', action: 'larvae' }, () => ({
      wings: 'Not an animal: a fungus that grows on insects.',
      mouthparts: C('No mouthparts: the fungus grows through the body of the insect.'),
      legs: C('Powdery spores cover the dead insect (green muscardine).'),
      lifecycle: C('Spreads by spores to new hosts.'),
      damage: 'Used against fall armyworm larvae; green muscardine fungus is used against rhinoceros beetles.',
      habitat: 'A pathogen: one of the three kinds of natural enemies (predators, parasitoids and pathogens).',
    }), { choices: { species: ['metarhizium', 'trichogramma', 'lady-beetle', 'brown-planthopper'], action: ['larvae', 'crops', 'rodents', 'flying'] }, keyClues: ['damage', 'habitat'], why: 'A beetle grub covered with spores: the green muscardine fungus (Metarhizium), a pathogen used in biological control.', tip: 'Pathogens are natural enemies too.', dex: { id: 'metarhizium', common: 'Green muscardine fungus', scientific: 'Metarhizium majus', order: 'A fungus (pathogen)', keyClues: ['spores on a dead insect', 'not an animal'], damage: 'None to crops: kills insect larvae and grubs.', enemies: ['Fall armyworm larvae', 'Rhinoceros beetle grubs'], tactics: ['Apply as a biological control agent'], role: 'enemy' } }),
    S('l6-dragonfly', 'dragonfly', { group: 'insect', order: 'odonata', species: 'dragonfly', action: 'flying' }, () => ({
      wings: 'Two pairs of long, net-veined wings.',
      mouthparts: 'Chewing mouthparts.',
      antennae: 'Very short antennae and very large eyes.',
      lifecycle: 'Gradual metamorphosis; the nymphs live in water.',
      damage: 'None to crops: a predator of flying insects.',
      habitat: C('Flies over rice paddies and ponds.'),
    }), { choices: { species: ['dragonfly', 'lacewing', 'trichogramma', 'earwig'], action: ['flying', 'crops', 'rodents', 'bph'] }, keyClues: ['wings', 'antennae'], why: 'Long net-veined wings and very large eyes: a dragonfly (Odonata), a predator of flying insects.', tip: 'Aquatic nymphs need clean water.', dex: { id: 'dragonfly', common: 'Globe skimmer dragonfly', scientific: 'Pantala flavescens', order: 'Odonata', keyClues: ['long net-veined wings', 'very large eyes', 'aquatic nymphs'], damage: 'None: catches flying insects.', enemies: ['Flying insects'], role: 'enemy' } }),
    S('l6-barn-owl', 'barn-owl', { group: 'vertebrate', order: 'strigiformes', species: 'barn-owl', action: 'rodents' }, () => ({
      wings: 'Feathered wings.',
      mouthparts: C('A hooked beak for tearing prey.'),
      antennae: 'No antennae: it is a vertebrate (it has a backbone).',
      legs: C('Two legs with sharp talons.'),
      damage: C('None to crops: it hunts rats and mice at night.'),
      habitat: C('Roosts in barns, trees and buildings near fields.'),
    }), () => ({ choices: { species: ['barn-owl', 'dragonfly', 'lady-beetle', 'lynx-spider'], action: ['rodents', 'crops', 'flying', 'aphids'] }, keyClues: ['damage', 'legs'], why: C('A bird of prey with talons that hunts at night: the barn owl, a natural enemy of rats (a vertebrate predator).'), tip: 'Natural enemies of vertebrate pests matter too.', dex: { id: 'barn-owl', common: 'Barn owl', scientific: 'Tyto alba', order: 'Strigiformes (class Aves)', keyClues: ['talons', 'hooked beak', 'hunts at night'], damage: 'None: hunts rodents (needs instructor confirmation).', enemies: ['Rats', 'Mice'], role: 'enemy' } })),
  ],
};

const levels = [L1, L2, L3, L4, L5, L6].map((l) => ({ triesPerSpecimen: 3, tryPenalty: 4, hintPenalty: 5, hintsPerLevel: 2, ...l }));
const out = {
  note: 'Module 3 Pest Identification: six levels. Built by build-module-3.cjs; installed by scripts/install-pest-identification.js. Photos: frontend/public/images/entomology/module-3/.',
  // The lesson of each level, by lessonNumber (the level goes on that lesson's next main-game mission).
  lessonNumbers: [1, 1, 4, 4, 5, 6],
  levels,
};
fs.writeFileSync(path.join(__dirname, 'module-3.json'), `${JSON.stringify(out, null, 2)}\n`);
// Which specimen each flagged fact belongs to (matched after the build).
for (const r of review) {
  for (const [li, l] of levels.entries()) {
    const sp = l.specimens.find((x) => JSON.stringify(x).includes(JSON.stringify(r.text).slice(1, -1)));
    if (sp) { r.specimen = sp.id; r.level = li + 1; break; }
  }
}
fs.writeFileSync(path.join(__dirname, 'needs-review.json'), `${JSON.stringify(review.filter((r) => r.level), null, 2)}\n`);
console.log(`${levels.length} levels, ${levels.reduce((n, l) => n + l.specimens.length, 0)} specimens, ${review.length} facts for instructor review.`);
