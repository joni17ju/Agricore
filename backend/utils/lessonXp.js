import { Progress } from '../models/index.js';
import { BADGES_BY_CODE } from '../constants/badges.js';
import { notifyBadgesEarned } from './notify.js';

/**
 * Lesson XP for the 4 A's steps. Each step pays once per student per lesson,
 * and the whole lesson can never pay more than LESSON_XP_CAP. Mission XP is a
 * separate total (MissionAttempt.xpEarned) and stays much larger.
 */
export const LESSON_STEP_XP = Object.freeze({
  activity: 5,
  analysis: 10,
  abstraction: 5,
  application: 10,
  bonus: 10,
});
export const LESSON_XP_CAP = 40;
export const LESSON_STEPS = Object.freeze(['activity', 'analysis', 'abstraction', 'application']);

/** Makes sure the student's progress row exists, without changing its status. */
async function ensureRow(studentId, lessonId) {
  try {
    await Progress.updateOne(
      { studentId, lessonId },
      { $setOnInsert: { status: 'in-progress', fourAXp: 0 } },
      { upsert: true },
    );
  } catch (error) {
    // Two requests at once: the other one created the row.
    if (error?.code !== 11000) throw error;
  }
}

/**
 * Pays one step once. The filter only matches a row that does not hold the
 * step yet and has room under the cap, so a repeated or concurrent request
 * changes nothing. Returns the XP paid (0 when already paid).
 */
async function payStep(studentId, lessonId, step) {
  const xp = LESSON_STEP_XP[step];
  const result = await Progress.updateOne(
    { studentId, lessonId, fourAStages: { $ne: step }, fourAXp: { $lte: LESSON_XP_CAP - xp } },
    { $addToSet: { fourAStages: step }, $inc: { fourAXp: xp } },
  );
  return result.modifiedCount === 1 ? xp : 0;
}

/** Records that a question was answered correctly. */
export async function recordCorrectAnswer(studentId, lessonId, stage, questionId) {
  await ensureRow(studentId, lessonId);
  await Progress.updateOne({ studentId, lessonId }, { $addToSet: { fourACorrect: `${stage}:${questionId}` } });
}

/**
 * Finishes a step when its conditions are met, then the bonus when all four
 * are done. student is the full user (for the badge notification).
 * @returns {{ xpAwarded: number, stepDone: boolean, lessonDone: boolean, badge: object|null, progress: object }}
 */
export async function completeStep({ student, lessonId, step, questionIds = null }) {
  const studentId = student._id;
  await ensureRow(studentId, lessonId);
  let row = await Progress.findOne({ studentId, lessonId }).lean();
  if (questionIds) {
    const correct = new Set(row.fourACorrect ?? []);
    const ready = questionIds.every((id) => correct.has(`${step}:${id}`));
    if (!ready) return { xpAwarded: 0, stepDone: (row.fourAStages ?? []).includes(step), lessonDone: false, badge: null, progress: progressOf(row) };
  }
  let xpAwarded = await payStep(studentId, lessonId, step);
  row = await Progress.findOne({ studentId, lessonId }).lean();
  const done = new Set(row.fourAStages ?? []);
  let badge = null;
  if (LESSON_STEPS.every((key) => done.has(key)) && !done.has('bonus')) {
    const bonus = await payStep(studentId, lessonId, 'bonus');
    xpAwarded += bonus;
    if (bonus) {
      const stamped = await Progress.updateOne({ studentId, lessonId, fourABadgeAt: null }, { $set: { fourABadgeAt: new Date() } });
      if (stamped.modifiedCount === 1) {
        badge = BADGES_BY_CODE.LESSON_COMPLETE ?? null;
        if (badge) await notifyBadgesEarned(student, [badge]).catch(() => {});
      }
    }
    row = await Progress.findOne({ studentId, lessonId }).lean();
  }
  return {
    xpAwarded,
    stepDone: (row.fourAStages ?? []).includes(step),
    lessonDone: (row.fourAStages ?? []).includes('bonus'),
    badge,
    progress: progressOf(row),
  };
}

/** What the student page needs: finished steps, correct question keys, lesson XP. Never answer keys. */
export function progressOf(row) {
  return {
    stages: (row?.fourAStages ?? []).filter((step) => step !== 'bonus'),
    correct: row?.fourACorrect ?? [],
    xp: row?.fourAXp ?? 0,
    lessonDone: (row?.fourAStages ?? []).includes('bonus'),
    badgeAt: row?.fourABadgeAt ?? null,
  };
}
