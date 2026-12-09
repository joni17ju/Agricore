import mongoose from 'mongoose';

const { Schema } = mongoose;

/**
 * A school year (the course runs once a year). Stored as a "term" so the
 * database names stay the same. Exactly one is current (a partial unique index), so
 * two "Start a new term" clicks can never leave two current terms.
 */
const termSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    startedAt: { type: Date, required: true, default: Date.now },
    endedAt: { type: Date, default: null },
    isCurrent: { type: Boolean, default: false },
    startedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { collection: 'terms', timestamps: true },
);

termSchema.index({ isCurrent: 1 }, { unique: true, partialFilterExpression: { isCurrent: true } });

/**
 * A read-only record of what a module and its lessons were (their version
 * numbers) when a school year ended. The content itself stays in the version
 * history, which is never changed.
 */
const termSnapshotSchema = new Schema(
  {
    termId: { type: Schema.Types.ObjectId, ref: 'Term', required: true },
    moduleId: { type: Schema.Types.ObjectId, ref: 'Module', required: true },
    moduleVersionNumber: { type: Number, required: true },
    lessons: { type: [new Schema({ lessonId: Schema.Types.ObjectId, versionNumber: Number }, { _id: false })], default: [] },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    at: { type: Date, default: Date.now },
  },
  { collection: 'termSnapshots' },
);

termSnapshotSchema.index({ termId: 1, moduleId: 1 }, { unique: true });

export const Term = mongoose.models.Term || mongoose.model('Term', termSchema);
export const TermSnapshot = mongoose.models.TermSnapshot || mongoose.model('TermSnapshot', termSnapshotSchema);
