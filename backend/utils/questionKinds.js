import { httpError } from './http.js';
import { cleanImage, publicImage, withImage } from './questionImage.js';

/**
 * The visual and game question kinds of the 4 A's cards. A question without a
 * kind is a plain choice question. Every key (correct option, pairs, groups,
 * order, spot regions) stays on the server: publicKindFields lists exactly what
 * a student may receive, and evaluateKind grades what the student sends.
 */
export const QUESTION_KINDS = Object.freeze(['picture-choice', 'match', 'sort', 'spot', 'order']);

const text = (value, max) => String(value ?? '').trim().slice(0, max);
const item = (raw, label) => ({ id: text(raw?.id, 80), text: text(raw?.text, 300), ...(raw?.assetId ? { assetId: text(raw.assetId, 80) } : {}), ...withImage(cleanImage(raw?.image, label)) });
const list = (raw, max, label = 'An item') => (Array.isArray(raw) ? raw.slice(0, max).map((entry, i) => item(entry, `${label} ${i + 1}`)) : undefined);
const num = (value) => (Number.isFinite(Number(value)) ? Math.min(1, Math.max(0, Number(value))) : 0);

/** The kind fields of a question, cleaned. strict checks they are complete. */
export function cleanKindFields(raw, label, { strict = true } = {}) {
  const kind = QUESTION_KINDS.includes(raw.kind) ? raw.kind : '';
  const out = {};
  if (kind) out.kind = kind;
  // A picture above the question (any kind, also a plain choice).
  const image = cleanImage(raw.image, label);
  if (image) out.image = image;
  if (raw.picture?.assetId) {
    out.picture = { assetId: text(raw.picture.assetId, 80) };
    if (Number(raw.picture.ratio) > 0) out.picture.ratio = Math.round(Number(raw.picture.ratio) * 1000) / 1000;
  }
  // The game editor sends the answer as `answer` (the browser never names the key fields).
  const sentAnswer = Array.isArray(raw.answer) ? raw.answer : null;
  if (kind === 'match') {
    out.left = list(raw.left, 4, `${label}, word`) ?? [];
    out.right = list(raw.right, 4, `${label}, partner`) ?? [];
    out.matchKey = (sentAnswer ?? raw.matchKey ?? []).slice(0, 4).map((pair) => ({ left: text(pair?.left, 80), right: text(pair?.right, 80) }));
  } else if (kind === 'sort') {
    out.groups = (raw.groups ?? []).slice(0, 3).map((group, i) => ({ id: text(group?.id, 80), label: text(group?.label, 120), ...withImage(cleanImage(group?.image, `${label}, group ${i + 1}`)) }));
    out.cards = list(raw.cards, 6, `${label}, item`) ?? [];
    out.sortKey = (sentAnswer ?? raw.sortKey ?? []).slice(0, 6).map((entry) => ({ card: text(entry?.card, 80), group: text(entry?.group, 80) }));
  } else if (kind === 'order') {
    out.steps = list(raw.steps, 6, `${label}, step`) ?? [];
    out.orderKey = (sentAnswer ?? raw.orderKey ?? []).slice(0, 6).map((id) => text(id, 80));
  } else if (kind === 'spot') {
    out.spotRegions = (raw.spotRegions ?? []).slice(0, 3).map((r) => ({ cx: num(r?.cx), cy: num(r?.cy), rx: num(r?.rx), ry: num(r?.ry) }));
  }
  if (!strict) return out;

  const ids = (items) => new Set(items.map((entry) => entry.id));
  const unique = (items, what) => {
    if (items.some((entry) => !entry.id || (!entry.text && !entry.assetId && !entry.image))) throw httpError(400, `${label}: every ${what} needs an id and a label or picture.`);
    if (ids(items).size !== items.length) throw httpError(400, `${label}: ${what} ids must be unique.`);
  };
  if (kind === 'match') {
    if (out.left.length < 2 || out.left.length !== out.right.length) throw httpError(400, `${label} needs 2 to 4 pairs.`);
    unique(out.left, 'term');
    unique(out.right, 'partner');
    const left = ids(out.left);
    const right = ids(out.right);
    const usedRight = new Set(out.matchKey.map((pair) => pair.right));
    if (out.matchKey.length !== out.left.length || out.matchKey.some((pair) => !left.has(pair.left) || !right.has(pair.right)) || usedRight.size !== out.right.length) throw httpError(400, `${label}: set the right partner for every term.`);
  } else if (kind === 'sort') {
    if (out.groups.length < 2 || out.cards.length < 3) throw httpError(400, `${label} needs 2 or 3 groups and 3 to 6 cards.`);
    if (out.groups.some((group) => !group.id || !group.label)) throw httpError(400, `${label}: every group needs a label.`);
    unique(out.cards, 'card');
    const groups = ids(out.groups);
    const cards = ids(out.cards);
    if (out.sortKey.length !== out.cards.length || out.sortKey.some((entry) => !cards.has(entry.card) || !groups.has(entry.group))) throw httpError(400, `${label}: put every card in a group.`);
  } else if (kind === 'order') {
    if (out.steps.length < 3) throw httpError(400, `${label} needs 3 to 6 steps.`);
    unique(out.steps, 'step');
    const steps = ids(out.steps);
    if (out.orderKey.length !== out.steps.length || new Set(out.orderKey).size !== out.steps.length || out.orderKey.some((id) => !steps.has(id))) throw httpError(400, `${label}: set the right order of the steps.`);
  } else if (kind === 'spot') {
    if (!out.picture) throw httpError(400, `${label} needs a photo.`);
    // Forgiving targets: at least about 48px on a 360px wide phone.
    if (!out.spotRegions.length || out.spotRegions.some((r) => r.rx < 0.08 || r.ry < 0.08)) throw httpError(400, `${label} needs a large enough place to tap.`);
  } else if (kind === 'picture-choice') {
    if (raw.options?.some?.((option) => !option?.assetId)) throw httpError(400, `${label}: every choice needs a picture.`);
  }
  return out;
}

