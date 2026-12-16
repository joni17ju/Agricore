import { useState } from 'react';
import { figureKind, isWatchCard, visibleFigures } from '../../../utils/lessonFigures.js';
import Icon from '../Icon.jsx';
import VideoEmbed from '../VideoEmbed.jsx';
import FigureGallery, { FigureCredit } from './FigureGallery.jsx';

/** One figure: picture (opens larger), video file or video link, with its caption and credit. */
export function FigureCard({ item, kind, video, onOpen }) {
  return (
    <figure className={`lesson-figcard lesson-figcard--${kind}`}>
      {kind === 'image' && (
        <button
          type="button"
          className="lesson-figcard__frame lesson-figcard__open"
          onClick={(event) => onOpen(event.currentTarget)}
          aria-label={`Open larger: ${item.title || 'figure'}`}
        >
          <img src={item.url} alt={item.title || ''} width="1600" height="1200" loading="lazy" decoding="async" />
          <span className="lesson-figcard__zoom" aria-hidden="true"><Icon name="zoom-in" size={16} /></span>
        </button>
      )}
      {kind === 'video-file' && (
        <div className="lesson-figcard__frame">
          <video src={item.url} controls preload="metadata" aria-label={item.title || 'Lesson video'} />
        </div>
      )}
      {kind === 'video-link' && <VideoEmbed provider={video.provider} videoId={video.id} title={item.title || 'Lesson video'} />}
      <figcaption className="lesson-figcard__text">
        {item.title && <strong className="lesson-figcard__title">{item.title}</strong>}
        {item.caption && <span className="lesson-figcard__caption">{item.caption}</span>}
        <FigureCredit item={item} />
      </figcaption>
    </figure>
  );
}

/** The figures students see as cards (real picture or video, never a watch card). */
export const figureCards = (items) => visibleFigures(items).filter((item) => !isWatchCard(item)).map((item) => ({ item, ...figureKind(item) })).filter((f) => f.kind !== 'none');

/**
 * "Figures and photos" at the end of a lesson: only the figures that have a
 * real picture or video (empty slots are never shown), as cards with the
 * title, caption and credit. A picture opens larger in a dialog that steps
 * through the lesson's pictures. Nothing at all is rendered when the lesson
 * has no real figure. Only old format lessons use it: in a 4 A's lesson each
 * figure sits inside the Abstraction (see LessonDocument).
 */
export default function LessonFigures({ items }) {
  const figures = figureCards(items);
  const pictures = figures.filter((f) => f.kind === 'image').map((f) => f.item);
  const [open, setOpen] = useState(null);
  if (figures.length === 0) return null;

  return (
    <section className="lesson-plates" aria-labelledby="lesson-figures-title">
      <h2 id="lesson-figures-title" className="lesson-plates__label">Figures and photos</h2>
      <div className="lesson-plates__grid">
        {figures.map(({ item, kind, video }) => (
          <FigureCard key={item.assetId} item={item} kind={kind} video={video} onOpen={(opener) => setOpen({ index: pictures.indexOf(item), opener })} />
        ))}
      </div>
      <FigureGallery items={pictures} index={open?.index ?? null} opener={open?.opener} onIndex={(index) => setOpen((o) => ({ ...o, index }))} onClose={() => setOpen(null)} />
    </section>
  );
}
