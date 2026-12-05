/**
 * The Bug Lab spotlight tutorial (the shared CoachTour): what it explains,
 * in order, and how its hands-on steps know they are done.
 *
 * It runs on a built-in PRACTICE SPECIMEN (a migratory locust) that is not
 * part of any level: its reveals and key answers are worked out here, in the
 * browser, with the same rules as the server (utils/pestId.js), so nothing
 * in the tutorial reaches the server, costs points or is submitted.
 *
 * Steps: { id, target, title, text, since?, when?, before?, wait? }.
 */
import { applyKey, applyLook, applyReveal, publicPest } from '../../../utils/pestId.js';

export const DEMO_ID = 'practice';
const STORAGE_PREFIX = 'agricore.pestTour.v2.';

/** The practice level: one specimen and a two-question key. */
export const DEMO_DATA = {
  title: 'Practice',
  freeReveals: 99,
  revealPenalty: 0,
  triesPerSpecimen: 99,
  looksPerLevel: 99,
  key: {
    start: 'p-legs',
    nodes: {
      'p-legs': {
        q: 'How many legs does it have?',
        needs: 'legs',
        options: [
          { id: 'six', label: '6 legs', next: 'p-wings', whyNot: 'Count again: insects have 6 legs.' },
          { id: 'eight', label: '8 legs', result: 'p-spider', whyNot: 'Spiders have 8 legs. This one has 6.' },
        ],
      },
      'p-wings': {
        q: 'What are the front wings like?',
        needs: 'wings',
        options: [
          { id: 'leathery', label: 'Long and leathery, over thin back wings', result: 'p-orthoptera', whyNot: 'Look at the wings again.' },
          { id: 'hard', label: 'Hard, shell-like covers', result: 'p-coleoptera', whyNot: 'Hard covers mean beetles. These wings are leathery.' },
        ],
      },
    },
    results: {
      'p-orthoptera': { label: 'Orthoptera (grasshoppers and locusts)' },
      'p-coleoptera': { label: 'Coleoptera (beetles)' },
      'p-spider': { label: 'Spider' },
    },
  },
  specimens: [{
    id: DEMO_ID,
    card: 'arthropod',
    photo: { file: 'migratory-locust.webp', thumb: 'thumbs/migratory-locust.webp' },
    features: [
      { id: 'legs', cat: 'legs', title: 'Six legs', text: 'Six legs; the big back legs are for jumping. (Practice.)', hotspot: { x: 48, y: 60, r: 8, zoom: 1.5 } },
      { id: 'wings', cat: 'wings', title: 'Leathery wings', text: 'Long, leathery front wings over thin back wings. (Practice.)', hotspot: { x: 68, y: 53, r: 8, zoom: 2 } },
      { id: 'antennae', cat: 'antennae', title: 'Short antennae', text: 'Two short antennae on the head. (Practice.)', hotspot: { x: 17, y: 37, r: 5, zoom: 2 } },
      { id: 'mouthparts', cat: 'mouthparts', title: 'Chewing jaws', text: 'Strong jaws: it chews leaves. (Practice.)', hotspot: { x: 22, y: 57, r: 4, zoom: 2.5 } },
      { id: 'damage', cat: 'damage', title: 'Damage', text: 'Swarms can strip a field of its leaves. (Practice.)' },
    ],
    answer: { kind: 'p-orthoptera' },
    why: 'Six legs, leathery front wings and chewing jaws: a locust is an Orthoptera.',
    tip: 'Practice only: nothing here counts.',
    dex: { id: 'practice-locust', common: 'Practice locust', role: 'pest' },
  }],
};
export const DEMO_PUBLIC = { ...publicPest(DEMO_DATA).specimens[0], label: 'Practice specimen', demo: true };
export const DEMO_KEY = publicPest(DEMO_DATA).key;

/** The same answers the server gives, worked out in the browser for the practice specimen. */
export function demoApi() {
  let record = null;
  const run = (r) => {
    if (!r.ok) {
      const e = new Error(r.error);
      e.code = r.code;
      throw e;
    }
    record = r.record;
    const { ok: _ok, record: _rec, ...shown } = r;
    return shown;
  };
  return {
    reveal: async (specimenId, feature) => run(applyReveal(DEMO_DATA, record, specimenId, feature)).feature,
    look: async (specimenId) => {
      const r = run(applyLook(DEMO_DATA, record, specimenId));
      return { ...r.look, looksLeft: 99, penalty: 0 };
    },
    key: async (specimenId, node, option) => run(applyKey(DEMO_DATA, record, specimenId, node, option)),
    species: async () => { throw new Error('The practice specimen has no species step.'); },
    defend: async () => { throw new Error('The practice specimen has no field.'); },
    hint: async () => { throw new Error('Hints are not used in the tutorial.'); },
  };
}

