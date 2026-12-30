import mongoose from 'mongoose';

const { Schema } = mongoose;

/**
 * One recorded play of a mission. This is the raw material every derived
 * figure is computed from — totalXP, level, streak, best score, section
 * averages and the leaderboard ranking are all aggregated from these rows at
 * request time and never stored.
 *
 * Note the explicit collection name: Mongoose would otherwise pluralise
 * "MissionAttempt" to "missionattempts" and silently miss this collection.
 */
const missionAttemptSchema = new Schema(
  {
    studentId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    missionId: { type: Schema.Types.ObjectId, ref: 'Mission', required: true, index: true },
    score: { type: Number, required: true, min: 0, max: 100 },
    xpEarned: { type: Number, required: true, min: 0 },
    timeSpentSeconds: { type: Number, required: true, min: 0 },
    isPassed: { type: Boolean, required: true },
    attemptedAt: { type: Date, required: true, default: Date.now },
    isSeedData: { type: Boolean, default: false },
    // The started session this attempt was submitted from. Absent on attempts
    // recorded before sessions existed, which stay valid as they are.
    sessionId: { type: Schema.Types.ObjectId, ref: 'MissionSession', default: undefined },
    // Farm game only: the optional challenges the server's replay found achieved, and their stars.
    // Absent on every other attempt and on farm attempts recorded before challenges existed.
    challenges: { type: [String], default: undefined },
    stars: { type: Number, min: 0, default: undefined },
    // Pest Identification only: the Pest Dex cards this attempt identified correctly (checked by the server).
    discovered: { type: [String], default: undefined },
    // Completed Plant Clinic review, which must retain the original grading verdicts.
    clinicBreakdown: { type: Schema.Types.Mixed, default: undefined },
    // Bug Lab only: the clock and the speed bonus of this run, measured by the server (utils/speedBonus.js).
    // totalXP is what the run was worth before the improvement-only rule. Absent on older attempts.
    timer: {
      type: new Schema({ limitSeconds: Number, speedFactor: Number, accuracyXP: Number, speedBonusXP: Number, totalXP: Number }, { _id: false }),
      default: undefined,
    },
    // The game settings this run was played with (snapshot at start, constants/gameSettings.js). Absent on older attempts.
    settingsUsed: { type: Schema.Types.Mixed, default: undefined },
    // The content version this run was played with, and what its level was worth then. Absent on older attempts (the built-in level).
    contentVersionId: { type: String, default: undefined },
    levelXP: { type: Number, min: 0, default: undefined },
    // The term of the game (from its session). A pass-through: never changes score, pass or XP. Absent on older attempts.
    termId: { type: Schema.Types.ObjectId, default: undefined },
  },
  { collection: 'missionAttempts', timestamps: true },
);

// Leaderboard and performance queries read a student's attempts newest-first.
missionAttemptSchema.index({ studentId: 1, attemptedAt: -1 });
// Replays and lesson completion read one student's attempts at one mission.
missionAttemptSchema.index({ studentId: 1, missionId: 1 });
missionAttemptSchema.index({ termId: 1 });

export default mongoose.model('MissionAttempt', missionAttemptSchema);
