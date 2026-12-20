/**
 * The sizes and checks of question pictures, without any browser or network
 * code (services/questionPicture.js draws and uploads; the tests read these).
 */
export const PICTURE_FILE_TYPES = Object.freeze(['image/jpeg', 'image/png', 'image/webp']);
export const PICTURE_MAX_FILE_BYTES = 5 * 1024 * 1024;
export const PICTURE_LONG_SIDE = 1600;
export const THUMB_LONG_SIDE = 480;
/** Aim: a picture of at most about 300 KB. */
export const PICTURE_TARGET_BYTES = 300 * 1024;
export const CROPS = Object.freeze([
  { key: 'original', label: 'Original' },
  { key: '4:3', label: '4 by 3' },
  { key: 'square', label: 'Square' },
]);
/** Words that would give the answer away in the description (the server checks the same). */
export const ANSWER_WORDS = /\b(correct|incorrect|right answer|wrong answer|the answer|answer key|is right|is wrong)\b/i;

/** The part of the photo kept by a center crop: { sx, sy, sw, sh }. */
export function cropBox(width, height, crop = 'original') {
  const ratio = crop === 'square' ? 1 : crop === '4:3' ? 4 / 3 : 0;
  if (!ratio) return { sx: 0, sy: 0, sw: width, sh: height };
  if (width / height > ratio) {
    const sw = Math.round(height * ratio);
    return { sx: Math.round((width - sw) / 2), sy: 0, sw, sh: height };
  }
  const sh = Math.round(width / ratio);
  return { sx: 0, sy: Math.round((height - sh) / 2), sw: width, sh };
}

/** A size whose long side is at most `max` (never larger than the photo). */
export function fitSize(width, height, max = PICTURE_LONG_SIDE) {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Bytes of a base64 data URL (about three quarters of its length). */
export const dataUrlBytes = (dataUrl) => Math.floor(((dataUrl.length - dataUrl.indexOf(',') - 1) * 3) / 4);

/** A friendly message when a file cannot be used, else ''. */
export function fileProblem(file) {
  if (!file) return 'Choose a photo.';
  if (!PICTURE_FILE_TYPES.includes(file.type)) return 'Use a JPG, PNG or WebP photo.';
  if (file.size > PICTURE_MAX_FILE_BYTES) return 'That photo is bigger than 5 MB. Choose a smaller one.';
  return '';
}

