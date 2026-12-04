/**
 * What the intro before a mission level says, per game type, in plain and
 * short words for first-year students. Every number (scenarios, symptoms,
 * columns, labels, tries, weeks, budget, time limit) is read from the
 * level's own data; nothing about the rules is decided here.
 *
 * buildIntro() returns { kicker, title, goal, facts, steps, goals,
 * challenges, keys, picture, tutorial, skippable, primaryLabel, notes }.
 */
import { GAME_TYPES } from '../../../constants/gameTypes.js';
import { CHALLENGES as FARM_CHALLENGES, OBJECTIVES as FARM_OBJECTIVES, resolveFarm } from '../../../utils/ipmFarm.js';
import { formatClock } from '../../../utils/format.js';

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : null);
const lower = (s) => String(s ?? '').trim().toLowerCase();
const money = (c, v) => `${c}${Math.round(v).toLocaleString()}`;
/** Keeps a generated sentence within 20 words (long names are rare). */
const short = (text, max = 20) => {
  const words = String(text).split(/\s+/);
  return words.length <= max ? text : `${words.slice(0, max).join(' ').replace(/[,;:]$/, '')}…`;
};

/* Farm goals and challenges in plain words (the rules stay in utils/ipmFarm.js). */
const FARM_GOALS = {
  scoutAll: { chip: 'Scout every plot', text: 'Scout every plot at least once.' },
  diagnoseAll: { chip: 'Name every pest', text: 'Name every pest you find, from its signs.' },
  scoutWeekly: { chip: 'Scout every week', text: 'Scout each plot about once a week.' },
  thresholdOnly: { chip: 'Spray only at the ET', text: 'Spray only when a count reaches the ET (action threshold).' },
  noResurgence: { chip: 'No broad sprays on rice', text: 'No broad-spectrum spray on rice (it kills helpful insects too).' },
  beneficials: { chip: 'Protect helpful insects', text: 'Keep helpful insects at 60% or more on average.' },
  prevention: { chip: 'Plan prevention', text: 'Choose at least 3 prevention practices before the season.' },
  nonChemical: { chip: 'Use non-chemical controls', text: 'Use cultural, mechanical and biological (natural enemy) controls.' },
  chemicalLast: { chip: 'Pesticide last', text: 'Spray only after a non-chemical control, or in an emergency.' },
  rotate: { chip: 'Rotate sprays', text: 'Switch spray types (modes of action) so no pest resists.' },
  records: { chip: 'Keep records', text: 'Keep a field record book.' },
  phi: { chip: 'Wait before harvest', text: 'Wait the safe days after spraying before harvest (PHI).' },
  ppe: { chip: 'Wear PPE', text: 'Wear full protective gear (PPE) for every spray.' },
  health: { chip: 'Healthy crops', text: 'Harvest with average crop health of 85% or more.' },
  profit: { chip: 'Make a profit', text: 'Earn at least 75% of the possible harvest value.' },
};
const FARM_CHALLENGE_TEXT = {
  sharpEyes: () => 'Name every pest right: no wrong names, no hints.',
  scoutFirst: () => 'Scout every plot before your first control.',
  fullHarvest: () => 'Harvest with crop health above 90%.',
  safeOperator: () => 'Spray at least once, always with PPE and the label dose.',
  zeroSpray: () => 'No chemical spray, and crop health of 85% or more.',
  beeFriendly: () => 'Helpful insects and bees at 60%+ all season; health 85%+.',
  thresholdMaster: () => 'Act only when a count reaches the ET, never below.',
  thrifty: (c) => `Keep ${c.pct ?? 'some'}% of your budget; crop health 85% or more.`,
  rotationPro: () => 'Use 2+ spray types; never the same one twice in a row.',
  recordKeeper: () => 'Scout every plot every week.',
  speedRun: () => 'No actions in the last week, and health above 90%.',
  perfectIpm: () => 'Sharp Eyes, Scout First, Threshold Master, Bee Friendly and Full Harvest together. No broad-spectrum spray.',
};

const KEYS_BUTTONS = 'Tab moves between choices · Enter or Space picks one';

