import Lesson from '../models/Lesson.js';
import Mission from '../models/Mission.js';
import Module from '../models/Module.js';
import { BADGES } from '../constants/badges.js';

const PUBLISHED = { isPublished: { $ne: false } };

/**
 * The three numbers on the home page, counted from the data (archived items are
 * hidden by the models): the course modules that are not archived, published mission levels in
 * those modules, and the badges a student can earn. Counts only, no names.
 */
export async function publicStats() {
  const modules = await Module.find().select('_id').lean();
  const lessons = await Lesson.find({ ...PUBLISHED, moduleId: { $in: modules.map((m) => m._id) } }).select('_id').lean();
  const missionLevels = await Mission.countDocuments({ ...PUBLISHED, lessonId: { $in: lessons.map((l) => l._id) } });
  return { modules: modules.length, missionLevels, badges: BADGES.length };
}
