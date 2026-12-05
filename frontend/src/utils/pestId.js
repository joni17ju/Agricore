/**
 * Bug Lab: the rules of the Module 3 game (Agricultural Entomology), shared
 * by the browser and the server.
 *
 * IDENTICAL COPIES live in backend/utils/pestId.js and
 * frontend/src/utils/pestId.js (a test compares them byte for byte).
 * No DOM, no imports: it runs unchanged in Node.
 *
 * Each specimen goes through up to three steps:
 *   1. EXAMINE  zoom on the real photo with a hand lens; body parts are
 *               hotspots revealed only when zoomed in over them; tapping one
 *               asks the server for that feature (it goes on the Field Card);
 *   2. IDENTIFY answer the level's identification key, one question at a
 *               time; a question stays locked until the feature it needs has
 *               been found ("Go find" moves the lens there, free); the key
 *               ends at a group or order ("Arthropod: insect", "Vertebrate
 *               pest: rodent"); then (from level 3) the species is picked
 *               from 3 or 4 cards;
 *   3. DEFEND   (levels 4–6) drag the right natural enemy or tactic onto
 *               each pest in a field.
 *
 * The answer key (feature texts, each specimen's kind and species, the
 * defence matches, the "why" texts) never reaches a student's browser:
 * publicPest() is what students receive, and every reveal, key answer,
 * species pick and defence match is checked and counted on the server
 * (applyReveal, applyGuide, applyKey, applySpecies, applyDefend, applyLook,
 * pestHint).
 *
 * A level's `group` is 'arthropod', 'vertebrate' or 'mixed'. In a mixed level
 * every specimen gets the same public Field Card (slots and labels), so the
 * card itself never tells a vertebrate from an arthropod.
 * scorePest() scores a level from the server's record only.
 *
 * Record (server): { lab: 3, reveals: { [specimenId]: [featureId] },
 *   key: { [specimenId]: { at, path: [{ node, option }], done, shown } },
 *   species: { [specimenId]: { pick, done, shown } },
 *   tries: { [specimenId]: wrongAnswers },
 *   defense: { [pestId]: { wrong, done, shown, by } },
 *   looks: [{ specimenId }], hints, hinted: [{ specimenId, where, node }],
 *   guided: [{ specimenId, node }] }
 * A record of another version (a session started before the game was
 * updated) is never used: the level starts again (recOf).
 */

export const LAB_VERSION = 3;
export const LAB_STEPS = Object.freeze(['examine', 'identify', 'defend']);
export const STEP_LABELS = Object.freeze({ examine: 'Examine', identify: 'Identify', defend: 'Defend' });

/** Field Card rows: what a feature is about. */
export const FEATURE_CATS = Object.freeze(['body', 'legs', 'antennae', 'wings', 'mouthparts', 'covering', 'tail', 'feet', 'lifecycle', 'damage', 'habitat']);
export const CAT_LABELS = Object.freeze({
  body: 'Body', legs: 'Legs', antennae: 'Antennae', wings: 'Wings', mouthparts: 'Mouth',
  covering: 'Body covering', tail: 'Tail', feet: 'Feet', lifecycle: 'Life cycle', damage: 'Damage seen', habitat: 'Habitat',
});
export const LEVEL_GROUPS = Object.freeze(['arthropod', 'vertebrate', 'mixed']);
/** The rows of the Field Card for each kind of specimen. */
export const CARD_ROWS = Object.freeze({
  arthropod: ['covering', 'body', 'legs', 'antennae', 'wings', 'mouthparts', 'lifecycle', 'damage', 'habitat'],
  vertebrate: ['covering', 'mouthparts', 'tail', 'feet', 'body', 'damage', 'habitat'],
});
export const VERTEBRATE_LABELS = Object.freeze({ mouthparts: 'Beak or teeth', body: 'Body and ears' });
export const MIXED_LABELS = Object.freeze({ mouthparts: 'Mouth, beak or teeth' });
/** A Field Card label; `group` is a level group or a specimen card ('vertebrate', 'mixed', otherwise arthropod). */
export const catLabel = (cat, group = 'arthropod') => (group === 'vertebrate' && VERTEBRATE_LABELS[cat]) || (group === 'mixed' && MIXED_LABELS[cat]) || CAT_LABELS[cat] || cat;

const DEFAULTS = Object.freeze({
  freeReveals: 99,
  revealPenalty: 0,
  maxRevealPenalty: 10,
  looksPerLevel: 3,
  lookPenalty: 1,
  triesPerSpecimen: 3,
  tryPenalty: 4,
  maxTryPenalty: 20,
  defenseTries: 3,
  defensePenalty: 3,
  maxDefensePenalty: 15,
  hintPenalty: 5,
  hintsPerLevel: 2,
});
/** Score weights by the steps a level has (they add up to 100). */
const DEFAULT_WEIGHTS = Object.freeze({
  key: { features: 30, kind: 70, species: 0, defense: 0 },
  species: { features: 20, kind: 40, species: 40, defense: 0 },
  defend: { features: 15, kind: 25, species: 25, defense: 35 },
});

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const arr = (v) => (Array.isArray(v) ? v : []);
const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
const str = (v) => (typeof v === 'string' ? v : '');
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** The level's numbers and steps, with defaults. */
export function pestRules(data) {
  const steps = LAB_STEPS.filter((s) => s !== 'defend' || (isObj(data?.defense) && arr(data.defense.pests).length > 0));
  const species = data?.species === true;
  const shape = steps.includes('defend') ? 'defend' : species ? 'species' : 'key';
  const w = { ...DEFAULT_WEIGHTS[shape], ...(isObj(data?.weights) ? data.weights : {}) };
  const weights = {
    features: Math.max(0, num(w.features, 0)),
    kind: Math.max(0, num(w.kind, 0)),
    species: species ? Math.max(0, num(w.species, 0)) : 0,
    defense: steps.includes('defend') ? Math.max(0, num(w.defense, 0)) : 0,
  };
  const r = (k) => Math.max(0, num(data?.[k], DEFAULTS[k]));
  return {
    steps,
    species,
    weights,
    freeReveals: Math.round(r('freeReveals')),
    revealPenalty: r('revealPenalty'),
    maxRevealPenalty: r('maxRevealPenalty'),
    looksPerLevel: Math.round(r('looksPerLevel')),
    lookPenalty: r('lookPenalty'),
    triesPerSpecimen: Math.max(1, Math.round(r('triesPerSpecimen'))),
    tryPenalty: r('tryPenalty'),
    maxTryPenalty: r('maxTryPenalty'),
    defenseTries: Math.max(1, Math.round(r('defenseTries'))),
    defensePenalty: r('defensePenalty'),
    maxDefensePenalty: r('maxDefensePenalty'),
    hintPenalty: r('hintPenalty'),
    hintsPerLevel: Math.round(r('hintsPerLevel')),
  };
}

