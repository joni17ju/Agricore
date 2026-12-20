/**
 * The optional picture of a 4 A's question, answer choice, item, group, case
 * or flip card side: { pictureId | assetId, alt, credit, width, height }.
 *   pictureId: an uploaded question picture (models/LessonPicture.js)
 *   assetId:   one of the lesson's own figures ("Choose from this lesson's figures")
 * Additive: older questions have no `image` and are unchanged.
 *
 * The alt text is required ("Describe the picture") and, like the credit, it
 * reaches students, so it must never give the answer away.
 */
import { httpError } from './http.js';

const PICTURE_ID = /^[a-f0-9]{24}$/;
/** Words that would give the answer away in text students can read. */
export const ANSWER_WORDS = /\b(correct|incorrect|right answer|wrong answer|the answer|answer key|is right|is wrong)\b/i;

const text = (value, max) => String(value ?? '').trim().slice(0, max);

/** The picture as stored, or undefined. label names the place for friendly messages. */
export function cleanImage(raw, label) {
  if (raw === undefined || raw === null || raw === '') return undefined;
  if (typeof raw !== 'object' || Array.isArray(raw)) throw httpError(400, `${label}: the picture is not valid.`);
  const pictureId = PICTURE_ID.test(String(raw.pictureId ?? '')) ? String(raw.pictureId) : '';
  const assetId = pictureId ? '' : text(raw.assetId, 80);
  if (!pictureId && !assetId) throw httpError(400, `${label}: the picture is missing. Add it again.`);
  const alt = text(raw.alt, 200);
  const credit = text(raw.credit, 200);
  if (!alt) throw httpError(400, `${label}: describe the picture in a few words (for students who cannot see it).`);
  if (ANSWER_WORDS.test(alt) || ANSWER_WORDS.test(credit)) {
    throw httpError(400, `${label}: describe what the picture shows without giving the answer.`);
  }
  const out = pictureId ? { pictureId } : { assetId };
  out.alt = alt;
  if (credit) out.credit = credit;
  const width = Math.round(Number(raw.width));
  const height = Math.round(Number(raw.height));
  if (width > 0 && height > 0 && width <= 10000 && height <= 10000) Object.assign(out, { width, height });
  return out;
}

/** What students get: the same fields (nothing in it says which choice is right). */
export function publicImage(image) {
  if (!image || (!image.pictureId && !image.assetId)) return undefined;
  const out = image.pictureId ? { pictureId: image.pictureId } : { assetId: image.assetId };
  out.alt = image.alt ?? '';
  if (image.credit) out.credit = image.credit;
  if (image.width && image.height) Object.assign(out, { width: image.width, height: image.height });
  return out;
}

/** Spread helper: { image } when there is one. */
export const withImage = (image) => (image ? { image } : {});

/** Every picture id used in a set of stages (for checks and the student view). */
export function pictureIdsOf(value) {
  const ids = new Set();
  JSON.stringify(value ?? {}, (key, val) => {
    if (key === 'pictureId' && typeof val === 'string') ids.add(val);
    return val;
  });
  return [...ids];
}
