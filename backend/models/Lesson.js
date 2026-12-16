import mongoose from 'mongoose';
import { archiveFields, editorFields, hideArchived } from './archivable.js';
import { DEFAULT_LESSON_THEME, normalizeLessonTheme } from '../constants/lessonThemes.js';
import { fourADraftSchema, fourASchema } from './fourAsSchemas.js';

const { Schema } = mongoose;

/**
 * One figure of a lesson ("Figures and photos"): an image, a video or a 2D
 * animation. An item without a url is an empty slot the instructor still has
 * to fill: it is never shown to students (see utils/lessonMedia.js).
 */
const mediaAssetSchema = new Schema(
  {
    assetId: { type: String, required: true },
    // 'animation' items come from the seed data (empty slots for 2D animations).
    type: { type: String, enum: ['image', 'video', 'animation'], required: true },
    title: { type: String, default: '' },
    caption: { type: String, default: '' },
    // An uploaded image (data URL), a shipped photo (/images/…) or a YouTube or
    // Vimeo link for a video; null for an empty slot.
    url: { type: String, default: null },
    // The photo credit shown under the figure (author and licence), and the
    // page it links to. Both optional.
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

/** Syllabus topics within a module. contentBody is sanitised rich-text HTML. */
const lessonSchema = new Schema(
  {
    moduleId: { type: Schema.Types.ObjectId, ref: 'Module', required: true, index: true },
    lessonNumber: { type: Number, required: true, min: 1 },
    title: { type: String, required: true, trim: true },
    contentBody: { type: String, default: '' },
    contentFormat: { type: String, enum: ['legacy', 'four-a'], default: 'legacy' },
    isPublished: { type: Boolean, default: true },
    fourAs: { type: fourASchema, default: undefined },
    fourAsDraft: { type: fourADraftSchema, default: undefined },
    mediaAssets: { type: [mediaAssetSchema], default: [] },
    // How the lesson page looks to students: a key from constants/lessonThemes.js.
    // Unknown values are stored as Classic; lessons saved before themes existed read as Classic too.
    theme: { type: String, default: DEFAULT_LESSON_THEME, set: normalizeLessonTheme },
    isSeedData: { type: Boolean, default: false },
    ...archiveFields,
    ...editorFields,
  },
  { collection: 'lessons', timestamps: true },
);
hideArchived(lessonSchema);

// Lessons are numbered within their module, not globally.
lessonSchema.index({ moduleId: 1, lessonNumber: 1 }, { unique: true });

export default mongoose.model('Lesson', lessonSchema);
