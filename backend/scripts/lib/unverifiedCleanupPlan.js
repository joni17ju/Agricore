/**
 * The work of scripts/cleanup-unverified-instructors.js: which sign ups never
 * typed their email code, how to remove them, and how to put them back.
 */
import { Section, User } from '../../models/index.js';
import { UNVERIFIED_TTL_DAYS } from '../../utils/unverifiedCleanup.js';

/** Full stored records, so a backup can put them back exactly. */
export async function planUnverifiedCleanup(now = new Date()) {
  const cutoff = new Date(now.getTime() - UNVERIFIED_TTL_DAYS * 24 * 60 * 60 * 1000);
  const users = await User.collection.find({
    role: 'instructor',
    status: 'pending',
    emailVerified: false,
    'emailVerification.registeredAt': { $lte: cutoff },
  }).toArray();
  const sections = users.length
    ? await Section.collection.find({ instructorId: { $in: users.map((u) => u._id) }, joinPasswordSetAt: null }).toArray()
    : [];
  return { users, sections };
}

export async function applyUnverifiedCleanup({ users, sections }) {
  const removedSections = await Section.deleteMany({ _id: { $in: sections.map((s) => s._id) }, joinPasswordSetAt: null });
  const removedUsers = await User.deleteMany({ _id: { $in: users.map((u) => u._id) }, role: 'instructor', status: 'pending', emailVerified: false });
  return { users: removedUsers.deletedCount, sections: removedSections.deletedCount };
}

/** What a backup would put back: records that are gone and whose email has not been used again. */
export async function planRestore({ users = [], sections = [] }) {
  const back = { users: [], sections: [] };
  for (const user of users) {
    if (!(await User.collection.findOne({ $or: [{ _id: user._id }, { email: user.email }] }))) back.users.push(user);
  }
  for (const section of sections) {
    if (!(await Section.collection.findOne({ _id: section._id }))) back.sections.push(section);
  }
  return back;
}

export async function applyRestore({ users, sections }) {
  if (users.length) await User.collection.insertMany(users);
  if (sections.length) await Section.collection.insertMany(sections);
}
