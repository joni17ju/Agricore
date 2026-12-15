import mongoose from 'mongoose';

const { Schema } = mongoose;

const mappingSchema = new Schema(
  {
    moduleId: { type: Schema.Types.ObjectId, ref: 'Module', required: true },
    lessonIds: { type: [Schema.Types.ObjectId], ref: 'Lesson', required: true },
  },
  { _id: false },
);

const syllabusVersionSchema = new Schema(
  {
    versionNumber: { type: Number, required: true, min: 1, unique: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    status: { type: String, enum: ['draft', 'current', 'archived'], default: 'draft' },
    mapping: { type: [mappingSchema], default: [] },
    mappingOrder: { type: String, enum: ['shared', 'custom'] },
    pdfFileId: { type: Schema.Types.ObjectId, default: null },
    pdfOriginalName: { type: String, default: '' },
    pdfSize: { type: Number, default: 0 },
    pdfSha256: { type: String, default: '' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    publishedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    publishedAt: { type: Date, default: null },
  },
  { collection: 'syllabusVersions', timestamps: true },
);

syllabusVersionSchema.index({ status:  1, versionNumber: -1 });
syllabusVersionSchema.index({ status: 1 }, { unique: true, partialFilterExpression: { status: 'current' } });

export default mongoose.models.SyllabusVersion || mongoose.model('SyllabusVersion', syllabusVersionSchema);
