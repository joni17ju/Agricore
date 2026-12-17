import mongoose from 'mongoose';

const { Schema } = mongoose;

/**
 * Who did what to the course content and settings. Field names only in
 * changedFields, never the content itself; never answers or secrets.
 */
export const ACTIVITY_ENTITIES = ['module', 'lesson', 'mission', 'gameSettings', 'term', 'instructorAccessCode', 'section', 'user', 'settings'];

const activityLogSchema = new Schema(
  {
    entityType: { type: String, enum: ACTIVITY_ENTITIES, required: true },
    entityId: { type: Schema.Types.ObjectId, default: null },
    entityTitle: { type: String, default: '' },
    action: { type: String, required: true },
    actorId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    actorName: { type: String, default: 'System' },
    actorRole: { type: String, default: 'system' },
    at: { type: Date, default: Date.now },
    summary: { type: String, default: '' },
    changedFields: { type: [String], default: [] },
    // Small structured details (for example a setting's old and new value). Never content or answers.
    details: { type: Schema.Types.Mixed, default: undefined },
  },
  { collection: 'activityLog' },
);
activityLogSchema.index({ at: -1 });
activityLogSchema.index({ entityType: 1, entityId: 1, at: -1 });

export default mongoose.model('ActivityLog', activityLogSchema);
