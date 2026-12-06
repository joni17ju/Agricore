/**
 * Builds module-3.json: the six levels of the Module 3 Bug Lab (Agricultural
 * Entomology). Edit the data here, then run (from backend/):
 *
 *   node content/pest-id/build-module-3.cjs
 *   npm run check:pest-lab                 (photos, hotspots, keys, defence)
 *
 * The texts of the Pest Dex cards, the "why" and the tips, and the life cycle,
 * damage and habitat facts come from library-v1.json (the earlier Pest
 * Identification content, written from the Module 3 lessons; its facts that
 * are not stated in the lessons are listed in docs/instructor-review.md).
 *
 * Hotspots: positions in percent of the photo (x from the left, y from the
 * top), a radius r (percent of the photo's width) and the lens zoom needed to
 * see them. They were placed by looking at every photo; adjust them with the
 * calibration page (/pest-lab/calibrate?level=1&specimen=…, development and
 * instructors only) and paste its JSON back here.
 */
const fs = require('fs');
const path = require('path');

const lib = JSON.parse(fs.readFileSync(path.join(__dirname, 'library-v1.json'), 'utf8'));
const libSpecimen = (id) => {
  for (const l of lib.levels) for (const s of l.specimens) if (s.id === id) return s;
  throw new Error(`library-v1.json has no specimen ${id}`);
};
const libClue = (id, k) => {
  const c = libSpecimen(id).clues?.[k];
  if (!c) throw new Error(`library-v1.json: ${id} has no ${k} clue`);
  return typeof c === 'string' ? c : c.text;
};

/** A hotspot feature (a body part on the photo). */
const H = (cat, x, y, r, zoom, title, text) => ({ id: cat, cat, title, text, hotspot: { x, y, r, zoom } });
/** A caption chip (a fact that cannot be pointed at on the photo). */
const C = (cat, title, text) => ({ id: cat, cat, title, text });
const photo = (file, focus, scale) => ({ file: `${file}.webp`, thumb: `thumbs/${file}.webp`, ...(focus ? { focus, scale } : {}) });

/** One specimen: its photo, features, answer and the reused texts. */
function S(id, from, file, card, answer, features, extra = {}) {
  const s = libSpecimen(from);
  return { id, card, photo: photo(file), features, answer, ...extra, why: extra.why ?? s.why, tip: extra.tip ?? s.tip, dex: { ...s.dex, ...(extra.dex ?? {}) } };
}
const chip = (from, cat, title) => C(cat, title, libClue(from, cat));

// No hints of any kind (lab 4): a locked question just says which part to find.
const RULES_EARLY = { freeReveals: 99, revealPenalty: 0 };
const RULES_LATE = (pen) => ({ freeReveals: 4, revealPenalty: pen, maxRevealPenalty: 10 });
const TRIES = { triesPerSpecimen: 3, tryPenalty: 4, maxTryPenalty: 20 };

// ── Keys (one per level; instructors may edit them: questions, the feature each needs, answers and the reason a wrong answer is wrong) ──
const Q = (q, needs, options) => ({ q, needs, options });
const O = (id, label, to, whyNot, pic) => ({ id, label, ...(to.startsWith('=') ? { result: to.slice(1) } : { next: to }), whyNot, ...(pic ? { pic } : {}) });

const RESULTS = {
  insect: { label: 'Arthropod: insect', note: '6 legs' },
  'spider-mite': { label: 'Arthropod: spider or mite', note: '8 legs, no antennae' },
  myriapod: { label: 'Arthropod: millipede or centipede', note: 'many legs' },
  rodent: { label: 'Vertebrate pest: rodent', note: 'fur and gnawing front teeth' },
  bird: { label: 'Vertebrate pest: bird', note: 'feathers and a beak' },
  diptera: { label: 'Insect: true fly (Diptera)', note: 'one pair of wings' },
  coleoptera: { label: 'Insect: beetle (Coleoptera)', note: 'hard front wings' },
  lepidoptera: { label: 'Insect: moth or butterfly (Lepidoptera)', note: 'scaly wings' },
  'lepidoptera-larva': { label: 'Insect: caterpillar, a moth larva (Lepidoptera)', note: 'true legs and false legs' },
  'coleoptera-larva': { label: 'Insect: grub, a beetle larva (Coleoptera)', note: 'only true legs, C-shaped body' },
  hemiptera: { label: 'Insect: true bug or hopper (Hemiptera)', note: 'a sucking beak' },
  orthoptera: { label: 'Insect: grasshopper (Orthoptera)', note: 'leathery wings, chewing jaws' },
  thysanoptera: { label: 'Insect: thrips (Thysanoptera)', note: 'narrow fringed wings' },
  'seed-bird': { label: 'Vertebrate pest: seed-eating bird', note: 'feathers, cone-shaped beak' },
  'bird-of-prey': { label: 'Vertebrate: bird of prey', note: 'hooked beak, strong claws' },
  shrew: { label: 'Vertebrate: shrew (not a rodent)', note: 'many small pointed teeth' },
  reptile: { label: 'Vertebrate: reptile', note: 'dry scales' },
  spider: { label: 'Arthropod: spider', note: '8 legs, no antennae' },
  odonata: { label: 'Insect: dragonfly (Odonata)', note: 'net-veined wings held flat' },
  neuroptera: { label: 'Insect: lacewing (Neuroptera)', note: 'lacy wings folded like a roof' },
};
const results = (...ids) => Object.fromEntries(ids.map((id) => [id, RESULTS[id]]));

/** The first question when a level mixes vertebrates and arthropods (Lesson 1: arthropods have a hard exoskeleton and jointed legs). */
const GROUP = (vertNext, arthNext) => Q('Does it have fur or feathers, or a hard outer shell with jointed legs?', 'covering', [
  O('backbone', 'Fur or feathers: it has a backbone', vertNext, 'Look again: it has a hard outer shell. It is an arthropod.', 'fur-feathers'),
  O('shell', 'A hard outer shell and jointed legs', arthNext, 'Look again: it has fur or feathers. It has a backbone.', 'shell'),
]);
const VERT = Q('Does it have gnawing teeth and fur, or a beak and feathers?', 'mouthparts', [
  O('gnaw', 'Gnawing front teeth and fur', '=rodent', 'Rodents have gnawing teeth. This one has a beak.', 'teeth'),
  O('beak', 'A beak and feathers', '=bird', 'Birds have a beak. This one has gnawing teeth.', 'beak'),
]);
const LEGS = (six = '=insect', eight = '=spider-mite') => Q('How many legs does it have?', 'legs', [
  O('six', '6 legs', six, 'Insects have 6 legs. Count the legs again.', 'legs-6'),
  O('eight', '8 legs', eight, 'Spiders and mites have 8 legs. Count again.', 'legs-8'),
  O('many', 'Many legs', '=myriapod', 'Millipedes and centipedes have many legs. Count again.', 'legs-many'),
]);
const KEY_L1 = {
  start: 'group',
  nodes: { group: GROUP('vert', 'legs'), vert: VERT, legs: LEGS() },
  results: results('rodent', 'bird', 'insect', 'spider-mite', 'myriapod'),
};

