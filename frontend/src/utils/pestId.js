/**
 * Pest Identification: the rules of the Module 3 game (identify arthropods
 * and vertebrate pests from real photos and clues, name their order and
 * species, and choose a natural enemy or a management tactic), shared by the
 * browser and the server.
 *
 * IDENTICAL COPIES live in backend/utils/pestId.js and
 * frontend/src/utils/pestId.js (a test compares them byte for byte).
 * No DOM, no imports: it runs unchanged in Node.
 *
 * A level's scenarioData holds the answer key (each specimen's answers, its
 * clue texts, the "Why?", the tip and its Pest Dex card). The key never
 * reaches a student's browser:
 *
 *   - publicPest() is what students receive with the mission: the photos, the
 *     names of the clue buttons each specimen has, and the answer lists;
 *   - applyClue() runs on the server for each clue unlock and gives that
 *     clue's text; the server counts the unlocks, so paid clues cannot be
 *     skipped (the first `freeClues` clue buttons are free);
 *   - checkSpecimen() grades one specimen's answers on the server: limited
 *     tries, the answers shown only after a correct check or the last try;
 *   - pestHint() removes two wrong choices from one step;
 *   - checkPestAnswers() refuses unfinished or malformed submissions;
 *   - scorePest() scores the final answers against the key and the server's
 *     own record (checks, clues, hints); pestReview() explains it afterwards;
 *   - dexEntries() lists the Pest Dex cards of a level.
 *
 * Answers: { specimens: { [specimenId]: { group, order, species?, action? } } }
 * Record (server): { clues: { [specimenId]: [clueKey] },
 *   checks: { [specimenId]: { tries, solved, revealed, results: { [step]: bool } } },
 *   hints, hinted: [{ specimenId, step }] }
 */

/** The clue buttons, in order. The first `freeClues` a specimen has are free. */
export const PEST_CLUES = Object.freeze(['wings', 'mouthparts', 'antennae', 'legs', 'lifecycle', 'damage', 'habitat']);
export const CLUE_LABELS = Object.freeze({ wings: 'Wings', mouthparts: 'Mouthparts', antennae: 'Antennae', legs: 'Legs and body', lifecycle: 'Life cycle', damage: 'Damage and signs', habitat: 'Habitat' });
export const CLUE_ICONS = Object.freeze({ wings: 'wind', mouthparts: 'search', antennae: 'eye', legs: 'bug', lifecycle: 'refresh', damage: 'alert', habitat: 'home' });
/** The answer steps, in order; a level asks for the first 2, 3 or 4. */
export const PEST_STEPS = Object.freeze(['group', 'order', 'species', 'action']);
export const STEP_LABELS = Object.freeze({ group: 'Group', order: 'Order or kind', species: 'Pest or species', action: 'Natural enemy or tactic' });

const DEFAULTS = Object.freeze({
  freeClues: 2,
  cluePenalty: 0,
  maxCluePenalty: 15,
  triesPerSpecimen: 3,
  tryPenalty: 4,
  maxTryPenalty: 20,
  hintPenalty: 5,
  hintsPerLevel: 2,
});
const DEFAULT_WEIGHTS = Object.freeze({
  2: { group: 40, order: 60 },
  3: { group: 20, order: 35, species: 45 },
  4: { group: 15, order: 25, species: 30, action: 30 },
});

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const arr = (v) => (Array.isArray(v) ? v : []);
const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
const str = (v) => (typeof v === 'string' ? v : '');

