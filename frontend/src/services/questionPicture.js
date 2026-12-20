/**
 * Pictures for 4 A's questions, made ready in the browser before upload:
 * JPG, PNG or WebP up to 5 MB; an optional center crop (4 by 3 or square);
 * the long side at most 1600 px; WebP of about 150 to 300 KB (JPEG where the
 * browser cannot write WebP); a 480 px thumbnail. Drawing on a canvas leaves
 * all metadata (location data) behind, and the server strips it again.
 */
import { api } from './apiClient.js';
import { ServiceError } from './serviceError.js';

import {
  PICTURE_LONG_SIDE, PICTURE_TARGET_BYTES, THUMB_LONG_SIDE, cropBox, dataUrlBytes, fileProblem, fitSize,
} from '../utils/picturePrep.js';

export * from '../utils/picturePrep.js';

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new ServiceError('That photo could not be opened. Try a JPG, PNG or WebP file.')); };
    img.src = url;
  });
}

function draw(img, box, size) {
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext('2d');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, size.width, size.height);
  context.imageSmoothingQuality = 'high';
  context.drawImage(img, box.sx, box.sy, box.sw, box.sh, 0, 0, size.width, size.height);
  return canvas;
}

/** WebP (or JPEG) at the highest quality that stays under the target. */
function encode(canvas, target) {
  let quality = 0.86;
  let out = canvas.toDataURL('image/webp', quality);
  const type = out.startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg';
  if (type === 'image/jpeg') out = canvas.toDataURL('image/jpeg', quality);
  while (dataUrlBytes(out) > target && quality > 0.45) {
    quality -= 0.08;
    out = canvas.toDataURL(type, quality);
  }
  return out;
}

/** The picture and its thumbnail as data URLs, with the picture's size. */
export async function makeQuestionPicture(file, { crop = 'original' } = {}) {
  const problem = fileProblem(file);
  if (problem) throw new ServiceError(problem);
  const img = await loadImage(file);
  const box = cropBox(img.naturalWidth, img.naturalHeight, crop);
  const size = fitSize(box.sw, box.sh, PICTURE_LONG_SIDE);
  const image = encode(draw(img, box, size), PICTURE_TARGET_BYTES);
  const thumb = encode(draw(img, box, fitSize(box.sw, box.sh, THUMB_LONG_SIDE)), 60 * 1024);
  return { image, thumb, width: size.width, height: size.height };
}

/** Makes the picture ready and uploads it. Answers { pictureId, width, height }. */
export async function uploadQuestionPicture(lessonId, file, { crop = 'original' } = {}) {
  const ready = await makeQuestionPicture(file, { crop });
  const saved = await api.post(`/lessons/${lessonId}/pictures`, { image: ready.image, thumb: ready.thumb });
  return { pictureId: saved.pictureId, width: saved.width, height: saved.height };
}