const specimenById = (data, id) => arr(data?.specimens).find((s) => s?.id === id) ?? null;
const featuresOf = (s) => arr(s?.features).filter((f) => isObj(f) && str(f.id));
/** The public id of a feature: hotspots h1, h2…, caption chips c1, c2… (their meaning stays secret until revealed). */
export function publicIds(specimen) {
  const out = {};
  let h = 0;
  let c = 0;
  for (const f of featuresOf(specimen)) {
    if (isObj(f.hotspot)) { h += 1; out[f.id] = `h${h}`; } else { c += 1; out[f.id] = `c${c}`; }
  }
  return out;
}
const featureByPublic = (s, pid) => {
  const ids = publicIds(s);
  return featuresOf(s).find((f) => ids[f.id] === pid) ?? null;
};

// ── The identification key ──
const keyOf = (data) => (isObj(data?.key) ? data.key : { start: null, nodes: {}, results: {} });
const nodeOf = (data, id) => (isObj(keyOf(data).nodes?.[id]) ? keyOf(data).nodes[id] : null);

/** The path from the start of the key to a result: [{ node, option }], or null when the result cannot be reached. */
export function keyPath(data, result) {
  const key = keyOf(data);
  const seen = new Set();
  const walk = (id) => {
    if (seen.has(id)) return null;
    seen.add(id);
    const n = nodeOf(data, id);
    if (!n) return null;
    for (const o of arr(n.options)) {
      if (o.result === result) return [{ node: id, option: o.id }];
      if (o.next) {
        const rest = walk(o.next);
        if (rest) return [{ node: id, option: o.id }, ...rest];
      }
    }
    return null;
  };
  return key.start ? walk(key.start) : null;
}
/** The feature categories a specimen's own path through the key needs. */
export function neededCats(data, specimen) {
  return [...new Set(arr(keyPath(data, specimen?.answer?.kind)).map((p) => str(nodeOf(data, p.node)?.needs)).filter(Boolean))];
}
const resultLabel = (data, id) => str(keyOf(data).results?.[id]?.label) || id;
const speciesLabel = (data, id) => str(arr(data?.speciesOptions).find((o) => o.id === id)?.label) || id;

/** The level's group: 'arthropod', 'vertebrate' or 'mixed' (given, or worked out from the specimens). */
export function levelGroup(data) {
  if (LEVEL_GROUPS.includes(data?.group)) return data.group;
  const cards = new Set(arr(data?.specimens).map((s) => (s?.card === 'vertebrate' ? 'vertebrate' : 'arthropod')));
  return cards.size > 1 ? 'mixed' : (cards.values().next().value ?? 'arthropod');
}
/** The Field Card slots of a level: every feature its key asks about, in the order the questions come. */
export function keySlots(data) {
  const key = keyOf(data);
  const out = [];
  const seen = new Set();
  const queue = key.start ? [key.start] : [];
  while (queue.length) {
    const id = queue.shift();
    if (seen.has(id)) continue;
    seen.add(id);
    const n = nodeOf(data, id);
    if (!n) continue;
    if (str(n.needs) && !out.includes(n.needs)) out.push(n.needs);
    for (const o of arr(n.options)) if (o.next) queue.push(o.next);
  }
  return out;
}

/** The Pest Dex card of a specimen. */
export function dexOf(data, specimen) {
  const d = isObj(specimen?.dex) ? specimen.dex : {};
  const a = specimen?.answer ?? {};
  return {
    id: str(d.id) || specimen?.id,
    common: str(d.common) || (a.species ? speciesLabel(data, a.species) : '') || specimen?.id,
    scientific: str(d.scientific),
    order: str(d.order) || resultLabel(data, a.kind),
    group: str(d.group) || resultLabel(data, a.kind),
    keyClues: arr(d.keyClues).map(str).filter(Boolean),
    features: featuresOf(specimen).map((f) => str(f.title)).filter(Boolean),
    damage: str(d.damage),
    enemies: arr(d.enemies).map(str).filter(Boolean),
    tactics: arr(d.tactics).map(str).filter(Boolean),
    role: str(d.role) || 'pest',
    photo: specimen?.photo ?? null,
    illustration: specimen?.illustration ?? null,
  };
}
export const dexEntries = (data) => arr(data?.specimens).map((s) => dexOf(data, s));