/** The level's numbers and steps, with defaults. */
export function pestRules(data) {
  const steps = PEST_STEPS.slice(0, Math.min(4, Math.max(2, num(data?.stepCount, arr(data?.steps).length || 2))));
  const w = isObj(data?.weights) ? data.weights : DEFAULT_WEIGHTS[steps.length];
  const weights = Object.fromEntries(steps.map((s) => [s, Math.max(0, num(w[s], DEFAULT_WEIGHTS[steps.length][s]))]));
  return {
    steps,
    weights,
    actionLabel: str(data?.actionLabel) || STEP_LABELS.action,
    freeClues: Math.max(0, Math.round(num(data?.freeClues, DEFAULTS.freeClues))),
    cluePenalty: Math.max(0, num(data?.cluePenalty, DEFAULTS.cluePenalty)),
    maxCluePenalty: Math.max(0, num(data?.maxCluePenalty, DEFAULTS.maxCluePenalty)),
    triesPerSpecimen: Math.max(1, Math.round(num(data?.triesPerSpecimen, DEFAULTS.triesPerSpecimen))),
    tryPenalty: Math.max(0, num(data?.tryPenalty, DEFAULTS.tryPenalty)),
    maxTryPenalty: Math.max(0, num(data?.maxTryPenalty, DEFAULTS.maxTryPenalty)),
    hintPenalty: Math.max(0, num(data?.hintPenalty, DEFAULTS.hintPenalty)),
    hintsPerLevel: Math.max(0, Math.round(num(data?.hintsPerLevel, DEFAULTS.hintsPerLevel))),
  };
}

const specimenById = (data, id) => arr(data?.specimens).find((s) => s?.id === id) ?? null;
/** The clue buttons a specimen has (those with a text), in the fixed order. */
export const cluesOf = (specimen) => PEST_CLUES.filter((k) => str(isObj(specimen?.clues?.[k]) ? specimen.clues[k].text : specimen?.clues?.[k]).trim());
/** Which of a specimen's clues are free. */
export const freeCluesOf = (data, specimen) => cluesOf(specimen).slice(0, pestRules(data).freeClues);
const clueText = (c) => (isObj(c) ? str(c.text) : str(c));
/** The choices offered for one step of one specimen (its own short list, or the level's whole list). */
export function choicesFor(data, specimen, step) {
  const all = arr(data?.options?.[step]);
  const own = arr(specimen?.choices?.[step]);
  return own.length ? all.filter((o) => own.includes(o.id)) : all;
}
const labelOf = (data, step, id) => arr(data?.options?.[step]).find((o) => o.id === id)?.label ?? id ?? '';

/** The Pest Dex card of a specimen (its own, or built from the key). */
export function dexOf(data, specimen) {
  const d = isObj(specimen?.dex) ? specimen.dex : {};
  const a = specimen?.answer ?? {};
  return {
    id: str(d.id) || specimen?.id,
    common: str(d.common) || labelOf(data, 'species', a.species) || specimen?.id,
    scientific: str(d.scientific),
    order: str(d.order) || labelOf(data, 'order', a.order),
    group: labelOf(data, 'group', a.group),
    keyClues: arr(d.keyClues).map(str).filter(Boolean),
    damage: str(d.damage),
    enemies: arr(d.enemies).map(str).filter(Boolean),
    tactics: arr(d.tactics).map(str).filter(Boolean),
    role: str(d.role) || 'pest',
    photo: specimen?.photo ?? null,
    illustration: specimen?.illustration ?? null,
  };
}
export const dexEntries = (data) => arr(data?.specimens).map((s) => dexOf(data, s));

/** What students receive: photos, clue button names, choices; no answers, clue texts, Why or Dex. */
export function publicPest(data) {
  const rules = pestRules(data);
  return {
    title: data?.title,
    instructions: data?.instructions,
    topic: data?.topic,
    lesson: data?.lesson,
    steps: rules.steps,
    actionLabel: rules.actionLabel,
    stepCount: rules.steps.length,
    freeClues: rules.freeClues,
    cluePenalty: rules.cluePenalty,
    triesPerSpecimen: rules.triesPerSpecimen,
    tryPenalty: rules.tryPenalty,
    hintPenalty: rules.hintPenalty,
    hintsPerLevel: rules.hintsPerLevel,
    weights: rules.weights,
    background: str(data?.background) || 'field',
    ...(str(data?.introduces) ? { introduces: str(data.introduces) } : {}),
    options: Object.fromEntries(rules.steps.map((s) => [s, arr(data?.options?.[s]).map((o) => ({ id: o.id, label: o.label, ...(o.note ? { note: o.note } : {}) }))])),
    specimens: arr(data?.specimens).map((s) => ({
      id: s.id,
      label: str(s.label),
      photo: s.photo ? { file: s.photo.file, thumb: s.photo.thumb ?? null, credit: s.photo.credit ?? null } : null,
      illustration: s.illustration ? { kind: str(s.illustration.kind) || 'insect', note: 'illustration' } : null,
      clues: cluesOf(s),
      free: freeCluesOf(data, s),
      choices: Object.fromEntries(rules.steps.map((step) => [step, choicesFor(data, s, step).map((o) => o.id)])),
    })),
  };
}

