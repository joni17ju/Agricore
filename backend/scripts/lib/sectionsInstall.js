import bcrypt from 'bcryptjs';
import { SALT_ROUNDS } from '../../constants/auth.js';

/**
 * The plan and the writes of scripts/install-sections.js (kept here so tests
 * can run them on an in-memory database).
 *
 * - BSA 1-A, 1-B and 1-C are made when no section has that name (case is
 *   ignored). A new one has no instructor: an instructor can claim it.
 * - Every section with no section password, or with the temporary one, gets
 *   the temporary password TEMPORARY_SECTION_PASSWORD (a bcrypt hash at the
 *   normal cost) and joinPasswordIsTemporary: true. This skips the usual
 *   6 character minimum on purpose: it is the school's shared starting
 *   password, and each instructor is asked to change it.
 * - A password an instructor chose is never touched; those sections are listed.
 * - A section that already has the temporary password is left as it is, so a
 *   second run has nothing to change.
 */
export const DEFAULT_SECTIONS = Object.freeze(['BSA 1-A', 'BSA 1-B', 'BSA 1-C']);
export const TEMPORARY_SECTION_PASSWORD = '1234';

const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

/** What would change: { create: [name], temporary: [{ _id, sectionName, reason }], kept: [{ _id, sectionName }], already: [...] }. */
export async function planSections(Section, names = DEFAULT_SECTIONS) {
  const sections = await Section.find({}).select('+joinPasswordHash').sort({ sectionName: 1 }).lean();
  const create = names.filter((name) => !sections.some((s) => same(s.sectionName, name)));
  const temporary = [];
  const kept = [];
  const already = [];
  for (const s of sections) {
    const row = { _id: s._id, sectionName: s.sectionName };
    if (!s.joinPasswordHash || !s.joinPasswordSetAt) temporary.push({ ...row, reason: 'no section password' });
    else if (!s.joinPasswordIsTemporary) kept.push(row);
    else if (await bcrypt.compare(TEMPORARY_SECTION_PASSWORD, s.joinPasswordHash)) already.push(row);
    else temporary.push({ ...row, reason: 'temporary password to reset' });
  }
  return { create, temporary, kept, already, sections };
}

export const planIsEmpty = (plan) => plan.create.length === 0 && plan.temporary.length === 0;

/** The fields of the temporary password. */
export async function temporaryPasswordFields() {
  return {
    joinPasswordHash: await bcrypt.hash(TEMPORARY_SECTION_PASSWORD, SALT_ROUNDS),
    joinPasswordSetAt: new Date(),
    joinPasswordUpdatedBy: null,
    joinPasswordIsTemporary: true,
  };
}

/** Writes the plan. Returns the ids of the sections it made (for --restore). */
export async function applySections(Section, plan) {
  const created = [];
  for (const name of plan.create) {
    const [section] = await Section.create([{ sectionName: name, instructorId: null, ...(await temporaryPasswordFields()) }]);
    created.push(section._id);
  }
  for (const row of plan.temporary) {
    // Only while it still has no password of the instructor's own (nothing changed meanwhile).
    await Section.updateOne(
      { _id: row._id, $or: [{ joinPasswordHash: null }, { joinPasswordSetAt: null }, { joinPasswordIsTemporary: true }] },
      { $set: await temporaryPasswordFields() },
    );
  }
  return created;
}

/**
 * Puts the sections back as in a backup: each section's password fields and
 * instructor; sections the install made are removed when nobody uses them.
 * Returns lines to print.
 */
export async function restoreSections({ Section, User }, backup, { apply }) {
  const lines = [];
  for (const s of backup.sections ?? []) {
    const now = await Section.findById(s._id).lean();
    if (!now) {
      lines.push(`skip ${s.sectionName}: it is not in the database any more`);
      continue;
    }
    lines.push(`${apply ? 'restored' : 'would restore'} ${s.sectionName}`);
    if (apply) {
      await Section.updateOne({ _id: s._id }, {
        $set: {
          joinPasswordHash: s.joinPasswordHash ?? null,
          joinPasswordSetAt: s.joinPasswordSetAt ? new Date(s.joinPasswordSetAt) : null,
          joinPasswordUpdatedBy: s.joinPasswordUpdatedBy ?? null,
          joinPasswordIsTemporary: Boolean(s.joinPasswordIsTemporary),
          instructorId: s.instructorId ?? null,
        },
      });
    }
  }
  for (const id of backup.created ?? []) {
    const section = await Section.findById(id).lean();
    if (!section) continue;
    const used = await User.countDocuments({ $or: [{ sectionId: id }, { assignedSectionIds: id }] });
    if (used || section.instructorId) {
      lines.push(`kept ${section.sectionName}: it is in use now (students or an instructor)`);
      continue;
    }
    lines.push(`${apply ? 'removed' : 'would remove'} ${section.sectionName} (made by the install)`);
    if (apply) await Section.deleteOne({ _id: id, instructorId: null });
  }
  return lines;
}
