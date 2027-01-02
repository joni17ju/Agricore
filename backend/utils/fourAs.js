import { httpError } from './http.js';
import { cleanImage, publicImage, withImage } from './questionImage.js';
import { MAX_VIDEO_CARDS, sanitizeLessonHtml, videoCardsIn } from './lessonHtml.js';
import { cleanKindFields, evaluateKind, matchPairResults, publicKindFields, usesOptions } from './questionKinds.js';
import { checkGameQuestions, cleanGame, publicGame } from './fourAGames.js';

export const FOUR_A_STAGES = Object.freeze([
  { key: 'activity', label: 'Activity', purpose: 'Observe, explore, or notice a real example.' },
  { key: 'analysis', label: 'Analysis', purpose: 'Compare evidence and explain what it means.' },
  { key: 'abstraction', label: 'Abstraction', purpose: 'State the general idea or principle.' },
  { key: 'application', label: 'Application', purpose: 'Use the idea to make a decision in a new situation.' },
]);

export function emptyFourAs() {
  return Object.fromEntries(FOUR_A_STAGES.map(({ key }) => [key, {
    contentBody: '',
    interaction: {
      type: key === 'application' ? 'scenario' : key === 'analysis' ? 'reflection' : 'choice',
      prompt: '',
      options: [],
      correctOptionId: '',
      correctOptionIds: [],
      feedbackCorrect: '',
      feedbackIncorrect: '',
      reflectionGuidance: '',
    },
  }]));
}

function cleanText(value, field, max = 2000) {
  if (typeof value !== 'string') throw httpError(400, `${field} must be text.`);
  return value.trim().slice(0, max);
}

export const QUESTION_STAGES = Object.freeze(['activity', 'analysis', 'application']);

/**
 * The question cards of one stage. Returns undefined when the stage has no
 * questions list (an older one-interaction 4 A's lesson), [] for a stage in
 * the card format with no questions (Abstraction).
 * strict: every card must be complete (publishing); otherwise drafts may be partial.
 */
export function cleanQuestions(list, key, { strict = true } = {}) {
  if (list === undefined || list === null) return undefined;
  if (!Array.isArray(list)) throw httpError(400, `${key} questions must be a list.`);
  if (list.length > 6) throw httpError(400, `The ${key} stage can have at most 6 questions.`);
  if (strict && key === 'abstraction' && list.length) throw httpError(400, 'The abstraction stage has no questions.');
  const seen = new Set();
  return list.map((raw, index) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw httpError(400, `${key} question ${index + 1} is invalid.`);
    const text = (value, max) => String(value ?? '').trim().slice(0, max);
    const id = text(raw.id, 80) || `q${index + 1}`;
    if (seen.has(id)) throw httpError(400, `${key} question ids must be unique.`);
    seen.add(id);
    const type = ['choice', 'multi-select', 'scenario'].includes(raw.type) ? raw.type : 'choice';
    if (raw.options !== undefined && !Array.isArray(raw.options)) throw httpError(400, `${key} choices must be a list.`);
    const label = `${key} question ${index + 1}`;
    const options = (raw.options ?? []).slice(0, 8).map((option, i) => ({ id: text(option?.id, 80), text: text(option?.text, 500), ...(option?.assetId ? { assetId: text(option.assetId, 80) } : {}), ...(option?.feedback ? { feedback: text(option.feedback, 300) } : {}), ...withImage(cleanImage(option?.image, `${label}, choice ${i + 1}`)) }));
    const kindFields = cleanKindFields(raw, label, { strict });
    const question = {
      id,
      heading: text(raw.heading, 200),
      type,
      prompt: text(raw.prompt, 1000),
      options,
      correctOptionId: type === 'multi-select' ? '' : text(raw.correctOptionId, 80),
      correctOptionIds: type === 'multi-select' && Array.isArray(raw.correctOptionIds) ? [...new Set(raw.correctOptionIds.map(String))].slice(0, 8) : [],
      feedbackCorrect: text(raw.feedbackCorrect, 1000),
      explanation: text(raw.explanation, 2000),
      sourceAnchor: text(raw.sourceAnchor, 300),
      answerEvidence: text(raw.answerEvidence, 1000),
      ...kindFields,
    };
    if (!strict) return question;
    if (!question.prompt) throw httpError(400, `Add a prompt to ${label}.`);
    if (!usesOptions(question.kind)) {
      if (!question.explanation) throw httpError(400, `Add an explanation to ${label}.`);
      return { ...question, options: [], correctOptionId: '', correctOptionIds: [] };
    }
    if (options.length < 2 || options.some((option) => !option.id || (!option.text && !option.image))) throw httpError(400, `${label} needs at least 2 choices, each with words or a picture.`);
    const ids = new Set(options.map((option) => option.id));
    if (ids.size !== options.length) throw httpError(400, `${label} choice ids must be unique.`);
    const answers = type === 'multi-select' ? question.correctOptionIds : [question.correctOptionId];
    if (!answers.length || answers.some((answer) => !ids.has(answer))) throw httpError(400, `Select the correct choice for ${label}.`);
    if (!question.explanation) throw httpError(400, `Add an explanation to ${label}.`);
    return question;
  });
}

