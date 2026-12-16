/**
 * Lesson figures ("Figures and photos", lessons.mediaAssets): which ones
 * students see and what kind each is. Pure, so the server checks, the tests
 * and the pages share one rule: an item without a real url is an empty slot
 * the instructor still has to fill, and it is never shown to students.
 */
import { parseVideoUrl } from './richText.js';

/** True when the item has a real picture or video. */
export const hasFigureMedia = (item) => (typeof item?.url === 'string' && item.url.trim() !== '')
  || (item?.placement === 'watch' && Boolean(item.animationId));

/** The figures students see, in order. */
export const visibleFigures = (items) => (items ?? []).filter(hasFigureMedia);

/** A "Watch and learn" card: shown inside the lesson, not with the figures at the end. */
export const isWatchCard = (item) => item?.placement === 'watch';
export const watchCards = (items) => visibleFigures(items).filter(isWatchCard);

const VIDEO_FILE = /^data:video\/|\.(mp4|webm|ogg)$/i;

/**
 * 'image' | 'video-file' | 'video-link' | 'none'. A video link is a YouTube or
 * Vimeo address (the hosts the lesson editor already embeds); `video` holds
 * its provider and id.
 */
export function figureKind(item) {
  if (!hasFigureMedia(item) || !item.url) return { kind: 'none' };
  if (VIDEO_FILE.test(item.url)) return { kind: 'video-file' };
  if (/^https?:\/\//i.test(item.url)) {
    const video = parseVideoUrl(item.url);
    return video ? { kind: 'video-link', video } : { kind: 'none' };
  }
  return { kind: 'image' };
}
