import { Section, User } from '../models/index.js';

/**
 * Removes teacher accounts that never typed their email code, 7 days after
 * they registered, with any section of theirs that never opened (a section
 * is only made once the code is typed, so normally there is none). Accounts
 * from before the email check (no registeredAt) are never removed here.
 */
export const UNVERIFIED_TTL_DAYS = 7;
export const UNVERIFIED_TTL_HOURS = UNVERIFIED_TTL_DAYS * 24;

export async function removeStaleUnverifiedTeachers(now = new Date()) {
  const cutoff = new Date(now.getTime() - UNVERIFIED_TTL_HOURS * 60 * 60 * 1000);
  const stale = await User.find({
    role: 'instructor',
    status: 'pending',
    emailVerified: false,
    'emailVerification.registeredAt': { $lte: cutoff },
  }).select('_id').lean();
  if (!stale.length) return { users: 0, sections: 0 };
  const ids = stale.map((u) => u._id);
  const sections = await Section.deleteMany({ instructorId: { $in: ids }, joinPasswordSetAt: null });
  const users = await User.deleteMany({ _id: { $in: ids }, status: 'pending', emailVerified: false });
  return { users: users.deletedCount, sections: sections.deletedCount };
}

/** Runs the cleanup now and then every hour (never keeps the process alive). */
export function startUnverifiedCleanup({ everyMs = 60 * 60 * 1000 } = {}) {
  const run = () => removeStaleUnverifiedTeachers()
    .then((r) => { if (r.users) console.log(`[email-check] removed ${r.users} unconfirmed teacher account(s) older than ${UNVERIFIED_TTL_DAYS} days`); })
    .catch((error) => console.warn('[email-check] cleanup failed:', error.message));
  run();
  const timer = setInterval(run, everyMs);
  timer.unref?.();
  return timer;
}
