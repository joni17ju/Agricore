/**
 * Visual and game cards for the 4 A's Activity and Analysis steps ("Added
 * visuals to Activity and Analysis"). Each entry REPLACES one existing card of
 * a lesson (so a step never has more cards than before) with a card of a new
 * kind (utils/questionKinds.js). Only the lesson's own pictures are used.
 * Every card names its source anchor (a heading or figure of the lesson) and
 * an evidence quote from the lesson text; the terms on its cards are the
 * lesson's own words. Checked by scripts/check-lesson-4as.js and applied by
 * scripts/migrate-lesson-visuals.js.
 *
 * Shape: { module, lesson, stage: 'activity' | 'analysis', replaces: card id,
 *          card: { id, heading, prompt, kind, ...kind fields, explanation, sourceAnchor, answerEvidence },
 *          confirm: '' or what an instructor should check }
 */
export default [];
