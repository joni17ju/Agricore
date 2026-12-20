/**
 * The practice types for the 4 A's sections (backend/utils/fourAGames.js
 * keeps the same list and checks it again on publish). A game card keeps its
 * right answer in `answer` (the server stores it and never sends it to students).
 */
export const STEP_XP = Object.freeze({ activity: 5, analysis: 10, abstraction: 5, application: 10 });

export const GAME_TYPES = Object.freeze({
  activity: [
    { key: 'match', label: 'Match pairs', icon: 'link', text: 'Join each word to its partner with a line.' },
    { key: 'choice', label: 'Multiple choice', icon: 'check-circle', text: 'Pick the one right answer.' },
    { key: 'true-false', label: 'True or False', icon: 'scale', text: 'Say if a sentence is true or false.' },
    { key: 'sort', label: 'Sort into groups', icon: 'layers', text: 'Put each item in the right group.' },
    { key: 'order', label: 'Order the steps', icon: 'list-ordered', text: 'Put the steps in the right order.' },
    { key: 'blank', label: 'Fill in the blank', icon: 'edit', text: 'Choose the missing word in a sentence.' },
    { key: 'flip', label: 'Flip cards', icon: 'copy', text: 'Flip cards to study a word and its meaning, then answer quick questions.' },
  ],
  analysis: [
    { key: 'case-choice', label: 'Case: multiple choice with a reason', icon: 'search', text: 'Read a short case, pick an answer, see the reason.' },
    { key: 'case-true-false', label: 'Case: True or False with why', icon: 'scale', text: 'Read a short case, decide true or false, see why.' },
    { key: 'case-blank', label: 'Case: complete the sentence', icon: 'edit', text: 'Read a short case, choose the missing word.' },
  ],
  application: [
    { key: 'mission', label: 'Open the mission level', icon: 'target', text: 'Quick questions, then the module mission level.' },
    { key: 'farm-decision', label: 'Farm decision', icon: 'sprout', text: 'A farm problem: pick the best action, each choice explains itself.' },
  ],
});

export const gameInfo = (stageKey, type) => GAME_TYPES[stageKey]?.find((item) => item.key === type) ?? null;

/** Which card kind a practice type is made of ('' is a plain choice card). */
export const KIND_OF = Object.freeze({
  match: 'match', flip: '', sort: 'sort', order: 'order',
  choice: '', 'true-false': '', blank: '', 'case-choice': '', 'case-true-false': '', 'case-blank': '', mission: '', 'farm-decision': '',
});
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
    ...(stageKey === 'analysis' ? { caseText: previous?.caseText ?? '', thinkPrompt: previous?.thinkPrompt ?? '', ...(previous?.casePicture ? { casePicture: previous.casePicture } : {}) } : {}),
  };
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
  if (stageKey === 'analysis' && !filled(game.caseText)) out.push('Write the short case for students to read.');
  if (game.gameType === 'flip') {
    const flips = game.flipCards ?? [];
    if (flips.length < 2) out.push('Add at least 2 flip cards.');
    if (flips.some((card) => !filled(card.front) || !filled(card.back))) out.push('Fill in both sides of every flip card.');
  }
  if (!cards.length) out.push('Add at least one card.');
  cards.forEach((card, index) => {
    const n = cards.length > 1 ? `Card ${index + 1}: ` : '';
    if (!filled(card.prompt)) out.push(`${n}write the question or the task.`);
    const kind = KIND_OF[game.gameType];
    if (kind === 'match') {
      const pairs = card.left ?? [];
      if (pairs.length < 2) out.push(`${n}add at least 2 pairs.`);
      if (pairs.some((item, i) => !filled(item.text) || !filled(card.right?.[i]?.text))) out.push(`${n}fill in both sides of every pair.`);
    } else if (kind === 'sort') {
      if ((card.groups ?? []).length < 2) out.push(`${n}add at least 2 groups.`);
      if ((card.groups ?? []).some((group) => !filled(group.label))) out.push(`${n}name every group.`);
      if ((card.cards ?? []).length < 3) out.push(`${n}add at least 3 items to sort.`);
      if ((card.cards ?? []).some((item) => !filled(item.text))) out.push(`${n}fill in every item.`);
    } else if (kind === 'order') {
      if ((card.steps ?? []).length < 3) out.push(`${n}add at least 3 steps.`);
      if ((card.steps ?? []).some((item) => !filled(item.text))) out.push(`${n}fill in every step.`);
    } else {
      const options = card.options ?? [];
      if (options.length < 2) out.push(`${n}add at least 2 choices.`);
      if (options.some((option) => !filled(option.text))) out.push(`${n}fill in every choice.`);
      if (!options.some((option) => option.id === card.correctOptionId)) out.push(`${n}mark the right answer.`);
      if (isBlank(game.gameType) && !/_{3,}/.test(card.prompt ?? '')) out.push(`${n}put ___ (three underscores) where the missing word goes.`);
      if (game.gameType === 'farm-decision' && options.some((option) => !filled(option.feedback))) out.push(`${n}write feedback for every choice.`);
    }
    if (!filled(card.explanation)) out.push(`${n}write the hint or reason shown after a try.`);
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