const FRONT = (extra = [], leathery = 'mouth', leatheryLabel = 'Leathery, or half hard and half thin') => Q('What are the front wings like?', 'wings', [
  O('hard', 'Hard, shell-like covers that meet in a straight line', '=coleoptera', 'Hard wing covers mean beetles (Coleoptera). These front wings are not hard shells.', 'wings-hard'),
  O('scales', 'Covered with tiny scales, like dust', '=lepidoptera', 'Scaly wings mean moths and butterflies (Lepidoptera). These wings have no scales.', 'wings-scales'),
  O('leathery', leatheryLabel, leathery, 'Leathery or half-hard wings belong to grasshoppers and bugs. These are different.', 'wings-leathery'),
  ...extra,
]);
const MOUTH = Q('What are its mouthparts like?', 'mouthparts', [
  O('beak', 'A long beak for piercing and sucking', '=hemiptera', 'A sucking beak means a true bug (Hemiptera). This insect chews with jaws.', 'mouth-beak'),
  O('jaws', 'Strong jaws for biting and chewing', '=orthoptera', 'Chewing jaws mean grasshoppers (Orthoptera). This insect sucks with a beak.', 'mouth-jaws'),
]);
const PAIRS = (next) => Q('How many pairs of wings does it have?', 'wings', [
  O('one', 'One pair of clear wings', '=diptera', 'True flies have one pair of wings. This insect has two pairs.', 'wings-1'),
  O('two', 'Two pairs (the front pair may be hard covers)', next, 'Look again: this insect has only one pair of wings.', 'wings-2'),
]);

const KEY_L2 = {
  start: 'pairs',
  note: 'These are all insects.',
  nodes: { pairs: PAIRS('front'), front: FRONT(), mouth: MOUTH },
  results: results('diptera', 'coleoptera', 'lepidoptera', 'hemiptera', 'orthoptera'),
};

const WINGED = Q('Does it have wings?', 'wings', [
  O('yes', 'Yes: it is an adult with wings', 'pairs', 'This one has no wings yet: it is a young stage (a larva).', 'wings-yes'),
  O('no', 'No wings: a soft young stage (larva)', 'larva', 'Look again: this one is an adult with wings.', 'larva'),
]);
const LARVA = Q('What legs does the larva have?', 'legs', [
  O('prolegs', 'True legs and fleshy false legs on the belly', '=lepidoptera-larva', 'Caterpillars have false legs on the belly. This larva has only true legs.', 'larva-prolegs'),
  O('true-only', 'Only true legs, and a C-shaped body', '=coleoptera-larva', 'Beetle grubs have only true legs. This larva has false legs too.', 'larva-grub'),
]);
const KEY_L3 = {
  start: 'winged',
  note: 'These are all insects.',
  nodes: { winged: WINGED, pairs: PAIRS('front'), front: FRONT([], 'mouth', 'Clear or half-hard, held like a roof over the body'), mouth: MOUTH, larva: LARVA },
  results: results('diptera', 'coleoptera', 'lepidoptera', 'hemiptera', 'orthoptera', 'lepidoptera-larva', 'coleoptera-larva'),
};
const KEY_L4 = {
  start: 'winged',
  note: 'These are all insects.',
  nodes: {
    winged: WINGED,
    pairs: PAIRS('front'),
    front: FRONT([O('fringe', 'Very narrow, with a fringe of long hairs', '=thysanoptera', 'Narrow wings fringed with hairs mean thrips (Thysanoptera). These wings are broad.', 'wings-fringe')], 'mouth', 'Clear or half-hard, held like a roof over the body'),
    mouth: MOUTH,
    larva: LARVA,
  },
  results: results('diptera', 'coleoptera', 'lepidoptera', 'hemiptera', 'orthoptera', 'thysanoptera', 'lepidoptera-larva', 'coleoptera-larva'),
};
const KEY_L5 = {
  start: 'cover',
  note: 'These all have a backbone: vertebrates.',
  nodes: {
    cover: Q('What covers its body?', 'covering', [
      O('fur', 'Fur (hair)', 'teeth', 'This animal has feathers, not fur.', 'fur'),
      O('feathers', 'Feathers', 'beak', 'This animal has fur, not feathers.', 'feathers'),
      O('scales', 'Dry scales', '=reptile', 'Reptiles have dry scales. Look at the body again.', 'scales'),
    ]),
    teeth: Q('What are its front teeth like?', 'mouthparts', [
      O('gnaw', 'Long gnawing front teeth that never stop growing', '=rodent', 'Rodents have long gnawing front teeth. Look at the teeth again.', 'teeth'),
      O('pointed', 'Many small pointed teeth and a long thin snout', '=shrew', 'Shrews have many small pointed teeth and eat insects. This animal gnaws.', 'teeth-pointed'),
    ]),
    beak: Q('What is its beak like?', 'mouthparts', [
      O('cone', 'Short, thick and cone-shaped, for cracking seeds', '=seed-bird', 'A short thick beak cracks seeds. Look at the beak again.', 'beak'),
      O('hook', 'Hooked, with strong curved claws', '=bird-of-prey', 'Hooked beaks belong to birds of prey like owls. This bird cracks seeds.', 'beak-hook'),
    ]),
  },
  results: results('rodent', 'seed-bird', 'bird-of-prey', 'shrew', 'reptile'),
};
const KEY_L6 = {
  start: 'group',
  nodes: {
    group: GROUP('vert', 'legs'),
    vert: VERT,
    legs: LEGS('front', '=spider'),
    front: Q('What are the front wings like?', 'wings', [
      O('hard', 'Hard, shell-like covers', '=coleoptera', 'Hard covers mean beetles, like lady beetles. These wings are thin and clear.', 'wings-hard'),
      O('net', 'Thin, clear and full of veins, like a net', 'rest', 'Net-veined wings belong to dragonflies and lacewings. These front wings are hard covers.', 'wings-net'),
      O('scales', 'Covered with tiny scales', '=lepidoptera', 'Scaly wings mean moths and butterflies. These wings have no scales.', 'wings-scales'),
    ]),
    rest: Q('How does it hold its wings, and what is its body like?', 'body', [
      O('flat', 'Wings held out flat; long thin abdomen; huge eyes', '=odonata', 'Dragonflies hold their wings out flat. This one folds them like a roof.', 'wings-flat'),
      O('roof', 'Wings folded like a roof over a soft body; long antennae', '=neuroptera', 'Lacewings fold their wings like a roof. This one holds them out flat.', 'wings-roof'),
    ]),
  },
  results: {
    ...results('spider', 'coleoptera', 'odonata', 'neuroptera', 'lepidoptera', 'myriapod'),
    rodent: { label: 'Vertebrate: rodent', note: 'fur and gnawing front teeth' },
    bird: { label: 'Vertebrate: bird', note: 'feathers and a beak' },
  },
};

