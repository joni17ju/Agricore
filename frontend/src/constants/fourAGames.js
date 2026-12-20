/**
 * The practice types for the 4 A's sections (backend/utils/fourAGames.js
 * keeps the same list and checks it again on publish). A game card keeps its
 * right answer in `answer` (the server stores it and never sends it to students).
 */
export const STEP_XP = Object.freeze({ activity: 5, analysis: 10, abstraction: 5, application: 10 });

/**
 * The practice types of each section, as the gallery shows them: title, one
 * line description, a "Best for" tag and the filter chips it appears under.
 * `key` is the stored gameType (old lessons keep theirs).
 */
export const GAME_TYPES = Object.freeze({
  activity: [
    { key: 'match', label: 'Match pairs', icon: 'link', text: 'Join each word to its partner with a colored line.', bestFor: 'Words and meanings', filters: ['match'] },
    { key: 'choice', label: 'Multiple choice', icon: 'check-circle', text: 'Pick the one right answer from a short list.', bestFor: 'Quick checks', filters: ['choose'] },
    { key: 'true-false', label: 'True or False', icon: 'scale', text: 'Say if a sentence is true or false.', bestFor: 'Facts and myths', filters: ['choose'] },
    { key: 'sort', label: 'Sort into groups', icon: 'layers', text: 'Put each item in the right group.', bestFor: 'Grouping ideas', filters: ['sort'] },
    { key: 'order', label: 'Order the steps', icon: 'list-ordered', text: 'Put the steps of a farm task in order.', bestFor: 'Steps and processes', filters: ['sort'] },
    { key: 'blank', label: 'Fill in the blank', icon: 'edit', text: 'Choose the missing word in a sentence.', bestFor: 'Key words', filters: ['write'] },
    { key: 'flip', label: 'Flip cards', icon: 'copy', text: 'Flip cards to study words, then answer quick questions.', bestFor: 'New words', filters: ['match'] },
  ],
  analysis: [
    { key: 'case-choice', label: 'Case: multiple choice with a reason', icon: 'search', text: 'Read a short case, pick an answer, then see the reason.', bestFor: 'Reading a farm case', filters: ['choose', 'think'] },
    { key: 'case-true-false', label: 'Case: True or False with why', icon: 'scale', text: 'Read a short case, decide true or false, then see why.', bestFor: 'Checking claims', filters: ['choose', 'think'] },
    { key: 'case-blank', label: 'Case: complete the sentence', icon: 'edit', text: 'Read a short case, then choose the missing word.', bestFor: 'Key ideas in a case', filters: ['write', 'think'] },
    { key: 'think', label: 'Think about it', icon: 'lightbulb', text: 'A question to reflect on. Nothing is scored.', bestFor: 'Reflection', filters: ['think', 'write'] },
  ],
  application: [
    { key: 'mission', label: 'Open the mission level', icon: 'target', text: 'Quick questions, then the mission level of this module.', bestFor: 'Practice in the mission', filters: ['think'] },
    { key: 'farm-decision', label: 'Farm decision', icon: 'sprout', text: 'A farm problem: pick the best action and learn from each choice.', bestFor: 'Real farm choices', filters: ['choose', 'think'] },
  ],
});

/** The gallery filter chips. */
export const TYPE_FILTERS = Object.freeze([
  { key: 'all', label: 'All' },
  { key: 'match', label: 'Match' },
  { key: 'choose', label: 'Choose' },
  { key: 'sort', label: 'Sort and order' },
  { key: 'write', label: 'Write' },
  { key: 'think', label: 'Think' },
]);

export const gameInfo = (stageKey, type) => GAME_TYPES[stageKey]?.find((item) => item.key === type) ?? null;

/** Which card kind a practice type is made of ('' is a plain choice card). */
export const KIND_OF = Object.freeze({
  match: 'match', flip: '', sort: 'sort', order: 'order',
  choice: '', 'true-false': '', blank: '', 'case-choice': '', 'case-true-false': '', 'case-blank': '', think: '', mission: '', 'farm-decision': '',
});
/** "Think about it": a reflection prompt with no scored questions. */
export const isThink = (type) => type === 'think';
export const isTrueFalse = (type) => type === 'true-false' || type === 'case-true-false';
export const isBlank = (type) => type === 'blank' || type === 'case-blank';

export const ATTEMPTS = Object.freeze([{ value: 1, label: '1' }, { value: 2, label: '2' }, { value: 3, label: '3' }, { value: 0, label: 'Unlimited' }]);
export const MAX_CARDS = 6;

let counter = 0;
export const newId = (prefix = 'q') => `${prefix}${Date.now().toString(36).slice(-4)}${(counter += 1).toString(36)}`;

export const defaultSettings = () => ({ attempts: 0, shuffle: false, hints: true, feedbackCorrect: '', feedbackRetry: '' });

const choiceOptions = (texts) => texts.map((text, index) => ({ id: `o${index + 1}`, text }));