const publicPhoto = (p) => (p ? { file: p.file, thumb: p.thumb ?? null, credit: p.credit ?? null, ...(Array.isArray(p.focus) ? { focus: p.focus } : {}), ...(p.scale ? { scale: p.scale } : {}) } : null);

/** What students receive: photos, hotspot places, the key's questions, the cards; never a feature text, an answer or a match. */
export function publicPest(data) {
  const rules = pestRules(data);
  const key = keyOf(data);
  const group = levelGroup(data);
  return {
    lab: LAB_VERSION,
    group,
    slots: keySlots(data),
    title: data?.title,
    instructions: data?.instructions,
    topic: data?.topic,
    lesson: data?.lesson,
    steps: rules.steps,
    species: rules.species,
    ...(str(data?.introduces) ? { introduces: str(data.introduces) } : {}),
    freeReveals: rules.freeReveals,
    revealPenalty: rules.revealPenalty,
    looksPerLevel: rules.looksPerLevel,
    lookPenalty: rules.lookPenalty,
    triesPerSpecimen: rules.triesPerSpecimen,
    tryPenalty: rules.tryPenalty,
    defenseTries: rules.defenseTries,
    defensePenalty: rules.defensePenalty,
    hintPenalty: rules.hintPenalty,
    hintsPerLevel: rules.hintsPerLevel,
    weights: rules.weights,
    key: {
      start: key.start ?? null,
      ...(str(key.note) ? { note: str(key.note) } : {}),
      nodes: Object.fromEntries(Object.entries(key.nodes ?? {}).map(([id, n]) => [id, {
        q: str(n.q),
        needs: str(n.needs),
        ...(str(n.lock) ? { lock: str(n.lock) } : {}),
        options: arr(n.options).map((o) => ({ id: o.id, label: o.label, ...(str(o.pic) ? { pic: str(o.pic) } : {}), ...(o.next ? { next: o.next } : {}), ...(o.result ? { result: o.result } : {}) })),
      }])),
      results: Object.fromEntries(Object.entries(key.results ?? {}).map(([id, r]) => [id, { label: str(r?.label) || id, ...(str(r?.note) ? { note: str(r.note) } : {}) }])),
    },
    speciesOptions: rules.species ? arr(data?.speciesOptions).map((o) => ({ id: o.id, label: o.label, ...(o.note ? { note: o.note } : {}) })) : [],
    specimens: arr(data?.specimens).map((s) => {
      const ids = publicIds(s);
      return {
        id: s.id,
        label: str(s.label),
        // In a mixed level every specimen shows the same card: the card never gives the group away.
        card: group === 'mixed' ? 'mixed' : (s.card === 'vertebrate' ? 'vertebrate' : 'arthropod'),
        photo: publicPhoto(s.photo),
        illustration: s.illustration ? { kind: str(s.illustration.kind) || 'insect', note: 'illustration' } : null,
        hotspots: featuresOf(s).filter((f) => isObj(f.hotspot)).map((f) => ({ id: ids[f.id], x: num(f.hotspot.x, 50), y: num(f.hotspot.y, 50), r: num(f.hotspot.r, 6), zoom: num(f.hotspot.zoom, 2) })),
        chips: featuresOf(s).filter((f) => !isObj(f.hotspot)).map((f) => ({ id: ids[f.id], cat: f.cat })),
        speciesChoices: rules.species ? arr(s.speciesChoices) : [],
      };
    }),
    defense: rules.steps.includes('defend') ? {
      scene: str(data.defense.scene) || 'rice',
      intro: str(data.defense.intro),
      pests: arr(data.defense.pests).map((p) => ({ id: p.id, label: p.label, photo: publicPhoto(p.photo), plant: str(p.plant) || 'rice' })),
      tray: arr(data.defense.tray).map((t) => ({ id: t.id, label: t.label, kind: t.kind === 'tactic' ? 'tactic' : 'enemy', ...(t.icon ? { icon: t.icon } : {}), photo: publicPhoto(t.photo), motion: str(t.motion) || 'fly' })),
    } : null,
  };
}

const emptyRecord = () => ({ lab: LAB_VERSION, reveals: {}, key: {}, species: {}, tries: {}, defense: {}, looks: [], hints: 0, hinted: [], guided: [] });
/** A record of this game's version (a session started by the older Pest Identification game starts afresh). */
export const recOf = (record) => (isObj(record) && record.lab === LAB_VERSION ? { ...emptyRecord(), ...record } : emptyRecord());
const err = (code, error) => ({ ok: false, code, error });

/** Whether a specimen's Identify step is over (the key, and the species when the level has it). */
export function identifyDone(data, record, specimenId) {
  const rec = recOf(record);
  const k = rec.key[specimenId];
  if (!(k?.done || k?.shown)) return false;
  if (!pestRules(data).species) return true;
  const sp = rec.species[specimenId];
  return Boolean(sp?.done || sp?.shown);
}

/** One feature reveal (server): the feature's title and text; the first `freeReveals` of a specimen are free. */
export function applyReveal(data, record, specimenId, publicId) {
  const s = specimenById(data, specimenId);
  if (!s) return err('specimen_invalid', 'Unknown specimen.');
  const f = featureByPublic(s, String(publicId ?? ''));
  if (!f) return err('feature_invalid', 'There is nothing there to examine.');
  const rules = pestRules(data);
  const rec = recOf(record);
  const had = arr(rec.reveals[specimenId]);
  const already = had.includes(f.id);
  const index = already ? had.indexOf(f.id) : had.length;
  const free = index < rules.freeReveals || rules.revealPenalty === 0;
  const next = already ? rec : { ...rec, reveals: { ...rec.reveals, [specimenId]: [...had, f.id] } };
  return { ok: true, record: next, feature: { id: publicId, cat: f.cat, title: str(f.title), text: str(f.text), free, cost: free ? 0 : rules.revealPenalty, again: already } };
}

