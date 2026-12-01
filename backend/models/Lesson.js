import mongoose from 'mongoose';
import { DEFAULT_LESSON_THEME, normalizeLessonTheme } from '../constants/lessonThemes.js';

const { Schema } = mongoose;

/** One uploaded or placeholder asset attached to a lesson. */
const mediaAssetSchema = new Schema(
  {
    assetId: { type: String, required: true },
    type: { type: String, enum: ['image', 'video'], required: true },
    title: { type: String, default: '' },
    caption: { type: String, default: '' },
    // Data URL in the prototype; a real file URL once uploads move to storage.
    url: { type: String, default: null },
    placeholderKey: { type: String, default: null },
  },
  { _id: false },
);

/** Syllabus topics within a module. contentBody is sanitised rich-text HTML. */
const lessonSchema = new Schema(
  {
    moduleId: { type: Schema.Types.ObjectId, ref: 'Module', required: true, index: true },
    lessonNumber: { type: Number, required: true, min: 1 },
    title: { type: String, required: true, trim: true },
    contentBody: { type: String, default: '' },
    mediaAssets: { type: [mediaAssetSchema], default: [] },
    // How the lesson page looks to students: a key from constants/lessonThemes.js.
    // Unknown values are stored as Classic; lessons saved before themes existed read as Classic too.
    theme: { type: String, default: DEFAULT_LESSON_THEME, set: normalizeLessonTheme },
    isSeedData: { type: Boolean, default: false },
  },
  { collection: 'lessons', timestamps: true },
);

// Lessons are numbered within their module, not globally.
lessonSchema.index({ moduleId: 1, lessonNumber: 1 }, { unique: true });

export default mongoose.model('Lesson', lessonSchema);