/** Whether a kind is graded with the options list (the plain and picture choices). */
export const usesOptions = (kind) => !kind || kind === 'picture-choice';

/** What a student may see of a question's kind: never a key. */
export function publicKindFields(question) {
  const out = {};
  if (question.kind) out.kind = question.kind;
  if (question.image) out.image = publicImage(question.image);
  if (question.picture?.assetId) out.picture = { assetId: question.picture.assetId, ...(question.picture.ratio ? { ratio: question.picture.ratio } : {}) };
  const copy = (items) => items.map(({ id, text: label, assetId, image }) => ({ id, text: label ?? '', ...(assetId ? { assetId } : {}), ...withImage(publicImage(image)) }));
  if (question.kind === 'match') {
    out.left = copy(question.left ?? []);
    out.right = copy(question.right ?? []);
  } else if (question.kind === 'sort') {
    out.groups = (question.groups ?? []).map(({ id, label, image }) => ({ id, label, ...withImage(publicImage(image)) }));
    out.cards = copy(question.cards ?? []);
  } else if (question.kind === 'order') {
    out.steps = copy(question.steps ?? []);
  }
  return out;
}

/** Right or wrong for each pair a student sent: [{ left, right, correct }]. */
export function matchPairResults(question, response) {
  const key = new Map((question.matchKey ?? []).map((pair) => [pair.left, pair.right]));
  const sent = Array.isArray(response?.pairs) ? response.pairs : [];
  return sent.filter((pair) => key.has(String(pair?.left))).map((pair) => ({ left: String(pair.left), right: String(pair.right), correct: key.get(String(pair.left)) === String(pair.right) }));
}

/** Grades a game kind; null for the kinds graded by option (plain and picture choice). */
export function evaluateKind(question, response) {
  switch (question.kind) {
    case 'match': {
      const sent = new Map((Array.isArray(response?.pairs) ? response.pairs : []).map((pair) => [String(pair?.left), String(pair?.right)]));
      const key = question.matchKey ?? [];
      return key.length > 0 && sent.size === key.length && key.every((pair) => sent.get(pair.left) === pair.right);
    }
    case 'sort': {
      const sent = new Map((Array.isArray(response?.placements) ? response.placements : []).map((entry) => [String(entry?.card), String(entry?.group)]));
      const key = question.sortKey ?? [];
      return key.length > 0 && sent.size === key.length && key.every((entry) => sent.get(entry.card) === entry.group);
    }
    case 'order': {
      const sent = Array.isArray(response?.order) ? response.order.map(String) : [];
      const key = question.orderKey ?? [];
      return key.length > 0 && sent.length === key.length && key.every((id, index) => sent[index] === id);
    }
    case 'spot': {
      const x = Number(response?.x);
      const y = Number(response?.y);
      if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 1 || y < 0 || y > 1) return false;
      return (question.spotRegions ?? []).some((r) => ((x - r.cx) / r.rx) ** 2 + ((y - r.cy) / r.ry) ** 2 <= 1);
    }
    default:
      return null;
  }
}

/** The answer of a match, sort or order card as the game editor reads it (staff only). */
export function editorAnswer(question) {
  if (question?.kind === 'match') return (question.matchKey ?? []).map(({ left, right }) => ({ left, right }));
  if (question?.kind === 'sort') return (question.sortKey ?? []).map(({ card, group }) => ({ card, group }));
  if (question?.kind === 'order') return [...(question.orderKey ?? [])];
  return undefined;
}

/**
 * A lesson for the editor (admin and instructors): each game card also gets
 * `answer`, so the editor can show and change it without naming the key fields.
 */
export function withEditorAnswers(lesson) {
  if (!lesson || typeof lesson !== 'object') return lesson;
  const plain = typeof lesson.toObject === 'function' ? lesson.toObject() : lesson;
  const stages = (fourAs) => (fourAs ? Object.fromEntries(Object.entries(fourAs).map(([key, stage]) => [key, stage && Array.isArray(stage.questions)
    ? { ...stage, questions: stage.questions.map((question) => { const answer = editorAnswer(question); return answer ? { ...question, answer } : question; }) }
    : stage])) : fourAs);
  return {
    ...plain,
    ...(plain.fourAs ? { fourAs: stages(plain.fourAs) } : {}),
    ...(plain.fourAsDraft?.fourAs ? { fourAsDraft: { ...plain.fourAsDraft, fourAs: stages(plain.fourAsDraft.fourAs) } } : {}),
  };
}