/** "Look again" (server): where the lens should go next (the feature the current key question needs, or one not found yet). */
export function applyLook(data, record, specimenId) {
  const s = specimenById(data, specimenId);
  if (!s) return err('specimen_invalid', 'Unknown specimen.');
  const rules = pestRules(data);
  const rec = recOf(record);
  if (rec.looks.length >= rules.looksPerLevel) return err('no_looks', 'No more "Look again" hints in this level.');
  const found = new Set(arr(rec.reveals[specimenId]));
  const k = rec.key[specimenId];
  const at = k?.done || k?.shown ? null : (k?.at ?? keyOf(data).start);
  const need = at ? str(nodeOf(data, at)?.needs) : '';
  const unfound = featuresOf(s).filter((f) => !found.has(f.id));
  const target = unfound.find((f) => f.cat === need && isObj(f.hotspot)) ?? unfound.find((f) => f.cat === need) ?? unfound.find((f) => isObj(f.hotspot)) ?? unfound[0];
  if (!target) return err('nothing_left', 'Every feature of this specimen is already on your Field Card.');
  const ids = publicIds(s);
  return {
    ok: true,
    record: { ...rec, looks: [...rec.looks, { specimenId }] },
    look: isObj(target.hotspot)
      ? { id: ids[target.id], kind: 'hotspot', x: num(target.hotspot.x, 50), y: num(target.hotspot.y, 50), r: num(target.hotspot.r, 6), zoom: num(target.hotspot.zoom, 2) }
      : { id: ids[target.id], kind: 'chip' },
    looksLeft: rules.looksPerLevel - rec.looks.length - 1,
    penalty: rules.lookPenalty,
  };
}

/**
 * "Go find" (server, free): where the feature the current key question needs
 * is, so the lens can move there. It only points at a body part the student
 * still has to find; it never answers the question. Not scored or limited.
 */
export function applyGuide(data, record, specimenId) {
  const s = specimenById(data, specimenId);
  if (!s) return err('specimen_invalid', 'Unknown specimen.');
  const rec = recOf(record);
  const k = rec.key[specimenId];
  if (k?.done || k?.shown) return err('nothing_left', 'This specimen is already keyed out.');
  const at = k?.at ?? keyOf(data).start;
  const need = str(nodeOf(data, at)?.needs);
  if (!need) return err('nothing_left', 'This question needs nothing from the photo.');
  const found = new Set(arr(rec.reveals[specimenId]));
  const all = featuresOf(s).filter((f) => f.cat === need);
  if (all.some((f) => found.has(f.id))) return err('nothing_left', 'That feature is already on your Field Card.');
  const target = all.find((f) => isObj(f.hotspot)) ?? all[0];
  if (!target) return err('nothing_left', 'This specimen has nothing to find for that question.');
  const ids = publicIds(s);
  const again = arr(rec.guided).some((g) => g.specimenId === specimenId && g.node === at);
  return {
    ok: true,
    record: again ? rec : { ...rec, guided: [...arr(rec.guided), { specimenId, node: at }] },
    guide: isObj(target.hotspot)
      ? { id: ids[target.id], kind: 'hotspot', cat: need, node: at, x: num(target.hotspot.x, 50), y: num(target.hotspot.y, 50), r: num(target.hotspot.r, 6), zoom: num(target.hotspot.zoom, 2) }
      : { id: ids[target.id], kind: 'chip', cat: need, node: at },
  };
}

/** What is shown when a specimen runs out of tries: the whole path, the kind and the species. */
function shownAnswer(data, s) {
  const path = arr(keyPath(data, s.answer?.kind));
  return {
    path,
    result: s.answer?.kind ?? null,
    resultLabel: resultLabel(data, s.answer?.kind),
    ...(pestRules(data).species ? { species: s.answer?.species ?? null, speciesLabel: speciesLabel(data, s.answer?.species) } : {}),
  };
}
/** The explanation, once a specimen's Identify step is over (and its Pest Dex card when it was identified). */
function explain(data, s, rec) {
  return { why: str(s.why), tip: str(s.tip), ...(identifiedRight(data, rec, s.id) ? { dex: dexOf(data, s) } : {}) };
}
const identifiedRight = (data, rec, id) => Boolean(rec.key[id]?.done) && (!pestRules(data).species || Boolean(rec.species[id]?.done));

/** One wrong answer of a specimen: counts a try; at the last try everything still open is shown. */
function wrongAnswer(data, rec, s) {
  const rules = pestRules(data);
  const tries = (rec.tries[s.id] ?? 0) + 1;
  let next = { ...rec, tries: { ...rec.tries, [s.id]: tries } };
  const out = tries >= rules.triesPerSpecimen;
  if (out) {
    const k = next.key[s.id] ?? { path: [] };
    if (!k.done) next = { ...next, key: { ...next.key, [s.id]: { ...k, shown: true, at: null } } };
    if (rules.species && !next.species[s.id]?.done) next = { ...next, species: { ...next.species, [s.id]: { ...(next.species[s.id] ?? {}), shown: true } } };
  }
  return { next, out, triesLeft: Math.max(0, rules.triesPerSpecimen - tries) };
}

/**
 * One answer to the key (server). The question must be the specimen's
 * current one, and the feature it needs must have been found (a locked
 * question cannot be answered). Right: the key moves on (or ends at a
 * result). Wrong: the reason, and a try is counted.
 */