/** Modules 1 to 3 show a live preview of the level's own game (Modules 4 and 5 keep their pictures). */
const livePreview = (ctx) => ctx.moduleNumber >= 1 && ctx.moduleNumber <= 3;
/** A short sample line from a situation: its first sentence, at most about 110 characters. */
function sampleLine(text, max = 110) {
  const t = String(text ?? '').trim();
  const first = (t.match(/^[^.!?]+[.!?]+/) ?? [t])[0].trim();
  if (first.length <= max) return first;
  const cut = first.slice(0, max).replace(/\s+\S*$/, '');
  return `${cut}…`;
}
/** The cards as the game shows them (title, icon, description): never their points. */
const cardFaces = (choices = []) => choices.slice(0, 3).map((c, i) => ({ id: c.id ?? `c${i}`, title: c.title ?? '', icon: c.icon ?? null, description: c.description ?? '' }));

function decision(d, ctx) {
  const scenarios = Array.isArray(d.scenarios) ? d.scenarios : [];
  const n = scenarios.length || 1;
  const choices = scenarios[0]?.choices?.length ?? 3;
  const first = scenarios[0];
  // Module 1 plays the animated scenario game: its own steps and a miniature of it.
  if (ctx.moduleNumber === 1 && first) {
    return {
      goal: `Choose the best action in ${plural(n, 'farm situation')} about ${lower(ctx.lesson)}.`,
      facts: [{ icon: 'layers', text: plural(n, 'situation') }, { icon: 'hand', text: `${choices} cards each` }],
      steps: [
        { icon: 'book', title: 'Read the situation', text: 'Listen to the farmers in the speech bubbles.' },
        { icon: 'layers', title: 'Compare the cards', text: 'Three decision cards are dealt: read each one.' },
        { icon: 'hand', title: 'Pick and confirm', text: 'Tap a card, then press Confirm.' },
        { icon: 'lightbulb', title: 'See what happens', text: 'Watch the result in the village, and learn why.' },
      ],
      goals: [
        { id: 'best', chip: 'Pick the best action', text: 'Pick the best action in each situation.' },
        { id: 'why', chip: 'Learn from each outcome', text: 'Read each outcome to see why it works.' },
        { id: 'all', chip: `Finish all ${n}`, text: `Finish all ${plural(n, 'situation')}.` },
      ],
      keys: '1, 2 or 3 picks a card · Enter confirms · Space skips the typing',
      caption: 'Choose the best action for each situation',
      picture: { live: true, kind: 'scenario', level: ctx.level, scenario: { id: first.id, sceneKey: first.sceneKey ?? null, choices: cardFaces(first.choices) }, line: sampleLine(first.prompt) },
    };
  }
  const live = livePreview(ctx) && first;
  return {
    goal: `Choose the best action in ${plural(n, 'farm situation')} about ${lower(ctx.lesson)}.`,
    facts: [{ icon: 'layers', text: plural(n, 'situation') }, { icon: 'hand', text: `${choices} choices each` }],
    steps: [
      { icon: 'book', title: 'Read', text: 'Read the situation and its numbers.' },
      { icon: 'hand', title: 'Choose', text: 'Tap the card you think is best.' },
      { icon: 'lightbulb', title: 'Learn why', text: 'See what happens, and why.' },
      { icon: 'arrow-right', title: 'Next', text: 'Go on to the next situation.' },
    ],
    goals: [
      { id: 'best', chip: 'Pick the best action', text: 'Pick the best action in each situation.' },
      { id: 'why', chip: 'Learn from each outcome', text: 'Read each outcome to see why it works.' },
      { id: 'all', chip: `Finish all ${n}`, text: `Finish all ${plural(n, 'situation')}.` },
    ],
    keys: KEYS_BUTTONS,
    ...(live ? {
      caption: 'Choose the best decision for each farm problem',
      picture: { live: true, kind: 'decision-live', sceneKey: first.sceneKey ?? null, choices: cardFaces(first.choices), line: sampleLine(first.prompt) },
    } : { picture: { kind: 'decision', sceneKey: scenarios[0]?.sceneKey } }),
  };
}

