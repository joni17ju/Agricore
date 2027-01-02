import mongoose from 'mongoose';
import { normalizeLessonTheme } from '../constants/lessonThemes.js';
import { Lesson, LessonVersion, Mission, Progress, SyllabusVersion } from '../models/index.js';
import { ARCHIVED_NUMBER_BASE, EDITOR_SELECT, withArchived } from '../models/archivable.js';
import { withActorNames, withEditorNames } from '../utils/editorNames.js';

/** Staff (instructors) see who created and last edited an item; students never do. */
const isStaff = (user) => Boolean(user) && user.role !== 'student';
import { assertMayRestore, actorOf, assertNotOutdated, cleanChangeNote, currentVersionNumber, getVersion, lessonSnapshot, listVersions, logActivity, recordLessonChange } from '../utils/contentHistory.js';
import { findOr404, httpError, toObjectId } from '../utils/http.js';
import { sanitizeLessonHtml } from '../utils/lessonHtml.js';
import { checkVideoLink } from '../utils/videoCheck.js';
import { cleanMediaAssets, forViewer } from '../utils/lessonMedia.js';
import { withEditorAnswers } from '../utils/questionKinds.js';
import { hasPermission } from '../utils/permissions.js';
import { checkVideoCards, cleanFourAs, cleanFourAsDraft, emptyFourAs, evaluateFourAInteraction, fourAsChangeNeeds, evaluateFourAQuestion, FOUR_A_STAGES, QUESTION_STAGES } from '../utils/fourAs.js';
import { completeStep, progressOf, recordCorrectAnswer } from '../utils/lessonXp.js';
import { assertStudentLessonAccessible } from '../utils/studentCurriculum.js';
import { studentSyllabusScope } from '../utils/studentSyllabus.js';
import { withMatchOrders } from '../utils/matchOrder.js';
import { POSITION_STAGES } from '../utils/continueReading.js';

/**
 * Lesson content as it may be stored: a string, run through the same
 * allow-list the editor and the viewer use. The editor has already sanitised
 * what it sends, so for a normal save this changes nothing; it is here for
 * requests that did not come from the editor.
 */
function cleanContentBody(contentBody, step) {
  if (typeof contentBody !== 'string') throw httpError(400, 'contentBody must be a string.');
  checkVideoCards(contentBody, step);
  return sanitizeLessonHtml(contentBody);
}

/**
 * A lesson without its full text, for lists: the course map only shows the
 * first real paragraph, so that paragraph is sent as the whole body. The full
 * lesson (all text, media) comes from GET /lessons/:id when it is opened.
 */
