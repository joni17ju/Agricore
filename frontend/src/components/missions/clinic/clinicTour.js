/**
 * The Plant Clinic's guided spotlight tutorial (drawn by the shared
 * CoachTour component of Module 5): what it explains, in order, and how the
 * hands-on steps know they are done.
 *
 * The tutorial runs on a built-in PRACTICE PLANT that is not part of any
 * level: its tool clues come from DEMO_DATA here, in the browser, so nothing
 * in the tutorial reaches the server's record, spends a tool use or a hint,
 * or appears in the submitted journal (stripPractice).
 *
 * Steps are { id, title, text, target, since?, when?, before?, wait? }:
 *   target  a data-tour name, or null (a centred card)
 *   since   the level a feature first appears in (its "new in this level" tour)
 *   when    whether the step exists in this level
 *   wait    { prompt, done(ctl), showMe(ctl) }: a hands-on step
 */
import { applyToolUse, publicClinic } from '../../../utils/plantClinic.js';

export const PRACTICE_ID = 'practice';
const STORAGE_PREFIX = 'agricore.clinicTour.v1.';

/** The practice plant, written like a level (with its own small key), never sent anywhere. */
export const DEMO_DATA = {
  title: 'Practice',
  tools: { microscope: true },
  toolLimits: { smell: 99, touch: 99, underside: 99, roots: 99, microscope: 99, compare: 99 },
  symptomOptions: [],
  diseaseOptions: [],
  requests: [],
  plants: [{
    id: PRACTICE_ID,
    tag: 'Practice tomato',
    crop: 'tomato',
    shelf: 0,
    art: { look: 'healthy', spots: [{ id: 's1', x: 50, y: 48, r: 7, look: 'brown-spot', minZoom: 2 }] },
    diagnosis: { status: 'sick', cause: 'fungus', disease: 'practice', symptoms: [] },
    findings: [{ spot: 's1', name: 'Practice spot' }],
    tools: {
      scope: 'A round brown spot with a yellow ring. At 1× the leaf looks almost healthy: zoom in to 2× to see the spot clearly, then tap it to put a red circle on it.',
      smell: 'It smells a little sour, like old leaves. (Practice clue.)',
      touch: 'The spot feels dry and papery. (Practice clue.)',
      underside: { text: 'The spot shows through underneath, with tiny dark dots. (Practice clue.)', visual: 'spots-through' },
      roots: { text: 'White, healthy roots. Nothing unusual.', visual: 'healthy' },
      microscope: { text: 'Fungal threads and a few spores. (Practice clue.)', visual: 'conidia-chain' },
      compare: { text: 'Next to a healthy tomato, this leaf has one brown spot. (Practice clue.)', visual: 'different' },
    },
  }],
};
export const PRACTICE_PLANT = publicClinic(DEMO_DATA).plants[0];

/** Tool clues for the practice plant: worked out here, never counted (unlimited, no server). */
export function practiceTool(tool) {
  const r = applyToolUse(DEMO_DATA, { uses: {}, seen: {} }, PRACTICE_ID, tool);
  return r.ok ? { ...r.clue } : { text: 'Nothing unusual.', visual: null, neutral: true };
}

/** Whether a red circle sits on the practice spot at its magnification. */
export function practiceMarked(marks = []) {
  const s = DEMO_DATA.plants[0].art.spots[0];
  return marks.some((m) => Math.hypot(m.x - s.x, m.y - s.y) <= s.r + 2 && m.zoom >= s.minZoom);
}
export const practiceMark = () => {
  const s = DEMO_DATA.plants[0].art.spots[0];
  return { x: s.x, y: s.y, zoom: s.minZoom };
};

/** The journal and records without anything from the tutorial. */
export function stripPractice({ pages = {}, order = [], clues = {} } = {}) {
  const { [PRACTICE_ID]: _p, ...rest } = pages;
  return {
    pages: rest,
    order: order.filter((id) => id !== PRACTICE_ID),
    clues: Object.fromEntries(Object.entries(clues).filter(([k]) => !k.startsWith(`${PRACTICE_ID}:`))),
  };
}

/** Which tours this student has seen: { full, levels } (per account, in this browser, as in Module 5). */
export function readClinicTour(userId) {
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_PREFIX + (userId ?? 'guest')) ?? 'null');
    return { full: saved?.full === true, levels: Array.isArray(saved?.levels) ? saved.levels.filter(Number.isInteger) : [] };
  } catch {
    return { full: false, levels: [] };
  }
}
export function rememberClinicTour(userId, { full, level }) {
  const seen = readClinicTour(userId);
  try {
    window.localStorage.setItem(STORAGE_PREFIX + (userId ?? 'guest'), JSON.stringify({ full: seen.full || Boolean(full), levels: [...new Set([...seen.levels, level])] }));
  } catch {
    // Storage blocked: the tour may show again next time.
  }
}

const has = (data, tool) => (data?.tools ?? []).includes(tool);

/**
 * Every step, in order. `mode` 'full' gives all the steps that exist in the
 * level; 'new' gives only what is new in it (since === level), with an intro
 * that links to the full tutorial.
 */