const emptyRecord = () => ({ clues: {}, checks: {}, hints: 0, hinted: [] });
const recOf = (record) => ({ ...emptyRecord(), ...(isObj(record) ? record : {}) });

/** One clue unlock (server). Unlocking a clue again is free and changes nothing. */
export function applyClue(data, record, specimenId, clue) {
  const s = specimenById(data, specimenId);
  if (!s) return { ok: false, code: 'specimen_invalid', error: 'Unknown specimen.' };
  if (!PEST_CLUES.includes(clue)) return { ok: false, code: 'clue_invalid', error: 'Unknown clue.' };
  if (!cluesOf(s).includes(clue)) return { ok: false, code: 'clue_invalid', error: 'This specimen has no such clue.' };
  const rec = recOf(record);
  const had = arr(rec.clues[specimenId]);
  const free = freeCluesOf(data, s).includes(clue);
  const next = had.includes(clue) ? rec : { ...rec, clues: { ...rec.clues, [specimenId]: [...had, clue] } };
  const c = s.clues[clue];
  return { ok: true, record: next, clue: { key: clue, text: clueText(c), free, cost: free ? 0 : pestRules(data).cluePenalty } };
}

const validFor = (data, s, step, id) => choicesFor(data, s, step).some((o) => o.id === id);
const answerOf = (s, step) => s?.answer?.[step] ?? null;
/** The answers and explanation of a specimen, shown once it is solved or out of tries. */
export function revealSpecimen(data, specimenId) {
  const s = specimenById(data, specimenId);
  if (!s) return null;
  const rules = pestRules(data);
  return {
    answer: Object.fromEntries(rules.steps.map((step) => [step, answerOf(s, step)])),
    labels: Object.fromEntries(rules.steps.map((step) => [step, labelOf(data, step, answerOf(s, step))])),
    why: str(s.why),
    tip: str(s.tip),
    keyClues: arr(s.keyClues).filter((k) => PEST_CLUES.includes(k)),
  };
}

/** Grades one specimen (server). Returns the record, per-step results and, when done, the answers and its Pest Dex card. */
export function checkSpecimen(data, record, specimenId, answers) {
  const s = specimenById(data, specimenId);
  if (!s) return { ok: false, code: 'specimen_invalid', error: 'Unknown specimen.' };
  const rules = pestRules(data);
  const rec = recOf(record);
  const prev = isObj(rec.checks[specimenId]) ? rec.checks[specimenId] : { tries: 0 };
  if (prev.solved || prev.revealed) return { ok: false, code: 'specimen_done', error: 'This specimen is already finished.' };
  const a = isObj(answers) ? answers : {};
  for (const step of rules.steps) {
    if (!validFor(data, s, step, a[step])) return { ok: false, code: 'answers_incomplete', error: `Choose the ${STEP_LABELS[step].toLowerCase()} first.` };
  }
  const results = Object.fromEntries(rules.steps.map((step) => [step, a[step] === answerOf(s, step)]));
  const solved = rules.steps.every((step) => results[step]);
  const tries = (prev.tries ?? 0) + 1;
  const revealed = !solved && tries >= rules.triesPerSpecimen;
  const check = { tries, solved, revealed, results, final: solved || revealed ? rules.steps.reduce((o, step) => ({ ...o, [step]: a[step] }), {}) : undefined };
  const next = { ...rec, checks: { ...rec.checks, [specimenId]: check } };
  const done = solved || revealed;
  return {
    ok: true,
    record: next,
    results,
    solved,
    revealed,
    triesLeft: Math.max(0, rules.triesPerSpecimen - tries),
    ...(done ? revealSpecimen(data, specimenId) : {}),
    ...(solved ? { dex: dexOf(data, s) } : {}),
  };
}

