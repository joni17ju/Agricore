import mongoose from 'mongoose';

const { Schema } = mongoose;

/**
 * A section password hash and the email code state must never leave the
 * server, even if a query asks for them.
 */
function stripTeacherSecret(ret) {
  if (ret?.teacherRequest) delete ret.teacherRequest.joinPasswordHash;
  if (ret) delete ret.emailVerification;
  return ret;
}

/**
 * Accounts for all three roles. Nothing derived is stored here: totalXP,
 * level, streak and rank are all computed from missionAttempts at query time.
 */
const userSchema = new Schema(
  {
    // Two account types only. The administrator role was removed once the
    // programme head took over those duties as an instructor.
    role: { type: String, enum: ['student', 'instructor'], required: true },
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    // Replaced with a real bcrypt hash in Phase 4; seeded rows carry a placeholder.
    passwordHash: { type: String, required: true },
    /**
     * Whether the password (checked at the last successful sign-in, the only
     * time it is known) would fail today's password rules. Only used to show
     * a friendly "make your password stronger" tip; nobody is forced to change.
     */
    passwordIsWeak: { type: Boolean, default: undefined },
    schoolId: { type: String, default: null },
    // Students belong to one section; instructors are assigned many.
    sectionId: { type: Schema.Types.ObjectId, ref: 'Section', default: null },
    // When an instructor approved the student into their section (the start of their batch).
    enrolledAt: { type: Date, default: null },
    assignedSectionIds: [{ type: Schema.Types.ObjectId, ref: 'Section' }],
    status: { type: String, enum: ['active', 'inactive', 'pending'], default: 'active' },
    earnedBadges: [{ _id: false, code: { type: String, required: true }, earnedAt: { type: Date, required: true } }],
    // Set only once the user uploads a picture (a data URL in the prototype).
    avatarUrl: { type: String, default: null },
    /*
     * In-flight password reset. Embedded rather than given its own collection
     * so the seven-collection schema stays as it is: at most one reset can be
     * open per account, so there is nothing here a subdocument cannot hold.
     *
     * codeHash is a SHA-256 of the six digits, never the digits themselves, so
     * a dump of this collection hands an attacker nothing usable. The counters
     * drive rate limiting and live in the database rather than in process
     * memory, so the limits survive a restart.
     */
    passwordReset: {
      type: new Schema(
        {
          codeHash: { type: String, default: null },
          expiresAt: { type: Date, default: null },
          // Wrong guesses against the code currently outstanding.
          attemptCount: { type: Number, default: 0 },
          // Codes sent inside the current rate-limit window.
          requestCount: { type: Number, default: 0 },
          windowStartedAt: { type: Date, default: null },
          // Set when the code is accepted. The new password is taken only
          // while this is present and the reset has not expired.
          verifiedAt: { type: Date, default: null },
        },
        { _id: false },
      ),
      default: null,
    },
    /*
     * Agreement to the Terms of Use and Privacy Notice, recorded at
     * registration. Optional: accounts created before the notice existed have
     * no value here and keep working unchanged. This is not research consent;
     * the study's Informed Consent Form is collected separately.
     */
    termsAcceptance: {
      type: new Schema(
        {
          accepted: { type: Boolean, default: false },
          acceptedAt: { type: Date, default: null },
          version: { type: String, default: null },
        },
        { _id: false },
      ),
      default: undefined,
    },
    /*
     * Instructor email check. A teacher who registers gets a 6-digit code by
     * email and is "pending" with emailVerified false until they type it.
     * A missing value means verified (every account made before this check).
     */
    emailVerified: { type: Boolean, default: undefined },
    /*
     * May this instructor edit the shared course content (modules, lessons,
     * missions, themes)? A missing value means yes (instructors made before
     * this flag). New teachers get INSTRUCTOR_DEFAULT_CONTENT_EDIT (default
     * false). Changed only with scripts/set-content-edit.js.
     */
    canEditCourseContent: { type: Boolean, default: undefined },
    /*
     * The course administrator (an instructor). Missing means no. Admins can
     * edit course content, see the history and activity log, change game
     * settings for any section and start a new term. Set only with
     * scripts/set-admin.js.
     */
    isAdmin: { type: Boolean, default: undefined },
    /*
     * The outstanding email code: only its SHA-256 hash, never the code. Not
     * read unless asked for by name, and removed from every JSON answer.
     */
    emailVerification: {
      type: new Schema(
        {
          codeHash: { type: String, default: null },
          expiresAt: { type: Date, default: null },
          attemptCount: { type: Number, default: 0 },
          sendCount: { type: Number, default: 0 },
          windowStartedAt: { type: Date, default: null },
          lastSentAt: { type: Date, default: null },
          verifiedAt: { type: Date, default: null },
          // When the teacher registered: unverified accounts are removed 24 hours later.
          registeredAt: { type: Date, default: null },
        },
        { _id: false },
      ),
      default: undefined,
      select: false,
    },
    /*
     * A teacher's request made on the register page: the name of their first
     * section and its password. The account waits as "pending" until the
     * teacher types the code sent to their email; the first section is made
     * from this at that moment (utils/teacherRequest.js). The section password is kept
     * only as a bcrypt hash, never read unless asked for by name, and removed
     * from every JSON answer.
     */
    teacherRequest: {
      type: new Schema(
        {
          sectionName: { type: String, default: null },
          joinPasswordHash: { type: String, default: null, select: false },
          requestedAt: { type: Date, default: null },
          // Set when the first section already exists with no instructor: approving claims it.
          claimSectionId: { type: Schema.Types.ObjectId, ref: 'Section', default: null },
        },
        { _id: false },
      ),
      default: undefined,
    },
    /*
     * The "your account is approved" email, sent once when a student goes from
     * pending to active (utils/approvalEmail.js). Once sent it is never sent again.
     */
    approvalEmailSentAt: { type: Date, default: null },
    approvalEmailStatus: { type: String, enum: ['sending', 'sent', 'failed', null], default: null },
    isSeedData: { type: Boolean, default: false },
  },
  {
    collection: 'users',
    timestamps: true,
    toJSON: { transform: (_doc, ret) => stripTeacherSecret(ret) },
    toObject: { transform: (_doc, ret) => stripTeacherSecret(ret) },
  },
);

/*
 * School IDs are unique, but only where one exists. A plain unique index would
 * treat every null as the same value and reject the second account without an
 * ID — instructors and admins may legitimately have none. The partial filter
 * constrains real strings only.
 */
// The leaderboard and roster read a section's active students.
userSchema.index({ sectionId: 1, role: 1, status: 1 });

userSchema.index(
  { schoolId: 1 },
  { unique: true, partialFilterExpression: { schoolId: { $type: 'string' } } },
);

export default mongoose.model('User', userSchema);