// ── Species cards ──
const SP = {
  'brown-planthopper': ['Brown planthopper', 'Sucks sap at the base of rice plants: hopperburn.'],
  'green-leafhopper': ['Green leafhopper', 'Sucks rice leaves; spreads the tungro virus.'],
  'rice-bug': ['Rice bug', 'Sucks milky rice grains: empty or spotted grains.'],
  'yellow-stem-borer': ['Yellow stem borer', 'Larvae bore inside rice stems: deadheart and whitehead.'],
  'leaf-folder': ['Rice leaf folder', 'Larvae fold rice leaves and scrape them white.'],
  'fall-armyworm': ['Fall armyworm', 'Larvae chew corn leaves in the whorl and leave sawdust-like frass.'],
  cutworm: ['Cutworm', 'Larvae cut young plants at the soil line at night.'],
  'rhinoceros-beetle': ['Coconut rhinoceros beetle', 'Bores into coconut crowns: V-shaped cuts on the fronds.'],
  'rice-weevil': ['Rice weevil', 'Bores into stored grain.'],
  thrips: ['Thrips', 'Tiny; scrapes flowers and young leaves: silvery streaks.'],
  whitefly: ['Whitefly', 'Tiny white flies under leaves; sticky honeydew.'],
  'banana-aphid': ['Banana aphid', 'Soft bugs in colonies on banana; spreads bunchy top.'],
  'rice-field-rat': ['Rice-field rat', 'Lives in rice fields; eats and cuts rice plants.'],
  'asian-house-rat': ['Asian house rat', 'Lives around houses and stores; eats stored food.'],
  'polynesian-rat': ['Polynesian rat', 'Small rat of fields and village edges.'],
  'house-mouse': ['House mouse', 'Very small; big ears; lives in houses and stores.'],
  'tree-sparrow': ['Eurasian tree sparrow', 'Lives near houses; eats ripening grain in flocks.'],
  munia: ['Munia', 'Small finch of rice fields; eats ripening rice grains.'],
  'java-sparrow': ['Java sparrow', 'Large thick beak; eats rice grains.'],
  'lady-beetle': ['Lady beetle', 'Round, hard-shelled predator of aphids and hoppers.'],
  lacewing: ['Green lacewing', 'Its larvae ("aphid lions") eat aphids and eggs.'],
  mirid: ['Mirid bug', 'Sucks planthopper eggs and young.'],
  dragonfly: ['Dragonfly', 'Catches flying insects in the air.'],
  'lynx-spider': ['Lynx spider', 'Long spiny legs; hunts hoppers on rice and leaves.'],
  'wolf-spider': ['Wolf spider', 'Hairy ground hunter near water and at the base of rice.'],
  'spider-mite': ['Spider mite', 'Tiny plant feeder that spins fine webs under leaves.'],
};
const speciesOptions = (...ids) => ids.map((id) => ({ id, label: SP[id][0], note: SP[id][1] }));

// ── Level 1: Arthropod or vertebrate? (a mixed set; the 3 played are listed in KEEP below) ──
const L1 = {
  title: 'Pest Identification: Arthropod or Vertebrate?',
  topic: 'Arthropod pests and vertebrate pests',
  lesson: 'Arthropod Pests',
  group: 'mixed',
  instructions: 'Zoom in with the hand lens. First decide: fur or feathers, or a hard shell with jointed legs? Then look at the teeth or beak, or count the legs.',
  ...RULES_EARLY,
  ...TRIES,
  key: KEY_L1,
  specimens: [
    S('l1-grasshopper', 'l1-grasshopper', 'grasshopper', 'arthropod', { kind: 'insect' }, [
      H('covering', 55, 53, 5, 2, 'Hard outer shell', 'A hard outer shell (exoskeleton) and legs that bend at joints.'),
      H('legs', 42, 67, 8, 1.5, 'Six jointed legs', 'Six legs on the middle part of the body. The big back legs are for jumping.'),
      H('antennae', 79, 34, 6, 1.5, 'Two long antennae', 'Two long feelers on the head: insects have antennae.'),
      H('wings', 33, 52, 8, 1.5, 'Two pairs of wings', 'Long, leathery front wings cover thin back wings.'),
      H('body', 70, 47, 6, 1.5, 'Head, thorax and abdomen', 'Three body regions: head, thorax and abdomen. That is an insect.'),
      H('mouthparts', 68, 57, 4, 2.5, 'Chewing mouthparts', 'Strong jaws: it bites and chews leaves.'),
      chip('l1-grasshopper', 'damage', 'Damage'),
    ]),
    S('l1-field-rat', 'l5-field-rat', 'rice-field-rat', 'vertebrate', { kind: 'rodent' }, [
      H('covering', 45, 30, 8, 1.5, 'Fur', 'Soft fur covers the body: an animal with a backbone.'),
      H('mouthparts', 90, 47, 4, 3, 'Gnawing front teeth', 'Long front teeth that keep growing: it gnaws.'),
      H('feet', 77, 48, 5, 2, 'Clawed feet', 'Small feet with claws for climbing rice stems.'),
      H('tail', 22, 62, 5, 2.5, 'Long scaly tail', 'A long, thin tail with scales.'),
      chip('l5-field-rat', 'damage', 'Damage'),
    ], { why: 'Fur and gnawing front teeth: a rodent. Rats are vertebrate pests: they have a backbone.', tip: 'Rats eat and cut rice in the field and spoil stored grain.' }),
    S('l1-wolf-spider', 'l1-wolf-spider', 'wolf-spider', 'arthropod', { kind: 'spider-mite' }, [
      H('covering', 22, 29, 5, 2, 'Hard shell, jointed legs', 'Hairy legs with a hard outer shell that bends at the joints.'),
      H('legs', 50, 25, 8, 1.5, 'Eight legs', 'Eight long hairy legs: four on each side.'),
      H('body', 38, 55, 9, 1.5, 'Two body parts', 'A head-chest (cephalothorax) and a round abdomen. No waist like an insect.'),
      H('antennae', 36, 34, 5, 2, 'No antennae', 'No feelers: only short leg-like palps and a group of eyes at the front.'),
      chip('l1-wolf-spider', 'habitat', 'Habitat'),
    ]),
    S('l1-tree-sparrow', 'l5-tree-sparrow', 'tree-sparrow', 'vertebrate', { kind: 'bird' }, [
      H('covering', 45, 40, 8, 1.5, 'Feathers', 'Feathers cover the body and wings: an animal with a backbone.'),
      H('mouthparts', 70, 22, 4, 2, 'Cone-shaped beak', 'A short, thick beak: it cracks seeds and grain.'),
      H('feet', 52, 79, 5, 2, 'Perching feet', 'Thin feet with claws for gripping twigs.'),
      H('tail', 20, 68, 6, 1.5, 'Short tail', 'A short, square tail.'),
      chip('l5-tree-sparrow', 'damage', 'Damage'),
    ], { why: 'Feathers and a beak: a bird. Rice-eating birds are vertebrate pests: they have a backbone.', tip: 'Most birds in rice fields do not eat rice. Only a few kinds, like the maya, do.' }),
    S('l1-millipede', 'l1-millipede', 'millipede', 'arthropod', { kind: 'myriapod' }, [
      H('covering', 24, 56, 6, 1.5, 'Hard shell plates', 'Hard, shiny plates on each segment, and jointed legs.'),
      H('legs', 46, 46, 8, 1.5, 'Many short legs', 'Far more than 10 legs: many pairs of short legs under the body.'),
      H('body', 56, 39, 8, 2, 'Round segments, 2 pairs each', 'A long, round body of many segments. Most segments carry 2 pairs of legs.'),
      H('antennae', 73, 56, 6, 2, 'Short antennae', 'A small head with short antennae at the front.'),
      chip('l1-millipede', 'habitat', 'Habitat'),
    ]),
    S('l1-centipede', 'l1-centipede', 'centipede', 'arthropod', { kind: 'myriapod' }, [
      H('covering', 30, 66, 6, 1.5, 'Hard shell plates', 'Hard, shiny plates on each segment, and jointed legs.'),
      H('legs', 60, 40, 8, 1.5, 'Many long legs', 'Many long legs that stick out to the sides.'),
      H('body', 40, 45, 8, 2, 'Flat segments, 1 pair each', 'A long, flat body. Each segment has only 1 pair of legs.'),
      H('antennae', 8, 47, 6, 2, 'Long antennae', 'Two long antennae on the head.'),
      H('mouthparts', 14, 61, 5, 2.5, 'Poison claws', 'Claws behind the head give a painful bite: it hunts small animals.'),
      chip('l1-centipede', 'habitat', 'Habitat'),
    ]),
  ],
};