/** A new card for a practice type, filled with a small example the teacher replaces. */
export function newCard(type) {
  const id = newId();
  const base = { id, heading: '', type: 'choice', prompt: '', options: [], correctOptionId: '', explanation: '' };
  switch (KIND_OF[type]) {
    case 'match':
      return {
        ...base, kind: 'match', prompt: 'Match each word to its partner.',
        left: [{ id: 'l1', text: '' }, { id: 'l2', text: '' }],
        right: [{ id: 'r1', text: '' }, { id: 'r2', text: '' }],
        answer: [{ left: 'l1', right: 'r1' }, { left: 'l2', right: 'r2' }],
      };
    case 'sort':
      return {
        ...base, kind: 'sort', prompt: 'Put each item in its group.',
        groups: [{ id: 'g1', label: '' }, { id: 'g2', label: '' }],
        cards: [{ id: 'c1', text: '' }, { id: 'c2', text: '' }, { id: 'c3', text: '' }],
        answer: [{ card: 'c1', group: 'g1' }, { card: 'c2', group: 'g2' }, { card: 'c3', group: 'g1' }],
      };
    case 'order':
      return { ...base, kind: 'order', prompt: 'Put the steps in the right order.', steps: [{ id: 's1', text: '' }, { id: 's2', text: '' }, { id: 's3', text: '' }], answer: ['s1', 's2', 's3'] };
    default:
      if (isTrueFalse(type)) return { ...base, options: [{ id: 'true', text: 'True' }, { id: 'false', text: 'False' }], correctOptionId: 'true' };
      if (isBlank(type)) return { ...base, prompt: 'Aphids feed on plant ___.', options: choiceOptions(['', '']), correctOptionId: 'o1' };
      if (type === 'farm-decision') return { ...base, options: choiceOptions(['', '']).map((option) => ({ ...option, feedback: '' })), correctOptionId: 'o1' };
      return { ...base, options: choiceOptions(['', '']), correctOptionId: 'o1' };
  }
}

/** A new game of a type: its look, the default settings and one card. */
export function newGame(stageKey, type, previous = null) {
  return {
    gameType: type,
    title: previous?.title ?? '',
    instructions: previous?.instructions ?? '',
    settings: previous?.settings ?? defaultSettings(),
    ...(type === 'flip' ? { flipCards: previous?.flipCards ?? [{ front: '', back: '' }, { front: '', back: '' }] } : {}),
    ...(stageKey === 'analysis' ? { caseText: previous?.caseText ?? '', thinkPrompt: previous?.thinkPrompt ?? '', ...(previous?.casePicture ? { casePicture: previous.casePicture } : {}), ...(previous?.caseImage ? { caseImage: previous.caseImage } : {}) } : {}),
  };
}

const TF_WORDS = { true: 'true', false: 'false', tama: 'true', mali: 'false' };
const plainKind = (question) => !question.kind || question.kind === '';

/**
 * One question made to fit another practice type, or null when it cannot be
 * kept. Plain choice questions move between the choice types; a choice with
 * the two answers True and False becomes a True or False card; match, sort
 * and order questions only fit their own type.
 */
export function convertCard(card, toType) {
  if (isThink(toType)) return null;
  const kind = KIND_OF[toType];
  if ((card.kind ?? '') !== kind && !(kind === '' && card.kind === 'picture-choice' && toType === 'choice')) return null;
  if (kind !== '') return card;
  const options = card.options ?? [];
  if (isTrueFalse(toType)) {
    if (options.length !== 2) return null;
    const mapped = options.map((option) => TF_WORDS[String(option.id).toLowerCase()] ?? TF_WORDS[String(option.text ?? '').trim().toLowerCase()]);
    if (mapped.includes(undefined) || mapped[0] === mapped[1]) return null;
    const right = mapped[options.findIndex((option) => option.id === card.correctOptionId)] ?? 'true';
    return {
      ...card,
      options: [{ id: 'true', text: 'True', ...(options[mapped.indexOf('true')]?.image ? { image: options[mapped.indexOf('true')].image } : {}) }, { id: 'false', text: 'False', ...(options[mapped.indexOf('false')]?.image ? { image: options[mapped.indexOf('false')].image } : {}) }],
      correctOptionId: right,
    };
  }
  if (toType === 'farm-decision') return { ...card, options: options.map((option) => ({ ...option, feedback: option.feedback ?? '' })) };
  return card;
}

/**
 * What changing the practice type does to the questions: the ones that fit
 * (some changed a little), and how many cannot be kept.
 */
export function convertCards(cards, toType) {
  if (isThink(toType)) return { cards: [], kept: 0, changed: 0, dropped: cards.filter((card) => String(card.prompt ?? '').trim()).length };
  let changed = 0;
  let dropped = 0;
  const out = [];
  cards.forEach((card) => {
    const next = convertCard(card, toType);
    if (!next) {
      if (String(card.prompt ?? '').trim()) dropped += 1;
      return;
    }
    if (next !== card) changed += 1;
    out.push(next);
  });
  return { cards: out, kept: out.length, changed, dropped };
}

/**
 * Friendly problems of one question, by the field they belong to, so the
 * editor shows each message under its own field.
 */
