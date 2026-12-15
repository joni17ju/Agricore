import { Lesson, Mission } from '../models/index.js';

const isPublishedLesson = { isPublished: { $ne: false } };

export async function syllabusMissionCoverage(version) {
  const review = [];
  for (const item of version.mapping ?? []) {
    const included = new Set(item.lessonIds.map(String));
    const liveLessons = await Lesson.find({ moduleId: item.moduleId, ...isPublishedLesson })
      .select('_id title lessonNumber')
      .lean();
    const excluded = liveLessons.filter((lesson) => !included.has(String(lesson._id)));
    if (!excluded.length) continue;
    const counts = await Mission.aggregate([
      { $match: { lessonId: { $in: excluded.map((lesson) => lesson._id) }, isPublished: { $ne: false }, isArchived: { $ne: true } } },
      { $group: { _id: '$lessonId', count: { $sum: 1 } } },
    ]);
    const countOf = new Map(counts.map((row) => [String(row._id), row.count]));
    const affected = excluded
      .map((lesson) => ({ lessonId: lesson._id, title: lesson.title, lessonNumber: lesson.lessonNumber, missionLevels: countOf.get(String(lesson._id)) ?? 0 }))
      .filter((lesson) => lesson.missionLevels > 0);
    if (affected.length) review.push({ moduleId: item.moduleId, lessons: affected });
  }
  return {
    excludedMissionLevels: review.reduce((sum, item) => sum + item.lessons.reduce((subtotal, lesson) => subtotal + lesson.missionLevels, 0), 0),
    affectedModules: review,
  };
}