// ── Level 2: Name that order ──
const L2 = {
  title: 'Pest Identification: Name That Order',
  topic: 'The main orders of insect pests',
  lesson: 'Arthropod Pests',
  group: 'arthropod',
  instructions: 'Zoom in on the wings and the mouthparts. The key asks how many pairs of wings there are, what the front wings are like and how the insect feeds.',
  ...RULES_EARLY,
  ...TRIES,
  key: KEY_L2,
  specimens: [
    S('l2-rice-bug', 'l2-rice-bug', 'rice-bug', 'arthropod', { kind: 'hemiptera' }, [
      H('wings', 70, 57, 6, 2, 'Half hard, half thin wings', 'The front wings are hard near the body and thin at the tips, folded flat over the back.'),
      H('mouthparts', 45, 45, 4, 3, 'A sucking beak', 'A long thin beak under the head: it pierces grains and sucks the milky juice.'),
      H('antennae', 36, 25, 6, 1.5, 'Very long antennae', 'Antennae longer than the body.'),
      H('legs', 45, 62, 6, 1.5, 'Six long legs', 'Six long, thin legs.'),
      chip('l2-rice-bug', 'damage', 'Damage'),
    ]),
    S('l2-weevil', 'l2-weevil', 'rice-weevil', 'arthropod', { kind: 'coleoptera' }, [
      H('wings', 65, 38, 9, 1.5, 'Hard wing covers', 'Hard, pitted front wings (elytra) meet in a straight line down the back.'),
      H('mouthparts', 28, 66, 6, 2, 'A long snout with jaws', 'A long snout with tiny chewing jaws at the tip: it chews into grains.'),
      H('antennae', 33, 70, 5, 2.5, 'Elbowed antennae', 'Bent, clubbed antennae on the snout.'),
      H('legs', 52, 72, 6, 1.5, 'Six legs', 'Six short, strong legs.'),
      chip('l2-weevil', 'habitat', 'Habitat'),
    ]),
    S('l2-diamondback', 'l2-diamondback', 'diamondback-moth', 'arthropod', { kind: 'lepidoptera' }, [
      H('wings', 32, 52, 8, 2, 'Scaly wings', 'The wings are covered with tiny scales, like dust, and folded like a roof.'),
      H('antennae', 80, 42, 6, 1.5, 'Long thin antennae', 'Two long, ringed antennae pointing forward.'),
      H('mouthparts', 62, 50, 4, 3, 'A coiled sucking tube', 'A thin tube (proboscis) curled under the head: adults sip nectar.'),
      H('legs', 62, 63, 5, 2, 'Long thin legs', 'Thin legs under the folded wings.'),
      chip('l2-diamondback', 'lifecycle', 'Life cycle'),
    ]),
    S('l2-fruit-fly', 'l2-fruit-fly', 'oriental-fruit-fly', 'arthropod', { kind: 'diptera' }, [
      H('wings', 78, 46, 6, 1.5, 'One pair of clear wings', 'Only one pair of clear wings. The back pair are tiny knobs (halteres).'),
      H('mouthparts', 59, 72, 4, 3, 'A sponge-like mouth', 'A sponge-like mouthpart for lapping up liquids.'),
      H('antennae', 55, 67, 5, 2, 'Big eyes, short antennae', 'Large eyes and very short antennae.'),
      H('legs', 37, 61, 5, 1.5, 'Six legs', 'Six thin legs.'),
      chip('l2-fruit-fly', 'damage', 'Damage'),
    ]),
  ],
};