function cleanMissionLevel(value) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : null;
}

/** Video cards live in the lesson text only: the Abstraction step, at most three, each a YouTube or Vimeo video. */
export function checkVideoCards(html, key = 'abstraction') {
  const cards = videoCardsIn(html);
  if (!cards.length) return;
  if (key !== 'abstraction') {
    const label = FOUR_A_STAGES.find((stage) => stage.key === key)?.label ?? key;
    throw httpError(400, `A video card can only be in the Abstraction step. Remove it from ${label}.`);
  }
  if (cards.length > MAX_VIDEO_CARDS) throw httpError(400, `A lesson can have up to ${MAX_VIDEO_CARDS} video cards.`);
  if (cards.some((card) => !card.isValid)) throw httpError(400, 'A video card needs a YouTube or Vimeo link.');
}

function cleanStage(stage, key) {
  if (!stage || typeof stage !== 'object' || Array.isArray(stage)) {
    throw httpError(400, `The ${key} stage must be an object.`);
  }
  checkVideoCards(stage.contentBody, key);
  const contentBody = sanitizeLessonHtml(typeof stage.contentBody === 'string' ? stage.contentBody : '');
  const plain = contentBody.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
  // The lesson text lives in the Abstraction. The short instruction of the other steps is optional.
  if (!plain && key === 'abstraction') throw httpError(400, 'Add the lesson text to the Abstraction step.');

  const questions = cleanQuestions(stage.questions, key);
  if (questions !== undefined) {
    const game = cleanGame(stage.game, key);
    if (QUESTION_STAGES.includes(key) && !questions.length && game?.gameType !== 'think') throw httpError(400, `Add at least one question to the ${key} stage.`);
    checkGameQuestions(game, questions, key);
    return {
      contentBody,
      interaction: emptyFourAs()[key].interaction,
      questions,
      missionLevelNumber: key === 'application' ? cleanMissionLevel(stage.missionLevelNumber) : null,
      ...(game ? { game } : {}),
    };
  }
  const source = stage.interaction;
  if (!source || typeof source !== 'object' || Array.isArray(source)) {
    throw httpError(400, `Add a formative interaction to the ${key} stage.`);
  }
  const type = source.type;
  if (!['choice', 'multi-select', 'reflection', 'scenario'].includes(type)) {
    throw httpError(400, `The ${key} interaction type is not supported.`);
  }
  const prompt = cleanText(source.prompt, `${key} interaction prompt`, 1000);
  if (!prompt) throw httpError(400, `Add an interaction prompt to the ${key} stage.`);

  if (type === 'reflection') {
    const reflectionGuidance = cleanText(source.reflectionGuidance, `${key} reflection guidance`, 2000);
    if (!reflectionGuidance) throw httpError(400, `Add reflection guidance to the ${key} stage.`);
    return {
      contentBody,
      interaction: { type, prompt, reflectionGuidance, options: [], correctOptionId: '', correctOptionIds: [] },
    };
  }

  if (!Array.isArray(source.options) || source.options.length < 2 || source.options.length > 8) {
    throw httpError(400, `The ${key} interaction needs between 2 and 8 choices.`);
  }
  const options = source.options.map((option, index) => {
    if (!option || typeof option !== 'object') throw httpError(400, `${key} choice ${index + 1} is invalid.`);
    const id = cleanText(option.id, `${key} choice id`, 80);
    const text = cleanText(option.text, `${key} choice`, 500);
    if (!id || !text) throw httpError(400, `${key} choices need an id and text.`);
    return { id, text };
  });
  if (new Set(options.map((option) => option.id)).size !== options.length) {
    throw httpError(400, `${key} choice ids must be unique.`);
  }
  const optionIds = new Set(options.map((option) => option.id));
  const feedbackCorrect = cleanText(source.feedbackCorrect, `${key} correct feedback`);
  const feedbackIncorrect = cleanText(source.feedbackIncorrect, `${key} retry feedback`);
  if (!feedbackCorrect || !feedbackIncorrect) {
    throw httpError(400, `Add both correct and retry feedback to the ${key} interaction.`);
  }

  let correctOptionId = '';
  let correctOptionIds = [];
  if (type === 'multi-select') {
    if (!Array.isArray(source.correctOptionIds) || !source.correctOptionIds.length) {
      throw httpError(400, `Select at least one correct choice for the ${key} interaction.`);
    }
    correctOptionIds = [...new Set(source.correctOptionIds.map(String))];
    if (correctOptionIds.some((id) => !optionIds.has(id))) {
      throw httpError(400, `The ${key} answer contains a choice that is not available.`);
    }
  } else {
    correctOptionId = cleanText(source.correctOptionId, `${key} correct choice`, 80);
    if (!optionIds.has(correctOptionId)) throw httpError(400, `Select the correct choice for the ${key} interaction.`);
  }
  return {
    contentBody,
    interaction: { type, prompt, options, correctOptionId, correctOptionIds, feedbackCorrect, feedbackIncorrect },
  };
}

