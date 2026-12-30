import mongoose from 'mongoose';

const { Schema } = mongoose;

/**
 * One started play of a mission level: the "attempt id" a submission must
 * carry.
 *
 * Kept in its own collection rather than as unfinished rows in
 * missionAttempts, because every figure in the app (XP, levels, streaks, the
 * leaderboard, instructor analytics) is summed from missionAttempts and must
 * never see a play that has not finished. A missionAttempts row is written
 * only when a session is submitted, and it links back through `sessionId`.
 *
 * Lifecycle:  in_progress → submitting → submitted
 *                         ↘ replaced   (the student started again elsewhere)
 *                         ↘ failed     (the submission errored; start again)
 *
 * `isActive` is true only while in_progress or submitting. The partial unique
 * index on it means a student can hold at most ONE active session per mission
 * level, enforced by the database rather than by a check-then-write that two
 * tabs could race past.
 */
export const SESSION_STATUS = Object.freeze({
  IN_PROGRESS: 'in_progress',
  SUBMITTING: 'submitting',
  SUBMITTED: 'submitted',
  REPLACED: 'replaced',
  FAILED: 'failed',
});

const missionSessionSchema = new Schema(
  {
    studentId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    missionId: { type: Schema.Types.ObjectId, ref: 'Mission', required: true },
    status: { type: String, enum: Object.values(SESSION_STATUS), required: true, default: SESSION_STATUS.IN_PROGRESS },
    isActive: { type: Boolean, default: true },
    startedAt: { type: Date, required: true, default: Date.now },
    // Last activity (an answer, a tool, a journal page or a keep alive ping): the idle timeout counts from here.
    lastActiveAt: { type: Date, default: null },
    submittingAt: { type: Date, default: null },
    endedAt: { type: Date, default: null },
    // The recorded attempt, once submitted.
    attemptId: { type: Schema.Types.ObjectId, ref: 'MissionAttempt', default: null },
    // The session that took over, when this one was replaced.
    replacedBy: { type: Schema.Types.ObjectId, default: null },
    /*
     * The random seed for this play, made by the server at start. Games that
     * simulate (population-sim) are replayed from it on submit, so the
     * browser never decides the field it is scored on.
     */
    seed: { type: Number, default: null },
    /*
     * Photo labelling only: the answer key of the cards dealt to this play
     * ({ key: { roundId: { cardId: labelId } } }, never sent to the browser)
     * and the server's record of each round's checks
     * ({ rounds: { roundId: { tries, hints, solved, revealed, correct, total, last, results } } }).
     * The attempt is scored from this record, not from the browser.
     */
    labelling: { type: Schema.Types.Mixed, default: undefined },
    /** Decision game only: the first card confirmed in each situation ({ picks: { scenarioId: choiceId } }). The play is scored from it. */
    decision: { type: Schema.Types.Mixed, default: undefined },
    /** Plant Clinic only: the tool uses, plants examined and hints of this play (utils/plantClinic.js). */
    clinic: { type: Schema.Types.Mixed, default: undefined },
    /** Pest Identification only: the clues unlocked, each specimen's checks, and the hints of this play (utils/pestId.js). */
    pest: { type: Schema.Types.Mixed, default: undefined },
    /* The effective game settings for this play, copied at start (utils/gameSettings.js). Scoring, the pass, tries and the clock read only this. */
    settingsUsed: { type: Schema.Types.Mixed, default: undefined },
    /* The published content version this play started with (utils/missionVersions.js). Null or absent = the built-in default. */
    contentVersionId: { type: String, default: undefined },
    sectionId: { type: Schema.Types.ObjectId, default: undefined },
    // The term that was current at start (a pass-through, utils/terms.js).
    termId: { type: Schema.Types.ObjectId, default: undefined },
    /** Bug Lab only: when the student pressed Start. Set once (pressing again never restarts the clock); the server measures time from it. */
    timerStartedAt: { type: Date, default: undefined },
  },
  { collection: 'missionSessions', timestamps: true },
);

missionSessionSchema.index(
  { studentId: 1, missionId: 1 },
  { unique: true, partialFilterExpression: { isActive: true }, name: 'one_active_session_per_mission' },
);

export default mongoose.model('MissionSession', missionSessionSchema);