const SUMMARY_PARAGRAPH = /<p[^>]*>(.*?)<\/p>/gs;
export function summarizeLesson(lesson) {
  const html = String(lesson.contentFormat === 'four-a'
    ? lesson.abstractionBody || (Array.isArray(lesson.fourAs?.activity?.questions) ? lesson.fourAs?.abstraction?.contentBody : null) || (lesson.fourAs?.activity?.contentBody ?? lesson.activityBody ?? lesson.contentBody ?? '')
    : lesson.contentBody ?? '');
  const paragraphs = [...html.matchAll(SUMMARY_PARAGRAPH)]
    .map((match) => match[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const text = paragraphs.find((p) => !p.endsWith(':')) ?? paragraphs[0] ?? html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  const { contentBody, activityBody, abstractionBody, mediaAssets, mediaCount, ...rest } = lesson;
  return {
    ...rest,
    contentBody: text ? `<p>${text.slice(0, 300)}</p>` : '',
    mediaAssets: [],
    mediaCount: mediaCount ?? (mediaAssets ?? []).length,
    isSummary: true,
  };
}

/** Enough of the start of a lesson to find its first paragraph. */
const OUTLINE_CHARS = 6000;

/**
 * Lesson outlines straight from the database: only the start of each lesson's
 * text leaves MongoDB, not the whole of it — about half the data and half the
 * time of reading every lesson in full. Used by the course lists and /dashboard.
 */
export async function listLessonOutlines(filter = {}) {
  const lessons = await Lesson.aggregate([
    { $match: { ...filter, isPublished: { $ne: false } } },
    { $sort: { moduleId: 1, lessonNumber: 1 } },
    {
      $project: {
        moduleId: 1,
        lessonNumber: 1,
        title: 1,
        isSeedData: 1,
        theme: { $ifNull: ['$theme', 'classic'] },
        createdAt: 1,
        updatedAt: 1,
        // The media list, and the video cards inside the lesson text.
        mediaCount: { $add: [
          { $size: { $ifNull: ['$mediaAssets', []] } },
          { $subtract: [{ $size: { $split: [{ $ifNull: [{ $cond: [{ $eq: ['$contentFormat', 'four-a'] }, '$fourAs.abstraction.contentBody', '$contentBody'] }, ''] }, 'data-card="true"'] } }, 1] },
        ] },
        contentBody: { $substrCP: [{ $ifNull: ['$contentBody', ''] }, 0, OUTLINE_CHARS] },
        contentFormat: { $ifNull: ['$contentFormat', 'legacy'] },
        activityBody: { $substrCP: [{ $ifNull: ['$fourAs.activity.contentBody', ''] }, 0, OUTLINE_CHARS] },
        // Question-card lessons: the summary comes from the Abstraction (the lesson's own text).
        abstractionBody: { $cond: [{ $isArray: '$fourAs.activity.questions' }, { $substrCP: [{ $ifNull: ['$fourAs.abstraction.contentBody', ''] }, 0, OUTLINE_CHARS] }, ''] },
      },
    },
  ]);
  return lessons.map(summarizeLesson);
}

/**
 * GET /api/lessons?moduleId=...&fields=summary
 *
 * `fields=summary` returns every lesson without its full text (see
 * summarizeLesson) — a fraction of the size, for the student course lists.
 * Without it the full lessons are returned, as before.
 */
export async function listLessons(req, res) {
  const filter = {};
  if (req.query.moduleId) filter.moduleId = toObjectId(req.query.moduleId, 'moduleId');
  if (!isStaff(req.user)) {
    filter.isPublished = { $ne: false };
    const syllabus = await studentSyllabusScope(req.user);
    if (syllabus) {
      if (req.query.moduleId && !syllabus.moduleIds.has(String(filter.moduleId))) return res.json([]);
      filter._id = { $in: [...syllabus.lessonIds] };
    }
  }
  if (req.query.fields === 'summary') {
    const outlineFilter = filter._id?.$in
      ? { ...filter, _id: { $in: filter._id.$in.map((id) => toObjectId(id, 'lessonId')) } }
      : filter;
    return res.json(await listLessonOutlines(outlineFilter));
  }
  const staff = isStaff(req.user);
  const found = await Lesson.find(filter).select(staff ? EDITOR_SELECT : '').sort({ moduleId: 1, lessonNumber: 1 }).lean();
  const lessons = staff ? await withEditorNames(found) : found;
  // Lessons saved before themes existed have no theme field: they read as Classic.
  // Students never receive empty figure slots, only figures with a picture or video.
  return res.json(lessons.map((lesson) => forViewer({ ...lesson, theme: normalizeLessonTheme(lesson.theme) }, req.user)));
}

/** GET /api/lessons/:id — students receive only the figures that have a picture or video. */
export async function getLesson(req, res) {
  if (!isStaff(req.user)) {
    const lesson = await Lesson.findOne({ _id: toObjectId(req.params.id, 'Lesson id'), isPublished: { $ne: false } });
    if (!lesson) throw httpError(404, 'Lesson not found.');
    const syllabus = await studentSyllabusScope(req.user);
    if (syllabus && !syllabus.lessonIds.has(String(lesson._id))) throw httpError(404, 'Lesson not found.');
    await assertStudentLessonAccessible(req.user, lesson._id);
    const view = forViewer(lesson, req.user);
    // A student's own 4 A's steps and lesson XP (no answer keys).
    if (req.user?.role === 'student' && lesson.contentFormat === 'four-a') {
      const row = await Progress.findOne({ studentId: req.user._id, lessonId: lesson._id }).lean();
      view.fourAProgress = progressOf(row);
      await withMatchOrders(view, req.user._id, lesson._id, row);
    }
    return res.json(view);
  }
  const lesson = await Lesson.findById(toObjectId(req.params.id, 'Lesson id')).select(EDITOR_SELECT).lean();
  if (!lesson) throw httpError(404, 'Lesson not found.');
  // studentCount: students with progress on this lesson (staff only), so the editor can say progress is kept.
  const [currentVersion, studentCount] = await Promise.all([currentVersionNumber('lesson', lesson._id), Progress.countDocuments({ lessonId: lesson._id })]);
  res.json(forViewer({ ...(await withEditorNames(lesson)), currentVersion, studentCount }, req.user));
}

/** POST /api/lessons — instructor CMS. Numbering continues from the module's last lesson. */
export async function createLesson(req, res) {
  const { moduleId, title, contentBody = '', mediaAssets = [], theme } = req.body ?? {};
  if (!title?.trim()) throw httpError(400, 'title is required.');
  const module = toObjectId(moduleId, 'moduleId');
  const last = await Lesson.findOne({ moduleId: module }).sort({ lessonNumber: -1 });
  const actor = actorOf(req.user);
  const lesson = await Lesson.create({
    moduleId: module,
    lessonNumber: (last?.lessonNumber ?? 0) + 1,
    title: title.trim(),
    contentBody: '',
    contentFormat: 'four-a',
    isPublished: false,
    createdBy: actor._id,
    createdByName: actor.name,
    updatedBy: actor._id,
    updatedByName: actor.name,
    fourAsDraft: {
      title: title.trim(),
      theme: normalizeLessonTheme(theme),
      mediaAssets: cleanMediaAssets(mediaAssets),
      fourAs: {
        ...emptyFourAs(),
        activity: { ...emptyFourAs().activity, contentBody: cleanContentBody(contentBody, 'activity') },
      },
      baseVersion: 0,
      revision: 0,
      updatedBy: req.user?._id ?? null,
    },
    mediaAssets: cleanMediaAssets(mediaAssets),
    theme: normalizeLessonTheme(theme),
  });
  res.status(201).json(withEditorAnswers(lesson));
}

async function saveDraftChange(lesson, draftFilter) {
  lesson.$where = { isArchived: { $ne: true }, ...draftFilter };
  try {
    await lesson.save();
  } catch (error) {
    if (error instanceof mongoose.Error.DocumentNotFoundError || error instanceof mongoose.Error.VersionError) {
      throw httpError(409, 'This 4 A’s draft changed in another editor. Reload it before saving.');
    }
    throw error;
  }
}

/** POST /api/lessons/:id/four-a-draft — creates a private draft without changing what students see. */
/** 403 when an instructor lacks the key (the administrator has every key). */
function denyWithout(user, key) {
  if (user?.role !== 'instructor' || hasPermission(user, key)) return;
  const error = httpError(403, key === 'content.games' ? 'Ask the program head for the permission to edit 4 A\u2019s practice types and settings.' : 'You do not have access to this. Ask the administrator.');
  error.code = 'permission_denied';
  error.permission = key;
  throw error;
}

export async function createFourADraft(req, res) {
  const lesson = await findOr404(Lesson, req.params.id, 'Lesson');
  if (lesson.fourAsDraft) return res.json(withEditorAnswers(lesson));
  // Turning an older lesson into the 4 A's format rewrites its content.
  if (lesson.contentFormat !== 'four-a') denyWithout(req.user, 'content.edit');
  lesson.fourAsDraft = {
    title: lesson.title,
    theme: normalizeLessonTheme(lesson.theme),
    mediaAssets: cleanMediaAssets(lesson.mediaAssets ?? []),
    // A lesson already in the 4 A's format starts its draft from what students see now.
    fourAs: lesson.contentFormat === 'four-a' && lesson.fourAs ? lesson.fourAs.toObject() : emptyFourAs(),
    baseVersion: await currentVersionNumber('lesson', lesson._id),
    revision: 0,
    updatedBy: req.user?._id ?? null,
  };
  await saveDraftChange(lesson, { fourAsDraft: null });
  res.status(201).json(withEditorAnswers(lesson));
}

/** PATCH /api/lessons/:id/four-a-draft — saves one unpublished revision. */
export async function updateFourADraft(req, res) {
  const lesson = await findOr404(Lesson, req.params.id, 'Lesson');
  if (!lesson.fourAsDraft) throw httpError(404, 'No 4 A’s draft exists for this lesson.');
  const { title, theme, mediaAssets, fourAs, baseDraftRevision } = req.body ?? {};
  if (!Number.isInteger(baseDraftRevision) || baseDraftRevision !== lesson.fourAsDraft.revision) {
    throw httpError(409, 'This 4 A’s draft changed in another editor. Reload it before saving.');
  }
  await assertNotOutdated('lesson', lesson._id, lesson.fourAsDraft.baseVersion, req.user);
  if (title !== undefined && !String(title).trim()) throw httpError(400, 'title cannot be empty.');
  if (fourAs === undefined) throw httpError(400, 'fourAs is required.');
  const cleaned = cleanFourAsDraft(fourAs);
  if (req.user?.role === 'instructor') {
    // Two separate permissions: the game type and settings, and everything else.
    const needs = fourAsChangeNeeds(lesson.fourAsDraft.fourAs, cleaned);
    const nextTitle = title === undefined ? lesson.fourAsDraft.title : String(title).trim().slice(0, 200);
    if (nextTitle !== lesson.fourAsDraft.title
      || (theme !== undefined && normalizeLessonTheme(theme) !== normalizeLessonTheme(lesson.fourAsDraft.theme))
      || (mediaAssets !== undefined && JSON.stringify(cleanMediaAssets(mediaAssets)) !== JSON.stringify(cleanMediaAssets(lesson.fourAsDraft.mediaAssets ?? [])))) needs.content = true;
    if (needs.content) denyWithout(req.user, 'content.edit');
    if (needs.games) denyWithout(req.user, 'content.games');
  }
  lesson.fourAsDraft.title = title === undefined ? lesson.fourAsDraft.title : String(title).trim().slice(0, 200);
  if (theme !== undefined) lesson.fourAsDraft.theme = normalizeLessonTheme(theme);
  if (mediaAssets !== undefined) lesson.fourAsDraft.mediaAssets = cleanMediaAssets(mediaAssets);
  lesson.fourAsDraft.fourAs = cleaned;
  lesson.fourAsDraft.revision += 1;
  lesson.fourAsDraft.updatedAt = new Date();
  lesson.fourAsDraft.updatedBy = req.user?._id ?? null;
  await saveDraftChange(lesson, { 'fourAsDraft.revision': baseDraftRevision, 'fourAsDraft.baseVersion': lesson.fourAsDraft.baseVersion });
  res.json(withEditorAnswers(lesson));
}

/** POST /api/lessons/:id/four-a-publish — validates all stages and makes one new live version. */
export async function publishFourADraft(req, res) {
  const lesson = await Lesson.findById(toObjectId(req.params.id, 'Lesson id')).select('+createdByName');
  if (!lesson) throw httpError(404, 'Lesson not found.');
  if (!lesson.fourAsDraft) throw httpError(404, 'No 4 A’s draft exists for this lesson.');
  await assertNotOutdated('lesson', lesson._id, lesson.fourAsDraft.baseVersion, req.user);
  const before = lessonSnapshot(lesson);
  const wasPublished = lesson.isPublished !== false;
  const { baseVersion, revision } = lesson.fourAsDraft;
  const published = cleanFourAs(lesson.fourAsDraft.fourAs);
  lesson.title = lesson.fourAsDraft.title;
  lesson.contentFormat = 'four-a';
  lesson.fourAs = published;
  lesson.theme = normalizeLessonTheme(lesson.fourAsDraft.theme);
  lesson.mediaAssets = cleanMediaAssets(lesson.fourAsDraft.mediaAssets ?? []);
  lesson.isPublished = true;
  lesson.fourAsDraft = undefined;
  await saveDraftChange(lesson, { 'fourAsDraft.revision': revision, 'fourAsDraft.baseVersion': baseVersion });
  const changeType = wasPublished ? 'edited' : 'created';
  await recordLessonChange({
    id: lesson._id,
    title: lesson.title,
    before: changeType === 'created' ? null : before,
    after: lessonSnapshot(lesson),
    actor: actorOf(req.user),
    changeType,
    stampCreator: !lesson.createdByName,
  });
  res.json(withEditorAnswers({ ...lesson.toObject(), currentVersion: await currentVersionNumber('lesson', lesson._id) }));
}

/** POST /api/lessons/:id/four-a/:stage/answer — grades a formative response without storing it. */
export async function answerFourAInteraction(req, res) {
  const lesson = await Lesson.findOne({ _id: toObjectId(req.params.id, 'Lesson id'), isPublished: true, contentFormat: 'four-a' }).lean();
  if (!lesson) throw httpError(404, 'Lesson not found.');
  await assertStudentLessonAccessible(req.user, lesson._id);
  const stage = FOUR_A_STAGES.find((item) => item.key === req.params.stage);
  if (!stage) throw httpError(404, 'Stage not found.');
  const questions = lesson.fourAs?.[stage.key]?.questions;
  if (Array.isArray(questions) && questions.length) {
    // Question cards: graded here, a correct answer is remembered, and the
    // step pays its XP once every card of the step is right (utils/lessonXp.js).
    const question = questions.find((item) => item.id === String(req.body?.questionId ?? ''));
    if (!question) throw httpError(404, 'Question not found.');
    const result = evaluateFourAQuestion(question, req.body ?? {});
    if (!result.isCorrect) return res.json({ ...result, xpAwarded: 0 });
    await recordCorrectAnswer(req.user._id, lesson._id, stage.key, question.id);
    const award = await completeStep({ student: req.user, lessonId: lesson._id, step: stage.key, questionIds: questions.map((item) => item.id) });
    return res.json({ ...result, ...award });
  }
  const interaction = lesson.fourAs?.[stage.key]?.interaction;
  if (!interaction || ['reflection'].includes(interaction.type)) throw httpError(400, 'This interaction is not graded.');
  res.json(evaluateFourAInteraction(interaction, req.body ?? {}));
}

/**
 * POST /api/lessons/:id/four-a/abstraction/read: the student scrolled to the
 * end of the Abstraction. Pays its XP once (only on question-card lessons).
 */
export async function readFourAAbstraction(req, res) {
  const lesson = await Lesson.findOne({ _id: toObjectId(req.params.id, 'Lesson id'), isPublished: true, contentFormat: 'four-a' }).lean();
  if (!lesson) throw httpError(404, 'Lesson not found.');
  await assertStudentLessonAccessible(req.user, lesson._id);
  if (!QUESTION_STAGES.some((key) => Array.isArray(lesson.fourAs?.[key]?.questions))) throw httpError(400, 'This lesson has no 4 A\u2019s steps to track.');
  res.json(await completeStep({ student: req.user, lessonId: lesson._id, step: 'abstraction' }));
}

/**
 * POST /api/lessons/:id/four-a/think/done: the student finished a "Think
 * about it" Analysis (a reflection, nothing is scored or saved). Pays the
 * Analysis step XP once, like reading the Abstraction; the XP rules and the
 * 40 XP cap stay in utils/lessonXp.js.
 */
export async function finishFourAThink(req, res) {
  const lesson = await Lesson.findOne({ _id: toObjectId(req.params.id, 'Lesson id'), isPublished: true, contentFormat: 'four-a' }).lean();
  if (!lesson) throw httpError(404, 'Lesson not found.');
  await assertStudentLessonAccessible(req.user, lesson._id);
  if (lesson.fourAs?.analysis?.game?.gameType !== 'think') throw httpError(400, 'This Analysis has questions to answer.');
  res.json(await completeStep({ student: req.user, lessonId: lesson._id, step: 'analysis' }));
}

/** How often a student's reading position may be saved. */
export const POSITION_THROTTLE_MS = 15 * 1000;

/**
 * PUT /api/lessons/:id/position  { stage }  (students): remembers the 4 A's
 * step the student is on, so Continue reading can open it again. Saved at
 * most once every 15 seconds; a faster call answers { saved: false }.
 */
export async function saveLessonPosition(req, res) {
  const stage = req.body?.stage;
  if (!POSITION_STAGES.includes(stage)) throw httpError(400, 'stage must be activity, analysis, abstraction or application.');
  const lesson = await Lesson.findOne({ _id: toObjectId(req.params.id, 'Lesson id'), isPublished: { $ne: false } }).select('_id').lean();
  if (!lesson) throw httpError(404, 'Lesson not found.');
  await assertStudentLessonAccessible(req.user, lesson._id);
  const now = new Date();
  const key = { studentId: req.user._id, lessonId: lesson._id };
  const fresh = { $or: [{ lastStageAt: { $exists: false } }, { lastStageAt: null }, { lastStageAt: { $lte: new Date(now.getTime() - POSITION_THROTTLE_MS) } }] };
  const updated = await Progress.updateOne({ ...key, ...fresh }, { $set: { lastStage: stage, lastStageAt: now } });
  if (updated.matchedCount === 0) {
    if (await Progress.exists(key)) return res.json({ saved: false, throttled: true });
    await Progress.updateOne(key, { $set: { lastStage: stage, lastStageAt: now }, $setOnInsert: { status: 'in-progress', fourAXp: 0 } }, { upsert: true });
  }
  res.json({ saved: true, stage, at: now });
}

/**
 * POST /api/lessons/video-check  { url }: can this YouTube or Vimeo video play
 * inside a lesson? Asked by the editor when a video card is added or its link changes.
 */
export async function checkLessonVideo(req, res) {
  res.json(await checkVideoLink(req.body?.url));
}

/** PATCH /api/lessons/:id */
export async function updateLesson(req, res) {
  const lesson = await findOr404(Lesson, req.params.id, 'Lesson');
  if (lesson.contentFormat === 'four-a') throw httpError(409, 'Use a 4 A’s draft to edit this lesson.');
  const before = lessonSnapshot(lesson);
  // A typed change note is no longer taken (the version gets an automatic summary).
  const { title, contentBody, mediaAssets, theme, baseVersion } = req.body ?? {};
  // Refuses a save made on top of an older version, so nothing is overwritten.
  await assertNotOutdated('lesson', lesson._id, baseVersion, req.user);
  if (title !== undefined) {
    if (!String(title).trim()) throw httpError(400, 'title cannot be empty.');
    lesson.title = String(title).trim();
  }
  if (contentBody !== undefined) lesson.contentBody = cleanContentBody(contentBody);
  if (mediaAssets !== undefined) lesson.mediaAssets = cleanMediaAssets(mediaAssets);
  // An unknown theme key falls back to Classic rather than failing the save.
  if (theme !== undefined) lesson.theme = normalizeLessonTheme(theme);
  await lesson.save();
  // Every saved change becomes a version and a log entry (utils/contentHistory.js).
  await recordLessonChange({ id: lesson._id, title: lesson.title, before, after: lessonSnapshot(lesson), actor: actorOf(req.user), changeType: 'edited' });
  res.json({ ...lesson.toObject(), currentVersion: await currentVersionNumber('lesson', lesson._id) });
}

/**
 * PATCH /api/lessons/reorder  { moduleId, lessonIds: [...] }
 *
 * Assigns lessonNumber 1..n in the order given. The list must contain exactly
 * the module's lessons — a partial list would leave gaps or duplicates.
 *
 * Written in two passes because (moduleId, lessonNumber) is a unique index:
 * assigning final numbers directly collides the moment two lessons swap
 * places, so every row is parked on a temporary negative number first.
 */
export async function reorderLessons(req, res) {
  const { moduleId, lessonIds } = req.body ?? {};
  if (!Array.isArray(lessonIds) || lessonIds.length === 0) {
    throw httpError(400, 'lessonIds must be a non-empty array.');
  }

  const module = toObjectId(moduleId, 'moduleId');
  const existing = await Lesson.find({ moduleId: module }, { _id: 1 }).sort({ lessonNumber: 1 });
  const existingIds = new Set(existing.map((lesson) => String(lesson._id)));
  const requested = lessonIds.map(String);

  if (new Set(requested).size !== requested.length) {
    throw httpError(400, 'lessonIds contains duplicates.');
  }
  if (requested.length !== existingIds.size || requested.some((id) => !existingIds.has(id))) {
    throw httpError(400, 'lessonIds must list exactly the lessons of this module.');
  }

  // Legacy published versions display their mapped lessons in shared order.
  const legacy = await SyllabusVersion.find({ status: { $in: ['current', 'archived'] }, mappingOrder: { $exists: false }, 'mapping.moduleId': module })
    .select('mapping').lean();
  const positions = new Map(requested.map((id, index) => [id, index]));
  for (const { mapping } of legacy) {
    const mapped = new Set(mapping.find(({ moduleId }) => String(moduleId) === String(module)).lessonIds.map(String));
    const intendedOrder = [...existingIds].filter((id) => mapped.has(id));
    if (intendedOrder.some((id, index) => index > 0 && positions.get(id) < positions.get(intendedOrder[index - 1]))) {
      throw httpError(409, 'This change would reorder lessons in a published syllabus. Set the new order in a syllabus draft.');
    }
  }

  await Lesson.bulkWrite(
    requested.map((id, index) => ({
      updateOne: { filter: { _id: toObjectId(id, 'lesson id') }, update: { $set: { lessonNumber: -(index + 1) } } },
    })),
  );
  await Lesson.bulkWrite(
    requested.map((id, index) => ({
      updateOne: { filter: { _id: toObjectId(id, 'lesson id') }, update: { $set: { lessonNumber: index + 1 } } },
    })),
  );

  res.json(await Lesson.find({ moduleId: module }).sort({ lessonNumber: 1 }));
}

/** Renumbers the live lessons of a module 1, 2, 3 in their current order (two steps, so the unique index never clashes). */
async function renumberLessons(moduleId) {
  const remaining = await Lesson.find({ moduleId }).sort({ lessonNumber: 1 }).select('_id lessonNumber');
  if (remaining.every((item, index) => item.lessonNumber === index + 1)) return remaining.length;
  await Lesson.bulkWrite(remaining.map((item, index) => ({ updateOne: { filter: { _id: item._id }, update: { $set: { lessonNumber: -(index + 1) } } } })));
  await Lesson.bulkWrite(remaining.map((item, index) => ({ updateOne: { filter: { _id: item._id }, update: { $set: { lessonNumber: index + 1 } } } })));
  return remaining.length;
}

/** A lesson, archived or not (for the history, restore and unarchive). */
async function findAnyLesson(id) {
  const lesson = await Lesson.findOne({ _id: toObjectId(id, 'lesson id') }).setOptions(withArchived);
  if (!lesson) throw httpError(404, 'Lesson not found.');
  return lesson;
}

/**
 * DELETE /api/lessons/:id archives the lesson (nothing is deleted). It is
 * hidden from students and from counts, keeps its versions, missions and
 * student data, and can be brought back with POST /lessons/:id/unarchive.
 * Its number moves out of the way so the live lessons are numbered 1, 2, 3.
 */
export async function deleteLesson(req, res) {
  const lesson = await findOr404(Lesson, req.params.id, 'Lesson');
  if (await SyllabusVersion.exists({ status: { $in: ['current', 'archived'] }, 'mapping.lessonIds': lesson._id })) {
    throw httpError(409, 'This lesson belongs to a published syllabus and must stay available to its assigned batches. Revise the curriculum in a new syllabus version.');
  }
  const parked = await Lesson.findOne({ moduleId: lesson.moduleId }).setOptions(withArchived).sort({ lessonNumber: -1 }).select('lessonNumber').lean();
  const missionCount = await Mission.countDocuments({ lessonId: lesson._id });
  await Lesson.updateOne({ _id: lesson._id }, {
    $set: {
      isArchived: true,
      archivedBy: req.user?._id ?? null,
      archivedAt: new Date(),
      archivedNumber: lesson.lessonNumber,
      lessonNumber: Math.max(ARCHIVED_NUMBER_BASE, (parked?.lessonNumber ?? 0)) + 1,
    },
  });
  const renumbered = await renumberLessons(lesson.moduleId);
  await logActivity({ entityType: 'lesson', entityId: lesson._id, entityTitle: lesson.title, action: 'archive', actor: actorOf(req.user), summary: `Archived the lesson "${lesson.title}". Its versions and student data are kept.` });
  res.json({ archived: true, keptMissions: missionCount, renumbered });
}

/**
 * DELETE /api/lessons/:id/permanent (admin only). Removes an archived lesson
 * and its saved versions for good. Refused while missions or student progress remain.
 */
export async function deleteLessonPermanently(req, res) {
  const lesson = await findAnyLesson(req.params.id);
  if (!lesson.isArchived) throw httpError(409, 'Archive the lesson first. Only an archived lesson can be deleted for good.');
  const [missions, progress] = await Promise.all([Mission.countDocuments({ lessonId: lesson._id }).setOptions(withArchived), Progress.countDocuments({ lessonId: lesson._id })]);
  if (missions > 0 || progress > 0) throw httpError(409, 'This lesson still has missions or student progress, so it is kept.');
  await LessonVersion.deleteMany({ lessonId: lesson._id });
  await Lesson.deleteOne({ _id: lesson._id });
  await logActivity({ entityType: 'lesson', entityId: lesson._id, entityTitle: lesson.title, action: 'delete', actor: actorOf(req.user), summary: `Permanently deleted the lesson "${lesson.title}".` });
  res.json({ deleted: true });
}

/** PATCH /api/lessons/:id/published  { published: boolean }: publish or unpublish. */
export async function setLessonPublished(req, res) {
  const lesson = await findOr404(Lesson, req.params.id, 'Lesson');
  const published = req.body?.published;
  if (typeof published !== 'boolean') throw httpError(400, 'published must be true or false.');
  if (published && lesson.contentFormat === 'four-a') {
    cleanFourAs(lesson.fourAs ?? {}); // throws a friendly 400 when the 4 A's rules are broken
  }
  lesson.isPublished = published;
  await lesson.save();
  await logActivity({ entityType: 'lesson', entityId: lesson._id, entityTitle: lesson.title, action: published ? 'publish' : 'unpublish', actor: actorOf(req.user), summary: `${published ? 'Published' : 'Unpublished'} the lesson "${lesson.title}".` });
  res.json({ _id: lesson._id, isPublished: lesson.isPublished });
}

/** POST /api/lessons/:id/unarchive: back at the end of its module. */
export async function unarchiveLesson(req, res) {
  const lesson = await findAnyLesson(req.params.id);
  if (!lesson.isArchived) throw httpError(400, 'This lesson is not archived.');
  const last = await Lesson.findOne({ moduleId: lesson.moduleId }).sort({ lessonNumber: -1 }).select('lessonNumber').lean();
  await Lesson.updateOne({ _id: lesson._id }, {
    $set: { isArchived: false, lessonNumber: (last?.lessonNumber ?? 0) + 1, archivedBy: null, archivedAt: null, archivedNumber: null },
  });
  await logActivity({ entityType: 'lesson', entityId: lesson._id, entityTitle: lesson.title, action: 'unarchive', actor: actorOf(req.user), summary: `Brought back the lesson "${lesson.title}".` });
  res.json(await Lesson.findById(lesson._id));
}

/** GET /api/lessons/archived?moduleId= (content editors). Light rows only. */
export async function listArchivedLessons(req, res) {
  const filter = { isArchived: true };
  if (req.query.moduleId) filter.moduleId = toObjectId(req.query.moduleId, 'moduleId');
  res.json(await Lesson.find(filter).select('moduleId title archivedAt archivedBy archivedNumber').sort({ archivedAt: -1 }).lean());
}

/** GET /api/lessons/:id/versions: newest first, without the content. */
export async function listLessonVersions(req, res) {
  const lesson = await findAnyLesson(req.params.id);
  res.json({ lesson: { _id: lesson._id, title: lesson.title, isArchived: Boolean(lesson.isArchived) }, versions: await withActorNames(await listVersions('lesson', lesson._id), { idKey: 'editedBy', nameKey: 'editorName' }) });
}

/** GET /api/lessons/:id/versions/:number: one version in full (read only). */
export async function getLessonVersion(req, res) {
  const lesson = await findAnyLesson(req.params.id);
  const version = await getVersion('lesson', lesson._id, Number(req.params.number));
  if (!version) throw httpError(404, 'Version not found.');
  res.json(version);
}

/**
 * POST /api/lessons/:id/versions/:number/restore: puts that version's title,
 * content, theme and media back, saved as a NEW version ("restored").
 * Nothing is deleted. The content is cleaned again on the way in.
 */
export async function restoreLessonVersion(req, res) {
  const lesson = await findAnyLesson(req.params.id);
  const number = Number(req.params.number);
  const version = await getVersion('lesson', lesson._id, number);
  if (!version) throw httpError(404, 'Version not found.');
  assertMayRestore(req.user, version);
  const before = lessonSnapshot(lesson);
  lesson.title = version.title || lesson.title;
  lesson.contentBody = cleanContentBody(version.contentBody ?? '');
  lesson.contentFormat = version.contentFormat ?? 'legacy';
  lesson.fourAs = version.fourAs ?? undefined;
  lesson.isPublished = true;
  lesson.mediaAssets = cleanMediaAssets(version.mediaAssets ?? []);
  lesson.theme = normalizeLessonTheme(version.theme);
  await lesson.save();
  const result = await recordLessonChange({ id: lesson._id, title: lesson.title, before, after: lessonSnapshot(lesson), actor: actorOf(req.user), changeType: 'restored', changeNote: cleanChangeNote(req.body?.changeNote) || `Restored version ${number}` });
  res.json({ lesson: withEditorAnswers({ ...lesson.toObject(), currentVersion: await currentVersionNumber('lesson', lesson._id) }), version: result?.version ?? null });
}