export function cleanFourAs(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw httpError(400, 'fourAs must be an object.');
  const stages = Object.fromEntries(FOUR_A_STAGES.map(({ key }) => [key, cleanStage(value[key], key)]));
  return stages;
}

export function cleanFourAsDraft(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw httpError(400, 'fourAs must be an object.');
  const stages = Object.fromEntries(FOUR_A_STAGES.map(({ key }) => {
    const stage = value[key];
    if (!stage || typeof stage !== 'object' || Array.isArray(stage)) {
      throw httpError(400, `The ${key} stage must be an object.`);
    }
    checkVideoCards(stage.contentBody, key);
    const raw = stage.interaction && typeof stage.interaction === 'object' && !Array.isArray(stage.interaction)
      ? stage.interaction
      : {};
    const type = ['choice', 'multi-select', 'reflection', 'scenario'].includes(raw.type) ? raw.type : 'choice';
    if (raw.options !== undefined && !Array.isArray(raw.options)) throw httpError(400, `${key} choices must be a list.`);
    const options = (raw.options ?? []).slice(0, 8).map((option) => {
      if (!option || typeof option !== 'object' || typeof option.id !== 'string' || typeof option.text !== 'string') {
        throw httpError(400, `${key} choices must include text and an id.`);
      }
      return {
        id: option.id.trim().slice(0, 80),
        text: option.text.trim().slice(0, 500),
      };
    });
    const questions = cleanQuestions(stage.questions, key, { strict: false });
    const game = questions === undefined ? undefined : cleanGame(stage.game, key, { strict: false });
    return [key, {
      contentBody: sanitizeLessonHtml(typeof stage.contentBody === 'string' ? stage.contentBody : ''),
      ...(game ? { game } : {}),
      ...(questions === undefined ? {} : { questions, missionLevelNumber: key === 'application' ? cleanMissionLevel(stage.missionLevelNumber) : null }),
      interaction: {
        type,
        prompt: String(raw.prompt ?? '').trim().slice(0, 1000),
        options,
        correctOptionId: String(raw.correctOptionId ?? '').trim().slice(0, 80),
        correctOptionIds: Array.isArray(raw.correctOptionIds) ? [...new Set(raw.correctOptionIds.map(String))].slice(0, 8) : [],
        feedbackCorrect: String(raw.feedbackCorrect ?? '').trim().slice(0, 2000),
        feedbackIncorrect: String(raw.feedbackIncorrect ?? '').trim().slice(0, 2000),
        reflectionGuidance: String(raw.reflectionGuidance ?? '').trim().slice(0, 2000),
      },
    }];
  }));
  return stages;
}

