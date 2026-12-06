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
    isSeedData: { type: Boolean, default: false },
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

export default mongoose.model('Section', sectionSchema);
