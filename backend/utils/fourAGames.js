import { httpError } from './http.js';
import { cleanImage, publicImage } from './questionImage.js';

/**
 * The game style of one 4 A's section (Activity, Analysis, Application), set in
 * the game editor. Additive: a section without `game` is an older lesson and
 * renders and scores exactly as before. The questions stay in `questions[]`
 * with the kinds of utils/questionKinds.js, so grading and answer keys do not
 * change; `game` only adds the look (type, title, instructions, a short case,
 * a "Think about it" prompt) and the student settings.
 *
 * XP is never set here: the step XP and the 40 XP cap live in utils/lessonXp.js.
 */
export const STAGE_GAMES = Object.freeze({
  activity: Object.freeze(['match', 'choice', 'true-false', 'sort', 'order', 'blank', 'flip']),
  analysis: Object.freeze(['case-choice', 'case-true-false', 'case-blank', 'think']),
  application: Object.freeze(['mission', 'farm-decision']),
});

/** The questions each game type is made of: kind '' is a plain choice card. */
export const GAME_KIND = Object.freeze({
  match: 'match',
  // Flip cards: study cards (public, in the game) then plain choice cards to check.
  flip: '',
  sort: 'sort',
  order: 'order',
  choice: '',
  'true-false': '',
  blank: '',
  'case-choice': '',
  'case-true-false': '',
  'case-blank': '',
  // Think about it: a reflection prompt, no scored questions.
  think: '',
  mission: '',
  'farm-decision': '',
});

export const ATTEMPT_CHOICES = Object.freeze([0, 1, 2, 3]); // 0 = unlimited

const TRUE_FALSE = ['true', 'false'];
const BLANK = /_{3,}/;
const text = (value, max) => String(value ?? '').trim().slice(0, max);

/** The settings of a game, cleaned (attempts 0 to 3, 0 meaning unlimited). */
export function cleanGameSettings(raw = {}) {
  const attempts = Number(raw?.attempts);
  return {
    attempts: ATTEMPT_CHOICES.includes(attempts) ? attempts : 0,
    shuffle: raw?.shuffle === true,
    hints: raw?.hints !== false,
    feedbackCorrect: text(raw?.feedbackCorrect, 200),
    feedbackRetry: text(raw?.feedbackRetry, 200),
  };
}

/**
 * The `game` of a section, cleaned. Returns undefined when there is none
 * (older lessons), or for the Abstraction (a written page, no game).
 * strict: a published lesson; the type must be one this section offers.
 */
export function cleanGame(raw, key, { strict = true } = {}) {
  if (raw === undefined || raw === null || !STAGE_GAMES[key]) return undefined;
  if (typeof raw !== 'object' || Array.isArray(raw)) throw httpError(400, `The ${key} practice type must be an object.`);
  const gameType = STAGE_GAMES[key].includes(raw.gameType) ? raw.gameType : '';
  if (!gameType) {
    if (strict) throw httpError(400, `Pick a practice type for the ${label(key)} section.`);
    return undefined;
  }
  const game = {
    gameType,
    title: text(raw.title, 120),
    instructions: text(raw.instructions, 500),
    settings: cleanGameSettings(raw.settings),
  };
  if (gameType === 'flip') {
    game.flipCards = (Array.isArray(raw.flipCards) ? raw.flipCards : []).slice(0, 8).map((card, i) => ({
      front: text(card?.front, 120),
      back: text(card?.back, 300),
      ...(card?.frontImage ? { frontImage: cleanImage(card.frontImage, `Flip card ${i + 1}, front`) } : {}),
      ...(card?.backImage ? { backImage: cleanImage(card.backImage, `Flip card ${i + 1}, back`) } : {}),
    }));
    const sideFilled = (card, side) => Boolean(card[side] || card[`${side}Image`]);
    if (strict && game.flipCards.filter((card) => sideFilled(card, 'front') && sideFilled(card, 'back')).length < 2) throw httpError(400, 'Activity: add at least 2 flip cards, each with a word and its meaning.');
    if (strict && game.flipCards.some((card) => !sideFilled(card, 'front') || !sideFilled(card, 'back'))) throw httpError(400, 'Activity: fill in both sides of every flip card.');
  }
  if (key === 'analysis') {
    game.caseText = text(raw.caseText, 2000);
    if (raw.casePicture?.assetId) game.casePicture = { assetId: text(raw.casePicture.assetId, 80) };
    Object.assign(game, raw.caseImage ? { caseImage: cleanImage(raw.caseImage, 'Analysis, case photo') } : {});
    game.thinkPrompt = text(raw.thinkPrompt, 500);
    if (strict && gameType === 'think' && !game.thinkPrompt) throw httpError(400, 'Analysis: write the question students think about.');
    if (strict && gameType !== 'think' && !game.caseText) throw httpError(400, 'Analysis: add the short case for students to read.');
  }
  return game;
}

