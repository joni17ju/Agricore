/**
 * The Pest Identification spotlight tutorial (the shared CoachTour of
 * Module 5): what it explains, in order, and how its hands-on steps know
 * they are done.
 *
 * It runs on a built-in PRACTICE SPECIMEN that is not part of any level: its
 * clues and checks are worked out here, in the browser, with the same rules
 * as the server (utils/pestId.js), so nothing in the tutorial reaches the
 * server, spends a clue, a try or a hint, or appears in the submission.
 *
 * Steps: { id, target, title, text, since?, before?, wait? } (see clinicTour.js).
 */
import { applyClue, checkSpecimen, publicPest } from '../../../utils/pestId.js';

export const DEMO_ID = 'practice';
const STORAGE_PREFIX = 'agricore.pestTour.v1.';

/** The practice level: one specimen, its own short answer lists. */
export const DEMO_DATA = {
  title: 'Practice',
  stepCount: 4,
  freeClues: 2,
  cluePenalty: 0,
  triesPerSpecimen: 99,
  options: {
    group: [{ id: 'insect', label: 'Insect' }, { id: 'spider-mite', label: 'Spider or mite' }, { id: 'vertebrate', label: 'Vertebrate' }],
    order: [{ id: 'p-orthoptera', label: 'Orthoptera' }, { id: 'p-coleoptera', label: 'Coleoptera' }, { id: 'p-lepidoptera', label: 'Lepidoptera' }],
    species: [{ id: 'p-grasshopper', label: 'Practice grasshopper' }, { id: 'p-beetle', label: 'Practice beetle' }, { id: 'p-moth', label: 'Practice moth' }],
    action: [{ id: 'p-conserve', label: 'Conserve its natural enemies' }, { id: 'p-spray', label: 'Spray every week, just in case' }, { id: 'p-nothing', label: 'Burn the whole field' }],
  },
  specimens: [{
    id: DEMO_ID,
    illustration: { kind: 'insect' },
    clues: {
      wings: 'Narrow, leathery front wings over thin hind wings. (Practice clue.)',
      mouthparts: 'Chewing mouthparts: it bites pieces out of leaves. (Practice clue.)',
      antennae: 'One pair of short antennae. (Practice clue.)',
      legs: 'Six legs; the hind legs are large, for jumping. Three body regions. (Practice clue.)',
    },
    answer: { group: 'insect', order: 'p-orthoptera', species: 'p-grasshopper', action: 'p-conserve' },
    why: 'Six legs and three body regions make it an insect; leathery front wings and jumping hind legs make it Orthoptera.',
    tip: 'Check the legs and the wings first: they decide the group and the order.',
  }],
};
export const DEMO_PUBLIC = { ...publicPest(DEMO_DATA).specimens[0], demo: true };
export const DEMO_OPTIONS = publicPest(DEMO_DATA).options;

/** Clues and checks of the practice specimen, answered here (never counted). */
export function demoApi() {
  let record = { clues: {}, checks: {}, hints: 0, hinted: [] };
  return {
    clue: async (specimenId, clue) => {
      const r = applyClue(DEMO_DATA, record, DEMO_ID, clue);
      if (!r.ok) throw new Error(r.error);
      record = r.record;
      return r.clue;
    },
    check: async (specimenId, answers) => {
      const r = checkSpecimen(DEMO_DATA, record, DEMO_ID, answers);
      if (!r.ok) throw new Error(r.error);
      // Practice: the record resets after each check, so it can be tried again.
      record = { ...r.record, checks: {} };
      return r;
    },
    hint: async () => { throw new Error('Hints are not used on the practice specimen.'); },
  };
}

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
  try {
    window.localStorage.setItem(STORAGE_PREFIX + (userId ?? 'guest'), JSON.stringify({ full: seen.full || Boolean(full), levels: [...new Set([...seen.levels, level])] }));
  } catch {
    // Storage blocked: the tour may show again next time.
  }
}

/** The panel is a sheet on small screens: open it before pointing into it. */
const inPanel = (selector) => (c) => {
  c.openPanel();
  const el = document.querySelector(selector);
  el?.scrollIntoView({ block: 'nearest' });
  return el;
};
/** The level's newest answer step (3 = species, 4 = natural enemy or tactic). */
const stepsOf = (data) => (Array.isArray(data?.steps) ? data.steps.length : 2);

/**
 * Every step, in order. 'full' gives all steps; 'new' only what is new in
 * this level (the species step, or the natural enemy or tactic step).
 */
