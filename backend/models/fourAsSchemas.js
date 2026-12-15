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

export const fourAStageSchema = new Schema(
  {
    contentBody: { type: String, default: '' },
    interaction: { type: fourAInteractionSchema, default: () => ({}) },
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
