import mongoose from 'mongoose';

const { Schema } = mongoose;

const optionSchema = new Schema(
  {
    id: { type: String, required: true },
    text: { type: String, required: true, trim: true },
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
  },
  { _id: false },
);

export const fourAStageSchema = new Schema(
  {
    contentBody: { type: String, default: '' },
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
  },
  { _id: false },
);
