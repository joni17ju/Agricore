import mongoose from 'mongoose';

const syllabusSequenceSchema = new mongoose.Schema(
  {
    _id: { type: String, default: 'syllabus-version' },
    value: { type: Number, default: 0, min: 0 },
  },
  { collection: 'syllabusSequences', timestamps: true },
);

export default mongoose.models.SyllabusSequence || mongoose.model('SyllabusSequence', syllabusSequenceSchema);