// ── Level 3: Pests in the field ──
const L3 = {
  title: 'Pest Identification: Pests in the Field',
  topic: 'Representative insect pests of rice and corn',
  lesson: 'Representative Insect Pests',
  group: 'arthropod',
  instructions: 'Use the lens and the key to find the order, then read the damage and habitat on the Field Card to pick the pest. Reveals after the first 4 on a specimen cost a point.',
  introduces: 'species',
  species: true,
  ...RULES_LATE(1),
  ...TRIES,
  key: KEY_L3,
  speciesOptions: speciesOptions('brown-planthopper', 'green-leafhopper', 'rice-bug', 'yellow-stem-borer', 'leaf-folder', 'fall-armyworm', 'cutworm', 'rhinoceros-beetle', 'rice-weevil'),
  specimens: [
    S('l3-bph', 'l3-bph', 'brown-planthopper', 'arthropod', { kind: 'hemiptera', species: 'brown-planthopper' }, [
      H('wings', 55, 62, 8, 2, 'Clear wings held like a roof', 'Clear front wings held like a roof over the body.'),
      H('mouthparts', 35, 30, 4, 3.5, 'A sucking beak', 'A beak under the head for piercing rice stems and sucking sap.'),
      H('antennae', 45, 24, 4, 3, 'Short antennae', 'Very short, bristle-like antennae.'),
      H('legs', 30, 52, 6, 2, 'Spiny jumping legs', 'Six legs; the back legs are spiny and good for jumping.'),
      chip('l3-bph', 'damage', 'Damage'),
      chip('l3-bph', 'habitat', 'Habitat'),
    ], { speciesChoices: ['brown-planthopper', 'green-leafhopper', 'rice-bug'] }),
    S('l3-ysb', 'l3-ysb', 'yellow-stem-borer', 'arthropod', { kind: 'lepidoptera', species: 'yellow-stem-borer' }, [
      H('wings', 35, 72, 8, 2, 'Scaly wings', 'Wings covered with scales, held flat like a tent; a small dark dot on each front wing.'),
      H('antennae', 52, 25, 6, 2, 'Thin antennae', 'Two thin antennae.'),
      H('mouthparts', 41, 24, 4, 3, 'A coiled tube', 'A sucking tube rolled up under the head.'),
      H('legs', 25, 47, 6, 1.5, 'Six thin legs', 'Six thin legs.'),
      chip('l3-ysb', 'damage', 'Damage'),
      chip('l3-ysb', 'habitat', 'Habitat'),
    ], { speciesChoices: ['yellow-stem-borer', 'leaf-folder', 'fall-armyworm'] }),
    S('l3-faw', 'l3-faw', 'fall-armyworm', 'arthropod', { kind: 'lepidoptera-larva', species: 'fall-armyworm' }, [
      H('wings', 75, 60, 8, 1.5, 'No wings yet', 'No wings: this is a larva, a young stage.'),
      H('legs', 28, 72, 6, 2.5, 'True legs and false legs', 'Short true legs near the head and fleshy false legs (prolegs) along the belly.'),
      H('mouthparts', 18, 55, 5, 2.5, 'Chewing jaws', 'A hard head with strong jaws: it chews leaves.'),
      H('body', 45, 75, 8, 1.5, 'A soft, striped body', 'A soft, segmented body with stripes along the sides.'),
      chip('l3-faw', 'damage', 'Damage'),
      chip('l3-faw', 'habitat', 'Habitat'),
    ], { speciesChoices: ['fall-armyworm', 'cutworm', 'leaf-folder'] }),
    S('l3-crb', 'l3-crb', 'rhinoceros-beetle', 'arthropod', { kind: 'coleoptera', species: 'rhinoceros-beetle' }, [
      H('wings', 22, 30, 10, 1.5, 'Hard wing covers', 'Hard, shiny front wings (elytra) cover the back.'),
      H('mouthparts', 66, 45, 5, 2.5, 'Chewing jaws', 'Strong jaws under the head for chewing.'),
      H('antennae', 61, 40, 4, 3.5, 'Short clubbed antennae', 'Short antennae with a club at the tip, near the horn.'),
      H('legs', 63, 75, 7, 1.5, 'Strong digging legs', 'Six strong, spiny legs.'),
      chip('l3-crb', 'damage', 'Damage'),
      chip('l3-crb', 'habitat', 'Habitat'),
    ], { speciesChoices: ['rhinoceros-beetle', 'rice-weevil', 'cutworm'] }),
  ],
};

// ── Field defence tray cards (natural enemies with real photos; tactics as drawings) ──
const T = {
  sanitation: { id: 'sanitation', label: 'Sanitation', kind: 'tactic', icon: 'sanitation', motion: 'drop', how: 'Removing rotting logs and stumps takes away the places where the grubs grow.', whyNot: 'Sanitation removes breeding sites, but this pest needs a different answer.' },
  pheromone: { id: 'pheromone', label: 'Pheromone trap', kind: 'tactic', icon: 'pheromone-trap', motion: 'trap', how: 'The scent lure catches male moths, so fewer eggs are laid.', whyNot: 'Pheromone traps catch flying adult moths of one kind. Nothing happens here.' },
  sticky: { id: 'sticky', label: 'Sticky trap', kind: 'tactic', icon: 'sticky-trap', motion: 'trap', how: 'Coloured sticky cards catch tiny flying pests and show how many there are.', whyNot: 'Sticky traps catch small flying insects, not this pest.' },
  trichogramma: { id: 'trichogramma', label: 'Trichogramma wasp', kind: 'enemy', photo: photo('trichogramma', [52, 52], 3), motion: 'fly', how: 'The tiny wasp lays its eggs inside the moth\'s eggs, so no larvae hatch.', whyNot: 'Trichogramma attacks moth eggs. Nothing happens here.' },
  resistant: { id: 'resistant', label: 'Resistant variety', kind: 'tactic', icon: 'resistant', motion: 'drop', how: 'A resistant variety suffers less damage from this pest.', whyNot: 'A resistant rice variety does not help against this pest.' },
  calendar: { id: 'calendar', label: 'Spray every week', kind: 'tactic', icon: 'spray', motion: 'drop', whyNot: 'Spraying on a calendar kills natural enemies and makes pests come back stronger. That is not IPM.' },
  scarer: { id: 'scarer', label: 'Bird scarers (changed often)', kind: 'tactic', icon: 'bird-scarer', motion: 'drop', how: 'Scarers that are moved and changed often keep birds away from ripening grain.', whyNot: 'Bird scarers frighten birds, not this pest.' },
  owl: { id: 'owl', label: 'Barn owl', kind: 'enemy', photo: photo('barn-owl', [49, 38], 2.4), motion: 'swoop', how: 'A barn owl eats several rats a night. Nest boxes keep owls near the fields.', whyNot: 'Barn owls hunt rats and mice at night, not this pest.' },
  storage: { id: 'storage', label: 'Rat-proof storage', kind: 'tactic', icon: 'storage', motion: 'drop', how: 'Sealed bins and clean stores keep mice away from food.', whyNot: 'Rat-proof storage protects stored food, not plants in the field.' },
  sync: { id: 'sync', label: 'Plant together', kind: 'tactic', icon: 'sync-plant', motion: 'drop', how: 'Planting within about two weeks of the neighbours gives pests a short feeding time.', whyNot: 'Planting together does not stop this pest by itself.' },
  stubble: { id: 'stubble', label: 'Stubble management', kind: 'tactic', icon: 'stubble', motion: 'drop', how: 'Clearing stubble after harvest leaves rats no food or shelter.', whyNot: 'Stubble management works against rats, not this pest.' },
  ladyBeetle: { id: 'lady-beetle', label: 'Lady beetle', kind: 'enemy', photo: photo('lady-beetle', [47, 54], 2.6), motion: 'fly', how: 'A lady beetle eats dozens of aphids a day.', whyNot: 'Lady beetles eat aphids and other soft insects, not this pest.' },
  lacewing: { id: 'lacewing', label: 'Green lacewing', kind: 'enemy', photo: photo('green-lacewing', [55, 52], 1.7), motion: 'fly', how: 'Lacewing larvae ("aphid lions") eat aphids one after another.', whyNot: 'Lacewings eat aphids and eggs, not this pest.' },
  lynx: { id: 'lynx-spider', label: 'Lynx spider', kind: 'enemy', photo: photo('lynx-spider', [48, 52], 1.9), motion: 'drop', how: 'Spiders hunt planthoppers at the base of the rice plants.', whyNot: 'Spiders hunt hoppers and small insects, not this pest.' },
  fungus: { id: 'fungus', label: 'Green muscardine fungus', kind: 'enemy', photo: photo('metarhizium', [50, 45], 1.2), motion: 'spray', how: 'The Metarhizium fungus infects the larvae and kills them.', whyNot: 'Metarhizium infects larvae and grubs. Nothing happens here.' },
  dragonfly: { id: 'dragonfly', label: 'Dragonfly', kind: 'enemy', photo: photo('dragonfly', [48, 42], 1.3), motion: 'fly', whyNot: 'Dragonflies catch insects flying in the air. This pest does not fly past them.' },
};
const tray = (...keys) => keys.map((k) => T[k]);
const PEST = (id, label, file, focus, scale, plant, accept, how, specimen) => ({ id, label, photo: photo(file, focus, scale), plant, accept, ...(how ? { how } : {}), ...(specimen ? { specimen } : {}) });

