import mongoose from 'mongoose';

const { Schema } = mongoose;

/**
 * An optional picture on a question, choice, item, group, case or flip card
 * side (utils/questionImage.js): an uploaded picture (pictureId) or one of the
 * lesson's figures (assetId), with its alt text and credit.
 */
const questionImageSchema = new Schema(
  {
    pictureId: { type: String },
    assetId: { type: String },
    alt: { type: String, default: '' },
    credit: { type: String },
    width: { type: Number },
    height: { type: Number },
  },
  { _id: false },
);
const image = { type: questionImageSchema, default: undefined };

const optionSchema = new Schema(
  {
    id: { type: String, required: true },
    // Required words before pictures existed; a choice may now be a picture only.
    text: { type: String, default: '', trim: true },
    // A picture choice: one of the lesson's own pictures (mediaAssets assetId).
    assetId: { type: String },
    image,
    // Farm decision: what a student reads after picking this action (never sent before an answer).
    feedback: { type: String },
  },
  { _id: false },
);

/** A card of a game question (match, sort, order): a short label and/or a lesson picture. */
const gameItemSchema = new Schema(
  {
    id: { type: String, required: true },
    text: { type: String, default: '' },
    assetId: { type: String },
    image,
  },
  { _id: false },
);

const draftMediaAssetSchema = new Schema(
  {
    assetId: { type: String, required: true },
    type: { type: String, enum: ['image', 'video', 'animation'], required: true },
    title: { type: String, default: '' },
    caption: { type: String, default: '' },
    url: { type: String, default: null },
    credit: { type: String, default: '' },
    creditUrl: { type: String, default: '' },
    placeholderKey: { type: String, default: null },
    // "Watch and learn" card (placement 'watch'): shown inside the Abstraction
    // after the paragraph that holds the anchor words. No defaults, so other
    // figures keep their old shape.
    placement: { type: String, enum: ['watch'] },
    // Also a figure's place in the Abstraction (after the block holding these words).
    anchor: { type: String },
    description: { type: String },
    // An original animation drawn by the app instead of a video (no url then).
    animationId: { type: String },
  },
  { _id: false },
);

export const fourAInteractionSchema = new Schema(
  {
    type: { type: String, enum: ['choice', 'multi-select', 'reflection', 'scenario'], default: 'choice' },
    prompt: { type: String, default: '' },
    options: { type: [optionSchema], default: [] },
    correctOptionId: { type: String, default: '' },
    correctOptionIds: { type: [String], default: [] },
    feedbackCorrect: { type: String, default: '' },
    feedbackIncorrect: { type: String, default: '' },
    reflectionGuidance: { type: String, default: '' },
  },
  { _id: false },
);

/**
 * One question card of a stage in the 4 A's set (Activity, Analysis or
 * Application). The answer key, the explanation and the evidence never leave
 * the server for students (utils/fourAs.js publicFourAs).
 * sourceAnchor names the lesson heading or figure the question comes from;
 * answerEvidence is a quote that must appear in the lesson text.
 */
export const fourAQuestionSchema = new Schema(
  {
    id: { type: String, required: true },
    heading: { type: String, default: '' },
    type: { type: String, enum: ['choice', 'multi-select', 'scenario'], default: 'choice' },
    prompt: { type: String, default: '' },
    options: { type: [optionSchema], default: [] },
    correctOptionId: { type: String, default: '' },
    correctOptionIds: { type: [String], default: [] },
    feedbackCorrect: { type: String, default: '' },
    explanation: { type: String, default: '' },
    sourceAnchor: { type: String, default: '' },
    answerEvidence: { type: String, default: '' },
    /*
     * The look of the question. Empty: a plain choice question (as before).
     * 'picture-choice' (tap a picture), 'match' (tap a term, then its partner),
     * 'sort' (tap a card, then its group), 'spot' (tap the place on a photo),
     * 'order' (tap the steps in order). Any kind may show a picture above it.
     * The keys (matchKey, sortKey, orderKey, spotRegions, correctOptionId)
     * stay on the server.
     */
    kind: { type: String, enum: ['', 'picture-choice', 'match', 'sort', 'spot', 'order'], default: undefined },
    picture: { type: new Schema({ assetId: { type: String, required: true }, ratio: { type: Number } }, { _id: false }), default: undefined },
    image,
    left: { type: [gameItemSchema], default: undefined },
    right: { type: [gameItemSchema], default: undefined },
    groups: { type: [new Schema({ id: { type: String, required: true }, label: { type: String, required: true }, image }, { _id: false })], default: undefined },
    cards: { type: [gameItemSchema], default: undefined },
    steps: { type: [gameItemSchema], default: undefined },
    matchKey: { type: [new Schema({ left: String, right: String }, { _id: false })], default: undefined },
    sortKey: { type: [new Schema({ card: String, group: String }, { _id: false })], default: undefined },
    orderKey: { type: [String], default: undefined },
    // Normalized ellipses (0 to 1 of the photo's width and height), forgiving on purpose.
    spotRegions: { type: [new Schema({ cx: Number, cy: Number, rx: Number, ry: Number }, { _id: false })], default: undefined },
  },
  { _id: false },
);

/** The game editor's look and settings of a section (utils/fourAGames.js). Absent on older lessons. */
export const fourAGameSchema = new Schema(
  {
    gameType: { type: String, required: true },
    title: { type: String, default: '' },
    instructions: { type: String, default: '' },
    caseText: { type: String },
    casePicture: { type: new Schema({ assetId: { type: String, required: true } }, { _id: false }), default: undefined },
    caseImage: image,
    thinkPrompt: { type: String },
    flipCards: { type: [new Schema({ front: { type: String, default: '' }, back: { type: String, default: '' }, frontImage: image, backImage: image }, { _id: false })], default: undefined },
    settings: {
      type: new Schema({
        attempts: { type: Number, default: 0 },
        shuffle: { type: Boolean, default: false },
        hints: { type: Boolean, default: true },
        feedbackCorrect: { type: String, default: '' },
        feedbackRetry: { type: String, default: '' },
      }, { _id: false }),
      default: () => ({}),
    },
  },
  { _id: false },
);

export const fourAStageSchema = new Schema(
  {
    contentBody: { type: String, default: '' },
    game: { type: fourAGameSchema, default: undefined },
    interaction: { type: fourAInteractionSchema, default: () => ({}) },
    // Present (even empty) only on lessons in the question-card format; older
    // 4 A's lessons keep their one interaction per stage.
    questions: { type: [fourAQuestionSchema], default: undefined },
    // Application only: the module level that matches this lesson, or null.
    missionLevelNumber: { type: Number, default: null },
  },
  { _id: false },
);

export const fourASchema = new Schema(
  {
    activity: { type: fourAStageSchema, default: () => ({}) },
    analysis: { type: fourAStageSchema, default: () => ({}) },
    abstraction: { type: fourAStageSchema, default: () => ({}) },
    application: { type: fourAStageSchema, default: () => ({}) },
  },
  { _id: false },
);

export const fourADraftSchema = new Schema(
  {
    title: { type: String, default: '' },
    theme: { type: String, default: 'classic' },
    mediaAssets: { type: [draftMediaAssetSchema], default: [] },
    fourAs: { type: fourASchema, default: () => ({}) },
    baseVersion: { type: Number, default: 0, min: 0 },
    revision: { type: Number, default: 0, min: 0 },
    updatedAt: { type: Date, default: Date.now },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    // A note for the reviewer of a suggested draft (scripts/suggest-activity-types.js). Staff only; gone after publishing.
    reviewNote: { type: String },
  },
  { _id: false },
);