function population(d, ctx) {
  const sim = d.sim ?? {};
  const days = num(sim.days) ?? 30;
  const crop = lower(d.field?.crop ?? sim.crop ?? 'crop');
  const pest = lower(d.field?.pestPlural ?? d.field?.pest ?? 'pests');
  return {
    goal: `Manage a ${crop} field for ${days} days. Spray only when it pays, and protect the harvest.`,
    facts: [{ icon: 'clock', text: `${days} days` }, ...(num(sim.budget) ? [{ icon: 'coins', text: money('₱', num(sim.budget)) }] : []), ...(num(sim.et) ? [{ icon: 'target', text: `ET ${num(sim.et)}` }] : [])],
    steps: [
      { icon: 'search', title: 'Scout', text: `Estimate the ${pest} in the field.` },
      { icon: 'target', title: 'Wait for the ET', text: 'Act only when pests reach the threshold.' },
      { icon: 'spray', title: 'Spray if needed', text: 'Each spray costs money.' },
      { icon: 'basket', title: 'Harvest', text: 'End the season and see your result.' },
    ],
    goals: [
      { id: 'et', chip: 'Act at the ET', text: 'Act when pests reach the ET (economic threshold).' },
      { id: 'eil', chip: 'Stay below the EIL', text: 'Keep pests below the EIL (where losses cost more than control).' },
      { id: 'money', chip: 'Do not waste money', text: 'Do not spray or scout more than you need.' },
    ],
    keys: KEYS_BUTTONS,
    ...(livePreview(ctx) ? {
      caption: 'Scout the field and act only at the threshold',
      picture: { live: true, kind: 'population-live', days, et: num(sim.et) ?? 10, eil: num(sim.eil) ?? (num(sim.et) ?? 10) * 1.6, unit: d.field?.unit ?? sim.unit ?? 'pests per plant', crop: d.field?.crop ?? 'Crop', pest: d.field?.pest ?? 'pest' },
    } : { picture: { kind: 'decision', sceneKey: d.field?.scene } }),
  };
}

function identification(d, ctx, gameType) {
  const spots = Array.isArray(d.symptomSpots) ? d.symptomSpots : [];
  const options = Array.isArray(d.pathogenOptions) ? d.pathogenOptions.length : 0;
  const host = d.host ? `${lower(d.host)} ` : '';
  const inspection = gameType === GAME_TYPES.INSPECTION;
  return {
    goal: spots.length
      ? `Zoom in on the ${host}leaf, mark all ${plural(spots.length, 'symptom')}, then name the cause.`
      : `Look closely at the ${host}plant, mark the symptoms, then name the cause.`,
    facts: [
      ...(spots.length ? [{ icon: 'target', text: plural(spots.length, 'symptom') }] : []),
      ...(options ? [{ icon: 'list', text: plural(options, 'possible cause') }] : []),
      ...(num(d.minZoomToMark) ? [{ icon: 'zoom-in', text: `Zoom ${num(d.minZoomToMark)}× to mark` }] : []),
    ],
    steps: inspection
      ? [
        { icon: 'zoom-in', title: 'Look over', text: 'Scan the leaf with the zoom scope.' },
        { icon: 'target', title: 'Mark', text: 'Mark each symptom you find.' },
        { icon: 'microscope', title: 'Look closer', text: 'Check a spot under the microscope.' },
        { icon: 'check-circle', title: 'Identify', text: 'Name the pathogen or cause.' },
      ]
      : [
        { icon: 'zoom-in', title: 'Zoom in', text: 'Use the scope to look closely.' },
        { icon: 'target', title: 'Mark symptoms', text: 'Tap each symptom you find.' },
        { icon: 'microscope', title: 'Name the cause', text: 'Pick the pathogen or cause.' },
        { icon: 'lightbulb', title: 'Learn why', text: 'See the answer and the reason.' },
      ],
    goals: [
      { id: 'mark', chip: 'Mark every symptom', text: 'Find and mark every symptom on the plant.' },
      { id: 'clean', chip: 'No wrong marks', text: 'Mark only real symptoms: wrong marks cost points.' },
      { id: 'cause', chip: 'Name the right cause', text: 'Pick the pathogen or cause that fits.' },
    ],
    keys: 'Arrows move the scope · + and − zoom · Enter marks',
    ...(livePreview(ctx) ? {
      caption: 'Zoom in, mark the symptoms and name the cause',
      picture: { live: true, kind: 'generic-live', gameType },
    } : { picture: { kind: 'leaf', specimenKey: d.specimenKey, spots: spots.slice(0, 4) } }),
  };
}

