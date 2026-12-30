/**
 * Photo labelling: the rules of the Module 4 labelling activity (label the
 * parts of a real photo), shared by the browser and the server.
 *
 * IDENTICAL COPIES live in backend/utils/photoLabelling.js and
 * frontend/src/utils/photoLabelling.js (a test compares them byte for byte).
 * No DOM, no imports: it runs unchanged in Node.
 *
 * A mission's scenarioData holds the answer key: each round is one photo and
 * its labels { id, text, x, y (percent of the photo), side, fact }, plus decoy
 * cards. The key never reaches a student's browser:
 *
 *   - publicScenario() is what students receive with the mission: the photos
 *     and the box positions only (no label text, no facts, no key);
 *   - dealCards() runs on the server when an attempt starts: every card gets
 *     a random id, and only the cards (id + text) go to the browser, while
 *     the card → label map stays in the attempt's session;
 *   - checkRound() and revealRound() run on the server's check endpoint: they
 *     say which boxes are right, give the facts of right boxes, and show the
 *     answers only when the round's tries are used up;
 *   - scoreLabelling() scores the server's own record of the checks.
 *
 * The instructor's preview runs the same functions in the browser on the
 * unsaved draft (the instructor already sees the key there).
 *
 * The Module 4 drag-and-drop levels use the same rules: their data is read as
 * one labelling round on the specimen drawing (see fromDragDrop), so their
 * answer key stays on the server too.
 */

export const LABELLING_LIMITS = Object.freeze({ minRounds: 1, maxRounds: 6, minLabels: 2, maxLabels: 8, maxDecoys: 3, maxText: 60, maxFact: 280 });

/** Tries and hints per round, and how each one lowers the round's score. */
export const LABELLING_DEFAULTS = Object.freeze({
  triesPerRound: 3,
  hintsPerRound: 2,
  tryPenalty: 20,
  hintPenalty: 10,
  // A round whose answers had to be revealed earns at most this, for the share right on the last try.
  revealedMax: 60,
});

export const SIDES = Object.freeze(['left', 'right', 'top', 'bottom', 'auto']);

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/** The level's rules with defaults filled in. */
export function labellingRules(data) {
  const d = LABELLING_DEFAULTS;
  return {
    triesPerRound: clamp(Math.round(num(data?.triesPerRound, d.triesPerRound)), 1, 5),
    hintsPerRound: clamp(Math.round(num(data?.hintsPerRound, d.hintsPerRound)), 0, 4),
    tryPenalty: d.tryPenalty,
    hintPenalty: d.hintPenalty,
    revealedMax: d.revealedMax,
  };
}

/** Rounds with their boxes in a fixed order: box "b1" is the first label, "b2" the second... */
export function roundsOf(source) {
  const data = asLabelling(source);
  return (Array.isArray(data?.rounds) ? data.rounds : []).filter(isObj).map((r) => ({
    ...r,
    labels: (Array.isArray(r.labels) ? r.labels : []).filter(isObj),
    decoys: (Array.isArray(r.decoys) ? r.decoys : []).filter(isObj),
  }));
}
const boxId = (index) => `b${index + 1}`;

/** Which side a box sits on: its own, or left/right of the photo's centre. */
export const sideOf = (label) => (SIDES.includes(label.side) && label.side !== 'auto' ? label.side : num(label.x, 50) < 50 ? 'left' : 'right');

/**
 * The Module 4 drag-and-drop levels are played as one labelling round on
 * their specimen drawing, with the same server checks, tries, hints and
 * scoring. Their stored data keeps its own shape ({ specimen, targets:
 * [{ id, x, y, correctLabelId }], labels: [{ id, text, hint }] }); this reads
 * it as a labelling scenario, without changing it:
 *   - each target is a box, and the label it needs is that box's answer;
 *   - labels no target needs are decoy cards;
 *   - a label's hint is the fact shown once its box is right.
 * Boxes go on the side of the drawing their part is on; parts near the middle
 * go to the emptier side.
 */
export const isDragDropScenario = (data) => Array.isArray(data?.targets) && Array.isArray(data?.labels) && !Array.isArray(data?.rounds);