export function cardProblems(type, card) {
  const out = {};
  const kind = KIND_OF[type];
  if (!filled(card.prompt)) out.prompt = isTrueFalse(type) ? 'Write the sentence to judge.' : 'Write the question.';
  else if (isBlank(type) && !/_{3,}/.test(card.prompt ?? '')) out.prompt = 'Put ___ (three underscores) where the missing word goes.';
  if (kind === 'match') {
    const pairs = card.left ?? [];
    if (pairs.length < 2) out.items = 'Add at least 2 pairs.';
    else if (pairs.some((item, i) => (!filled(item.text) && !item.image) || (!filled(card.right?.[i]?.text) && !card.right?.[i]?.image))) out.items = 'Fill in both sides of every pair (a word or a picture).';
  } else if (kind === 'sort') {
    if ((card.groups ?? []).length < 2) out.groups = 'Add at least 2 groups.';
    else if ((card.groups ?? []).some((group) => !filled(group.label))) out.groups = 'Name every group.';
    if ((card.cards ?? []).length < 3) out.items = 'Add at least 3 items to sort.';
    else if ((card.cards ?? []).some((item) => !filled(item.text) && !item.image)) out.items = 'Fill in every item (a word or a picture).';
  } else if (kind === 'order') {
    if ((card.steps ?? []).length < 3) out.items = 'Add at least 3 steps.';
    else if ((card.steps ?? []).some((item) => !filled(item.text) && !item.image)) out.items = 'Fill in every step (a word or a picture).';
  } else {
    const options = card.options ?? [];
    if (options.length < 2) out.options = 'Add at least 2 choices.';
    else if (options.some((option) => !filled(option.text) && !option.image)) out.options = 'Fill in every choice (a word or a picture).';
    else if (type === 'farm-decision' && options.some((option) => !filled(option.feedback))) out.options = 'Write what students read after each choice.';
    if (!options.some((option) => option.id === card.correctOptionId)) out.correct = 'Pick the correct answer.';
  }
  if (!filled(card.explanation)) out.explanation = 'Write the hint or reason shown after a try.';
  return out;
}

/** Whether the cards already fit a practice type (so changing type can keep them). */
export const cardsFit = (type, questions = []) => questions.length > 0 && questions.every((question) => (question.kind ?? '') === KIND_OF[type]
  && (!isTrueFalse(type) || (question.options ?? []).map((o) => o.id).sort().join() === 'false,true'));

const filled = (value) => String(value ?? '').trim().length > 0;

/**
 * Friendly problems that keep a game from being published, in the words the
 * teacher sees on screen. An empty list means the practice is ready.
 */
export function gameProblems(stageKey, stage) {
  const game = stage?.game;
  if (!game) return [];
  const out = [];
  const cards = stage.questions ?? [];
  if (isThink(game.gameType)) {
    if (!filled(game.thinkPrompt)) out.push('Write the question students think about.');
    return out;
  }
  if (stageKey === 'analysis' && !filled(game.caseText)) out.push('Write the short case for students to read.');
  if (game.gameType === 'flip') {
    const flips = game.flipCards ?? [];
    if (flips.length < 2) out.push('Add at least 2 flip cards.');
    if (flips.some((card) => (!filled(card.front) && !card.frontImage) || (!filled(card.back) && !card.backImage))) out.push('Fill in both sides of every flip card.');
  }
  if (!cards.length) out.push('Add at least one question.');
  cards.forEach((card, index) => {
    const n = cards.length > 1 ? `Question ${index + 1}: ` : '';
    Object.values(cardProblems(game.gameType, card)).forEach((message) => out.push(`${n}${n ? message.charAt(0).toLowerCase() + message.slice(1) : message}`));
  });
  return out;
}

/** Grades a card on the page, for the editor preview only (students are graded by the server). */
export function previewGrade(question, response) {
  const answer = question.answer ?? [];
  let isCorrect;
  if (question.kind === 'match') {
    const sent = new Map((response?.pairs ?? []).map((pair) => [String(pair.left), String(pair.right)]));
    isCorrect = answer.length > 0 && sent.size === answer.length && answer.every((pair) => sent.get(pair.left) === pair.right);
    return { isCorrect, explanation: isCorrect ? question.explanation ?? '' : '', pairResults: (response?.pairs ?? []).map((pair) => ({ ...pair, correct: answer.some((a) => a.left === String(pair.left) && a.right === String(pair.right)) })), xpAwarded: 0 };
  }
  if (question.kind === 'sort') {
    const sent = new Map((response?.placements ?? []).map((entry) => [String(entry.card), String(entry.group)]));
    isCorrect = answer.length > 0 && sent.size === answer.length && answer.every((entry) => sent.get(entry.card) === entry.group);
  } else if (question.kind === 'order') {
    const sent = (response?.order ?? []).map(String);
    isCorrect = answer.length > 0 && sent.length === answer.length && answer.every((id, index) => sent[index] === id);
  } else {
    isCorrect = String(response?.optionId ?? '') === question.correctOptionId;
  }
  const picked = (question.options ?? []).find((option) => option.id === String(response?.optionId ?? ''));
  return { isCorrect, explanation: question.explanation ?? '', ...(picked?.feedback ? { choiceFeedback: picked.feedback } : {}), xpAwarded: 0 };
}
