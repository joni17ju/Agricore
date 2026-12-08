import { LessonVersion, ModuleVersion } from '../../models/index.js';
import { withArchived } from '../../models/archivable.js';
import { baselineIfMissing } from '../../utils/contentHistory.js';

/**
 * The plan and the writes for scripts/install-history.js. Version 1
 * (isOriginal, "baseline") is made from the CURRENT content of every module
 * and lesson that has no version yet, with one log entry each, shown as
 * "System". No module or lesson is changed.
 */
export async function planHistory({ Module, Lesson }) {
  const modules = await Module.find().setOptions(withArchived).select('_id title').lean();
  const lessons = await Lesson.find().setOptions(withArchived).select('_id title').lean();
  const haveM = new Set((await ModuleVersion.distinct('moduleId')).map(String));
  const haveL = new Set((await LessonVersion.distinct('lessonId')).map(String));
  return {
    modules: modules.filter((m) => !haveM.has(String(m._id))),
    lessons: lessons.filter((l) => !haveL.has(String(l._id))),
    totals: { modules: modules.length, lessons: lessons.length },
  };
}

export async function applyHistory({ Module, Lesson }, plan) {
  let made = 0;
  for (const m of plan.modules) {
    const full = await Module.findOne({ _id: m._id }).setOptions(withArchived).lean();
    if (full && (await baselineIfMissing('module', full))) made += 1;
  }
  for (const l of plan.lessons) {
    const full = await Lesson.findOne({ _id: l._id }).setOptions(withArchived).lean();
    if (full && (await baselineIfMissing('lesson', full))) made += 1;
  }
  return made;
}
