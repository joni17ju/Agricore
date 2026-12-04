/**
 * The Plant Clinic's guided spotlight tutorial (drawn by the shared
 * CoachTour component of Module 5): what it explains, in order, and how the
 * hands-on steps know they are done.
 *
 * The tutorial runs on a built-in PRACTICE PLANT that is not part of any
 * level: its tool clues come from DEMO_DATA here, in the browser, so nothing
 * in the tutorial reaches the server's record, spends a tool use or a hint,
 * or appears in the submitted journal (stripPractice). It also has a
 * PRACTICE CLIENT, whose request is crossed out when the practice page is
 * submitted: that submission is a demo, worked out here, never sent.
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
  toolLimits: { underside: 99, stem: 99, microscope: 99 },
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
      underside: { text: 'The spot shows through underneath, with tiny dark dots. (Practice clue.)', visual: 'spots-through' },
      stem: { text: 'The cut stem is clean and green inside; white, healthy roots. (Practice clue.)', visual: 'healthy' },
      microscope: { text: 'Fungal threads and a few spores. (Practice clue.)', visual: 'conidia-chain' },
      notes: 'Rainy week; the spot appeared on an older leaf first. (Practice clue.)',
    },
  }],
};
export const PRACTICE_PLANT = publicClinic(DEMO_DATA).plants[0];

/** The practice client (shown only during the tutorial). */
export const PRACTICE_REQUEST = Object.freeze({
  id: 'practice-request',
  from: 'Practice client',
  avatar: 'mila',
  role: 'Tutorial only',
  text: 'My tomato has a round brown spot with a yellow ring. What is wrong with it? (Practice request: it does not count.)',
  history: 'Rainy week. (Practice.)',
});

/** A finished practice page, written with the level's own answer lists (any choice will do: it is never scored). */
export function practiceAnswers(data) {
  return {
    status: 'sick',
    symptoms: [data?.symptomOptions?.[0]?.id].filter(Boolean),
    cause: 'fungus',
    disease: data?.diseaseOptions?.[0]?.id,
    request: PRACTICE_REQUEST.id,
  };
}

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
/** A target inside a scrolling panel (the journal page), scrolled into view there first. */
const inView = (selector) => {
  const el = document.querySelector(selector);
  el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  return el;
};

/**
 * Every step, in order. `mode` 'full' gives all the steps that exist in the
 * level; 'new' gives only what is new in it (since === level), with an intro
 * that links to the full tutorial.
 */