export function buildClinicTour({ level, data, mode }) {
  const all = [
    { id: 'goal', target: null, title: 'Welcome to the Plant Clinic!', text: "I'm Ma'am Mila. Farmers bring us their worries about sick plants. Your job: find the plant like theirs, examine it, and diagnose what is wrong. Let's practise on a plant that does not count." },
    { id: 'clipboard', target: 'clipboard', title: 'Client requests', text: 'Each farmer describes their problem on the clipboard. Read every request: you will match each one to a plant on the shelf.' },
    {
      id: 'shelf', target: 'shelf-practice', title: 'Pick a plant',
      text: 'The plants stand on the shelves with name tags. A small badge shows a plant you have examined or diagnosed.',
      wait: { prompt: 'Tap the practice tomato on the shelf.', done: (c) => c.selected === PRACTICE_ID, showMe: (c) => c.pick(PRACTICE_ID) },
    },
    { id: 'stage', target: 'stage', title: 'The examination table', text: 'The plant you pick goes on this round table, nice and big, so you can examine it.' },
    { id: 'tools', target: 'tools', before: () => document.querySelector('[data-tour="tools"]')?.scrollIntoView({ block: 'center' }), title: 'Your tools', text: 'Each tool shows a different kind of clue. The small number is how many uses are left in the level, so choose tools that fit the problem. (Practice uses are free.)' },
    {
      id: 'scope', target: 'tool-scope', title: 'Closer Inspection', text: 'The zoom scope looks at a leaf from 1× up to 20×. Some symptoms are too small to see until you zoom in, so a leaf can look healthy at first.',
      wait: { prompt: 'Press Zoom (Closer Inspection).', done: (c) => c.tool === 'scope' && c.selected === PRACTICE_ID, showMe: (c) => c.useTool('scope') },
    },
    {
      id: 'mark', target: 'scope', title: 'Circle the symptom', text: 'Choose 2× and tap the brown spot to put a red circle on it. A circle counts only at the magnification where the symptom shows. Circles on healthy tissue cost a few points.',
      wait: { prompt: 'Zoom to 2× and tap the brown spot.', done: (c) => practiceMarked(c.marks(PRACTICE_ID)), showMe: (c) => c.addMark(PRACTICE_ID, practiceMark()) },
    },
    {
      id: 'smell', target: 'tool-smell', title: 'Smell', text: 'Some diseases smell: rotting tissue smells sour. Many plants smell normal, and the note says so.',
      wait: { prompt: 'Press Smell.', done: (c) => c.tool === 'smell', showMe: (c) => c.useTool('smell') },
    },
    { id: 'touch', target: 'tool-touch', title: 'Touch', text: 'Touch tells you if leaves are limp, if a stem is soft, or if a powder rubs off on your finger (rust spores do).' },
    { id: 'underside', target: 'tool-underside', title: 'Underside', text: 'Turn the leaf over. Many signs of the pathogen, like rust pustules or white fuzz, hide under the leaf.' },
    { id: 'roots', target: 'tool-roots', title: 'Roots', text: 'Lift the plant out of its pot. Galls on the roots point to nematodes; dry soil points to water stress; brown streaks inside the stem point to a wilt.' },
    { id: 'microscope', target: 'tool-microscope', since: 3, when: () => has(data, 'microscope'), title: 'Microscope', text: 'New tool! The microscope shows the pathogen itself: fungal spores, bacteria streaming out, or nematodes. Viruses are too small to see, which is a clue too.' },
    { id: 'compare', target: 'tool-compare', title: 'Compare', text: 'Compare puts the plant beside a healthy one, so you can see what changed. It has only a few uses.' },
    {
      id: 'note', target: 'note', title: 'The note card', text: 'Every tool writes what it found on this note. Pin the useful clues into your journal.',
      wait: { prompt: 'Press "Add to journal".', done: (c) => c.clueCount(PRACTICE_ID) > 0, showMe: (c) => c.pin() },
    },
    {
      id: 'journal', target: 'journal-status', title: 'Your journal', text: 'Every plant you examine gets a page. First decide: is it healthy or sick?',
      before: (c) => c.openJournal(),
      wait: { prompt: 'Pick Sick for the practice tomato.', done: (c) => c.status(PRACTICE_ID) === 'sick', showMe: (c) => c.setStatus(PRACTICE_ID, 'sick') },
    },
    { id: 'journal-more', target: 'journal-foot', title: 'Finish the page', before: (c) => c.openJournal(), text: 'Then tick the symptoms and signs, choose the likely cause (fungus, bacterium, virus, nematode or abiotic), pick the disease, and match the page to a client. When every client has a finished page, press Submit diagnosis.' },
    { id: 'hint', target: 'tool-hint', before: (c) => c.closeJournal(), title: 'Hints', text: `Stuck? A hint highlights a plant worth examining. Each hint costs ${data?.hintPenalty ?? 5} points.` },
    { id: 'score', target: null, title: 'How you pass', text: 'Your score is out of 100: the right plant, cause and disease for each client, the symptoms you circled and ticked, healthy or sick calls, and using tools wisely. Score 70% or more to pass. The practice plant now leaves the shelf. Good luck!' },
  ].filter((s) => !s.when || s.when());
  if (mode === 'full') return all;
  const fresh = all.filter((s) => s.since === level);
  if (!fresh.length) return [];
  return [
    { id: 'new-intro', target: null, title: `New in level ${level}`, text: 'A quick look at what is new here.', fullLink: true },
    ...fresh,
  ];
}
