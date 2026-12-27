import mongoose from 'mongoose';

const { Schema } = mongoose;

/**
 * Class sections (BSA 1-A, 1-B, 1-C). Enrolled students are found via users.sectionId.
 *
 * A section is "open" to new students only once it has a join password (like a
 * class join code). The password is stored only as a bcrypt hash, and the hash
 * is never read unless a query asks for it by name (select: false), so no list,
 * populate or export can send it to a browser. joinPasswordSetAt is what the
 * rest of the app uses to tell open from closed, so nothing else needs the hash.
 */
const sectionSchema = new Schema(
  {
    sectionName: { type: String, required: true, trim: true },
    instructorId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    joinPasswordHash: { type: String, default: null, select: false },
    joinPasswordSetAt: { type: Date, default: null },
    joinPasswordUpdatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    /*
     * True while the section uses the school's temporary password (1234, set
     * by scripts/install-sections.js). The instructor is asked to change it;
     * any password they choose clears it.
     */
    joinPasswordIsTemporary: { type: Boolean, default: false },
    /*
     * When true, a student who types the right section password is active at
     * once (no account request). Changed only by the section's instructor or
     * an instructor with course access (PUT /api/sections/:id/auto-approve).
     */
    autoApproveStudents: { type: Boolean, default: false },
    /*
     * When false, students join without the section password (the hash and its
     * settings are kept, so turning it on again needs no new password). A
     * missing value counts as true. PUT /api/sections/:id/require-password.
     */
    requireSectionPassword: { type: Boolean, default: true },
    /*
     * Set by the administrator (Manage sections > Edit section > Closed): no new
     * student can join, whatever the password. Missing means open.
     */
    closedAt: { type: Date, default: undefined },
    closedBy: { type: Schema.Types.ObjectId, ref: 'User', default: undefined },
    requirePasswordUpdatedAt: { type: Date, default: null },
    requirePasswordUpdatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    autoApproveUpdatedAt: { type: Date, default: null },
    autoApproveUpdatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    isSeedData: { type: Boolean, default: false },
    // The school year (a "term") this section belongs to. New sections get the current one.
    termId: { type: Schema.Types.ObjectId, ref: 'Term', default: null },
  },
  {
    collection: 'sections',
    timestamps: true,
    // Belt and braces: even a document loaded with the hash never serialises it.
    toJSON: { transform: (_doc, ret) => { delete ret.joinPasswordHash; return ret; } },
    toObject: { transform: (_doc, ret) => { delete ret.joinPasswordHash; return ret; } },
  },
);

/*
 * A new section must be created with a join password (the controllers hash it
 * first). Sections that existed before join passwords stay valid without one:
 * they are simply closed to new students until their instructor sets one.
 */
sectionSchema.pre('validate', function requireJoinPassword() {
  if (this.isNew && !this.joinPasswordHash) {
    this.invalidate('joinPasswordHash', 'A new section needs a section password.');
  }
});

/*
 * Every new section, from any path (instructors, install scripts),
 * belongs to the current school year unless one is given.
 */
sectionSchema.pre('validate', async function setSchoolYear() {
  if (!this.isNew || this.termId) return;
  const Term = mongoose.models.Term;
  const current = Term ? await Term.findOne({ isCurrent: true }).select('_id').lean() : null;
  if (current) this.termId = current._id;
});

sectionSchema.index({ termId: 1, sectionName: 1 });

export default mongoose.model('Section', sectionSchema);
