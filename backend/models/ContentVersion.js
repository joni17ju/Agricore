import mongoose from 'mongoose';
import { fourASchema } from './fourAsSchemas.js';

const { Schema } = mongoose;

/**
 * Version history of lessons and modules (utils/contentHistory.js writes it).
 * Version 1 of every item is the original (isOriginal) and is never changed
 * or deleted. No version is ever deleted.
 */
export const CHANGE_TYPES = ['created', 'edited', 'restored', 'baseline'];

const mediaSchema = new Schema({}, { _id: false, strict: false });

const lessonVersionSchema = new Schema(
  {
    lessonId: { type: Schema.Types.ObjectId, ref: 'Lesson', required: true },
    versionNumber: { type: Number, required: true, min: 1 },
    title: { type: String, default: '' },
    contentBody: { type: String, default: '' },
    contentFormat: { type: String, enum: ['legacy', 'four-a'], default: 'legacy' },
    fourAs: { type: fourASchema, default: undefined },
    theme: { type: String, default: null },
    mediaAssets: { type: [mediaSchema], default: [] },
    editedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    editorName: { type: String, default: 'System' },
    editedAt: { type: Date, default: Date.now },
    changeType: { type: String, enum: CHANGE_TYPES, required: true },
    changeNote: { type: String, default: '' },
    isOriginal: { type: Boolean, default: false },
  },
  { collection: 'lessonVersions' },
);
lessonVersionSchema.index({ lessonId: 1, versionNumber: 1 }, { unique: true });

const moduleVersionSchema = new Schema(
  {
    moduleId: { type: Schema.Types.ObjectId, ref: 'Module', required: true },
    versionNumber: { type: Number, required: true, min: 1 },
    title: { type: String, default: '' },
    coverImage: { type: String, default: null },
    description: { type: String },
    editedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    editorName: { type: String, default: 'System' },
    editedAt: { type: Date, default: Date.now },
    changeType: { type: String, enum: CHANGE_TYPES, required: true },
    changeNote: { type: String, default: '' },
    isOriginal: { type: Boolean, default: false },
  },
  { collection: 'moduleVersions' },
);
moduleVersionSchema.index({ moduleId: 1, versionNumber: 1 }, { unique: true });

/* The original can never be changed or removed, whatever the caller does. */
function guardOriginal(schema) {
  const block = function block(next) {
    const filter = this.getFilter?.() ?? {};
    if (filter.isOriginal === false || this.getOptions?.().allowOriginal) return next?.();
    // Every update and delete only ever touches versions that are not the original.
    this.where({ isOriginal: { $ne: true } });
    return next?.();
  };
  for (const op of ['updateOne', 'updateMany', 'findOneAndUpdate', 'replaceOne', 'deleteOne', 'deleteMany', 'findOneAndDelete']) {
    schema.pre(op, block);
  }
}
guardOriginal(lessonVersionSchema);
guardOriginal(moduleVersionSchema);

export const LessonVersion = mongoose.model('LessonVersion', lessonVersionSchema);
export const ModuleVersion = mongoose.model('ModuleVersion', moduleVersionSchema);
