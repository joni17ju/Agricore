import mongoose from 'mongoose';

const { Schema } = mongoose;

/**
 * An instructor's game settings for one mission level in one section
 * (constants/gameSettings.js). Only the values that differ from the level's
 * own are stored; the effective settings are the defaults merged with these.
 * Numbers and the published switch only: never scenario text or answers.
 */
const missionSettingSchema = new Schema(
  {
    missionId: { type: Schema.Types.ObjectId, ref: 'Mission', required: true },
    sectionId: { type: Schema.Types.ObjectId, ref: 'Section', required: true },
    values: { type: Schema.Types.Mixed, default: {} },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    updatedAt: { type: Date, default: Date.now },
  },
  { collection: 'missionSettings', minimize: false },
);

missionSettingSchema.index({ missionId: 1, sectionId: 1 }, { unique: true });
missionSettingSchema.index({ sectionId: 1 });

export default mongoose.models.MissionSetting || mongoose.model('MissionSetting', missionSettingSchema);