export function fromDragDrop(data) {
  const labels = data.labels.filter(isObj);
  const byId = Object.fromEntries(labels.map((l) => [l.id, l]));
  const targets = data.targets.filter(isObj);
  const count = { left: 0, right: 0 };
  const side = {};
  [...targets].sort((a, b) => Math.abs(num(b.x, 50) - 50) - Math.abs(num(a.x, 50) - 50)).forEach((t) => {
    const x = num(t.x, 50);
    const s = x < 45 ? 'left' : x > 55 ? 'right' : count.left <= count.right ? 'left' : 'right';
    side[t.id] = s;
    count[s] += 1;
  });
  const needed = new Set(targets.map((t) => t.correctLabelId));
  const sp = isObj(data.specimen) ? data.specimen : {};
  return {
    title: data.title,
    instructions: data.instructions,
    activityName: data.title,
    subtitle: 'Labelling Activity',
    ...(data.triesPerRound !== undefined ? { triesPerRound: data.triesPerRound } : {}),
    ...(data.hintsPerRound !== undefined ? { hintsPerRound: data.hintsPerRound } : {}),
    specimen: { commonName: sp.commonName, scientificName: sp.scientificName, group: sp.group, imageKey: sp.imageKey },
    rounds: [{
      id: 'specimen',
      title: sp.commonName ?? data.title,
      subtitle: sp.scientificName,
      intro: data.instructions,
      art: sp.imageKey ?? null,
      labels: targets.map((t) => {
        const l = byId[t.correctLabelId] ?? {};
        return { id: String(t.correctLabelId), text: String(l.text ?? ''), x: num(t.x, 50), y: num(t.y, 50), side: side[t.id], fact: String(l.hint ?? '') };
      }),
      decoys: labels.filter((l) => !needed.has(l.id)).map((l) => ({ id: l.id, text: String(l.text ?? '') })),
    }],
  };
}

/** A level's data as a labelling scenario: photo labelling as it is, drag-and-drop through fromDragDrop. */
export const asLabelling = (data) => (isDragDropScenario(data) ? fromDragDrop(data) : data);

/**
 * What a student's browser receives: photos and box positions, nothing that
 * tells which label goes where.
 */
export function publicScenario(source) {
  const data = asLabelling(source);
  const rules = labellingRules(data);
  return {
    title: data?.title,
    instructions: data?.instructions,
    activityName: data?.activityName ?? data?.title,
    subtitle: data?.subtitle ?? 'Labelling Activity',
    triesPerRound: rules.triesPerRound,
    hintsPerRound: rules.hintsPerRound,
    public: true,
    ...(isObj(data?.specimen) ? { specimen: data.specimen } : {}),
    rounds: roundsOf(data).map((r) => ({
      id: r.id,
      title: r.title,
      subtitle: r.subtitle,
      intro: r.intro,
      image: r.image,
      art: r.art,
      credit: r.credit,
      license: r.license,
      ...(r.alt ? { alt: String(r.alt) } : {}),
      ...(r.imageSmall ? { imageSmall: r.imageSmall } : {}),
      ...(r.licenseUrl ? { licenseUrl: r.licenseUrl } : {}),
      ...(r.source ? { source: r.source } : {}),
      ...(num(r.width, 0) > 0 && num(r.height, 0) > 0 ? { width: num(r.width, 0), height: num(r.height, 0) } : {}),
      boxes: r.labels.map((l, i) => ({ id: boxId(i), x: num(l.x, 50), y: num(l.y, 50), side: sideOf(l) })),
    })),
  };
}

