import Icon from '../Icon.jsx';
import { figureKind } from '../../../utils/lessonFigures.js';
import HostedPlayer from './HostedPlayer.jsx';
import VimeoPlayer from './VimeoPlayer.jsx';
import YouTubePlayer from './YouTubePlayer.jsx';
import './watch-card.css';

/**
 * The "Watch and learn" card of a lesson. Nothing from the video's owner loads
 * until the student taps Play, and nothing plays by itself.
 *
 * The lesson editor shows the same card (mode="edit"): it looks the same but
 * does not play or take the focus, so a click selects the block.
 *
 * @param {'small'|'medium'|'large'|'full'} [size] how wide the card is; always full width on phones
 */
export default function WatchCard({ item, size = 'full', mode = 'view' }) {
  const media = figureKind(item);
  if (media.kind !== 'video-link' && media.kind !== 'video-file') return null;

  const title = item.title || 'Lesson video';
  // A hosted file keeps its licence link. A YouTube or Vimeo video plays here, so the
  // lesson never links out to the video site.
  const source = media.kind === 'video-file' ? item.creditUrl : '';
  const titleId = `watch-${item.assetId}`;

  return (
    <section className="watch-card" data-size={size} aria-labelledby={titleId} inert={mode === 'edit'}>
      <p className="watch-card__label"><Icon name="play" size={14} /> Watch and learn</p>
      <p className="watch-card__title" id={titleId}>{title}</p>
      {item.caption && <p className="watch-card__caption">{item.caption}</p>}

      {media.kind === 'video-file' && <HostedPlayer src={item.url} title={title} source={item.creditUrl} />}
      {media.kind === 'video-link' && media.video.provider === 'youtube' && <YouTubePlayer videoId={media.video.id} title={title} />}
      {media.kind === 'video-link' && media.video.provider === 'vimeo' && <VimeoPlayer videoId={media.video.id} title={title} />}

      {item.description && <p className="watch-card__description"><strong>What you will see:</strong> {item.description}</p>}
      <p className="watch-card__credit">
        {item.credit && <span>{item.credit}</span>}
        {source && <a href={source} target="_blank" rel="noopener noreferrer">Open the source</a>}
      </p>
    </section>
  );
}