// ── Level 4: Pick the tactic ──
const L4 = {
  title: 'Pest Identification: Pick the Tactic',
  topic: 'Representative pests and their management',
  lesson: 'Representative Insect Pests',
  group: 'arthropod',
  instructions: 'Identify each pest with the lens and the key, then defend the field: drag the right tactic or natural enemy onto each pest.',
  introduces: 'defend',
  species: true,
  ...RULES_LATE(1),
  ...TRIES,
  key: KEY_L4,
  speciesOptions: speciesOptions('rhinoceros-beetle', 'rice-weevil', 'fall-armyworm', 'cutworm', 'yellow-stem-borer', 'leaf-folder', 'thrips', 'whitefly', 'banana-aphid'),
  specimens: [
    S('l4-crb-grub', 'l4-crb-grub', 'rhinoceros-beetle-grub', 'arthropod', { kind: 'coleoptera-larva', species: 'rhinoceros-beetle' }, [
      H('wings', 60, 68, 7, 1.5, 'No wings yet', 'No wings: a soft young stage (a grub).'),
      H('legs', 50, 38, 6, 2, 'Only true legs', 'Three pairs of true legs near the head, and no false legs on the belly.'),
      H('mouthparts', 41, 29, 5, 2.5, 'Chewing jaws', 'A hard brown head with strong chewing jaws.'),
      H('body', 40, 58, 9, 1.5, 'C-shaped body', 'A soft, fat, C-shaped body with breathing holes along the side.'),
      chip('l4-crb-grub', 'habitat', 'Habitat'),
      chip('l4-crb-grub', 'damage', 'Damage'),
    ], { speciesChoices: ['rhinoceros-beetle', 'rice-weevil', 'cutworm'] }),
    S('l4-faw-moth', 'l4-faw-moth', 'fall-armyworm-moth', 'arthropod', { kind: 'lepidoptera', species: 'fall-armyworm' }, [
      H('wings', 62, 38, 9, 1.5, 'Scaly wings', 'Mottled wings covered with scales, folded flat over the back.'),
      H('antennae', 10, 22, 5, 2, 'Thin antennae', 'Two thin, ringed antennae.'),
      H('mouthparts', 14, 50, 4, 3, 'A coiled tube', 'A sucking tube rolled up under the head.'),
      H('body', 26, 50, 6, 2, 'Hairy thorax', 'A furry thorax covered with scales.'),
      chip('l4-faw-moth', 'damage', 'Damage'),
      chip('l4-faw-moth', 'habitat', 'Habitat'),
    ], { speciesChoices: ['fall-armyworm', 'yellow-stem-borer', 'leaf-folder'] }),
    S('l4-ysb', 'l4-ysb', 'yellow-stem-borer-2', 'arthropod', { kind: 'lepidoptera', species: 'yellow-stem-borer' }, [
      H('wings', 50, 60, 7, 2, 'Scaly wings', 'Pale scaly wings with a small dark dot on each, held like a tent.'),
      H('antennae', 36, 17, 5, 2.5, 'Thin antennae', 'Two thin antennae.'),
      H('mouthparts', 40, 23, 4, 3.5, 'A coiled tube', 'A sucking tube rolled under the head.'),
      H('legs', 33, 40, 5, 2, 'Six thin legs', 'Six thin, pale legs.'),
      chip('l4-ysb', 'damage', 'Damage'),
      chip('l4-ysb', 'habitat', 'Habitat'),
    ], { speciesChoices: ['yellow-stem-borer', 'leaf-folder', 'cutworm'] }),
    S('l4-thrips', 'l4-thrips', 'thrips-2', 'arthropod', { kind: 'thysanoptera', species: 'thrips' }, [
      H('wings', 35, 55, 7, 2.5, 'Narrow fringed wings', 'Very narrow wings with a fringe of long hairs.'),
      H('antennae', 66, 20, 5, 2, 'Beaded antennae', 'Short antennae made of little beads.'),
      H('mouthparts', 68, 30, 4, 3.5, 'Rasping-sucking mouth', 'It scrapes the plant and sucks up the juice.'),
      H('body', 25, 65, 6, 2, 'Tiny, long body', 'A very small, long and thin body: smaller than a grain of rice.'),
      chip('l4-thrips', 'damage', 'Damage'),
      chip('l4-thrips', 'habitat', 'Habitat'),
    ], { speciesChoices: ['thrips', 'whitefly', 'banana-aphid'] }),
  ],
  defense: {
    scene: 'mixed',
    intro: 'Drag the best tactic or natural enemy onto each pest. One card fits nothing.',
    pests: [
      PEST('grub', 'Rhinoceros beetle grubs', 'rhinoceros-beetle-grub', [42, 52], 1.4, 'coconut', ['sanitation'], null, 'l4-crb-grub'),
      PEST('faw', 'Fall armyworm moths', 'fall-armyworm-moth', [50, 50], 1.2, 'corn', ['pheromone'], null, 'l4-faw-moth'),
      PEST('thrips', 'Thrips in the flowers', 'thrips-2', [45, 50], 1.4, 'flower', ['sticky'], null, 'l4-thrips'),
    ],
    tray: tray('sanitation', 'pheromone', 'sticky', 'calendar'),
  },
};

