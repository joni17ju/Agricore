import { Section, Term, User } from '../../models/index.js';
import { DEFAULT_TERM_NAME, schoolYearName } from '../../utils/terms.js';

/**
 * What the school year install would do. Nothing is written here.
 * - the current term still named "Current term" gets the school year name
 * - sections with no school year get the current one
 * - active students with no enrolment date get their account's creation date
 * - a unique index on the section name alone (if any) is listed to be dropped,
 *   so the same name can be used again in a new school year
 */
export async function planSchoolYear(env = process.env) {
  const current = await Term.findOne({ isCurrent: true }).lean();
  if (!current) return { current: null, rename: null, sections: [], students: [], dropIndexes: [] };
  const rename = current.name === DEFAULT_TERM_NAME ? { from: current.name, to: schoolYearName(new Date(), env) } : null;
  const sections = await Section.find({ $or: [{ termId: { $exists: false } }, { termId: null }] }).select('_id sectionName').lean();
  const students = await User.find({ role: 'student', status: 'active', $or: [{ enrolledAt: { $exists: false } }, { enrolledAt: null }] }).select('_id createdAt').lean();
  const indexes = await Section.collection.indexes().catch(() => []);
  const dropIndexes = indexes
    .filter((ix) => ix.unique && Object.keys(ix.key).length === 1 && ix.key.sectionName)
    .map((ix) => ({ name: ix.name, key: ix.key, unique: true, ...(ix.collation ? { collation: ix.collation } : {}) }));
  return {
    current,
    rename,
    sections: sections.map((s) => ({ _id: s._id, sectionName: s.sectionName })),
    students: students.map((s) => ({ _id: s._id, enrolledAt: s.createdAt ?? null })).filter((s) => s.enrolledAt),
    dropIndexes,
  };
}

export const hasChanges = (plan) => Boolean(plan.current && (plan.rename || plan.sections.length || plan.students.length || plan.dropIndexes.length));

/** Applies a plan. Each write only touches what is still as planned, so a second run changes nothing. */
export async function applySchoolYear(plan) {
  const done = { renamed: false, sections: 0, students: 0, droppedIndexes: [] };
  if (!plan.current) return done;
  if (plan.rename) {
    const clash = await Term.exists({ name: plan.rename.to, _id: { $ne: plan.current._id } });
    if (!clash) {
      const r = await Term.updateOne({ _id: plan.current._id, name: plan.rename.from }, { $set: { name: plan.rename.to } });
      done.renamed = r.modifiedCount === 1;
    }
  }
  if (plan.sections.length) {
    const r = await Section.collection.updateMany(
      { _id: { $in: plan.sections.map((s) => s._id) }, $or: [{ termId: { $exists: false } }, { termId: null }] },
      { $set: { termId: plan.current._id } },
    );
    done.sections = r.modifiedCount;
  }
  for (const s of plan.students) {
    const r = await User.collection.updateOne({ _id: s._id, $or: [{ enrolledAt: { $exists: false } }, { enrolledAt: null }] }, { $set: { enrolledAt: s.enrolledAt } });
    done.students += r.modifiedCount;
  }
  for (const ix of plan.dropIndexes) {
    await Section.collection.dropIndex(ix.name);
    done.droppedIndexes.push(ix.name);
  }
  await Section.createIndexes();
  return done;
}

/** Undoes an install from its backup. Only values the install wrote are changed back. */
export async function restoreSchoolYear(backup) {
  const done = { renamed: false, sections: 0, students: 0, indexes: 0 };
  if (backup.rename && backup.termId) {
    const r = await Term.updateOne({ _id: backup.termId, name: backup.rename.to }, { $set: { name: backup.rename.from } });
    done.renamed = r.modifiedCount === 1;
  }
  if (backup.sections?.length && backup.termId) {
    const r = await Section.collection.updateMany({ _id: { $in: backup.sections.map((s) => s._id) }, termId: backup.termId }, { $set: { termId: null } });
    done.sections = r.modifiedCount;
  }
  for (const s of backup.students ?? []) {
    const r = await User.collection.updateOne({ _id: s._id, enrolledAt: s.enrolledAt }, { $set: { enrolledAt: null } });
    done.students += r.modifiedCount;
  }
  for (const ix of backup.dropIndexes ?? []) {
    const { name, key, ...options } = ix;
    await Section.collection.createIndex(key, { name, ...options });
    done.indexes += 1;
  }
  return done;
}
