/**
 * Lessons (syllabus topics) and their media assets.
 * Students read lessons; instructors create, edit and delete them.
 *
 * Renumbering after a delete now happens server-side in the lessons and
 * missions controllers, so the old local renumber helpers are gone.
 */
import { normalizeLessonTheme } from '../constants/lessonThemes.js';
import { MAX_MOCK_UPLOAD_BYTES } from '../constants/rules.js';
import { getModuleLessons } from '../utils/curriculum.js';
import { parseVideoUrl } from '../utils/richText.js';
import { isBlank } from '../utils/validation.js';
import { api } from './apiClient.js';
import { ServiceError } from './serviceError.js';
import { getCourse, invalidateCourse } from './serviceContext.js';

const MEDIA_TYPES = ['image', 'video', 'animation'];

async function requireLesson(lessonId) {
  const { lessonsById } = await getCourse();
  const lesson = lessonsById.get(String(lessonId));
  if (!lesson) throw new ServiceError('Lesson not found.', 404);
  return lesson;
}

async function requireMediaLesson(lessonId, draft) {
  if (!draft) return requireLesson(lessonId);
  const lesson = await api.get(`/lessons/${lessonId}`);
  if (!lesson.fourAsDraft) throw new ServiceError('Start a 4 A’s draft before changing its figures.', 409);
  return { ...lesson, mediaAssets: lesson.fourAsDraft.mediaAssets ?? [] };
}

async function saveMediaAssets(lessonId, mediaAssets, draft) {
  if (!draft) {
    const lesson = await api.patch(`/lessons/${lessonId}`, { mediaAssets });
    invalidateCourse();
    return lesson;
  }
  const lesson = await api.get(`/lessons/${lessonId}`);
  const content = lesson.fourAsDraft;
  if (!content) throw new ServiceError('Start a 4 A’s draft before changing its figures.', 409);
  const saved = await api.patch(`/lessons/${lessonId}/four-a-draft`, {
    title: content.title,
    theme: content.theme,
    mediaAssets,
    fourAs: content.fourAs,
    baseDraftRevision: content.revision,
  });
  invalidateCourse();
  return saved;
}

export async function listLessons(moduleId) {
  const { lessons } = await getCourse();
  return moduleId ? getModuleLessons(lessons, moduleId) : lessons;
}

/** The lesson straight from the server (not the course cache), with its current version number, for the editor. */
export const getLessonForEditing = (lessonId) => api.get(`/lessons/${lessonId}`);

/** Lesson with its module. */
export async function getLesson(lessonId) {
  const { lessonsById, modulesById } = await getCourse();
  const lesson = lessonsById.get(String(lessonId));
  if (!lesson) throw new ServiceError('Lesson not found.', 404);
  return { lesson, module: modulesById.get(String(lesson.moduleId)) ?? null };
}

export async function createLesson({ moduleId, title, contentBody = '' }) {
  if (isBlank(title)) throw new ServiceError('Lesson title is required.');
  const { modulesById } = await getCourse();
  if (!modulesById.get(String(moduleId))) throw new ServiceError('Module not found.', 404);
  // The server assigns lessonNumber from the module's current last lesson.
  const lesson = await api.post('/lessons', { moduleId, title: title.trim(), contentBody });
  invalidateCourse();
  return lesson;
}

export async function createFourADraft(lessonId) {
  const lesson = await api.post(`/lessons/${lessonId}/four-a-draft`);
  invalidateCourse();
  return lesson;
}

export async function saveFourADraft(lessonId, body) {
  const lesson = await api.patch(`/lessons/${lessonId}/four-a-draft`, body);
  invalidateCourse();
  return lesson;
}

/** Can this YouTube or Vimeo video play inside a lesson? { ok, provider, id, title, author } or { ok: false, message }. */
export const checkLessonVideo = (url) => api.post('/lessons/video-check', { url });

export async function publishFourADraft(lessonId) {
  const lesson = await api.post(`/lessons/${lessonId}/four-a-publish`, {});
  invalidateCourse();
  return lesson;
}

export const answerFourAInteraction = (lessonId, stage, response) =>
  api.post(`/lessons/${lessonId}/four-a/${stage}/answer`, response);

/** One question card of a 4 A's step; the server grades it and pays step XP once. */
export const answerFourAQuestion = (lessonId, stage, questionId, response) =>
  api.post(`/lessons/${lessonId}/four-a/${stage}/answer`, { ...response, questionId });

/** The student reached the end of the Abstraction step. */
/** Remembers the 4 A's step a student is on (the server keeps at most one save per 15 seconds). */
export const saveLessonPosition = (lessonId, stage) => api.put(`/lessons/${lessonId}/position`, { stage });

