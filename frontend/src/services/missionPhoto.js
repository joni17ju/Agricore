/**
 * Photos for the mission editor, made ready in the browser before upload: the
 * crop, the long side at most 2000 px, WebP, and a copy of 1000 px. Drawing on
 * a canvas leaves all metadata (location data) behind; the server removes it
 * again. A see-through background (a cut-out plant) stays see-through.
 */
import { PHOTO_RULES } from '../utils/missionContent.js';
import { dataUrlBytes, fitSize } from '../utils/picturePrep.js';
import { uploadLevelPhoto } from './missionContentService.js';
import { ServiceError } from './serviceError.js';

const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAIN_BYTES = 1.6 * 1024 * 1024;
const SMALL_BYTES = 500 * 1024;

export function photoFileProblem(file) {
  if (!TYPES.includes(file?.type)) return 'Use a JPG, PNG or WebP photo.';
  if (file.size > MAX_FILE_BYTES) return 'That photo is bigger than 20 MB. Choose a smaller one.';
  return '';
}

/** Opens a chosen file, or a photo that is already in the level (to crop it). */
export function openPhoto(source) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = typeof source === 'string' ? source : URL.createObjectURL(source);
    if (typeof source === 'string') img.crossOrigin = 'anonymous';
    img.onload = () => resolve({ img, url, width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => reject(new ServiceError('That photo could not be opened. Try a JPG, PNG or WebP file.'));
    img.src = url;
  });
}

/** '' (good), 'warn' or 'block' for the size a photo will have. */
export function photoSizeCheck(width, height) {
  const long = Math.max(width, height);
  if (long < PHOTO_RULES.blockBelow) return { level: 'block', text: `Too small: ${width} by ${height}. The long side needs ${PHOTO_RULES.blockBelow} pixels or more.` };
  if (long < PHOTO_RULES.warnBelow) return { level: 'warn', text: `A bit small: ${width} by ${height}. ${PHOTO_RULES.warnBelow} pixels or more looks sharper.` };
  return { level: 'good', text: `Good size: ${width} by ${height}.` };
}

/** The part of the photo a crop keeps, in pixels. `crop` is in parts of 1: { x, y, w, h }. */
export const cropPixels = ({ width, height }, crop) => ({
  sx: Math.round(crop.x * width), sy: Math.round(crop.y * height),
  sw: Math.max(1, Math.round(crop.w * width)), sh: Math.max(1, Math.round(crop.h * height)),
});

function draw(img, box, size, opaque) {
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const c = canvas.getContext('2d');
  if (opaque) { c.fillStyle = '#ffffff'; c.fillRect(0, 0, size.width, size.height); }
  c.imageSmoothingQuality = 'high';
  c.drawImage(img, box.sx, box.sy, box.sw, box.sh, 0, 0, size.width, size.height);
  return canvas;
}

function encode(img, box, long, target) {
  const size = fitSize(box.sw, box.sh, long);
  let canvas = draw(img, box, size, false);
  let type = 'image/webp';
  if (!canvas.toDataURL(type, 0.5).startsWith('data:image/webp')) {
    // A browser that cannot write WebP: JPEG, on white.
    type = 'image/jpeg';
    canvas = draw(img, box, size, true);
  }
  let quality = 0.88;
  let out = canvas.toDataURL(type, quality);
  while (dataUrlBytes(out) > target && quality > 0.4) {
    quality -= 0.08;
    out = canvas.toDataURL(type, quality);
  }
  return out;
}

/** Crops, makes smaller and uploads. Answers { src, small, width, height, warning? }. */
export async function uploadPhoto(missionId, photo, crop) {
  const box = cropPixels(photo, crop);
  return uploadLevelPhoto(missionId, {
    image: encode(photo.img, box, PHOTO_RULES.longSide, MAIN_BYTES),
    small: encode(photo.img, box, PHOTO_RULES.smallSide, SMALL_BYTES),
  });
}
