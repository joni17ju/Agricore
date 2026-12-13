import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  _id: { type: String, default: 'active' },
  hash: { type: String, required: true, select: false },
  revision: { type: Number, default: 0 },
  createdBy: { type: String, required: true, maxlength: 160 },
  rotatedAt: { type: Date, default: null },
}, {
  collection: 'instructorAccessCode',
  timestamps: true,
  versionKey: false,
});

export default mongoose.model('InstructorAccessCode', schema);
