import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { SALT_ROUNDS } from '../constants/auth.js';
import { Section, User } from '../models/index.js';
import { httpError } from './http.js';
import { assertGoodPassword } from './passwordCheck.js';
import { assertGoodSectionPassword, sectionPasswordFields } from './sectionPassword.js';
import { sectionYearFilter } from './terms.js';
import { getSystemSettings } from './systemSettings.js';

const escapeRegex = (text) => String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const SECTION_NAME_MAX = 60;

/** A trimmed section name, or a 400. */
export function cleanSectionName(sectionName) {
  const name = String(sectionName ?? '').trim();
  if (!name) throw httpError(400, 'Type a section name.');
  if (name.length > SECTION_NAME_MAX) throw httpError(400, `Use at most ${SECTION_NAME_MAX} characters for the section name.`);
  return name;
}

/**
 * 409 when another section of the same school year (the current one unless
 * termId is given) already has this name (any letter case). A name used in an
 * earlier school year may be used again.
 */
export async function assertSectionNameFree(sectionName, ignoreId = null, termId = undefined) {
  const clash = await Section.findOne({
    sectionName: new RegExp(`^${escapeRegex(sectionName)}$`, 'i'),
    ...(await sectionYearFilter(termId)),
    ...(ignoreId ? { _id: { $ne: ignoreId } } : {}),
  }).select('_id');
  if (clash) throw httpError(409, 'A section with this name already exists.');
}

/**
 * Creates a section with its section password, linked to an instructor on both
 * sides (sections.instructorId and users.assignedSectionIds), the way existing
 * sections are linked. Every path that creates a section goes through here.
 */
export async function createSectionFor({ sectionName, joinPassword, instructorId = null, createdBy = null, session = null }) {
  const name = cleanSectionName(sectionName);
  assertGoodSectionPassword(joinPassword, name);
  await assertSectionNameFree(name);
  const defaults = await getSystemSettings();
  const [section] = await Section.create([{
    sectionName: name,
    instructorId,
    autoApproveStudents: defaults.autoApproveStudents,
    requireSectionPassword: defaults.requireSectionPassword,
    ...(await sectionPasswordFields(joinPassword, createdBy ?? instructorId)),
  }], session ? { session } : {});
  if (instructorId) await User.updateOne({ _id: instructorId }, { $addToSet: { assignedSectionIds: section._id } }, session ? { session } : {});
  return section;
}

/**
 * Creates an instructor together with their first section. Nothing is left
 * half made: no instructor without a section, no section without a password.
 *
 * Everything is checked before anything is written. Then, where the database
 * supports transactions (MongoDB Atlas), both are written in one; otherwise
 * (a single test server) they are written in turn and the instructor is
 * removed again if the section cannot be made.
 *
 * Who may become an instructor is unchanged: this is only called by the
 * school's own script (scripts/create-instructor.js) with database access, and
 * there is no public route for it.
 */
export async function createInstructorWithSection({ firstName, lastName, email, password, sectionName, sectionPassword }) {
  if (!String(firstName ?? '').trim() || !String(lastName ?? '').trim()) throw httpError(400, 'First and last name are required.');
  const normalisedEmail = String(email ?? '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalisedEmail)) throw httpError(400, 'Enter a valid email address.');
  assertGoodPassword(password, { firstName, lastName, email: normalisedEmail });
  const name = cleanSectionName(sectionName);
  assertGoodSectionPassword(sectionPassword, name);
  if (await User.findOne({ email: normalisedEmail }).select('_id')) throw httpError(409, 'That email address is already registered.');
  await assertSectionNameFree(name);

  const fields = {
    role: 'instructor',
    firstName: String(firstName).trim(),
    lastName: String(lastName).trim(),
    email: normalisedEmail,
    passwordHash: await bcrypt.hash(String(password), SALT_ROUNDS),
    schoolId: null,
    sectionId: null,
    assignedSectionIds: [],
    status: 'active',
    earnedBadges: [],
  };

  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      const [instructor] = await User.create([fields], { session });
      const section = await createSectionFor({ sectionName: name, joinPassword: sectionPassword, instructorId: instructor._id, session });
      result = { instructorId: instructor._id, sectionId: section._id };
    });
    return result;
  } catch (error) {
    // A standalone server has no transactions: fall back to create, then undo on failure.
    if (!/Transaction numbers are only allowed|replica set|retryable writes|IllegalOperation/i.test(String(error?.message))) throw error;
  } finally {
    await session.endSession();
  }

  const instructor = await User.create(fields);
  try {
    const section = await createSectionFor({ sectionName: name, joinPassword: sectionPassword, instructorId: instructor._id });
    return { instructorId: instructor._id, sectionId: section._id };
  } catch (error) {
    await User.deleteOne({ _id: instructor._id });
    await Section.deleteMany({ instructorId: instructor._id });
    throw error;
  }
}