export const readFourAAbstraction = (lessonId) => api.post(`/lessons/${lessonId}/four-a/abstraction/read`, {});
/** "Think about it" (Analysis): the student finished thinking; pays the step once. */
export const finishFourAThink = (lessonId) => api.post(`/lessons/${lessonId}/four-a/think/done`, {});

/**
 * Saves a lesson (the server writes a short summary of what changed into the
 * version history; no note is asked). baseVersion is the version the editor loaded, so the server can refuse a
 * save made on top of someone else's newer change (409, nothing overwritten).
 */
export async function updateLesson(lessonId, { title, contentBody, theme, baseVersion, mediaAssets }) {
  const changes = {};
  if (baseVersion !== undefined && baseVersion !== null) changes.baseVersion = baseVersion;
  if (title !== undefined) {
    if (isBlank(title)) throw new ServiceError('Lesson title is required.');
    changes.title = title.trim();
  }
  if (contentBody !== undefined) changes.contentBody = contentBody;
  // Only when older video cards moved from the media list into the text.
  if (mediaAssets !== undefined) changes.mediaAssets = mediaAssets;
  if (theme !== undefined) changes.theme = normalizeLessonTheme(theme);
  const lesson = await api.patch(`/lessons/${lessonId}`, changes);
  invalidateCourse();
  return lesson;
}

/**
 * Reorder a module's lessons. `lessonIds` is the full list in its new order;
 * the server assigns lessonNumber 1..n to match.
 */
export async function reorderLessons(moduleId, lessonIds) {
  const lessons = await api.patch('/lessons/reorder', { moduleId, lessonIds });
  invalidateCourse();
  return lessons;
}

/**
 * Delete a lesson together with its missions and the progress records for it.
 * The server removes the dependants and renumbers what remains.
 */
export async function deleteLesson(lessonId) {
  const result = await api.del(`/lessons/${lessonId}`);
  invalidateCourse();
  return result;
}