/** An example pair for the matching preview that no level uses as an answer (a bird or a rodent is not an insect). */
function examplePair(d) {
  const used = new Set([d.target?.imageKey, ...(Array.isArray(d.otherPests) ? d.otherPests.map((x) => x.imageKey) : [])]);
  return used.has('sparrow')
    ? { imageKey: 'field-mouse', name: 'Field mouse', match: 'A rodent, not an insect' }
    : { imageKey: 'sparrow', name: 'Sparrow', match: 'A bird, not an insect' };
}

function matching(d, ctx) {
  const cols = Array.isArray(d.columns) ? d.columns : [];
  const time = num(d.timeLimitSeconds);
  // "Order / Classification" → "classification"; "Appropriate Management Tactic" → "management tactic".
  const shortTitle = (t) => lower(String(t ?? '').split('/').pop().replace(/^s*appropriates+/i, '')) || 'answer';
  return {
    goal: `Name the pest, then make ${plural(cols.length || 1, 'match', 'matches')} about it${time ? ' before time runs out' : ''}.`,
    facts: [{ icon: 'layers', text: plural(cols.length || 1, 'match', 'matches') }, ...(time ? [{ icon: 'timer', text: `${formatClock(time)} timer` }] : [])],
    steps: [
      { icon: 'search', title: 'Study the pest', text: 'Look at its picture and hint.' },
      { icon: 'hand', title: 'Match', text: 'Pick one answer in each column.' },
      { icon: 'timer', title: 'Beat the clock', text: 'Finish early for a time bonus.' },
      { icon: 'check-circle', title: 'Check', text: 'See which matches are right.' },
    ],
    goals: [
      ...cols.map((c, i) => ({ id: `col${i}`, chip: `Right ${shortTitle(c.title)}`, text: `Match the right ${lower(c.title) || 'answer'}.` })),
      ...(time ? [{ id: 'time', chip: 'Finish in time', text: `Finish within ${formatClock(time)} (time left adds a bonus).` }] : []),
    ],
    keys: KEYS_BUTTONS,
    ...(livePreview(ctx) ? {
      caption: 'Name the pest, then match it in each column',
      picture: {
        live: true,
        kind: 'matching-live',
        target: d.target?.imageKey ?? 'stem-borer',
        // The columns and their options as the board shows them: never which one is right.
        columns: cols.map((c) => ({ title: c.title ?? '', options: (Array.isArray(c.options) ? c.options : []).map((o) => ({ label: o.label ?? '', imageKey: o.imageKey ?? null })) })),
        example: examplePair(d),
      },
    } : { picture: { kind: 'matching', pests: [d.target?.imageKey, ...(Array.isArray(d.otherPests) ? d.otherPests.map((x) => x.imageKey) : [])].filter(Boolean).slice(0, 3) } }),
  };
}

