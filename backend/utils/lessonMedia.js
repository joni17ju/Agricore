/**
 * The figures of a lesson (lessons.mediaAssets) as they may be stored, and
 * the ones students see.
 *
 * An item's url may be: null (an empty slot), an uploaded image or video
 * (a data URL of an allowed type), a photo shipped with the app (/images/…)
 * or, for a video, a YouTube or Vimeo link. Anything else is refused, so a
 * lesson can never point students at an arbitrary site or script.
 */
import { withEditorAnswers } from './questionKinds.js';
import { httpError } from './http.js';
import { publicFourAs } from './fourAs.js';

export const MEDIA_TYPES = ['image', 'video', 'animation'];
export const MAX_MEDIA_ITEMS = 40;
const LIMITS = { assetId: 80, title: 200, caption: 600, credit: 300, creditUrl: 500, placeholderKey: 80, anchor: 300, description: 600, animationId: 40 };

const DATA_IMAGE = /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=\s]+$/;
const DATA_VIDEO = /^data:video\/(mp4|webm|ogg);base64,[A-Za-z0-9+/=\s]+$/;
const SHIPPED = /^\/images\/[A-Za-z0-9/_.-]+\.(jpe?g|png|webp|gif|svg|mp4|webm)$/;
const VIDEO_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'youtube-nocookie.com', 'www.youtube-nocookie.com', 'vimeo.com', 'www.vimeo.com', 'player.vimeo.com']);

/** A YouTube or Vimeo address (https only). */
export function isVideoLink(value) {
  try {
    const u = new URL(value);
    return u.protocol === 'https:' && VIDEO_HOSTS.has(u.hostname);
  } catch {
    return false;
  }
}

/** Whether a url may be stored on an item of this type. */
export function isAllowedMediaUrl(url, type) {
  if (url === null || url === undefined || url === '') return true;
  if (typeof url !== 'string') return false;
  if (SHIPPED.test(url) && !url.includes('..')) return true;
  if (type === 'image') return DATA_IMAGE.test(url);
  return DATA_VIDEO.test(url) || DATA_IMAGE.test(url) || isVideoLink(url);
}

const text = (value, max, field) => {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') throw httpError(400, `mediaAssets: ${field} must be text.`);
  return value.trim().slice(0, max);
};

/** The list as it will be stored; throws 400 on anything not allowed. */
export function cleanMediaAssets(list) {
  if (!Array.isArray(list)) throw httpError(400, 'mediaAssets must be a list.');
  if (list.length > MAX_MEDIA_ITEMS) throw httpError(400, `A lesson can have at most ${MAX_MEDIA_ITEMS} figures.`);
  const ids = new Set();
  return list.map((item, i) => {
    if (!item || typeof item !== 'object') throw httpError(400, `mediaAssets[${i}] must be an object.`);
    const assetId = text(item.assetId, LIMITS.assetId, 'assetId');
    if (!assetId) throw httpError(400, `mediaAssets[${i}] needs an assetId.`);
    if (ids.has(assetId)) throw httpError(400, `mediaAssets: ${assetId} appears twice.`);
    ids.add(assetId);
    if (!MEDIA_TYPES.includes(item.type)) throw httpError(400, `mediaAssets[${i}].type must be image or video.`);
    const url = item.url === '' ? null : item.url ?? null;
    if (!isAllowedMediaUrl(url, item.type)) throw httpError(400, `mediaAssets[${i}]: that picture or video link is not allowed. Upload a JPG, PNG or WebP image, or paste a YouTube or Vimeo link.`);
    const creditUrl = text(item.creditUrl, LIMITS.creditUrl, 'creditUrl');
    if (creditUrl && !/^https:\/\//.test(creditUrl)) throw httpError(400, `mediaAssets[${i}].creditUrl must start with https://.`);
    // A card that students watch: only kept when it is marked as one.
    const watch = item.placement === 'watch'
      ? { placement: 'watch', anchor: text(item.anchor, LIMITS.anchor, 'anchor'), description: text(item.description, LIMITS.description, 'description') }
      : {};
    // A figure's place in the Abstraction: after the block that holds these words (kept only when set).
    if (item.placement !== 'watch') {
      const anchor = text(item.anchor, LIMITS.anchor, 'anchor');
      if (anchor) watch.anchor = anchor;
    }
    const animationId = item.placement === 'watch' ? text(item.animationId, LIMITS.animationId, 'animationId') : '';
    if (animationId && !/^[a-z0-9-]+$/.test(animationId)) throw httpError(400, `mediaAssets[${i}].animationId is not valid.`);
    if (animationId) watch.animationId = animationId;
    return {
      ...watch,
      assetId,
      type: item.type,
      title: text(item.title, LIMITS.title, 'title'),
      caption: text(item.caption, LIMITS.caption, 'caption'),
      url,
      credit: text(item.credit, LIMITS.credit, 'credit'),
      creditUrl,
      placeholderKey: text(item.placeholderKey, LIMITS.placeholderKey, 'placeholderKey') || null,
    };
  });
}

/** Only items with a real picture or video: what students may see. */
export const visibleMediaAssets = (list) => (list ?? []).filter((item) => typeof item?.url === 'string' && item.url.trim() !== '');

/** A lesson as a student receives it: no empty slots. */
export function forViewer(lesson, user) {
  if (user?.role === 'instructor' || user?.role === 'admin') return withEditorAnswers(lesson);
  const plain = typeof lesson?.toObject === 'function' ? lesson.toObject() : lesson;
  return {
    ...plain,
    mediaAssets: visibleMediaAssets(plain.mediaAssets),
    fourAs: publicFourAs(plain.fourAs),
    fourAsDraft: undefined,
  };
}