// ── Level 5: Rats and rice birds ──
const L5 = {
  title: 'Pest Identification: Rats and Rice Birds',
  topic: 'Vertebrate pests',
  lesson: 'Vertebrate Pests',
  group: 'vertebrate',
  instructions: 'Examine the fur or feathers, the teeth or beak, the tail and the feet. Use the key and the Field Card to name each animal, then defend the field.',
  species: true,
  ...RULES_LATE(2),
  ...TRIES,
  key: KEY_L5,
  speciesOptions: speciesOptions('rice-field-rat', 'asian-house-rat', 'polynesian-rat', 'house-mouse', 'tree-sparrow', 'munia', 'java-sparrow'),
  specimens: [
    S('l5-field-rat', 'l5-field-rat', 'rice-field-rat', 'vertebrate', { kind: 'rodent', species: 'rice-field-rat' }, [
      H('covering', 45, 30, 8, 1.5, 'Fur', 'Soft fur covers the body.'),
      H('mouthparts', 90, 47, 4, 3, 'Gnawing front teeth', 'Long front teeth (incisors) that keep growing: it gnaws.'),
      H('feet', 77, 48, 5, 2, 'Clawed feet', 'Small feet with claws for climbing rice stems.'),
      H('tail', 22, 62, 5, 2.5, 'Long scaly tail', 'A long, thin tail with scales.'),
      chip('l5-field-rat', 'habitat', 'Habitat'),
      chip('l5-field-rat', 'damage', 'Damage'),
    ], { speciesChoices: ['rice-field-rat', 'asian-house-rat', 'house-mouse'] }),
    S('l5-mouse', 'l5-mouse', 'house-mouse', 'vertebrate', { kind: 'rodent', species: 'house-mouse' }, [
      H('covering', 40, 25, 7, 1.5, 'Fur', 'Short fur covers the body.'),
      H('mouthparts', 66, 62, 4, 3, 'Gnawing front teeth', 'Small but sharp gnawing front teeth.'),
      H('body', 75, 25, 6, 1.5, 'Big ears, small body', 'Large round ears on a very small body.'),
      H('tail', 18, 55, 6, 1.5, 'Long thin tail', 'A thin tail about as long as the body.'),
      H('feet', 56, 64, 5, 2, 'Small pink feet', 'Small feet with fine claws.'),
      chip('l5-mouse', 'habitat', 'Habitat'),
    ], { speciesChoices: ['house-mouse', 'polynesian-rat', 'rice-field-rat'] }),
    S('l5-tree-sparrow', 'l5-tree-sparrow', 'tree-sparrow', 'vertebrate', { kind: 'seed-bird', species: 'tree-sparrow' }, [
      H('covering', 45, 40, 8, 1.5, 'Feathers', 'Feathers cover the body and wings.'),
      H('mouthparts', 70, 22, 4, 2, 'Cone-shaped beak', 'A short, thick beak shaped like a cone: it cracks seeds and grain.'),
      H('feet', 52, 79, 5, 2, 'Perching feet', 'Thin feet with claws for gripping twigs.'),
      H('tail', 20, 68, 6, 1.5, 'Short tail', 'A short, square tail.'),
      chip('l5-tree-sparrow', 'habitat', 'Habitat'),
      chip('l5-tree-sparrow', 'damage', 'Damage'),
    ], { speciesChoices: ['tree-sparrow', 'munia', 'java-sparrow'] }),
    S('l5-munia', 'l5-munia', 'scaly-breasted-munia', 'vertebrate', { kind: 'seed-bird', species: 'munia' }, [
      H('covering', 60, 45, 6, 2, 'Scaled feathers', 'Feathers with a scaly pattern on the breast.'),
      H('mouthparts', 54, 28, 4, 2.5, 'Thick seed beak', 'A short, thick, cone-shaped beak for husking rice grains.'),
      H('feet', 56, 66, 4, 2.5, 'Gripping feet', 'Small feet that grip rice stems.'),
      H('tail', 80, 68, 5, 2, 'Pointed tail', 'A short, pointed tail.'),
      chip('l5-munia', 'habitat', 'Habitat'),
      chip('l5-munia', 'damage', 'Damage'),
    ], { speciesChoices: ['munia', 'tree-sparrow', 'java-sparrow'] }),
  ],
  defense: {
    scene: 'rice',
    intro: 'Drag the best tactic or natural enemy onto each vertebrate pest. Two cards fit nothing.',
    pests: [
      PEST('field-rat', 'Rice-field rats', 'rice-field-rat', [68, 36], 1.6, 'rice', ['owl', 'stubble'], null, 'l5-field-rat'),
      PEST('mouse', 'House mice in the store', 'house-mouse', [55, 42], 1.5, 'store', ['storage'], null, 'l5-mouse'),
      PEST('sparrow', 'Tree sparrows', 'tree-sparrow', [55, 40], 1.5, 'rice', ['scarer'], null, 'l5-tree-sparrow'),
    ],
    tray: tray('owl', 'storage', 'scarer', 'stubble', 'calendar', 'ladyBeetle'),
  },
};