/** Publish or unpublish a lesson. Students stop seeing an unpublished lesson. */
export async function setLessonPublished(lessonId, published) {
  const result = await api.patch(`/lessons/${lessonId}/published`, { published });
  invalidateCourse();
  return result;
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new ServiceError('The file could not be read.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Media upload, still stored as a data URL on the lesson document — the media
 * assets array is part of the approved lessons shape. A real file store would
 * replace the data URL with a hosted URL without changing this signature.
 */
export async function uploadMediaAsset(lessonId, file, { title, caption = '', type, draft = false } = {}) {
  const lesson = await requireMediaLesson(lessonId, draft);
  if (!file) throw new ServiceError('Choose a file to upload.');
  const detectedType = type ?? (file.type.startsWith('video/') ? 'video' : 'image');
  if (!MEDIA_TYPES.includes(detectedType)) throw new ServiceError('Unsupported media type.');
  if (!file.type.startsWith('image/') && !file.type.startsWith('video/')) {
    throw new ServiceError('Upload an image or video file.');
  }
  if (file.size > MAX_MOCK_UPLOAD_BYTES) {
    const limitMb = (MAX_MOCK_UPLOAD_BYTES / 1024 / 1024).toFixed(1);
    throw new ServiceError(`Files must be ${limitMb} MB or smaller.`, 413);
  }

  const url = await readFileAsDataUrl(file);
  const asset = {
    // Local id: media assets are sub-documents, so the server does not mint one.
    assetId: `asset_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`,
    type: detectedType,
    title: isBlank(title) ? file.name : title.trim(),
    caption,
    url,
    placeholderKey: null,
  };
  await saveMediaAssets(lessonId, [...(lesson.mediaAssets ?? []), asset], draft);
  return asset;
}

const FIGURE_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
/** Uploaded figure photos are scaled down to this width (px). */
export const FIGURE_MAX_WIDTH = 1600;
/** A pasted YouTube or Vimeo address as an https link, or throws. */
function videoLink(value) {
  const raw = String(value ?? '').trim();
  if (!parseVideoUrl(raw)) throw new ServiceError('Paste a YouTube or Vimeo link.');
  return /^https?:///i.test(raw) ? raw.replace(/^http:/i, 'https:') : `https://${raw}`;
}
const newAssetId = () => `asset_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/** Reads the lesson, changes its figure list and saves only that list. */
async function saveFigures(lessonId, change, draft = false) {
  const lesson = await requireMediaLesson(lessonId, draft);
  const mediaAssets = change([...(lesson.mediaAssets ?? [])]);
  return saveMediaAssets(lessonId, mediaAssets, draft);
}

function requireFigure(lesson, assetId) {
  if (!(lesson.mediaAssets ?? []).some((asset) => asset.assetId === assetId)) {
    throw new ServiceError('Media asset not found.', 404);
  }
}

/**
 * A JPG, PNG or WebP photo as a data URL, at most FIGURE_MAX_WIDTH wide.
 * The file must be under the upload limit; a wider photo is redrawn at
 * 1600 px as a JPEG (quality 0.82) on a white background.
 */
export async function prepareFigureImage(file) {
  if (!file) throw new ServiceError('Choose a photo to upload.');
  if (!FIGURE_IMAGE_TYPES.includes(file.type)) throw new ServiceError('Upload a JPG, PNG or WebP image.');
  if (file.size > MAX_MOCK_UPLOAD_BYTES) {
    const limitMb = (MAX_MOCK_UPLOAD_BYTES / 1024 / 1024).toFixed(1);
    throw new ServiceError(`Photos must be ${limitMb} MB or smaller.`, 413);
  }
  const dataUrl = await readFileAsDataUrl(file);
  if (typeof document === 'undefined' || typeof Image === 'undefined') return dataUrl;
  const image = await new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new ServiceError('That photo could not be opened. Try a JPG, PNG or WebP file.'));
    img.src = dataUrl;
  });
  if (image.naturalWidth <= FIGURE_MAX_WIDTH) return dataUrl;
  const canvas = document.createElement('canvas');
  canvas.width = FIGURE_MAX_WIDTH;
  canvas.height = Math.round((image.naturalHeight * FIGURE_MAX_WIDTH) / image.naturalWidth);
  const context = canvas.getContext('2d');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.82);
}

/** A new figure from a photo file or a YouTube/Vimeo link. */
export async function addFigure(lessonId, { file = null, videoUrl = '', title = '', caption = '', credit = '', draft = false } = {}) {
  let url;
  let type;
  if (file) {
    url = await prepareFigureImage(file);
    type = 'image';
  } else {
    url = videoLink(videoUrl);
    type = 'video';
  }
  const asset = {
    assetId: newAssetId(),
    type,
    title: isBlank(title) ? (file ? file.name.replace(/\.[^.]+$/, '') : 'Video') : title.trim(),
    caption: caption.trim(),
    url,
    credit: credit.trim(),
    creditUrl: '',
    placeholderKey: null,
  };
  await saveFigures(lessonId, (list) => [...list, asset], draft);
  return asset;
}

/** Puts a photo into an existing (often empty) figure; it becomes an image. */
export async function setFigureImage(lessonId, assetId, file, draft = false) {
  const lesson = await requireMediaLesson(lessonId, draft);
  requireFigure(lesson, assetId);
  const url = await prepareFigureImage(file);
  return saveFigures(lessonId, (list) => list.map((asset) => (asset.assetId === assetId ? { ...asset, type: 'image', url } : asset)), draft);
}

/** Puts a YouTube or Vimeo link into an existing figure; it becomes a video. */
export async function setFigureVideo(lessonId, assetId, videoUrl, draft = false) {
  const url = videoLink(videoUrl);
  return saveFigures(lessonId, (list) => list.map((asset) => (asset.assetId === assetId ? { ...asset, type: 'video', url } : asset)), draft);
}

/** Moves a figure one place up (-1) or down (+1). */
export async function moveFigure(lessonId, assetId, delta, draft = false) {
  return saveFigures(lessonId, (list) => {
    const from = list.findIndex((asset) => asset.assetId === assetId);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= list.length) return list;
    [list[from], list[to]] = [list[to], list[from]];
    return list;
  }, draft);
}

/** Saves the whole figure list of a published lesson (a new version). */
export const saveLessonMedia = (lessonId, mediaAssets) => saveMediaAssets(lessonId, mediaAssets, false);

export async function updateMediaAsset(lessonId, assetId, { title, caption, credit, anchor }, draft = false) {
  const lesson = await requireMediaLesson(lessonId, draft);
  if (!(lesson.mediaAssets ?? []).some((asset) => asset.assetId === assetId)) {
    throw new ServiceError('Media asset not found.', 404);
  }
  const mediaAssets = lesson.mediaAssets.map((asset) =>
    asset.assetId === assetId
      ? { ...asset, ...(title !== undefined && { title }), ...(caption !== undefined && { caption }), ...(credit !== undefined && { credit }), ...(anchor !== undefined && { anchor }) }
      : asset,
  );
  return saveMediaAssets(lessonId, mediaAssets, draft);
}

export async function removeMediaAsset(lessonId, assetId, draft = false) {
  const lesson = await requireMediaLesson(lessonId, draft);
  return saveMediaAssets(lessonId, (lesson.mediaAssets ?? []).filter((asset) => asset.assetId !== assetId), draft);
}