/** A hint for one specimen: two wrong choices removed from its first step not yet right. */
export function pestHint(data, record, specimenId) {
  const s = specimenById(data, specimenId);
  if (!s) return null;
  const rules = pestRules(data);
  const rec = recOf(record);
  const check = rec.checks[specimenId];
  if (check?.solved || check?.revealed) return null;
  const used = arr(rec.hinted).filter((h) => h.specimenId === specimenId).map((h) => h.step);
  const step = rules.steps.find((st) => check?.results?.[st] !== true && !used.includes(st));
  if (!step) return null;
  const wrong = choicesFor(data, s, step).map((o) => o.id).filter((id) => id !== answerOf(s, step));
  // A stable choice of which two to remove (the same every time for this specimen and step).
  const seed = [...`${specimenId}:${step}`].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const remove = wrong.length <= 2 ? wrong.slice(0, Math.max(0, wrong.length - 1)) : [wrong[seed % wrong.length], wrong[(seed + 1) % wrong.length]];
  return { specimenId, step, remove };
}

/** Refuses unfinished, unknown or malformed submissions before anything is recorded. */
export function checkPestAnswers(data, answers) {
  const rules = pestRules(data);
  const sp = answers?.specimens;
  if (!isObj(sp)) return { ok: false, code: 'answers_invalid', error: 'The answers are missing.' };
  const ids = arr(data?.specimens).map((s) => s.id);
  for (const id of Object.keys(sp)) if (!ids.includes(id)) return { ok: false, code: 'answers_invalid', error: 'An answer is for an unknown specimen.' };
  for (const s of arr(data?.specimens)) {
    const a = sp[s.id];
    if (!isObj(a)) return { ok: false, code: 'answers_incomplete', error: 'Every specimen needs an answer.' };
    for (const step of rules.steps) {
      if (!validFor(data, s, step, a[step])) return { ok: false, code: 'answers_incomplete', error: 'Every step of every specimen needs a valid answer.' };
    }
  }
  return { ok: true };
}

/**
 * Scores the final answers against the key and the server's record. A
 * specimen solved or out of tries keeps the result of its last check (its
 * answers were shown after that, so later changes do not count).
 */
export function scorePest(data, answers, record) {
  const rules = pestRules(data);
  const rec = recOf(record);
  const sp = isObj(answers?.specimens) ? answers.specimens : {};
  const total = Object.values(rules.weights).reduce((a, b) => a + b, 0) || 1;
  let paidClues = 0;
  let extraTries = 0;
  const specimens = arr(data?.specimens).map((s) => {
    const check = isObj(rec.checks[s.id]) ? rec.checks[s.id] : null;
    const locked = Boolean(check && (check.solved || check.revealed));
    const results = locked
      ? Object.fromEntries(rules.steps.map((step) => [step, Boolean(check.results?.[step])]))
      : Object.fromEntries(rules.steps.map((step) => [step, isObj(sp[s.id]) && sp[s.id][step] === answerOf(s, step)]));
    const wrongChecks = check ? Math.max(0, (check.tries ?? 0) - (check.solved ? 1 : 0)) : 0;
    extraTries += wrongChecks;
    const free = freeCluesOf(data, s);
    const paid = arr(rec.clues[s.id]).filter((k) => !free.includes(k)).length;
    paidClues += paid;
    const earned = rules.steps.reduce((n, step) => n + (results[step] ? rules.weights[step] : 0), 0);
    const correct = rules.steps.every((step) => results[step]);
    return { id: s.id, results, correct, tries: check?.tries ?? 0, wrongChecks, paidClues: paid, solved: Boolean(check?.solved), revealed: Boolean(check?.revealed), points: Math.round((earned / total) * 1000) / 10 };
  });
  const raw = specimens.length ? specimens.reduce((n, s) => n + s.points, 0) / specimens.length : 0;
  const penalties = {
    clues: Math.min(rules.maxCluePenalty, paidClues * rules.cluePenalty),
    tries: Math.min(rules.maxTryPenalty, extraTries * rules.tryPenalty),
    hints: (rec.hints ?? 0) * rules.hintPenalty,
  };
  const score = Math.max(0, Math.min(100, Math.round(raw - penalties.clues - penalties.tries - penalties.hints)));
  const steps = Object.fromEntries(rules.steps.map((step) => [step, specimens.filter((s) => s.results[step]).length]));
  return {
    score,
    breakdown: {
      raw: Math.round(raw),
      specimens,
      steps,
      total: specimens.length,
      penalties,
      paidClues,
      extraTries,
      hints: rec.hints ?? 0,
      discovered: arr(data?.specimens).filter((s, i) => specimens[i].correct).map((s) => dexOf(data, s).id),
      review: pestReview(data, specimens),
    },
  };
}