function labelling(d, ctx, gameType) {
  const rounds = Array.isArray(d.rounds) ? d.rounds : [];
  const r0 = rounds[0] ?? {};
  const boxes = rounds.reduce((n, r) => n + (Array.isArray(r.boxes) ? r.boxes.length : Array.isArray(r.labels) ? r.labels.length : 0), 0);
  const tries = num(d.triesPerRound) ?? 3;
  const hints = num(d.hintsPerRound) ?? 2;
  const photos = gameType === GAME_TYPES.PHOTO_LABELLING || (rounds.length && !r0.art);
  return {
    goal: photos
      ? `Label the parts in ${plural(rounds.length, 'real photo')} about ${lower(ctx.lesson)}.`
      : `Put each label on the right part of the ${r0.title ?? 'weed'} drawing.`,
    facts: [
      ...(photos ? [{ icon: 'image', text: plural(rounds.length, 'photo') }] : []),
      { icon: 'list', text: plural(boxes, 'label') },
      { icon: 'refresh', text: `${plural(tries, 'try', 'tries')}${photos && rounds.length > 1 ? ' each' : ''}` },
    ],
    steps: [
      { icon: 'hand', title: 'Drag a card', text: 'Drag a word card onto its box.' },
      { icon: 'check', title: 'Check', text: 'Right boxes turn green.' },
      { icon: 'refresh', title: 'Fix the red ones', text: 'Try again: red cards go back.' },
      { icon: 'lightbulb', title: 'Use a hint', text: `${plural(hints, 'hint')}, each costs a few points.` },
    ],
    goals: [
      { id: 'all', chip: 'Label every part', text: 'Put every label on the right part.' },
      { id: 'tries', chip: 'Use few tries', text: 'Each extra try lowers the score a little.' },
      { id: 'hints', chip: 'Use few hints', text: 'Each hint lowers the score a little.' },
    ],
    keys: 'Tab to a card, Enter to pick it up · Tab to a box, Enter to place',
    picture: { kind: 'labelling', art: r0.art ?? d.specimen?.imageKey ?? null, image: r0.image ?? null, boxes: (r0.boxes ?? []).slice(0, 4) },
    skippable: true,
    primaryLabel: "Let's go!",
  };
}

function farm(d) {
  let p;
  try {
    p = resolveFarm(d);
  } catch {
    return null;
  }
  const goals = p.objectives.map((id) => ({ id, chip: FARM_GOALS[id]?.chip ?? FARM_OBJECTIVES[id], text: FARM_GOALS[id]?.text ?? FARM_OBJECTIVES[id] }));
  const challenges = p.challenges.map((c) => {
    const def = FARM_CHALLENGES[c.id] ?? {};
    return { id: c.id, name: def.name ?? c.id, stars: def.stars ?? 1, icon: def.icon ?? 'star', text: FARM_CHALLENGE_TEXT[c.id]?.(c) ?? String(def.text ?? '').replace('{pct}', String(c.pct)) };
  });
  const crops = new Set(p.plots.map((x) => x.crop)).size;
  return {
    title: String(d.title ?? '').replace(/^IPM Farm Manager:\s*/i, ''),
    goal: p.seasonPlan
      ? `Plan the season, then run the farm for ${p.weeks} weeks without wasting money.`
      : `Run the farm for ${p.weeks} weeks and protect your crops without wasting money or hurting helpful insects.`,
    facts: [{ icon: 'clock', text: `${p.weeks} weeks` }, { icon: 'sprout', text: `${p.plots.length} plots` }, { icon: 'coins', text: money(p.currency, p.budget) }],
    steps: [
      ...(p.seasonPlan ? [{ icon: 'clipboard', title: 'Plan the season', text: 'Choose prevention before day one ends.' }] : []),
      { icon: 'search', title: 'Scout', text: 'Check a plot for pests.' },
      { icon: 'bug', title: 'Name', text: 'Identify each pest from its signs.' },
      { icon: 'target', title: 'Act at the ET', text: 'Control only when counts reach the threshold.' },
      { icon: 'basket', title: 'Harvest', text: 'End the season and submit.' },
    ],
    goals,
    challenges,
    keys: '1–6 tools · arrows and Enter on the map · Space pause · N next day · G guide · H hint',
    picture: { kind: 'farm', params: p, label: `Picture of this level's farm: ${p.plots.length} plots of ${crops} crops, with a house, a pond, some pests and helpful insects.` },
    tutorial: true,
    primaryLabel: 'Start the season',
    farm: p,
  };
}

