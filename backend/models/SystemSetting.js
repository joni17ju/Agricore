import mongoose from 'mongoose';

const { Schema } = mongoose;

/**
 * School wide settings, one document with _id "system". Only an admin changes it.
 *   registrationOpen: false stops new student and instructor sign ups.
 *   autoApproveStudents: the default for sections made from now on.
 *   requireSectionPassword: the default for sections made from now on.
 */
const systemSettingSchema = new Schema(
  {
    _id: { type: String, default: 'system' },
    registrationOpen: { type: Boolean, default: true },
    autoApproveStudents: { type: Boolean, default: false },
    requireSectionPassword: { type: Boolean, default: true },
    requireInstructorApproval: { type: Boolean, default: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { collection: 'systemSettings', timestamps: true },
);

export default mongoose.model('SystemSetting', systemSettingSchema);
