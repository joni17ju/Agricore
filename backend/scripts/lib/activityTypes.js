/**
 * The suggested Activity practice of each lesson as a private DRAFT
 * (scripts/suggest-activity-types.js). Only `fourAsDraft` is written: what
 * students see, the saved versions and their progress never change.
 */
import { Lesson, Module } from '../../models/index.js';
import { ACTIVITIES, TYPE_NAMES, TYPE_TEXTS } from '../../content/activity-types.js';
import { hasEvidence, plainText, STEP_INTROS } from '../../content/four-as/helpers.js';
import { currentVersionNumber } from '../../utils/contentHistory.js';
import { cleanFourAs } from '../../utils/fourAs.js';
import { normalizeLessonTheme } from '../../constants/lessonThemes.js';

export const REVIEW_NOTE = 'Suggested by system, please review.';

const INTROS = new Set([STEP_INTROS.activity, ...Object.values(TYPE_TEXTS).map((t) => t.intro)].map(plainText));
const sameCards = (stage, item) => stage?.game?.gameType === item.type
  && stage.questions?.length === item.questions.length
  && stage.questions.every((q, i) => q.id === item.questions[i].id && q.prompt === item.questions[i].prompt);

/** The Activity step of the suggestion. A teacher's own opening text stays. */
export function activityOf(item, current = {}) {
  const texts = TYPE_TEXTS[item.type];
  const own = plainText(current.contentBody);
  return {
    contentBody: own && !INTROS.has(own) ? current.contentBody : `<p>${texts.intro}</p>`,
    questions: item.questions,
    game: { gameType: item.type, title: texts.title, instructions: '', settings: { attempts: 0, shuffle: false, hints: true } },
  };
}

/** What would change, without writing anything. */
export async function planActivityTypes() {
  const plan = { rows: [], done: [], skipped: [] };
  for (const item of ACTIVITIES) {
    const where = `Module ${item.module}, lesson ${item.lesson} "${item.title}"`;
    const skip = (reason) => plan.skipped.push({ where, reason });
    const module = await Module.findOne({ moduleNumber: item.module, isArchived: { $ne: true } }).select('_id').lean();
    const lesson = module && await Lesson.findOne({ moduleId: module._id, lessonNumber: item.lesson, isArchived: { $ne: true } }).lean();
    if (!lesson) { skip('lesson not found'); continue; }
    if (lesson.title.trim() !== item.title) { skip(`the title in the database is "${lesson.title}"`); continue; }
    if (lesson.contentFormat !== 'four-a' || !Array.isArray(lesson.fourAs?.activity?.questions)) { skip("not in the 4 A's card format"); continue; }
    if (sameCards(lesson.fourAs.activity, item)) { plan.done.push({ where, state: 'already published' }); continue; }
    if (lesson.fourAsDraft) {
      if (lesson.fourAsDraft.reviewNote === REVIEW_NOTE || sameCards(lesson.fourAsDraft.fourAs?.activity, item)) plan.done.push({ where, state: 'the draft is waiting for review' });
      else skip('an instructor has an open draft; publish or discard it first');
      continue;
    }
    // Every item must still be in the lesson text students read.
    const plain = plainText(lesson.fourAs.abstraction?.contentBody);
    const lost = item.questions.flatMap((q) => q.answerEvidence.split('\n')).filter((quote) => !hasEvidence(plain, quote));
    if (lost.length) { skip(`the lesson text changed; not found: "${lost[0]}"`); continue; }
    const fourAs = { ...lesson.fourAs, activity: { ...lesson.fourAs.activity, ...activityOf(item, lesson.fourAs.activity) } };
    cleanFourAs(fourAs); // must be ready to publish
    plan.rows.push({
      where,
      type: TYPE_NAMES[item.type],
      lessonId: lesson._id,
      draft: {
        title: lesson.title,
        theme: normalizeLessonTheme(lesson.theme),
        mediaAssets: lesson.mediaAssets ?? [],
        fourAs,
        baseVersion: await currentVersionNumber('lesson', lesson._id),
        revision: 0,
        updatedAt: new Date(),
        updatedBy: null,
        reviewNote: REVIEW_NOTE,
      },
    });
  }
  return plan;
}

/** Writes the drafts. A lesson that got a draft in the meantime is left alone. */
export async function applyActivityTypes(plan) {
  let made = 0;
  for (const row of plan.rows) {
    const result = await Lesson.updateOne({ _id: row.lessonId, fourAsDraft: null }, { $set: { fourAsDraft: row.draft } }, { timestamps: false, runValidators: true });
    made += result.modifiedCount;
  }
  return made;
}

/** Takes the suggested drafts out again, except those an instructor already worked on. */
export async function planRestore(backup) {
  const out = { remove: [], keep: [] };
  for (const { lessonId, where } of backup.created ?? []) {
    const lesson = await Lesson.findById(lessonId).select('fourAsDraft').lean();
    if (!lesson?.fourAsDraft) continue;
    const untouched = lesson.fourAsDraft.reviewNote === REVIEW_NOTE && lesson.fourAsDraft.revision === 0;
    out[untouched ? 'remove' : 'keep'].push({ lessonId, where });
  }
  return out;
}

export async function applyRestore(plan) {
  let count = 0;
  for (const { lessonId } of plan.remove) {
    const result = await Lesson.updateOne({ _id: lessonId, 'fourAsDraft.reviewNote': REVIEW_NOTE, 'fourAsDraft.revision': 0 }, { $unset: { fourAsDraft: 1 } }, { timestamps: false });
    count += result.modifiedCount;
  }
  return count;
}