export function applyKey(data, record, specimenId, nodeId, optionId) {
  const s = specimenById(data, specimenId);
  if (!s) return err('specimen_invalid', 'Unknown specimen.');
  const rec = recOf(record);
  const k = rec.key[specimenId] ?? { at: keyOf(data).start, path: [] };
  if (k.done || k.shown) return err('key_done', 'This specimen\'s key is already finished.');
  const at = k.at ?? keyOf(data).start;
  if (nodeId !== at) return err('key_stale', 'That question is not the current one. Please reload.');
  const node = nodeOf(data, at);
  const option = arr(node?.options).find((o) => o.id === optionId);
  if (!node || !option) return err('answer_invalid', 'Choose one of the answers.');
  const cat = str(node.needs);
  const found = arr(rec.reveals[specimenId]).map((id) => featuresOf(s).find((f) => f.id === id)?.cat);
  if (cat && !found.includes(cat)) return err('locked', str(node.lock) || `Find the ${CAT_LABELS[cat]?.toLowerCase() ?? cat} first: zoom in on the photo.`);
  const path = arr(keyPath(data, s.answer?.kind));
  const step = path.find((p) => p.node === at);
  if (step && step.option === optionId) {
    const done = Boolean(option.result);
    const nextK = { ...k, at: done ? null : option.next, path: [...arr(k.path), { node: at, option: optionId }], done };
    const next = { ...rec, key: { ...rec.key, [specimenId]: nextK } };
    return {
      ok: true,
      record: next,
      correct: true,
      next: done ? null : option.next,
      ...(done ? { result: option.result, resultLabel: resultLabel(data, option.result) } : {}),
      ...(done && !pestRules(data).species ? explain(data, s, next) : {}),
    };
  }
  const w = wrongAnswer(data, rec, s);
  return {
    ok: true,
    record: w.next,
    correct: false,
    whyNot: str(option.whyNot) || 'That branch does not fit this specimen. Look at its features again.',
    triesLeft: w.triesLeft,
    ...(w.out ? { shown: shownAnswer(data, s), ...explain(data, s, w.next) } : {}),
  };
}

/** The species pick (server), after the key: right, or a counted try with the reason. */
export function applySpecies(data, record, specimenId, pick) {
  const s = specimenById(data, specimenId);
  if (!s) return err('specimen_invalid', 'Unknown specimen.');
  if (!pestRules(data).species) return err('answer_invalid', 'This level has no species step.');
  const rec = recOf(record);
  const k = rec.key[specimenId];
  if (!(k?.done || k?.shown)) return err('locked', 'Finish the key first.');
  const sp = rec.species[specimenId] ?? {};
  if (sp.done || sp.shown) return err('species_done', 'The species is already chosen.');
  if (!arr(s.speciesChoices).includes(pick)) return err('answer_invalid', 'Choose one of the cards.');
  if (pick === s.answer?.species) {
    const next = { ...rec, species: { ...rec.species, [specimenId]: { pick, done: true } } };
    return { ok: true, record: next, correct: true, species: pick, speciesLabel: speciesLabel(data, pick), ...explain(data, s, next) };
  }
  const w = wrongAnswer(data, { ...rec, species: { ...rec.species, [specimenId]: { ...sp, wrong: [...arr(sp.wrong), pick] } } }, s);
  const note = str(arr(data?.speciesOptions).find((o) => o.id === pick)?.whyNot);
  return {
    ok: true,
    record: w.next,
    correct: false,
    whyNot: note || 'The damage and the habitat do not match that one. Read the Field Card again.',
    triesLeft: w.triesLeft,
    ...(w.out ? { shown: shownAnswer(data, s), ...explain(data, s, w.next) } : {}),
  };
}

const defensePest = (data, id) => arr(data?.defense?.pests).find((p) => p.id === id) ?? null;
const trayItem = (data, id) => arr(data?.defense?.tray).find((t) => t.id === id) ?? null;
/** Whether the Defend step may start: every specimen identified (or shown). */
export const defenseOpen = (data, record) => arr(data?.specimens).every((s) => identifyDone(data, record, s.id));

/** One defence match (server): a tray card dropped on a pest. */
export function applyDefend(data, record, pestId, trayId) {
  const rules = pestRules(data);
  if (!rules.steps.includes('defend')) return err('answer_invalid', 'This level has no field defence.');
  const p = defensePest(data, pestId);
  const t = trayItem(data, trayId);
  if (!p || !t) return err('answer_invalid', 'Drop a card from the tray on a pest.');
  const rec = recOf(record);
  if (!defenseOpen(data, rec)) return err('locked', 'Identify every specimen first.');
  const d = rec.defense[pestId] ?? { wrong: 0 };
  if (d.done || d.shown) return err('defense_done', 'This pest is already handled.');
  const accept = arr(p.accept);
  if (accept.includes(trayId)) {
    const next = { ...rec, defense: { ...rec.defense, [pestId]: { ...d, done: true, by: trayId } } };
    return { ok: true, record: next, correct: true, how: str(p.how?.[trayId] ?? p.how) || str(t.how) || 'It works.', motion: str(t.motion) || 'fly' };
  }
  const wrong = (d.wrong ?? 0) + 1;
  const shown = wrong >= rules.defenseTries;
  const next = { ...rec, defense: { ...rec.defense, [pestId]: { ...d, wrong, ...(shown ? { shown: true, by: accept[0] } : {}) } } };
  return {
    ok: true,
    record: next,
    correct: false,
    whyNot: str(p.whyNot?.[trayId]) || str(t.whyNot) || 'Nothing happens: that does not control this pest.',
    triesLeft: Math.max(0, rules.defenseTries - wrong),
    ...(shown ? { shown: { by: accept[0], label: str(trayItem(data, accept[0])?.label), how: str(p.how?.[accept[0]] ?? p.how) } } : {}),
  };
}