export function buildClinicTour({ level, data, mode }) {
  const all = [
    { id: 'goal', target: null, title: 'Welcome to the Plant Clinic!', text: "I'm Ma'am Mila. Farmers bring us their worries about sick plants. Your job: find the plant like theirs, examine it, and diagnose what is wrong. Let's practise on a plant that does not count." },
    {
      id: 'requests', target: (c) => document.querySelector(c.compact ? '[data-tour="requests-btn"]' : '[data-tour="notifications"]'), title: 'Client requests',
      text: 'Requests arrive like notifications. The bell shows how many are still open; tap it to show or hide them. Tap a card to read the whole request and the field history, then "Diagnose this".',
    },
    {
      id: 'shelf', target: 'shelf-practice', title: 'Pick a plant', before: (c) => c.closeRequests(),
      text: 'The plants stand on the shelves with name tags. A small badge shows a plant you have examined or diagnosed.',
      wait: { prompt: 'Tap the practice tomato on the shelf.', done: (c) => c.selected === PRACTICE_ID, showMe: (c) => c.pick(PRACTICE_ID) },
    },
    { id: 'stage', target: 'stage', title: 'The examination table', text: 'The plant you pick goes on this round table, nice and big, so you can examine it.' },
    { id: 'tools', target: 'tools', before: () => document.querySelector('[data-tour="tools"]')?.scrollIntoView({ block: 'center' }), title: 'Your tools', text: 'Five tools, each showing a different kind of clue. The dots show how many uses are left in the level, so choose tools that fit the problem. (Practice uses are free.)' },
    {
      id: 'scope', target: 'tool-scope', title: 'Closer Inspection', text: 'The zoom scope looks at a leaf from 1× up to 20×. Some symptoms are too small to see until you zoom in, so a leaf can look healthy at first. It has no limit.',
      wait: { prompt: 'Press Zoom (Closer Inspection).', done: (c) => c.tool === 'scope' && c.selected === PRACTICE_ID, showMe: (c) => c.useTool('scope') },
    },
    {
      id: 'mark', target: 'scope', title: 'Circle the symptom', text: 'Choose 2× and tap the brown spot to put a red circle on it. A circle counts only at the magnification where the symptom shows. Circles on healthy tissue cost a few points.',
      wait: { prompt: 'Zoom to 2× and tap the brown spot.', done: (c) => practiceMarked(c.marks(PRACTICE_ID)), showMe: (c) => c.addMark(PRACTICE_ID, practiceMark()) },
    },
    { id: 'underside', target: 'tool-underside', title: 'Underside', text: 'Turn the leaf over. Signs of the pathogen often hide underneath: rust pustules, white fuzz, powder, or spots showing through.' },
    {
      id: 'stem', target: 'tool-stem', title: 'Stem & Roots', text: 'Cut the stem and lift the plant: brown streaks inside or milky ooze point to a wilt, galls on the roots point to nematodes, dry soil points to water stress.',
      wait: { prompt: 'Open Stem & Roots.', done: (c) => c.tool === 'stem', showMe: (c) => c.useTool('stem') },
    },
    { id: 'microscope', target: 'tool-microscope', since: 3, when: () => has(data, 'microscope'), title: 'Microscope', text: 'New tool! The microscope shows the pathogen itself: fungal spores, bacteria streaming out, or nematodes. Viruses are too small to see, which is a clue too.' },
    { id: 'notes', target: 'tool-notes', title: 'Field Notes', text: 'The field history: weather, when it started, how it spread, what was planted and sprayed. Think of the disease triangle: host, pathogen and environment. It has no limit.' },
    {
      id: 'note', target: 'note', title: 'The observation note', text: 'Every tool writes what it found on this small note. Pin the useful clues into your journal.',
      wait: { prompt: 'Press "Add to journal".', done: (c) => c.clueCount(PRACTICE_ID) > 0, showMe: (c) => c.pin() },
    },
    {
      id: 'book', target: 'book', title: 'Your journal book', text: 'Every plant you examine gets its own pages. Open the book; the ribbon bookmarks jump to a plant, and the arrows flip the pages.',
      wait: { prompt: 'Open the book.', done: (c) => c.bookOpen, showMe: (c) => c.openBook() },
    },
    {
      // The form sits lower on the page: scroll it into view inside the journal first.
      id: 'journal', target: () => inView('[data-tour="journal-status"]'), title: 'The diagnosis page', before: (c) => c.openBook(PRACTICE_ID),
      text: 'On the right page decide: healthy or sick? For a sick plant you then tick the symptoms, choose the likely cause (fungus, bacterium, virus, nematode or abiotic), pick the disease and match the page to a client.',
      wait: { prompt: 'Pick Sick for the practice tomato.', done: (c) => c.status(PRACTICE_ID) === 'sick', showMe: (c) => c.setStatus(PRACTICE_ID, 'sick') },
    },
    {
      id: 'fill', target: () => inView('[data-tour="journal-match"]'), title: 'Fill the page', before: (c) => c.openBook(PRACTICE_ID),
      text: 'Tick a symptom, choose the cause and the disease, and match the page to the Practice client. The footer of the page says what is still needed.',
      wait: { prompt: 'Finish the practice page.', done: (c) => c.ready(PRACTICE_ID), showMe: (c) => c.fillPractice() },
    },
    {
      id: 'submit', target: () => inView('[data-tour="journal-submit"]'), title: 'Submit diagnosis', before: (c) => c.openBook(PRACTICE_ID),
      text: 'Each page has its own Submit diagnosis button. A small box asks you to confirm: after you submit, the page is locked and cannot be changed. (This one is only practice: nothing is sent or scored.)',
      wait: { prompt: 'Press Submit diagnosis, then Submit.', done: (c) => c.locked(PRACTICE_ID), showMe: (c) => c.submitPractice() },
    },
    {
      id: 'crossed', target: (c) => document.querySelector(c.compact ? '[data-tour="requests-btn"]' : '[data-tour="notifications"]'), title: 'The client is crossed out', before: (c) => { if (c.compact) c.closeBook(); },
      text: 'The request you answered is crossed out and marked Answered, and the bell counts one request fewer. It only means you answered it: whether you were right shows at the end.',
    },
    {
      id: 'finish', target: null, title: 'Your results',
      text: 'When the last client is crossed out, the level finishes by itself and your results appear: your score, a badge like "4 of 5 correct" for every plant, a check or a cross beside each answer with the correct answers, a Guess tag where no clue was pinned, and tips to improve. Close them any time and reopen them from Results at the top.',
    },
    { id: 'hint', target: 'tool-hint', before: (c) => { c.closeBook(); if (c.menu) c.openMenu(); }, title: 'Hints', text: `Stuck? A hint highlights a plant worth examining. Each hint costs ${data?.hintPenalty ?? 5} points.` },
    { id: 'score', target: null, before: (c) => c.closeMenu?.(), title: 'How you pass', text: 'Your score is out of 100: the right plant, cause and disease for each client, the symptoms you circled and ticked, healthy or sick calls, and using tools wisely. Score 70% or more to pass. The practice plant and the practice client now leave. Good luck!' },
  ].filter((s) => !s.when || s.when());
  if (mode === 'full') return all;
  const fresh = all.filter((s) => s.since === level);
  if (!fresh.length) return [];
  return [
    { id: 'new-intro', target: null, title: `New in level ${level}`, text: 'A quick look at what is new here.', fullLink: true },
    ...fresh,
  ];
}