export function publicFourAs(value) {
  if (!value) return null;
  const plain = typeof value.toObject === 'function' ? value.toObject() : value;
  return Object.fromEntries(FOUR_A_STAGES.map(({ key }) => {
    const stage = plain[key] ?? {};
    const interaction = stage.interaction ? { ...stage.interaction } : null;
    if (interaction) {
      delete interaction.correctOptionId;
      delete interaction.correctOptionIds;
      delete interaction.feedbackCorrect;
      delete interaction.feedbackIncorrect;
    }
    const questions = Array.isArray(stage.questions)
      ? stage.questions.map((question) => {
        const { id, heading, type, prompt, options } = question;
        return { id, heading, type, prompt, options: (options ?? []).map(({ id: optionId, text, assetId, image }) => ({ id: optionId, text, ...(assetId ? { assetId } : {}), ...withImage(publicImage(image)) })), ...publicKindFields(question) };
      })
      : undefined;
    const game = publicGame(stage.game);
    return [key, {
      contentBody: stage.contentBody ?? '',
      interaction,
      ...(questions ? { questions, missionLevelNumber: stage.missionLevelNumber ?? null } : {}),
      ...(game ? { game } : {}),
    }];
  }));
}

export function evaluateFourAInteraction(interaction, response) {
  if (interaction.type === 'reflection') throw httpError(400, 'Reflection responses are not graded or stored.');
  let correct = false;
  if (interaction.type === 'multi-select') {
    const submitted = Array.isArray(response?.optionIds) ? [...new Set(response.optionIds.map(String))].sort() : [];
    const expected = [...(interaction.correctOptionIds ?? [])].map(String).sort();
    correct = submitted.length === expected.length && submitted.every((id, index) => id === expected[index]);
  } else {
    correct = String(response?.optionId ?? '') === interaction.correctOptionId;
  }
  return {
    isCorrect: correct,
    feedback: correct ? interaction.feedbackCorrect : interaction.feedbackIncorrect,
  };
}

/** Grades one question card. Wrong answers get the explanation, so the student can retry. */
export function evaluateFourAQuestion(question, response) {
  let correct = evaluateKind(question, response);
  if (correct !== null) {
    // A game kind (match, sort, order, spot): graded above.
  } else if (question.type === 'multi-select') {
    const submitted = Array.isArray(response?.optionIds) ? [...new Set(response.optionIds.map(String))].sort() : [];
    const expected = [...(question.correctOptionIds ?? [])].map(String).sort();
    correct = submitted.length === expected.length && submitted.every((id, index) => id === expected[index]);
  } else {
    correct = String(response?.optionId ?? '') === question.correctOptionId;
  }
  // Farm decision: the picked action's own feedback, only after the answer.
  const picked = usesOptions(question.kind) ? (question.options ?? []).find((option) => option.id === String(response?.optionId ?? '')) : null;
  return {
    isCorrect: correct,
    ...(picked?.feedback ? { choiceFeedback: picked.feedback } : {}),
    feedback: correct ? (question.feedbackCorrect || 'Nice work! That is right.') : 'Not quite. Read the hint and try again.',
    // A match card shows its explanation only once every pair is right.
    explanation: question.kind === 'match' && !correct ? '' : question.explanation ?? '',
    // Match cards: right or wrong for each pair sent (never the right partner of a wrong pair).
    ...(question.kind === 'match' ? { pairResults: matchPairResults(question, response) } : {}),
  };
}

/**
 * What a save of a 4 A's draft changes, in two parts that have their own
 * permission: `games` is the game type and its settings (attempts, shuffle,
 * hints, feedback texts); `content` is everything else (text, items, pictures,
 * titles). Picking another game type also replaces the items that belong to it,
 * so those go with the type. Both sides are cleaned the same way before they
 * are compared, so a save that changes nothing needs nothing.
 */
export function fourAsChangeNeeds(oldFourAs, newFourAs) {
  const plain = (value) => cleanFourAsDraft(JSON.parse(JSON.stringify(value ?? {})));
  const before = plain(oldFourAs);
  const after = plain(newFourAs);
  const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  const split = (stage) => {
    const { game, questions, ...rest } = stage ?? {};
    const { gameType, settings, ...gameRest } = game ?? {};
    return { gameType, settings, gameRest, questions, rest };
  };
  const needs = { games: false, content: false };
  for (const { key } of FOUR_A_STAGES) {
    const o = split(before[key]);
    const n = split(after[key]);
    const typeChanged = o.gameType !== n.gameType;
    if (typeChanged || !same(o.settings, n.settings)) needs.games = true;
    if (!same(o.rest, n.rest) || (!typeChanged && (!same(o.questions, n.questions) || !same(o.gameRest, n.gameRest)))) needs.content = true;
  }
  return needs;
}