/** Which tours this student has seen: { full: boolean, levels: number[] }. */
export function readPestTour(userId) {
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_PREFIX + (userId ?? 'guest')) ?? 'null');
    return { full: saved?.full === true, levels: Array.isArray(saved?.levels) ? saved.levels.filter(Number.isInteger) : [] };
  } catch {
    return { full: false, levels: [] };
  }
}
export function rememberPestTour(userId, { full, level }) {
  const seen = readPestTour(userId);
  const next = { full: seen.full || Boolean(full), levels: [...new Set([...seen.levels, level])] };
  try {
    window.localStorage.setItem(STORAGE_PREFIX + (userId ?? 'guest'), JSON.stringify(next));
  } catch {
    // Storage blocked: the tour may show again next time.
  }
}

/**
 * The tutorial's steps. `mode` 'full' is everything (the first play, or "?");
 * 'new' is only what a level adds (the species cards, the field defence).
 */
export function buildPestTour({ level, data, mode = 'full' }) {
  const hasDefend = (data.steps ?? []).includes('defend');
  const steps = [
    { id: 'goal', since: 1, target: null, title: 'Welcome to the Bug Lab', text: 'Investigate each specimen like an entomologist: look closely with a hand lens, collect its features, use the key to name it' + (hasDefend ? ', then defend the field' : '') + '. This practice locust is not scored.' },
    { id: 'tray', since: 1, target: 'tray', title: 'Your specimens', text: 'Tap a specimen to load it on the stage. Its badge shows how far you are.', before: (c) => c.selectDemo() },
    {
      id: 'lens', since: 1, target: 'lens', title: 'The hand lens',
      text: 'Drag the round lens over the photo, or tap the photo to move it there. Zoom with the slider, + and −, a pinch or the mouse wheel. With a keyboard: arrows move it, + and − zoom.',
      before: (c) => { c.selectDemo(); c.closeSheets(); },
    },
    {
      id: 'find', since: 1, target: 'lens', title: 'Find a body part',
      text: 'Body parts glow only when you zoom in enough with the lens over them. Move the lens over the legs, zoom to 2×, then tap the glowing ring.',
      before: (c) => c.selectDemo(),
      wait: { done: (c) => c.demoFound() >= 1, showMe: (c) => c.revealDemo('h1'), prompt: 'Find a glowing ring and tap it.' },
    },
    { id: 'fieldcard', since: 1, target: 'fieldcard', title: 'The Field Card', text: 'Every feature you find is written here: legs, wings, mouthparts and more. Facts you cannot see on a photo are chips: tap "Read it".', before: (c) => c.openSection('card') },
    {
      id: 'key', since: 1, target: 'key', title: 'The identification key',
      text: 'The key asks one question at a time, like "How many legs?". Answer it from your Field Card. Try it now.',
      before: (c) => c.openSection('key'),
      wait: { done: (c) => c.demoKeySteps() >= 1, showMe: (c) => c.answerDemo('p-legs', 'six'), prompt: 'Answer the first question.' },
    },
    { id: 'lock', since: 1, target: 'key', title: 'Locked questions', text: 'This question is locked: it needs the wings, and you have not found them yet. Investigate first, then answer. A wrong branch shows why it is wrong; tries are limited.', before: (c) => c.openSection('key') },
    { id: 'look', since: 1, target: 'look', title: 'Look again', text: 'Stuck? "Look again" shows where to put the lens next. It costs a point (only a few per level).', before: (c) => c.closeSheets() },
    ...(data.species ? [{ id: 'species', since: 3, target: 'key', title: 'Name the pest', text: 'From level 3, after the key you pick the pest from 3 or 4 cards. Read the damage and the habitat on the Field Card to choose.', before: (c) => c.openSection('key') }] : []),
    ...(hasDefend ? [{ id: 'defend', since: 4, target: 'steps', title: 'Defend the field', text: 'When every specimen is identified, the field opens. Drag the right natural enemy or tactic onto each pest (or tap a card, then a pest). One or two cards fit nothing.', before: (c) => c.closeSheets() }] : []),
    { id: 'hint', since: 1, target: 'hint', title: 'Hint', text: `A hint removes two wrong answers from the current question. Each costs ${data.hintPenalty ?? 5} points.`, before: (c) => c.closeSheets() },
    { id: 'dex', since: 1, target: 'dex', title: 'Your Pest Dex', text: 'Each specimen you identify goes into your Pest Dex with its photo, features, order, damage, enemies and tactics.' },
    { id: 'finish', since: 1, target: 'finish', title: 'Finish the level', text: 'When every step is done, press Finish. You pass at 70%. Points come from the features you found, the key, ' + (data.species ? 'the species, ' : '') + (hasDefend ? 'the field defence, ' : '') + 'minus a little for extra reveals, wrong tries and hints.' },
    { id: 'done', since: 1, target: null, title: 'Ready', text: 'The practice locust goes away now. Good luck in the lab! Replay this tutorial any time with "?".' },
  ];
  if (mode === 'full') return steps;
  const fresh = steps.filter((s) => s.since === level);
  if (!fresh.length) return [];
  return [
    { id: 'new-intro', target: null, title: `New in level ${level}`, text: 'A short look at what this level adds. The full tutorial is always under "?".', fullLink: true },
    ...fresh,
    { id: 'new-done', target: null, title: 'Good luck', text: 'Back to the lab!' },
  ];
}