/** A hint (server): two wrong answers removed from the specimen's current key question or species cards. */
export function pestHint(data, record, specimenId) {
  const s = specimenById(data, specimenId);
  if (!s) return null;
  const rec = recOf(record);
  const k = rec.key[specimenId] ?? { at: keyOf(data).start };
  const seed = (text) => [...text].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const pick = (wrong, tag) => {
    if (!wrong.length) return [];
    if (wrong.length <= 2) return wrong.slice(0, Math.max(1, wrong.length - 1));
    const n = seed(tag);
    return [...new Set([wrong[n % wrong.length], wrong[(n + 1) % wrong.length]])];
  };
  if (!k.done && !k.shown) {
    const at = k.at ?? keyOf(data).start;
    if (arr(rec.hinted).some((h) => h.specimenId === specimenId && h.node === at)) return null;
    const right = arr(keyPath(data, s.answer?.kind)).find((p) => p.node === at)?.option;
    const wrong = arr(nodeOf(data, at)?.options).map((o) => o.id).filter((id) => id !== right);
    const remove = pick(wrong, `${specimenId}:${at}`);
    return remove.length ? { specimenId, where: 'key', node: at, remove } : null;
  }
  const sp = rec.species[specimenId];
  if (pestRules(data).species && !sp?.done && !sp?.shown) {
    if (arr(rec.hinted).some((h) => h.specimenId === specimenId && h.where === 'species')) return null;
    const wrong = arr(s.speciesChoices).filter((id) => id !== s.answer?.species && !arr(sp?.wrong).includes(id));
    const remove = pick(wrong, `${specimenId}:species`);
    return remove.length ? { specimenId, where: 'species', node: null, remove } : null;
  }
  return null;
}

/** Whether every step of the level is finished (a level is submitted only then). */
export function pestFinished(data, record) {
  const rec = recOf(record);
  if (!defenseOpen(data, rec)) return false;
  if (!pestRules(data).steps.includes('defend')) return true;
  return arr(data?.defense?.pests).every((p) => rec.defense[p.id]?.done || rec.defense[p.id]?.shown);
}

/** Refuses malformed or tampered submissions: { specimens: [the level's specimen ids, in order] }. */
export function checkPestAnswers(data, answers) {
  const ids = arr(data?.specimens).map((s) => s.id);
  const sent = answers?.specimens;
  if (!Array.isArray(sent)) return { ok: false, code: 'answers_invalid', error: 'The answers are missing.' };
  if (sent.length !== ids.length || sent.some((id, i) => id !== ids[i])) return { ok: false, code: 'answers_invalid', error: 'The specimen list does not match this level.' };
  const extra = Object.keys(answers).filter((k) => !['specimens', 'finished'].includes(k));
  if (extra.length) return { ok: false, code: 'answers_invalid', error: 'The answers hold unknown fields.' };
  return { ok: true };
}

/**
 * Scores a level from the server's record only (the browser sends nothing
 * that is scored): features found on each specimen's key path, the key's
 * result, the species and the defence matches, by the level's weights; minus
 * paid reveals, wrong answers, wrong matches, hints and "Look again".
 */
export function scorePest(data, answers, record) {
  const rules = pestRules(data);
  const rec = recOf(record);
  const w = rules.weights;
  let paid = 0;
  let wrongs = 0;
  const specimens = arr(data?.specimens).map((s) => {
    const found = arr(rec.reveals[s.id]);
    const cats = found.map((id) => featuresOf(s).find((f) => f.id === id)?.cat);
    const needed = neededCats(data, s);
    const features = needed.length ? needed.filter((c) => cats.includes(c)).length / needed.length : (found.length ? 1 : 0);
    paid += rules.revealPenalty > 0 ? Math.max(0, found.length - rules.freeReveals) : 0;
    wrongs += rec.tries[s.id] ?? 0;
    const kind = Boolean(rec.key[s.id]?.done);
    const species = rules.species ? Boolean(rec.species[s.id]?.done) : null;
    const total = w.features + w.kind + (rules.species ? w.species : 0);
    const earned = w.features * features + (kind ? w.kind : 0) + (species ? w.species : 0);
    return {
      id: s.id,
      found: found.length,
      features: Math.round(features * 100) / 100,
      kind,
      species,
      shown: Boolean(rec.key[s.id]?.shown || rec.species[s.id]?.shown),
      wrong: rec.tries[s.id] ?? 0,
      correct: kind && (species ?? true),
      points: total ? Math.round((earned / total) * 1000) / 10 : 0,
    };
  });
  const n = specimens.length || 1;
  const share = (pick) => specimens.reduce((a, s) => a + pick(s), 0) / n;
  const pests = arr(data?.defense?.pests);
  const defenseRows = pests.map((p) => ({ id: p.id, label: str(p.label), done: Boolean(rec.defense[p.id]?.done), shown: Boolean(rec.defense[p.id]?.shown), wrong: rec.defense[p.id]?.wrong ?? 0, by: rec.defense[p.id]?.by ?? null }));
  const defenseShare = pests.length ? defenseRows.filter((r) => r.done).length / pests.length : 0;
  const parts = {
    features: Math.round(w.features * share((s) => s.features) * 10) / 10,
    kind: Math.round(w.kind * share((s) => (s.kind ? 1 : 0)) * 10) / 10,
    species: rules.species ? Math.round(w.species * share((s) => (s.species ? 1 : 0)) * 10) / 10 : 0,
    defense: rules.steps.includes('defend') ? Math.round(w.defense * defenseShare * 10) / 10 : 0,
  };
  const max = w.features + w.kind + (rules.species ? w.species : 0) + (rules.steps.includes('defend') ? w.defense : 0) || 1;
  const raw = ((parts.features + parts.kind + parts.species + parts.defense) / max) * 100;
  const defWrong = defenseRows.reduce((a, r) => a + r.wrong, 0);
  const penalties = {
    reveals: Math.min(rules.maxRevealPenalty, paid * rules.revealPenalty),
    tries: Math.min(rules.maxTryPenalty, wrongs * rules.tryPenalty),
    defense: Math.min(rules.maxDefensePenalty, defWrong * rules.defensePenalty),
    hints: (rec.hints ?? 0) * rules.hintPenalty,
    looks: rec.looks.length * rules.lookPenalty,
  };
  const score = clamp(Math.round(raw - penalties.reveals - penalties.tries - penalties.defense - penalties.hints - penalties.looks), 0, 100);
  return {
    score,
    breakdown: {
      lab: LAB_VERSION,
      raw: Math.round(raw),
      parts,
      weights: w,
      specimens,
      defense: defenseRows,
      total: specimens.length,
      penalties,
      paidReveals: paid,
      wrongAnswers: wrongs,
      wrongMatches: defWrong,
      hints: rec.hints ?? 0,
      looks: rec.looks.length,
      discovered: arr(data?.specimens).filter((s) => identifiedRight(data, rec, s.id)).map((s) => dexOf(data, s).id),
      review: pestReview(data, rec),
    },
  };
}

