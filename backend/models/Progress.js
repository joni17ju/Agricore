import mongoose from 'mongoose';

const { Schema } = mongoose;

/**
 * A student's state on one lesson, as a single lifecycle:
 *   locked → unlocked → in-progress → completed
 *
 * All four values are valid, but only in-progress and completed are written
 * today. Lock state stays derived by the frontend's utils/curriculum.js from
 * prior-lesson completion, so it has one source of truth; locked/unlocked are
 * accepted here for when that logic deliberately moves server-side.
 */
export const PROGRESS_STATUSES = ['locked', 'unlocked', 'in-progress', 'completed'];

const progressSchema = new Schema(
  {
    studentId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    lessonId: { type: Schema.Types.ObjectId, ref: 'Lesson', required: true, index: true },
    status: { type: String, enum: PROGRESS_STATUSES, required: true },
    /*
     * 4 A's lesson steps. fourAStages holds the finished steps (activity,
     * analysis, abstraction, application, bonus), each awarded once;
     * fourACorrect holds "stage:questionId" keys answered correctly;
     * fourAXp is the lesson XP (never above LESSON_XP_CAP, utils/lessonXp.js).
     * fourABadgeAt is when the Lesson Complete badge was earned.
     */
    fourAStages: { type: [String], default: undefined },
    fourACorrect: { type: [String], default: undefined },
    // The shuffled answer order of each match card this student has seen, by "stage:questionId" (utils/matchOrder.js).
    fourAMatchOrders: { type: Map, of: [String], default: undefined },
    fourAXp: { type: Number, default: 0, min: 0 },
    fourABadgeAt: { type: Date, default: null },
    /*
     * Optional reading position: the 4 A's step the student was last on, and
     * when. Saved at most once every 15 seconds (PUT /lessons/:id/position).
     * Old rows simply have none; Continue then opens the lesson at its start.
     */
    lastStage: { type: String, default: undefined },
    lastStageAt: { type: Date, default: undefined },
    isSeedData: { type: Boolean, default: false },
  },
  { collection: 'progress', timestamps: true },
);

// One progress row per student per lesson.
progressSchema.index({ studentId: 1, lessonId: 1 }, { unique: true });

export default mongoose.model('Progress', progressSchema);