function clinic(d, ctx) {
  const plants = Array.isArray(d.plants) ? d.plants : [];
  const requests = Array.isArray(d.requests) ? d.requests : [];
  const tools = Array.isArray(d.tools) ? d.tools : [];
  return {
    title: String(d.title ?? '').replace(/^Plant Clinic:\s*/i, ''),
    goal: `Help ${plural(requests.length || 1, 'client')}: find the plant like theirs, examine it, and diagnose what is wrong.`,
    facts: [
      { icon: 'sprout', text: plural(plants.length, 'plant') },
      { icon: 'clipboard', text: plural(requests.length, 'request') },
      { icon: 'search', text: plural(tools.length, 'tool') },
    ],
    steps: [
      { icon: 'hand', title: 'Pick a plant', text: 'Tap a plant on the shelf.' },
      { icon: 'zoom-in', title: 'Use your tools', text: tools.includes('microscope') ? 'Zoom, Underside, Stem & Roots, Microscope, Field Notes.' : 'Zoom, Underside, Stem & Roots, Field Notes.' },
      { icon: 'book', title: 'Note your clues', text: 'Add each clue to the plant\'s journal page.' },
      { icon: 'check-circle', title: 'Submit each page', text: 'Fill a plant\'s page and press Submit diagnosis: its client is crossed out.' },
      { icon: 'trophy', title: 'Finish the level', text: 'When every client is crossed out, finish and see each page\'s result.' },
    ],
    goals: [
      { id: 'match', chip: 'Match every client', text: 'Find the plant each client describes.' },
      { id: 'marks', chip: 'Circle the symptoms', text: 'Zoom in and put a red circle on each symptom: some only show at high magnification.' },
      { id: 'cause', chip: 'Name the cause', text: 'Choose the right cause and disease.' },
      { id: 'tools', chip: 'Use tools wisely', text: 'Tools have limited uses: think before you use one.' },
    ],
    keys: 'Tab moves between plants and tools · Enter picks · in the scope: arrows move, + and − zoom, Enter marks',
    ...(livePreview(ctx) ? {
      caption: 'Examine the plants, submit each diagnosis, then see the result of every page',
      picture: {
        live: true,
        kind: 'clinic-live',
        plants: plants.slice(0, 6).map((p) => ({ crop: p.crop, look: p.art?.look ?? 'healthy', tag: p.tag ?? '' })),
        tools: ['scope', 'underside', 'stem', 'microscope', 'notes'].filter((t) => tools.includes(t)),
        request: requests[0] ? { from: requests[0].from, avatar: requests[0].avatar ?? null, text: requests[0].text } : null,
      },
    } : { picture: { kind: 'clinic', plants: plants.slice(0, 5).map((p) => ({ crop: p.crop, look: p.art?.look })) } }),
    primaryLabel: 'Open the clinic',
    tutorial: true,
  };
}

function pestId(d, ctx) {
  const specimens = Array.isArray(d.specimens) ? d.specimens : [];
  const steps = Array.isArray(d.steps) ? d.steps.length : Number(d.stepCount) || 2;
  const action = String(d.actionLabel ?? 'natural enemy or tactic').toLowerCase();
  return {
    title: String(d.title ?? '').replace(/^Pest Identification:\s*/i, ''),
    goal: `Identify ${plural(specimens.length || 1, 'specimen')} from real photos and clues${steps >= 4 ? `, then choose the ${action}` : ''}.`,
    facts: [
      { icon: 'image', text: plural(specimens.length, 'photo') },
      { icon: 'list', text: `${steps} answer steps` },
      { icon: 'refresh', text: `${plural(Number(d.triesPerSpecimen) || 3, 'try', 'tries')} each` },
    ],
    steps: [
      { icon: 'image', title: 'Look at the specimen', text: 'Tap a photo card to study it up close.' },
      { icon: 'search', title: 'Unlock clues', text: `Wings, mouthparts, legs and more${Number(d.cluePenalty) > 0 ? `: the first ${d.freeClues ?? 2} are free` : ''}.` },
      { icon: 'bug', title: 'Choose the order and pest', text: steps >= 3 ? 'Pick the group, the order and the species.' : 'Pick the group, then the order or kind.' },
      ...(steps >= 4 ? [{ icon: 'shield', title: 'Pick the natural enemy or tactic', text: `Choose the ${action}, then press Check.` }] : [{ icon: 'check-circle', title: 'Check', text: 'Right steps get a green check.' }]),
    ],
    goals: [
      { id: 'id', chip: 'Identify every specimen', text: 'Get every step right for every specimen.' },
      { id: 'tries', chip: 'Use few tries', text: `Each extra try costs ${d.tryPenalty ?? 4} points; answers show after the last try.` },
      ...(Number(d.cluePenalty) > 0 ? [{ id: 'clues', chip: 'Use clues wisely', text: `Clues after the first ${d.freeClues ?? 2} cost ${d.cluePenalty} points each.` }] : []),
      { id: 'dex', chip: 'Fill your Pest Dex', text: 'Every correct identification is added to your Pest Dex.' },
    ],
    keys: 'Tab moves between cards, clues and choices · Enter or Space picks one',
    caption: 'Identify each specimen from its photo and clues',
    picture: { live: true, kind: 'pest-live', specimens: specimens.slice(0, 4).map((s) => ({ thumb: s.photo?.thumb ?? (s.photo?.file ? `thumbs/${s.photo.file}` : null) })) },
    primaryLabel: 'Open the bug lab',
    tutorial: true,
  };
}