/** mulberry32: a small seeded generator (shuffles only). */
function generator(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A seeded Fisher–Yates shuffle (a copy). */
export function seededShuffle(list, seed) {
  const rand = generator(seed);
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Deals the word cards of every round. `newId()` makes an unguessable card id
 * (the server uses random bytes). Returns { cards: { roundId: [{ id, text }] }
 * for the browser, key: { roundId: { cardId: labelId | null } } kept on the
 * server ("~n" for the n-th decoy) }.
 */
export function dealCards(data, seed, newId) {
  const cards = {};
  const key = {};
  roundsOf(data).forEach((r, ri) => {
    const all = [
      ...r.labels.map((l) => ({ id: newId(), text: String(l.text ?? ''), label: l.id })),
      ...r.decoys.map((x, di) => ({ id: newId(), text: String(x.text ?? ''), label: `~${di}` })),
    ];
    const dealt = seededShuffle(all, (seed + ri * 7919) >>> 0);
    cards[r.id] = dealt.map(({ id, text }) => ({ id, text }));
    key[r.id] = Object.fromEntries(dealt.map(({ id, label }) => [id, label]));
  });
  return { cards, key };
}

/**
 * Checks a round's placements { boxId: cardId } against the key. Returns
 * { ok: false, error } for unreadable placements, otherwise
 * { ok: true, results: { boxId: boolean }, correct, total, complete }.
 * Every box must hold a card for a check to count (complete).
 */
export function checkRound(data, roundId, placements, key) {
  const round = roundsOf(data).find((r) => r.id === roundId);
  if (!round) return { ok: false, error: 'Unknown round.' };
  const map = key?.[roundId];
  if (!isObj(map)) return { ok: false, error: 'This round has no cards.' };
  if (!isObj(placements)) return { ok: false, error: 'The placements are not readable.' };
  const boxes = round.labels.map((_, i) => boxId(i));
  const used = new Set();
  for (const [b, c] of Object.entries(placements)) {
    if (!boxes.includes(b)) return { ok: false, error: `Unknown box ${String(b).slice(0, 12)}.` };
    if (typeof c !== 'string' || !(c in map)) return { ok: false, error: 'A card is not from this round.' };
    if (used.has(c)) return { ok: false, error: 'A card is in two boxes.' };
    used.add(c);
  }
  const results = {};
  let correct = 0;
  round.labels.forEach((l, i) => {
    const right = map[placements[boxId(i)]] === l.id;
    results[boxId(i)] = right;
    if (right) correct += 1;
  });
  return { ok: true, results, correct, total: boxes.length, complete: boxes.every((b) => placements[b]) };
}

/** The facts of some boxes (shown once those boxes are right, or revealed). */
export function factsFor(data, roundId, boxIds) {
  const round = roundsOf(data).find((r) => r.id === roundId);
  if (!round) return {};
  return Object.fromEntries(round.labels.map((l, i) => [boxId(i), l]).filter(([b]) => boxIds.includes(b)).map(([b, l]) => [b, String(l.fact ?? '')]));
}

/** The answers of a round: { boxId: { cardId, text, fact } }. */
export function revealRound(data, roundId, key) {
  const round = roundsOf(data).find((r) => r.id === roundId);
  const map = key?.[roundId] ?? {};
  if (!round) return {};
  const byLabel = Object.fromEntries(Object.entries(map).filter(([, label]) => !String(label).startsWith('~')).map(([card, label]) => [label, card]));
  return Object.fromEntries(round.labels.map((l, i) => [boxId(i), { cardId: byLabel[l.id] ?? null, text: String(l.text ?? ''), fact: String(l.fact ?? '') }]));
}

/** A box to hint: the first one (in order) not right on the last check. */
export function hintFor(data, roundId, key, lastResults) {
  const answers = revealRound(data, roundId, key);
  const box = Object.keys(answers).find((b) => !lastResults?.[b]);
  return box ? { boxId: box, cardId: answers[box].cardId, text: answers[box].text } : null;
}

/**
 * One round's score (0–100) from its record { tries, hints, solved, correct, total }:
 *   solved: 100 − 20 per extra try − 10 per hint;
 *   revealed (tries used up): up to 60 for the share right on the last try, − 10 per hint;
 *   never checked: 0.
 */
export function scoreRound(rec, rules = LABELLING_DEFAULTS) {
  if (!rec || !rec.tries) return 0;
  const hints = rec.hints ?? 0;
  const raw = rec.solved
    ? 100 - (rec.tries - 1) * rules.tryPenalty - hints * rules.hintPenalty
    : (rules.revealedMax * (rec.correct ?? 0)) / Math.max(1, rec.total ?? 1) - hints * rules.hintPenalty;
  return clamp(Math.round(raw), 0, 100);
}

/** Stars for a round score (shown per round). */
export const starsFor = (score) => (score >= 90 ? 3 : score >= 70 ? 2 : score >= 40 ? 1 : 0);

/**
 * The mission score from the server's record of every round
 * { rounds: { roundId: { tries, hints, solved, revealed, correct, total, last } } }
 * and the placements submitted for review. Every round must be finished
 * (solved or revealed), and each submitted round must be the placements the
 * server checked last; anything else is refused (invalid).
 */
export function scoreLabelling(source, answers, record) {
  const data = asLabelling(source);
  const rules = labellingRules(data);
  const rounds = roundsOf(data);
  if (!rounds.length) return { score: 0, breakdown: { invalid: true, error: 'This mission has no rounds.' } };
  if (!isObj(record?.rounds) || !isObj(record?.key)) return { score: 0, breakdown: { invalid: true, error: 'This attempt has no record of its checks. Please restart the mission.' } };
  const submitted = isObj(answers?.rounds) ? answers.rounds : {};
  const review = [];
  let total = 0;
  for (const r of rounds) {
    const rec = record.rounds[r.id];
    if (!rec || !(rec.solved || rec.revealed)) {
      return { score: 0, breakdown: { invalid: true, error: `Round "${r.title ?? r.id}" was not finished.` } };
    }
    const sent = submitted[r.id];
    const same = isObj(sent) && isObj(rec.last)
      && Object.keys(rec.last).length === Object.keys(sent).length
      && Object.entries(rec.last).every(([b, c]) => sent[b] === c);
    if (!same) return { score: 0, breakdown: { invalid: true, error: `Round "${r.title ?? r.id}" does not match what was checked.` } };
    const score = scoreRound(rec, rules);
    total += score;
    const map = record.key[r.id] ?? {};
    const cardText = (id) => {
      const label = map[id];
      if (label === undefined) return null;
      if (String(label).startsWith('~')) return r.decoys[Number(String(label).slice(1))]?.text ?? 'A decoy card';
      return r.labels.find((l) => l.id === label)?.text ?? null;
    };
    review.push({
      id: r.id,
      title: r.title,
      image: r.image,
      art: r.art,
      credit: r.credit,
      license: r.license,
      ...(r.licenseUrl ? { licenseUrl: r.licenseUrl } : {}),
      ...(r.source ? { source: r.source } : {}),
      score,
      stars: starsFor(score),
      tries: rec.tries,
      hints: rec.hints ?? 0,
      solved: Boolean(rec.solved),
      revealed: Boolean(rec.revealed && !rec.solved),
      boxes: r.labels.map((l, i) => {
        const b = boxId(i);
        const placed = rec.last?.[b];
        return { id: b, x: num(l.x, 50), y: num(l.y, 50), side: sideOf(l), answer: String(l.text ?? ''), fact: String(l.fact ?? ''), placed: placed ? cardText(placed) : null, right: map[placed] === l.id };
      }),
    });
  }
  const score = clamp(Math.round(total / rounds.length), 0, 100);
  return { score, breakdown: { rounds: review, rules: { triesPerRound: rules.triesPerRound, hintsPerRound: rules.hintsPerRound } } };
}

/**
 * Checks a level's scenarioData for the mission editor and the API.
 * Returns { errors: [{ path, message }], warnings: [...] }.
 */
export function validateLabellingScenario(data) {
  const errors = [];
  const warnings = [];
  const err = (path, message) => errors.push({ path, message });
  const L = LABELLING_LIMITS;
  if (!Array.isArray(data?.rounds) || data.rounds.length < L.minRounds) {
    err('rounds', 'Add at least one round (one photo).');
    return { errors, warnings };
  }
  if (data.rounds.length > L.maxRounds) err('rounds', `At most ${L.maxRounds} rounds.`);
  if (data.rounds.length < 3) warnings.push({ path: 'rounds', message: 'A labelling mission is designed for 3 to 6 rounds.' });
  if (data.triesPerRound !== undefined && !(Number.isInteger(data.triesPerRound) && data.triesPerRound >= 1 && data.triesPerRound <= 5)) err('triesPerRound', 'Tries per round must be 1 to 5.');
  if (data.hintsPerRound !== undefined && !(Number.isInteger(data.hintsPerRound) && data.hintsPerRound >= 0 && data.hintsPerRound <= 4)) err('hintsPerRound', 'Hints per round must be 0 to 4.');
  const roundIds = new Set();
  data.rounds.forEach((r, ri) => {
    const at = `rounds.${ri}`;
    if (!isObj(r)) return err(at, `Round ${ri + 1} is not readable.`);
    if (typeof r.id !== 'string' || !/^[a-z0-9-]{1,60}$/.test(r.id)) err(`${at}.id`, `Round ${ri + 1} needs an id (lowercase letters, digits, dashes).`);
    else if (roundIds.has(r.id)) err(`${at}.id`, `Two rounds share the id "${r.id}".`);
    else roundIds.add(r.id);
    if (typeof r.image !== 'string' || !/^(\/images\/[\w./-]+\.(jpe?g|png|webp)|\/api\/mission-pictures\/[a-f0-9]{24})$/i.test(r.image)) err(`${at}.image`, `Round ${ri + 1} needs an image path like /images/labelling/module-4/name.jpg.`);
    if (typeof r.title !== 'string' || !r.title.trim()) err(`${at}.title`, `Round ${ri + 1} needs a title.`);
    if (!r.credit) warnings.push({ path: `${at}.credit`, message: `Round ${ri + 1} has no photo credit.` });
    const labels = Array.isArray(r.labels) ? r.labels : [];
    if (labels.length < L.minLabels || labels.length > L.maxLabels) err(`${at}.labels`, `Round ${ri + 1} needs ${L.minLabels} to ${L.maxLabels} labels.`);
    const ids = new Set();
    const texts = new Set();
    labels.forEach((l, li) => {
      const lat = `${at}.labels.${li}`;
      if (!isObj(l)) return err(lat, `Round ${ri + 1}, label ${li + 1} is not readable.`);
      if (typeof l.id !== 'string' || !l.id) err(`${lat}.id`, `Round ${ri + 1}, label ${li + 1} needs an id.`);
      else if (ids.has(l.id)) err(`${lat}.id`, `Round ${ri + 1}: two labels share the id "${l.id}".`);
      else ids.add(l.id);
      if (typeof l.text !== 'string' || !l.text.trim() || l.text.length > L.maxText) err(`${lat}.text`, `Round ${ri + 1}, label ${li + 1} needs a text up to ${L.maxText} characters.`);
      else if (texts.has(l.text.trim().toLowerCase())) err(`${lat}.text`, `Round ${ri + 1}: two cards would read "${l.text}".`);
      else texts.add(l.text.trim().toLowerCase());
      for (const k of ['x', 'y']) {
        if (typeof l[k] !== 'number' || !(l[k] >= 0 && l[k] <= 100)) err(`${lat}.${k}`, `Round ${ri + 1}, label ${li + 1}: ${k} must be a percentage from 0 to 100.`);
      }
      if (l.side !== undefined && !SIDES.includes(l.side)) err(`${lat}.side`, `Side must be one of: ${SIDES.join(', ')}.`);
      if (l.fact !== undefined && (typeof l.fact !== 'string' || l.fact.length > L.maxFact)) err(`${lat}.fact`, `The fact must be text up to ${L.maxFact} characters.`);
      if (!l.fact) warnings.push({ path: `${lat}.fact`, message: `Round ${ri + 1}, label ${li + 1} has no fact.` });
    });
    const decoys = Array.isArray(r.decoys) ? r.decoys : [];
    if (decoys.length > L.maxDecoys) err(`${at}.decoys`, `At most ${L.maxDecoys} decoys.`);
    decoys.forEach((x, di) => {
      if (!isObj(x) || typeof x.text !== 'string' || !x.text.trim() || x.text.length > L.maxText) err(`${at}.decoys.${di}`, `Round ${ri + 1}, decoy ${di + 1} needs a text.`);
      else if (texts.has(x.text.trim().toLowerCase())) err(`${at}.decoys.${di}`, `Round ${ri + 1}: decoy "${x.text}" reads like a label.`);
    });
  });
  return { errors, warnings };
}
