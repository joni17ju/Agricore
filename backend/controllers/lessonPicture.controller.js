import crypto from 'node:crypto';
import { Lesson, LessonPicture } from '../models/index.js';
import { httpError, toObjectId } from '../utils/http.js';
import { MAX_THUMB_BYTES, preparePicture } from '../utils/imageBytes.js';

/**
 * POST /api/lessons/:id/pictures  { image, thumb? }  (editors with "Edit lesson
 * content"): stores a question picture. The browser already made it at most
 * 1600 px (WebP about 150 to 300 KB) and a small thumbnail; the server checks
 * the real type and size and strips metadata (location data) again.
 * Answers { pictureId, width, height, bytes }: the id is random.
 */
export async function uploadLessonPicture(req, res) {
  const lessonId = toObjectId(req.params.id, 'Lesson id');
  if (!await Lesson.exists({ _id: lessonId })) throw httpError(404, 'Lesson not found.');
  const main = preparePicture(req.body?.image, { what: 'picture' });
  const thumb = req.body?.thumb ? preparePicture(req.body.thumb, { maxBytes: MAX_THUMB_BYTES, what: 'small picture' }) : null;
  const key = crypto.randomBytes(12).toString('hex');
  await LessonPicture.create({
    key,
    lessonId,
    type: main.type,
    data: main.bytes,
    width: main.width,
    height: main.height,
    ...(thumb ? { thumb: thumb.bytes, thumbType: thumb.type } : {}),
    bytes: main.bytes.length,
    createdBy: req.user?._id,
  });
  res.status(201).json({ pictureId: key, width: main.width, height: main.height, bytes: main.bytes.length });
}

/**
 * GET /api/lesson-pictures/:key[?size=thumb]: the picture bytes, for <img>
 * tags (no login: the key is random and the pictures are course pictures,
 * never answers). Cached for a year because a picture never changes.
 */
export async function serveLessonPicture(req, res) {
  const key = String(req.params.key ?? '');
  if (!/^[a-f0-9]{24}$/.test(key)) throw httpError(404, 'Picture not found.');
  const thumb = req.query.size === 'thumb';
  const picture = await LessonPicture.findOne({ key }).select(thumb ? 'type thumb thumbType data' : 'type data').lean();
  if (!picture) throw httpError(404, 'Picture not found.');
  const useThumb = thumb && picture.thumb;
  const data = Buffer.from(useThumb ? picture.thumb.buffer ?? picture.thumb : picture.data.buffer ?? picture.data);
  res.set({
    'Content-Type': useThumb ? picture.thumbType : picture.type,
    'Cache-Control': 'public, max-age=31536000, immutable',
    'Cross-Origin-Resource-Policy': 'cross-origin',
    'X-Content-Type-Options': 'nosniff',
    'Content-Disposition': 'inline',
  });
  res.send(data);
}
