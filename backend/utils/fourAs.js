import { httpError } from './http.js';
import { sanitizeLessonHtml } from './lessonHtml.js';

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

function cleanStage(stage, key) {
  if (!stage || typeof stage !== 'object' || Array.isArray(stage)) {
    throw httpError(400, `The ${key} stage must be an object.`);
  }
  const contentBody = sanitizeLessonHtml(typeof stage.contentBody === 'string' ? stage.contentBody : '');
  const plain = contentBody.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
  if (!plain) throw httpError(400, `Add learner-facing content to the ${key} stage.`);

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
    return [key, {
      contentBody: sanitizeLessonHtml(typeof stage.contentBody === 'string' ? stage.contentBody : ''),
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
    return [key, { contentBody: stage.contentBody ?? '', interaction }];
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
