/**
 * Video cards ("Watch and learn") as blocks inside the lesson text:
 *
 *   <div data-video="youtube" data-id="..." data-card="true" data-size="medium"
 *        data-title="..." data-notice="..." data-about="..." data-credit="..."></div>
 *
 * The place of the block in the Abstraction is its place for students. The same
 * component (WatchCard) draws it in the editor and on the student page.
 * Lessons saved earlier keep their card in the media list (lessons.mediaAssets,
 * placement "watch"): students still see it, and the editor opens it as a block.
 */
import { FIGURE_SIZES, MAX_VIDEO_CARDS, cardText, isValidVideoId } from './richText.js';

export { MAX_VIDEO_CARDS };
export const DEFAULT_CARD_SIZE = 'medium';
export const CARD_SIZES = FIGURE_SIZES;
export const CARD_SIZE_LABELS = { small: 'Small', medium: 'Medium', large: 'Large', full: 'Full width' };
/** The longest "What to notice" a teacher can type (older cards may hold more). */
export const NOTICE_LENGTH = 300;
export const TITLE_LENGTH = 200;

const ATTRIBUTES = [['title', 'data-title', 200], ['notice', 'data-notice', 600], ['about', 'data-about', 600], ['credit', 'data-credit', 300]];

/** The address students would see in a browser for this video. */
export const videoPageUrl = (provider, id) => (provider === 'vimeo' ? `https://vimeo.com/${id}` : `https://www.youtube.com/watch?v=${id}`);

/** The markup attributes of a card, always in the same order, without the empty ones. */
export function cardAttributes(card) {
  const size = CARD_SIZES.includes(card.size) ? card.size : DEFAULT_CARD_SIZE;
  const out = { 'data-video': card.provider, 'data-id': card.videoId, 'data-card': 'true', 'data-size': size };
  for (const [key, name, max] of ATTRIBUTES) {
    const value = cardText(max)(card[key]);
    if (value) out[name] = value;
  }
  return out;
}

/** A card read back from its element, or null when the video is not valid. */
export function readCard(element) {
  const provider = element.getAttribute('data-video');
  const videoId = element.getAttribute('data-id');
  if (!isValidVideoId(provider, videoId)) return null;
  const size = element.getAttribute('data-size');
  return {
    provider,
    videoId,
    size: CARD_SIZES.includes(size) ? size : DEFAULT_CARD_SIZE,
    ...Object.fromEntries(ATTRIBUTES.map(([key, name]) => [key, element.getAttribute(name) ?? ''])),
  };
}

/** What WatchCard draws for a card block. */
export const cardItem = (card, key) => ({
  assetId: `block-${key}`,
  title: card.title,
  caption: card.notice,
  description: card.about,
  credit: card.credit,
  url: videoPageUrl(card.provider, card.videoId),
});

/** The videos ("youtube:id") that already have a card block in this lesson text. */
export function videoCardIds(html) {
  if (typeof document === 'undefined' || !/data-card/.test(html ?? '')) return new Set();
  const template = document.createElement('template');
  template.innerHTML = html;
  return new Set([...template.content.querySelectorAll('div[data-card]')].map((el) => `${el.getAttribute('data-video')}:${el.getAttribute('data-id')}`));
}
