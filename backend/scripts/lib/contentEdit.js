import { User } from '../../models/index.js';

/**
 * Turns shared course content editing (modules, lessons, missions, themes) on
 * or off for one instructor. Returns what happened; changes nothing else.
 */
export async function setContentEdit(email, value) {
  const user = await User.findOne({ email: String(email ?? '').trim().toLowerCase(), role: 'instructor' }).select('firstName lastName canEditCourseContent').lean();
  if (!user) return { found: false };
  const before = user.canEditCourseContent !== false;
  if (before === value && user.canEditCourseContent !== undefined) return { found: true, changed: false, value, name: `${user.firstName} ${user.lastName}` };
  await User.updateOne({ _id: user._id }, { $set: { canEditCourseContent: value } });
  return { found: true, changed: before !== value, value, name: `${user.firstName} ${user.lastName}` };
}