function generic(d, ctx = {}, gameType = null) {
  return {
    goal: short(d.instructions || 'Play the level and use what you learned in the topic.'),
    facts: [],
    steps: [
      { icon: 'book', title: 'Read', text: 'Read what the level asks you to do.' },
      { icon: 'hand', title: 'Play', text: 'Make your choices in the game.' },
      { icon: 'check-circle', title: 'Check', text: 'See your score and what to improve.' },
    ],
    goals: [],
    keys: KEYS_BUTTONS,
    ...(livePreview(ctx) ? { caption: 'Play the level and use what you learned', picture: { live: true, kind: 'generic-live', gameType } } : { picture: { kind: 'decision' } }),
  };
}

const BUILDERS = {
  [GAME_TYPES.DECISION_MAKING]: decision,
  [GAME_TYPES.POPULATION_SIM]: population,
  [GAME_TYPES.IDENTIFICATION]: identification,
  [GAME_TYPES.INSPECTION]: identification,
  [GAME_TYPES.MATCHING]: matching,
  [GAME_TYPES.DRAG_AND_DROP]: labelling,
  [GAME_TYPES.PHOTO_LABELLING]: labelling,
  [GAME_TYPES.IPM_FARM]: farm,
  [GAME_TYPES.PLANT_CLINIC]: clinic,
  [GAME_TYPES.PEST_ID]: pestId,
};

/**
 * The intro of one level. Instructor-edited fields are read as they are:
 * title, instructions (shown in "See all goals"), and the level data the
 * numbers come from; anything missing falls back to generated text.
 */
export function buildIntro({ gameType, mission, lesson, totalLevels, moduleMission = null, moduleNumber = null }) {
  const d = mission?.scenarioData ?? {};
  const ctx = { lesson: lesson?.title ?? d.lesson ?? 'this topic', moduleNumber: Number(moduleNumber) || null, level: mission?.levelNumber ?? 1 };
  let part = null;
  try {
    part = (BUILDERS[gameType] ?? generic)(d, ctx, gameType);
  } catch {
    part = null;
  }
  if (!part) part = generic(d, ctx, gameType);
  const level = mission?.levelNumber ?? 1;
  return {
    kicker: `Level ${level}${totalLevels ? ` of ${totalLevels}` : ''}${moduleMission?.kind === 'review' ? ' · Review' : ''} · ${ctx.lesson}`,
    title: part.title || d.title || 'Mission',
    goal: short(part.goal),
    facts: part.facts ?? [],
    steps: (part.steps ?? []).slice(0, 5),
    goals: part.goals ?? [],
    challenges: part.challenges ?? [],
    keys: part.keys ?? null,
    picture: part.picture ?? { kind: 'decision' },
    ...(part.caption ? { caption: part.caption } : {}),
    tutorial: Boolean(part.tutorial),
    skippable: Boolean(part.skippable),
    primaryLabel: part.primaryLabel ?? null,
    instructions: d.instructions && String(d.instructions).trim() ? String(d.instructions).trim() : null,
    farm: part.farm ?? null,
  };
}
