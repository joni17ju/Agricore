import { randomInt } from 'node:crypto';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { SALT_ROUNDS } from '../constants/auth.js';
import { ActivityLog, InstructorAccessCode } from '../models/index.js';

export const INSTRUCTOR_ACCESS_CODE_LENGTH = 8;
export const INSTRUCTOR_ACCESS_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const INSTRUCTOR_ACCESS_CODE_CLOSED = 'Instructor registration is closed until a code is set';
export const INSTRUCTOR_ACCESS_CODE_INVALID = 'The instructor access code is missing or incorrect.';

export function generateInstructorAccessCode(random = randomInt) {
  let code = '';
  for (let index = 0; index < INSTRUCTOR_ACCESS_CODE_LENGTH; index += 1) {
    code += INSTRUCTOR_ACCESS_CODE_ALPHABET[random(INSTRUCTOR_ACCESS_CODE_ALPHABET.length)];
  }
  return code;
}

export async function verifyInstructorAccessCode(code, record) {
  if (!record?.hash) return false;
  const candidate = String(code ?? '');
  const validFormat = new RegExp(`^[${INSTRUCTOR_ACCESS_CODE_ALPHABET}]{${INSTRUCTOR_ACCESS_CODE_LENGTH}}$`).test(candidate);
  const matches = await bcrypt.compare(validFormat ? candidate : '', record.hash);
  return validFormat && matches;
}

/** Validates inside a caller transaction and writes a fence shared with rotation. */
export async function validateAndFenceInstructorAccessCode(code, session) {
  const record = await InstructorAccessCode.findById('active').select('+hash revision').session(session).lean();
  if (!record) return 'missing';
  if (!(await verifyInstructorAccessCode(code, record))) return 'invalid';
  const revisionFilter = record.revision === undefined || record.revision === null
    ? { $or: [{ revision: { $exists: false } }, { revision: 0 }] }
    : { revision: record.revision };
  const result = await InstructorAccessCode.updateOne(
    { _id: 'active', hash: record.hash, ...revisionFilter },
    { $inc: { revision: 1 } },
    { session },
  );
  return result.modifiedCount === 1 ? 'valid' : 'invalid';
}

/** Creates the first code or reports that setup has already been completed. */
export async function setInitialInstructorAccessCode() {
  const session = await mongoose.startSession();
  let result = { created: false };
  try {
    await session.withTransaction(async () => {
      if (await InstructorAccessCode.exists({ _id: 'active' }).session(session)) return;
      const code = generateInstructorAccessCode();
      const hash = await bcrypt.hash(code, SALT_ROUNDS);
      await InstructorAccessCode.create([{ _id: 'active', hash, revision: 0, createdBy: 'Setup script', rotatedAt: null }], { session });
      await ActivityLog.create([{
        entityType: 'instructorAccessCode',
        entityTitle: 'Instructor access code',
        action: 'create',
        actorName: 'Setup script',
        actorRole: 'system',
        summary: 'Created the instructor access code.',
        changedFields: ['instructorAccessCode'],
      }], { session });
      result = { created: true, code };
    });
    return result;
  } catch (error) {
    if (error?.code === 11000) return { created: false };
    throw error;
  } finally {
    await session.endSession();
  }
}

/** Rotates the singleton and returns plaintext only to the immediate caller. */
export async function rotateInstructorAccessCode(actor) {
  const code = generateInstructorAccessCode();
  const hash = await bcrypt.hash(code, SALT_ROUNDS);
  const session = await mongoose.startSession();
  let record;
  try {
    await session.withTransaction(async () => {
      const previous = await InstructorAccessCode.findById('active').select('_id').session(session).lean();
      const now = new Date();
      record = await InstructorAccessCode.findOneAndUpdate(
        { _id: 'active' },
        {
          $set: {
            hash,
            createdBy: String(actor?.name ?? 'Instructor').slice(0, 160),
            rotatedAt: previous ? now : null,
            updatedAt: now,
          },
          $setOnInsert: { createdAt: now },
          $inc: { revision: 1 },
        },
        { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: false, projection: { _id: 1, createdBy: 1, updatedAt: 1, rotatedAt: 1 }, session },
      ).lean();

      await ActivityLog.create([{
        entityType: 'instructorAccessCode',
        entityTitle: 'Instructor access code',
        action: previous ? 'rotate' : 'create',
        actorId: actor?._id ?? null,
        actorName: actor?.name ?? 'Instructor',
        actorRole: actor?.role ?? 'instructor',
        at: now,
        summary: previous ? 'Rotated the instructor access code.' : 'Created the instructor access code.',
        changedFields: ['instructorAccessCode'],
      }], { session });
    });
  } finally {
    await session.endSession();
  }

  const { hash: _hash, ...safeRecord } = record;
  return { code, record: safeRecord };
}