// ── Level 6: Friends of the farmer ──
const L6 = {
  title: 'Pest Identification: Friends of the Farmer',
  topic: 'Natural enemies',
  lesson: 'Natural Enemies',
  group: 'mixed',
  instructions: 'These are the farmer\'s friends. First decide: fur or feathers, or a hard shell? Identify each natural enemy, then defend a mixed field: drag each enemy or tactic onto the pest it controls.',
  species: true,
  ...RULES_LATE(2),
  ...TRIES,
  key: KEY_L6,
  weights: { features: 15, kind: 20, species: 25, defense: 40 },
  speciesOptions: speciesOptions('lady-beetle', 'rice-weevil', 'rhinoceros-beetle', 'lacewing', 'mirid', 'dragonfly', 'lynx-spider', 'wolf-spider', 'spider-mite'),
  specimens: [
    S('l6-lady-beetle', 'l6-lady-beetle', 'lady-beetle', 'arthropod', { kind: 'coleoptera', species: 'lady-beetle' }, [
      H('covering', 49, 46, 3.5, 3, 'Hard outer shell', 'A hard, shiny outer shell and short jointed legs.'),
      H('wings', 45, 57, 7, 2, 'Hard dome covers', 'Round, hard front wings make a shiny dome.'),
      H('mouthparts', 57, 51, 4, 3, 'Chewing jaws', 'Small jaws for chewing up aphids.'),
      C('legs', 'Six short legs', 'Six short legs hidden under the dome.'),
      chip('l6-lady-beetle', 'habitat', 'Habitat'),
      chip('l6-lady-beetle', 'damage', 'What it eats'),
    ], { speciesChoices: ['lady-beetle', 'rice-weevil', 'rhinoceros-beetle'] }),
    S('l6-lacewing', 'l6-lacewing', 'green-lacewing', 'arthropod', { kind: 'neuroptera', species: 'lacewing' }, [
      H('covering', 47, 53, 4, 2.5, 'Thin outer shell', 'A thin outer shell (exoskeleton) and legs that bend at joints.'),
      H('wings', 75, 48, 9, 1.5, 'Lacy, net-veined wings', 'Clear wings full of veins, like lace.'),
      H('body', 60, 57, 5, 2, 'Wings like a roof', 'A soft, slim body; at rest the wings fold like a roof over it.'),
      H('antennae', 25, 37, 6, 1.5, 'Very long antennae', 'Long, thin antennae.'),
      H('legs', 54, 64, 5, 2, 'Six thin legs', 'Six thin legs.'),
      chip('l6-lacewing', 'lifecycle', 'Life cycle'),
      chip('l6-lacewing', 'damage', 'What it eats'),
    ], { speciesChoices: ['lacewing', 'dragonfly', 'mirid'] }),
    S('l6-lynx-spider', 'l6-lynx-spider', 'lynx-spider', 'arthropod', { kind: 'spider', species: 'lynx-spider' }, [
      H('covering', 36, 71, 5, 2, 'Hard shell, jointed legs', 'Long legs with a hard outer shell that bends at the joints.'),
      H('legs', 58, 28, 7, 1.5, 'Eight spiny legs', 'Eight long legs with stiff spines.'),
      H('body', 48, 63, 6, 1.5, 'Two body parts', 'A head-chest and a pointed abdomen.'),
      H('antennae', 47, 43, 4, 2.5, 'Eyes, no antennae', 'A group of eyes and no antennae.'),
      H('mouthparts', 47, 40, 3, 4, 'Fangs', 'Small fangs for catching prey.'),
      chip('l6-lynx-spider', 'habitat', 'Habitat'),
      chip('l6-lynx-spider', 'damage', 'What it eats'),
    ], { speciesChoices: ['lynx-spider', 'wolf-spider', 'spider-mite'] }),
    S('l6-dragonfly', 'l6-dragonfly', 'dragonfly', 'arthropod', { kind: 'odonata', species: 'dragonfly' }, [
      H('covering', 50, 43, 5, 1.5, 'Hard outer shell', 'A hard outer shell on the thorax, and jointed legs.'),
      H('wings', 25, 30, 9, 1.5, 'Net-veined wings held flat', 'Two pairs of long, clear wings full of veins, held out flat.'),
      H('body', 48, 75, 6, 1.5, 'Long thin abdomen', 'A long, thin abdomen like a stick.'),
      H('antennae', 50, 26, 5, 2, 'Huge eyes', 'Huge eyes; the antennae are tiny bristles.'),
      H('legs', 45, 21, 3, 3.5, 'Six legs for catching', 'Six legs held like a basket to catch insects in the air.'),
      chip('l6-dragonfly', 'lifecycle', 'Life cycle'),
      chip('l6-dragonfly', 'damage', 'What it eats'),
    ], { speciesChoices: ['dragonfly', 'lacewing', 'mirid'] }),
  ],
  defense: {
    scene: 'mixed',
    intro: 'A mixed field: each pest needs a different friend or tactic. Drag the right card onto each pest. Two cards fit nothing.',
    pests: [
      PEST('aphids', 'Aphids on banana', 'banana-aphid', [60, 45], 2.2, 'banana', ['lady-beetle', 'lacewing'], { 'lady-beetle': 'The lady beetle flies in and eats the aphids one by one.', lacewing: 'Lacewing larvae eat the aphids one after another.' }),
      PEST('bph', 'Brown planthoppers', 'brown-planthopper', [45, 46], 1.5, 'rice', ['lynx-spider'], 'Spiders hunt the planthoppers at the base of the rice plants.'),
      PEST('rat', 'Rice-field rat', 'rice-field-rat', [68, 36], 1.6, 'rice', ['owl'], 'The barn owl swoops down and catches the rat at night.'),
      PEST('armyworm', 'Fall armyworm larvae', 'fall-armyworm', [40, 68], 1.5, 'corn', ['fungus'], 'The Metarhizium fungus infects the larvae and kills them.'),
      PEST('grub', 'Rhinoceros beetle grubs', 'rhinoceros-beetle-grub', [42, 52], 1.4, 'coconut', ['sanitation'], 'Removing rotting logs takes away the place where grubs grow.'),
    ],
    tray: tray('ladyBeetle', 'lacewing', 'lynx', 'owl', 'fungus', 'sanitation', 'dragonfly', 'calendar'),
  },
};

/**
 * Exactly 3 specimens a level (lab 4). Together they still reach every key
 * question a level's specimens reached before, and Level 1 keeps one
 * vertebrate and two arthropods. The specimens left out are kept below as
 * `retiredDex`: their Pest Dex cards stay with students who earned them, and
 * are hidden from everyone else (they cannot be earned any more).
 */
const KEEP = [
  ['l1-field-rat', 'l1-grasshopper', 'l1-wolf-spider'],
  ['l2-rice-bug', 'l2-fruit-fly', 'l2-weevil'],
  ['l3-bph', 'l3-ysb', 'l3-faw'],
  ['l4-crb-grub', 'l4-faw-moth', 'l4-thrips'],
  ['l5-field-rat', 'l5-mouse', 'l5-tree-sparrow'],
  ['l6-lady-beetle', 'l6-lacewing', 'l6-lynx-spider'],
];

(async () => {
  const { dexOf } = await import('../../utils/pestId.js');
  const all = [L1, L2, L3, L4, L5, L6];
  const keptDex = new Set(all.flatMap((l, i) => l.specimens.filter((s) => KEEP[i].includes(s.id)).map((s) => dexOf(l, s).id)));
  const levels = all.map((l, i) => {
    const specimens = KEEP[i].map((id) => {
      const s = l.specimens.find((x) => x.id === id);
      if (!s) throw new Error(`Level ${i + 1} has no specimen ${id}`);
      return s;
    });
    const retiredDex = l.specimens.filter((s) => !KEEP[i].includes(s.id)).map((s) => dexOf(l, s)).filter((d) => !keptDex.has(d.id));
    for (const p of l.defense?.pests ?? []) if (p.specimen && !KEEP[i].includes(p.specimen)) throw new Error(`Level ${i + 1}: defence pest ${p.id} needs ${p.specimen}`);
    return { lab: 4, ...l, specimens, ...(retiredDex.length ? { retiredDex } : {}) };
  });
  const out = {
    note: 'Module 3 Bug Lab: six levels of 3 specimens (hand lens, identification key, field defence). Built by build-module-3.cjs from library-v1.json; installed by scripts/install-pest-identification.js. Photos: frontend/public/images/entomology/module-3/.',
    lessonNumbers: lib.lessonNumbers,
    levels,
  };
  fs.writeFileSync(path.join(__dirname, 'module-3.json'), `${JSON.stringify(out, null, 2)}\n`);
  console.log(`module-3.json: ${levels.length} levels, ${levels.reduce((n, l) => n + l.specimens.length, 0)} specimens, ${levels.reduce((n, l) => n + (l.retiredDex?.length ?? 0), 0)} retired Pest Dex cards`);
})();