/** The result screen's review: per specimen, the photo, kind, species, features, why and tip; then the defence matches. */
export function pestReview(data, record) {
  const rec = recOf(record);
  const rules = pestRules(data);
  return arr(data?.specimens).map((s) => {
    const found = new Set(arr(rec.reveals[s.id]));
    return {
      id: s.id,
      photo: s.photo ?? null,
      illustration: s.illustration ?? null,
      kind: { id: s.answer?.kind, label: resultLabel(data, s.answer?.kind), right: Boolean(rec.key[s.id]?.done) },
      ...(rules.species ? { species: { id: s.answer?.species, label: speciesLabel(data, s.answer?.species), right: Boolean(rec.species[s.id]?.done) } } : {}),
      correct: identifiedRight(data, rec, s.id),
      path: arr(keyPath(data, s.answer?.kind)).map((p) => ({ q: str(nodeOf(data, p.node)?.q), a: str(arr(nodeOf(data, p.node)?.options).find((o) => o.id === p.option)?.label) })),
      features: featuresOf(s).map((f) => ({ cat: f.cat, title: str(f.title), text: str(f.text), found: found.has(f.id) })),
      why: str(s.why),
      tip: str(s.tip),
      dex: dexOf(data, s),
    };
  });
}

/**
 * Problems with a level's data (for the editor, the install script and the
 * checker). Empty when it is valid. `files` (optional) lists the photo files
 * that exist, so a missing photo is reported too.
 */