export function buildPestTour({ level, data, mode }) {
  const n = stepsOf(data);
  const action = data?.actionLabel ?? 'Natural enemy or tactic';
  const all = [
    { id: 'goal', target: null, title: 'Welcome to the bug lab!', text: 'Each card is a real photo of an animal found in farms: an insect, a spider or mite, another arthropod, or a vertebrate pest. Identify every one. Let\'s practise on a specimen that does not count.' },
    {
      id: 'card', target: 'card-demo', title: 'The specimen cards', before: (c) => c.closePanel(),
      text: 'Tap a card to look at it closely. Under each photo you see your current answer and a badge: a check when it is right.',
      wait: { prompt: 'Tap the practice card.', done: (c) => c.selected === 'practice', showMe: (c) => c.select('practice') },
    },
    {
      id: 'clues', target: inPanel('[data-tour="clues"]'), title: 'Clues',
      text: `Tap a clue to unlock it. The first ${data?.freeClues ?? 2} clues of each specimen are free${(data?.cluePenalty ?? 0) > 0 ? `; each other clue costs ${data.cluePenalty} points` : ''}. Clues are about wings, mouthparts, antennae, legs and body, life cycle, damage and habitat.`,
      wait: { prompt: 'Unlock the "Wings" clue.', done: (c) => c.clueOpen('practice', 'wings'), showMe: (c) => c.unlockDemo('wings') },
    },
    {
      id: 'stepper', target: inPanel('[data-tour="step-group"]'), title: 'Answer step by step',
      text: `Choose the group first (insect, spider or mite, other arthropod, or vertebrate), then the order or kind${n >= 3 ? ', then the pest or species' : ''}${n >= 4 ? `, then the ${action.toLowerCase()}` : ''}.`,
      wait: { prompt: 'Choose "Insect" as the group.', done: (c) => c.answer('practice', 'group') === 'insect', showMe: (c) => c.setDemoAnswer('group', 'insect') },
    },
    { id: 'species', since: 3, when: () => n >= 3, target: inPanel('[data-tour="step-species"]'), title: 'New step: the pest or species', text: 'From this level you also name the pest or species. Look for its damage and habitat clues: they tell look-alikes apart.' },
    { id: 'action', since: 4, when: () => n >= 4, target: inPanel('[data-tour="step-action"]'), title: `New step: ${action.toLowerCase()}`, text: 'Now also choose what to do: the natural enemy that attacks it, or the best management tactic from the lesson.' },
    {
      id: 'check', target: inPanel('[data-tour="check"]'), title: 'Check', before: (c) => { c.setDemoAnswer('order', 'p-orthoptera'); c.setDemoAnswer('species', 'p-grasshopper'); c.setDemoAnswer('action', 'p-conserve'); },
      text: `When every step is chosen, press Check. Right steps get a green check; wrong ones shake. You have ${data?.triesPerSpecimen ?? 3} tries per specimen; each extra try costs ${data?.tryPenalty ?? 4} points, and the answers are shown after the last try.`,
      wait: { prompt: 'Press Check.', done: (c) => c.checked('practice'), showMe: (c) => c.checkDemo() },
    },
    { id: 'hint', target: (c) => { if (c.menu) c.openMenu(); return document.querySelector('[data-tour="hint"]'); }, before: (c) => c.closePanel(), title: 'Hints', text: `Stuck on a specimen? A hint removes two wrong choices from one step. Each hint costs ${data?.hintPenalty ?? 5} points.` },
    {
      id: 'dex', target: 'dex', before: (c) => c.closeMenu(), title: 'Your Pest Dex',
      text: 'Every specimen you identify correctly is added to your Pest Dex, with its names, order, key clues, damage, natural enemies and management. It is saved to your account and also opens from the module page.',
    },
    { id: 'finish', target: 'finish', before: (c) => { c.closeDex(); c.closeMenu(); }, title: 'Finish the level', text: 'When every specimen has all its answers, press Finish level. Score 70% or more to pass. The practice card now leaves the board. Good luck!' },
  ].filter((s) => !s.when || s.when());
  if (mode === 'full') return all;
  // A level that adds an answer step says so (data.introduces: 'species' or 'action').
  const fresh = all.filter((s) => s.since && s.id === data?.introduces);
  if (!fresh.length) return [];
  return [{ id: 'new-intro', target: null, title: `New in level ${level}`, text: 'A quick look at what is new here.', fullLink: true }, ...fresh];
}
