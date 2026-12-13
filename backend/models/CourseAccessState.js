import mongoose from 'mongoose';

const courseAccessStateSchema = new mongoose.Schema(
  {
    _id: { type: String, default: 'course-access' },
    revision: { type: Number, default: 0 },
  },
  { collection: 'courseAccessState', versionKey: false },
);

export default mongoose.models.CourseAccessState || mongoose.model('CourseAccessState', courseAccessStateSchema);