export function validatePestScenario(data, { files = null } = {}) {
  const errors = [];
  if (!isObj(data)) return ['The level data must be an object.'];
  const rules = pestRules(data);
  if (!str(data.title).trim()) errors.push('A title is needed.');
  const key = keyOf(data);
  const nodes = isObj(key.nodes) ? key.nodes : {};
  const results = isObj(key.results) ? key.results : {};
  if (!key.start || !nodes[key.start]) errors.push('key.start must name a question.');
  for (const [id, n] of Object.entries(nodes)) {
    if (!str(n?.q)) errors.push(`key question "${id}" needs its question text.`);
    if (n?.needs && !FEATURE_CATS.includes(n.needs)) errors.push(`key question "${id}": unknown feature "${n.needs}".`);
    const opts = arr(n?.options);
    if (opts.length < 2) errors.push(`key question "${id}" needs at least 2 answers.`);
    if (new Set(opts.map((o) => o?.id)).size !== opts.length) errors.push(`key question "${id}" has repeated answer ids.`);
    for (const o of opts) {
      if (!str(o?.id) || !str(o?.label)) errors.push(`key question "${id}": every answer needs an id and a label.`);
      if (o?.next && !nodes[o.next]) errors.push(`key question "${id}", answer "${o.id}": "${o.next}" is not a question (a dead end).`);
      if (o?.result && !results[o.result]) errors.push(`key question "${id}", answer "${o.id}": "${o.result}" is not a result.`);
      if (!o?.next && !o?.result) errors.push(`key question "${id}", answer "${o?.id}": leads nowhere (a dead end).`);
      if (o?.next && o?.result) errors.push(`key question "${id}", answer "${o.id}": give either next or result, not both.`);
    }
  }
  // Every question can be reached, and the key has no loops.
  if (key.start && nodes[key.start]) {
    const seen = new Set();
    const stack = [[key.start, []]];
    while (stack.length) {
      const [id, trail] = stack.pop();
      if (trail.includes(id)) { errors.push(`key: the questions loop back to "${id}".`); continue; }
      if (seen.has(id)) continue;
      seen.add(id);
      for (const o of arr(nodes[id]?.options)) if (o.next && nodes[o.next]) stack.push([o.next, [...trail, id]]);
    }
    for (const id of Object.keys(nodes)) if (!seen.has(id)) errors.push(`key question "${id}" cannot be reached from the start.`);
    // Each result is reached by one path only, so a specimen's answer decides its path.
    const ends = {};
    for (const n of Object.values(nodes)) for (const o of arr(n?.options)) if (o?.result) ends[o.result] = (ends[o.result] ?? 0) + 1;
    for (const [res, count] of Object.entries(ends)) if (count > 1) errors.push(`key: the result "${res}" can be reached in ${count} ways; give each branch its own result.`);
  }
  if (data.group !== undefined && !LEVEL_GROUPS.includes(data.group)) errors.push('group must be arthropod, vertebrate or mixed.');
  if (key.note !== undefined && !str(key.note)) errors.push('key.note must be text.');
  for (const [id, n] of Object.entries(nodes)) for (const o of arr(n?.options)) if (o?.pic !== undefined && !/^[a-z0-9-]+$/.test(str(o.pic))) errors.push(`key question "${id}", answer "${o?.id}": pic must be a short name.`);
  const specs = arr(data.specimens);
  if (specs.length < 3 || specs.length > 6) errors.push('A level needs 3 to 6 specimens.');
  // A one-group level has only that group's specimens.
  const group = levelGroup(data);
  if (group !== 'mixed') for (const sp of specs) if ((sp?.card === 'vertebrate' ? 'vertebrate' : 'arthropod') !== group) errors.push(`Specimen "${sp?.id}": a ${group} level cannot hold a ${sp?.card ?? 'arthropod'} specimen (use group "mixed").`);
  const ids = specs.map((s) => s?.id);
  if (new Set(ids).size !== ids.length) errors.push('Specimen ids must be unique.');
  const speciesIds = arr(data.speciesOptions).map((o) => o?.id);
  for (const s of specs) {
    const tag = `Specimen "${s?.id ?? '?'}"`;
    if (!str(s?.id)) errors.push('Every specimen needs an id.');
    if (!s?.photo?.file && !s?.illustration) errors.push(`${tag}: a photo (photo.file) or an illustration is needed.`);
    if (s?.photo?.file && !/^[a-z0-9-]+\.webp$/.test(s.photo.file)) errors.push(`${tag}: photo.file must be a .webp file name.`);
    if (s?.photo?.file && files && !files.includes(s.photo.file)) errors.push(`${tag}: the photo ${s.photo.file} is missing.`);
    const fs = featuresOf(s);
    if (fs.length < 2) errors.push(`${tag}: give at least 2 features.`);
    if (new Set(fs.map((f) => f.id)).size !== fs.length) errors.push(`${tag}: feature ids must be unique.`);
    for (const f of fs) {
      if (!FEATURE_CATS.includes(f.cat)) errors.push(`${tag}: feature "${f.id}" has an unknown category "${f.cat}".`);
      if (!str(f.title) || !str(f.text)) errors.push(`${tag}: feature "${f.id}" needs a title and a text.`);
      if (isObj(f.hotspot)) {
        const h = f.hotspot;
        for (const k of ['x', 'y']) if (!(num(h[k], -1) >= 0 && num(h[k], -1) <= 100)) errors.push(`${tag}: hotspot "${f.id}" ${k} must be 0 to 100.`);
        if (!(num(h.r, 0) >= 1 && num(h.r, 0) <= 30)) errors.push(`${tag}: hotspot "${f.id}" radius must be 1 to 30.`);
        if (!(num(h.zoom, 0) >= 1 && num(h.zoom, 0) <= 8)) errors.push(`${tag}: hotspot "${f.id}" zoom must be 1 to 8.`);
      }
    }
    const path = keyPath(data, s?.answer?.kind);
    if (!path) errors.push(`${tag}: its answer "${s?.answer?.kind}" cannot be reached in the key.`);
    const cats = fs.map((f) => f.cat);
    for (const c of neededCats(data, s)) if (!cats.includes(c)) errors.push(`${tag}: the key asks about "${c}", but the specimen has no feature for it.`);
    if (rules.species) {
      const ch = arr(s?.speciesChoices);
      if (ch.length < 3 || ch.length > 4) errors.push(`${tag}: give 3 or 4 species cards.`);
      if (!ch.includes(s?.answer?.species)) errors.push(`${tag}: answer.species must be one of its cards.`);
      for (const c of ch) if (!speciesIds.includes(c)) errors.push(`${tag}: species card "${c}" is not in speciesOptions.`);
    }
    if (!str(s?.why)) errors.push(`${tag}: a "why" is needed.`);
  }
  if (rules.steps.includes('defend')) {
    const tray = arr(data.defense.tray);
    const trayIds = tray.map((t) => t?.id);
    if (tray.length < 3) errors.push('defense.tray needs at least 3 cards.');
    if (new Set(trayIds).size !== trayIds.length) errors.push('defense.tray ids must be unique.');
    const pests = arr(data.defense.pests);
    if (new Set(pests.map((p) => p?.id)).size !== pests.length) errors.push('defense.pests ids must be unique.');
    const used = new Set();
    for (const p of pests) {
      const acc = arr(p?.accept);
      if (!acc.length) errors.push(`defense pest "${p?.id}" needs at least one accepted card.`);
      for (const a of acc) { if (!trayIds.includes(a)) errors.push(`defense pest "${p?.id}": "${a}" is not in the tray.`); used.add(a); }
      if (p?.photo?.file && files && !files.includes(p.photo.file)) errors.push(`defense pest "${p?.id}": the photo ${p.photo.file} is missing.`);
    }
    if (!tray.some((t) => !used.has(t.id))) errors.push('defense.tray needs at least one decoy (a card that matches no pest).');
    for (const t of tray) if (t?.photo?.file && files && !files.includes(t.photo.file)) errors.push(`defense tray "${t.id}": the photo ${t.photo.file} is missing.`);
  }
  return errors;
}
