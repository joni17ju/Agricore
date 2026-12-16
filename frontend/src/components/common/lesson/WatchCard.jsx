import { useState } from 'react';
import Icon from '../Icon.jsx';
import { figureKind } from '../../../utils/lessonFigures.js';
import { videoPlayerUrl } from '../../../utils/richText.js';
import LessonAnimation from './LessonAnimation.jsx';
import YouTubePlayer from './YouTubePlayer.jsx';
import './watch-card.css';

/** Vimeo keeps its own controls; the frame is made only after a tap. */
function VimeoPlayer({ videoId, title }) {
  const [started, setStarted] = useState(false);
  return (
    <div className="watch-card__screen">
      {started ? (
        <iframe
          src={`${videoPlayerUrl('vimeo', videoId)}?autoplay=1`}
          title={title}
          referrerPolicy="strict-origin-when-cross-origin"
          allow="autoplay; picture-in-picture; fullscreen"
          allowFullScreen
          sandbox="allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox"
        />
      ) : (
        <button type="button" className="watch-card__poster" onClick={() => setStarted(true)} aria-label={`Play video: ${title}`}>
          <span className="watch-card__disc" aria-hidden="true"><Icon name="play" size={28} /></span>
          <span aria-hidden="true">Tap to load the video</span>
        </button>
      )}
    </div>
  );
}

/**
 * The "Watch and learn" card of a lesson. Nothing from the video's owner loads
 * until the student taps Play, and nothing plays by itself.
 */
export default function WatchCard({ item }) {
  const media = figureKind(item);
  const animated = media.kind === 'none' && Boolean(item.animationId);
  if (media.kind !== 'video-link' && media.kind !== 'video-file' && !animated) return null;

  const title = item.title || 'Lesson video';
  const source = item.creditUrl || (media.kind === 'video-link' ? item.url : '');
  const titleId = `watch-${item.assetId}`;

  return (
    <section className="watch-card" aria-labelledby={titleId}>
      <p className="watch-card__label"><Icon name="play" size={14} /> Watch and learn</p>
      <p className="watch-card__title" id={titleId}>{title}</p>
      {item.caption && <p className="watch-card__caption">{item.caption}</p>}

      {animated && <LessonAnimation animationId={item.animationId} title={title} />}
      {media.kind === 'video-file' && (
        <div className="watch-card__screen">
          <video src={item.url} poster={item.url.replace(/\.(mp4|webm)$/, '.webp')} controls muted playsInline preload="none" aria-label={title} />
        </div>
      )}
      {media.kind === 'video-link' && media.video.provider === 'youtube' && <YouTubePlayer videoId={media.video.id} title={title} source={source} />}
      {media.kind === 'video-link' && media.video.provider === 'vimeo' && <VimeoPlayer videoId={media.video.id} title={title} />}

      {item.description && <p className="watch-card__description"><strong>What you will see:</strong> {item.description}</p>}
      <p className="watch-card__credit">
        {item.credit && <span>{item.credit}</span>}
        {source && <a href={source} target="_blank" rel="noopener noreferrer">Open the source</a>}
      </p>
    </section>
  );
}
