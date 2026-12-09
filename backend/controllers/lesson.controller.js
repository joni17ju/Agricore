import { normalizeLessonTheme } from '../constants/lessonThemes.js';
import { Lesson, Mission } from '../models/index.js';
import { ARCHIVED_NUMBER_BASE, EDITOR_SELECT, withArchived } from '../models/archivable.js';
import { withActorNames, withEditorNames } from '../utils/editorNames.js';

/** Staff (instructors) see who created and last edited an item; students never do. */
const isStaff = (user) => Boolean(user) && user.role !== 'student';
import { actorOf, assertNotOutdated, cleanChangeNote, currentVersionNumber, getVersion, lessonSnapshot, listVersions, logActivity, recordLessonChange } from '../utils/contentHistory.js';
import { findOr404, httpError, toObjectId } from '../utils/http.js';
import { sanitizeLessonHtml } from '../utils/lessonHtml.js';
import { cleanMediaAssets, forViewer } from '../utils/lessonMedia.js';

/**
 * Lesson content as it may be stored: a string, run through the same
 * allow-list the editor and the viewer use. The editor has already sanitised
 * what it sends, so for a normal save this changes nothing; it is here for
 * requests that did not come from the editor.
 */
function cleanContentBody(contentBody) {
  if (typeof contentBody !== 'string') throw httpError(400, 'contentBody must be a string.');
  return sanitizeLessonHtml(contentBody);
}

/**
 * A lesson without its full text, for lists: the course map only shows the
 * first real paragraph, so that paragraph is sent as the whole body. The full
 * lesson (all text, media) comes from GET /lessons/:id when it is opened.
 */
const SUMMARY_PARAGRAPH = /<p[^>]*>(.*?)<\/p>/gs;
export function summarizeLesson(lesson) {
  const html = String(lesson.contentBody ?? '');
  const paragraphs = [...html.matchAll(SUMMARY_PARAGRAPH)]
    .map((match) => match[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const text = paragraphs.find((p) => !p.endsWith(':')) ?? paragraphs[0] ?? html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  const { contentBody, mediaAssets, mediaCount, ...rest } = lesson;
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
    { $match: filter },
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
        mediaCount: { $size: { $ifNull: ['$mediaAssets', []] } },
        contentBody: { $substrCP: [{ $ifNull: ['$contentBody', ''] }, 0, OUTLINE_CHARS] },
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
  if (req.query.fields === 'summary') return res.json(await listLessonOutlines(filter));
  const staff = isStaff(req.user);
  const found = await Lesson.find(filter).select(staff ? EDITOR_SELECT : '').sort({ moduleId: 1, lessonNumber: 1 }).lean();
  const lessons = staff ? await withEditorNames(found) : found;
  // Lessons saved before themes existed have no theme field: they read as Classic.
  // Students never receive empty figure slots, only figures with a picture or video.
  return res.json(lessons.map((lesson) => forViewer({ ...lesson, theme: normalizeLessonTheme(lesson.theme) }, req.user)));
}

/** GET /api/lessons/:id — students receive only the figures that have a picture or video. */
export async function getLesson(req, res) {
  if (!isStaff(req.user)) return res.json(forViewer(await findOr404(Lesson, req.params.id, 'Lesson'), req.user));
  const lesson = await Lesson.findById(toObjectId(req.params.id, 'Lesson id')).select(EDITOR_SELECT).lean();
  if (!lesson) throw httpError(404, 'Lesson not found.');
  res.json(forViewer({ ...(await withEditorNames(lesson)), currentVersion: await currentVersionNumber('lesson', lesson._id) }, req.user));
}

/** POST /api/lessons — instructor CMS. Numbering continues from the module's last lesson. */
export async function createLesson(req, res) {
  const { moduleId, title, contentBody = '', mediaAssets = [], theme } = req.body ?? {};
  if (!title?.trim()) throw httpError(400, 'title is required.');
  const module = toObjectId(moduleId, 'moduleId');
  const last = await Lesson.findOne({ moduleId: module }).sort({ lessonNumber: -1 });
  const lesson = await Lesson.create({
    moduleId: module,
    lessonNumber: (last?.lessonNumber ?? 0) + 1,
    title: title.trim(),
    contentBody: cleanContentBody(contentBody),
    mediaAssets: cleanMediaAssets(mediaAssets),
    theme: normalizeLessonTheme(theme),
  });
  await recordLessonChange({ id: lesson._id, title: lesson.title, before: null, after: lessonSnapshot(lesson), actor: actorOf(req.user), changeType: 'created' });
  res.status(201).json(lesson);
}

/** PATCH /api/lessons/:id */
export async function updateLesson(req, res) {
  const lesson = await findOr404(Lesson, req.params.id, 'Lesson');
  const before = lessonSnapshot(lesson);
  const { title, contentBody, mediaAssets, theme, changeNote, baseVersion } = req.body ?? {};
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
  await recordLessonChange({ id: lesson._id, title: lesson.title, before, after: lessonSnapshot(lesson), actor: actorOf(req.user), changeType: 'edited', changeNote: cleanChangeNote(changeNote) });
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
  const existing = await Lesson.find({ moduleId: module }, { _id: 1 });
  const existingIds = new Set(existing.map((lesson) => String(lesson._id)));
  const requested = lessonIds.map(String);

  if (new Set(requested).size !== requested.length) {
    throw httpError(400, 'lessonIds contains duplicates.');
  }
  if (requested.length !== existingIds.size || requested.some((id) => !existingIds.has(id))) {
    throw httpError(400, 'lessonIds must list exactly the lessons of this module.');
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
  const before = lessonSnapshot(lesson);
  lesson.title = version.title || lesson.title;
  lesson.contentBody = cleanContentBody(version.contentBody ?? '');
  lesson.mediaAssets = cleanMediaAssets(version.mediaAssets ?? []);
  lesson.theme = normalizeLessonTheme(version.theme);
  await lesson.save();
  const result = await recordLessonChange({ id: lesson._id, title: lesson.title, before, after: lessonSnapshot(lesson), actor: actorOf(req.user), changeType: 'restored', changeNote: cleanChangeNote(req.body?.changeNote) || `Restored version ${number}` });
  res.json({ lesson: { ...lesson.toObject(), currentVersion: await currentVersionNumber('lesson', lesson._id) }, version: result?.version ?? null });
}
