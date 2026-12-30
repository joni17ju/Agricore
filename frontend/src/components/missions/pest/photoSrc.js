export const PHOTO_BASE = '/images/entomology/module-3/';

/** Where a pest photo is: a photo changed in the mission editor has its own address, a built-in one is a file name. `thumb` is the smaller copy. */
export function pestPhotoSrc(photo, thumb = false) {
  if (photo?.src) return thumb ? photo.small || photo.src : photo.src;
  return photo?.file ? `${PHOTO_BASE}${thumb ? 'thumbs/' : ''}${photo.file}` : null;
}
