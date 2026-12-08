import mongoose from 'mongoose';
import { archiveFields, editorFields, hideArchived } from './archivable.js';

const { Schema } = mongoose;

/**
 * A syllabus module. The seeded course has five, but instructors can add more
 * from the Manage Modules page, so nothing here assumes a count — only that
 * moduleNumber is unique and forms the 1..n order the unlock chain walks.
 *
 * gameType picks which mission game the module uses.
 */
export const GAME_TYPES = ['decision-making', 'identification', 'matching', 'drag-and-drop', 'strategy-management', 'inspection', 'population-sim', 'ipm-farm', 'photo-labelling', 'plant-clinic', 'pest-identification'];

const moduleSchema = new Schema(
  {
    moduleNumber: { type: Number, required: true, unique: true, min: 1 },
    title: { type: String, required: true, trim: true },
    gameType: { type: String, enum: GAME_TYPES, required: true },
    // The cover: a public path of a shipped photo (/images/modules/…, set by
    // scripts/install-module-covers.js) or an instructor-uploaded data URL.
    // Null falls back to the static file, then to a gradient.
    coverImage: { type: String, default: null },
    // The one line under the title on the module card. Null falls back to the
    // game type's own description (frontend constants/gameTypes.js).
    description: { type: String, default: null, trim: true },
    isSeedData: { type: Boolean, default: false },
    ...archiveFields,
    ...editorFields,
  },
  { collection: 'modules', timestamps: true },
);
hideArchived(moduleSchema);

export default mongoose.model('Module', moduleSchema);
