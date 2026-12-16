/**
 * Shared by the 4 A's content files, scripts/migrate-lessons-4as.js,
 * scripts/check-lesson-4as.js and the tests.
 */
const LETTERS = ['a', 'b', 'c', 'd', 'e', 'f'];

/** One question card. correct is the index of the right choice. */
export function q(id, heading, prompt, choices, correct, explanation, sourceAnchor, answerEvidence) {
  return {
    id,
    heading,
    type: 'choice',
    prompt,
    options: choices.map((text, index) => ({ id: LETTERS[index], text })),
    correctOptionId: LETTERS[correct],
    correctOptionIds: [],
    feedbackCorrect: 'Correct! Nice work.',
    explanation,
    sourceAnchor,
    answerEvidence,
  };
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };

/** The lesson text as one plain line: tags removed, entities and quotes normalised, spaces collapsed. */
export function plainText(html) {
  return String(html ?? '')
    .replace(/<\/?(?:strong|em|b|i|u|span|a|sup|sub|mark|code)\b[^>]*>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(#?\w+);/g, (match, name) => ENTITIES[name] ?? (name.startsWith('#') ? String.fromCodePoint(Number(name.slice(1).replace(/^x/, '0x'))) : match))
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** True when the evidence quote appears in the lesson text. */
export function hasEvidence(lessonPlain, evidence) {
  const quote = plainText(evidence);
  return quote.length > 0 && lessonPlain.includes(quote);
}

/** The headings and figure titles a sourceAnchor may name. */
export function lessonAnchors(html, mediaAssets = []) {
  const headings = [...String(html ?? '').matchAll(/<h[2-4][^>]*>(.*?)<\/h[2-4]>/gs)].map((match) => plainText(match[1]));
  const figures = mediaAssets.map((asset) => plainText(asset.title));
  return { headings, figures };
}

/** A sourceAnchor is "Heading" or "Heading (figure: Figure title)"; both parts must exist in the lesson. */
export function anchorExists(anchor, anchors) {
  const match = /^(.*?)(?: \(figure: (.*)\))?$/.exec(String(anchor ?? '').trim());
  if (!match || !match[1]) return false;
  const heading = plainText(match[1]);
  if (!anchors.headings.includes(heading)) return false;
  return !match[2] || anchors.figures.includes(plainText(match[2]));
}

export const STEP_INTROS = Object.freeze({
  activity: '<p>Let us warm up. Read each farm example and tap the best answer. You can try again if you miss.</p>',
  analysis: '<p>Look closely at the terms, examples and figures of this lesson. Answer each question. A short explanation shows after every answer.</p>',
  application: '<p>Now use what you learned on a real farm problem. Pick the best decision for each situation.</p>',
});

export const EDIT_NOTE = "Reformatted to 4 A's";

/**
 * The 4 A's of one lesson: Abstraction is the lesson's own HTML, word for
 * word, so no fact or figure is lost. Cards whose evidence is not in the
 * lesson text, or whose source anchor is not a heading or figure of the
 * lesson, are dropped and listed in `dropped`.
 */
export function buildFourAs(lessonHtml, entry, mediaAssets = [], { validLevels = null } = {}) {
  const lessonPlain = plainText(lessonHtml);
  const anchors = lessonAnchors(lessonHtml, mediaAssets);
  const dropped = [];
  const keep = (stage) => (entry[stage] ?? []).filter((card) => {
    const reasons = [];
    if (!hasEvidence(lessonPlain, card.answerEvidence)) reasons.push('evidence not in lesson text');
    if (!anchorExists(card.sourceAnchor, anchors)) reasons.push('source anchor not found');
    if (reasons.length) dropped.push({ stage, id: card.id, prompt: card.prompt, reasons });
    return reasons.length === 0;
  });
  const level = entry.missionLevelNumber ?? null;
  const missionLevelNumber = level && (!validLevels || validLevels.has(level)) ? level : null;
  return {
    fourAs: {
      activity: { contentBody: STEP_INTROS.activity, questions: keep('activity') },
      analysis: { contentBody: STEP_INTROS.analysis, questions: keep('analysis') },
      abstraction: { contentBody: lessonHtml, questions: [] },
      application: { contentBody: STEP_INTROS.application, questions: keep('application'), missionLevelNumber },
    },
    dropped,
  };
}