/** The result screen's review: per specimen, the photo, the right answers, the key clues, Why and a tip. */
export function pestReview(data, specimens) {
  return arr(data?.specimens).map((s) => {
    const r = arr(specimens).find((x) => x.id === s.id) ?? {};
    const shown = revealSpecimen(data, s.id);
    return {
      id: s.id,
      photo: s.photo ?? null,
      illustration: s.illustration ?? null,
      labels: shown.labels,
      results: r.results ?? {},
      correct: Boolean(r.correct),
      keyClues: shown.keyClues.map((k) => ({ key: k, label: CLUE_LABELS[k], text: clueText(s.clues?.[k]) })),
      why: shown.why,
      tip: shown.tip,
      dex: dexOf(data, s),
    };
  });
}

/** Problems with a level's data (for the editor and the install script). Empty when it is valid. */
export function validatePestScenario(data) {
  const errors = [];
  if (!isObj(data)) return ['The level data must be an object.'];
  const rules = pestRules(data);
  if (!str(data.title).trim()) errors.push('A title is needed.');
  for (const step of rules.steps) {
    const list = arr(data.options?.[step]);
    if (list.length < 2) errors.push(`options.${step} needs at least 2 choices.`);
    const ids = list.map((o) => o?.id);
    if (new Set(ids).size !== ids.length) errors.push(`options.${step} has repeated ids.`);
    for (const o of list) if (!str(o?.id) || !str(o?.label)) errors.push(`options.${step}: every choice needs an id and a label.`);
  }
  const specs = arr(data.specimens);
  if (specs.length < 3 || specs.length > 12) errors.push('A level needs 3 to 12 specimens.');
  const ids = specs.map((s) => s?.id);
  if (new Set(ids).size !== ids.length) errors.push('Specimen ids must be unique.');
  for (const s of specs) {
    const tag = `Specimen "${s?.id ?? '?'}"`;
    if (!str(s?.id)) errors.push('Every specimen needs an id.');
    if (!s?.photo?.file && !s?.illustration) errors.push(`${tag}: a photo (photo.file) or an illustration is needed.`);
    if (s?.photo?.file && !/^[a-z0-9-]+\.webp$/.test(s.photo.file)) errors.push(`${tag}: photo.file must be a .webp file name.`);
    if (cluesOf(s).length < rules.freeClues + 1) errors.push(`${tag}: give at least ${rules.freeClues + 1} clues.`);
    for (const step of rules.steps) {
      if (!choicesFor(data, s, step).some((o) => o.id === answerOf(s, step))) errors.push(`${tag}: answer.${step} must be one of its choices.`);
      if (choicesFor(data, s, step).length < 2) errors.push(`${tag}: ${step} needs at least 2 choices.`);
    }
    for (const k of Object.keys(s?.clues ?? {})) if (!PEST_CLUES.includes(k)) errors.push(`${tag}: unknown clue "${k}".`);
    if (!str(s?.why)) errors.push(`${tag}: a "why" is needed.`);
  }
  return errors;
}