const label = (key) => key.charAt(0).toUpperCase() + key.slice(1);

/**
 * Friendly checks that the cards fit the chosen game (publishing only), on
 * top of the card checks in cleanQuestions. Messages name the section and the
 * card the teacher sees in the editor.
 */
export function checkGameQuestions(game, questions, key) {
  if (!game) return;
  const name = label(key);
  const kind = GAME_KIND[game.gameType];
  if (game.gameType === 'think') {
    if (questions.length) throw httpError(400, `${name}: Think about it has no scored questions. Remove them or pick another practice type.`);
    return;
  }
  if (!questions.length) throw httpError(400, `${name}: add at least one question.`);
  questions.forEach((question, index) => {
    const card = `${name}, card ${index + 1}`;
    if ((question.kind ?? '') !== kind && !(kind === '' && question.kind === 'picture-choice' && game.gameType === 'choice')) {
      throw httpError(400, `${card} does not fit this practice type. Remove it or make it again.`);
    }
    if (kind === 'match' && (question.left?.length ?? 0) < 2) throw httpError(400, `${card}: add at least 2 pairs.`);
    if (kind === 'sort' && (question.groups?.length ?? 0) < 2) throw httpError(400, `${card}: add at least 2 groups.`);
    if (kind === 'order' && (question.steps?.length ?? 0) < 3) throw httpError(400, `${card}: add at least 3 steps.`);
    if (['true-false', 'case-true-false'].includes(game.gameType)) {
      const ids = (question.options ?? []).map((option) => option.id);
      if (ids.length !== 2 || !TRUE_FALSE.every((id) => ids.includes(id))) throw httpError(400, `${card}: a True or False card has the two choices True and False.`);
    }
    if (['blank', 'case-blank'].includes(game.gameType) && !BLANK.test(question.prompt ?? '')) {
      throw httpError(400, `${card}: put ___ (three underscores) where the missing word goes.`);
    }
    if (game.gameType === 'farm-decision' && (question.options ?? []).some((option) => !option.feedback)) {
      throw httpError(400, `${card}: write feedback for every choice, so students learn from each action.`);
    }
  });
}

/** Whether a section is a "Think about it" reflection (no scored questions). */
export const isThinkGame = (game) => game?.gameType === 'think';

/** What a student may see of a game: everything here is safe (no keys live in it). */
export function publicGame(game) {
  if (!game?.gameType) return undefined;
  const out = { gameType: game.gameType, title: game.title ?? '', instructions: game.instructions ?? '', settings: cleanGameSettings(game.settings) };
  if (game.caseText !== undefined) out.caseText = game.caseText;
  if (game.casePicture?.assetId) out.casePicture = { assetId: game.casePicture.assetId };
  if (game.caseImage) out.caseImage = publicImage(game.caseImage);
  if (game.thinkPrompt) out.thinkPrompt = game.thinkPrompt;
  // Study cards: shown to students on purpose (the scored cards stay separate).
  if (Array.isArray(game.flipCards) && game.flipCards.length) out.flipCards = game.flipCards.map(({ front, back, frontImage, backImage }) => ({ front, back, ...(frontImage ? { frontImage: publicImage(frontImage) } : {}), ...(backImage ? { backImage: publicImage(backImage) } : {}) }));
  return out;
}
