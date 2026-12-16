import { useRef, useState } from 'react';
import Icon from '../Icon.jsx';
import { figureKind } from '../../../utils/lessonFigures.js';
import { videoPlayerUrl } from '../../../utils/richText.js';
import './watch-card.css';

const MAX_LOOPS = 3;
const PLAYER_ORIGINS = { youtube: 'https://www.youtube-nocookie.com', vimeo: 'https://player.vimeo.com' };

/** The player address after the student taps Play: captions on for YouTube. */
function playerSrc({ provider, id }) {
  const base = videoPlayerUrl(provider, id);
  if (!base) return null;
  const extra = provider === 'youtube' ? 'autoplay=1&enablejsapi=1&cc_load_policy=1&playsinline=1' : 'autoplay=1';
  return `${base}${base.includes('?') ? '&' : '?'}${extra}`;
}

/** Tells the owner's player to play or pause. */
function tellPlayer(frame, provider, action) {
  const message = provider === 'youtube'
    ? { event: 'command', func: action === 'play' ? 'playVideo' : 'pauseVideo', args: [] }
    : { method: action };
  frame?.contentWindow?.postMessage(JSON.stringify(message), PLAYER_ORIGINS[provider]);
}

/**
 * The "Watch and learn" card of a lesson. Nothing from the video's owner loads
 * until the student taps Play, and nothing plays by itself.
 */
export default function WatchCard({ item }) {
  const media = figureKind(item);
  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const frame = useRef(null);
  const video = useRef(null);
  const loops = useRef(0);
  if (media.kind !== 'video-link' && media.kind !== 'video-file') return null;

  const src = media.kind === 'video-link' ? playerSrc(media.video) : null;
  const source = item.creditUrl || (media.kind === 'video-link' ? item.url : '');
  const titleId = `watch-${item.assetId}`;

  const play = () => {
    setPlaying(true);
    if (media.kind === 'video-file') {
      if (video.current?.ended) loops.current = 0;
      video.current?.play().catch(() => setFailed(true));
    } else if (started) tellPlayer(frame.current, media.video.provider, 'play');
    setStarted(true);
  };
  const pause = () => {
    setPlaying(false);
    if (media.kind === 'video-file') video.current?.pause();
    else tellPlayer(frame.current, media.video.provider, 'pause');
  };
  // A hosted loop repeats, but only a few times.
  const ended = () => {
    loops.current += 1;
    if (loops.current < MAX_LOOPS) video.current?.play().catch(() => setFailed(true));
    else {
      loops.current = 0;
      setPlaying(false);
    }
  };

  return (
    <section className="watch-card" aria-labelledby={titleId}>
      <p className="watch-card__label"><Icon name="play" size={14} /> Watch and learn</p>
      <p className="watch-card__title" id={titleId}>{item.title || 'Lesson video'}</p>
      {item.caption && <p className="watch-card__caption">{item.caption}</p>}

      <div className="watch-card__screen">
        {failed && <p className="watch-card__failed" role="status">This video could not play. Open the source instead.</p>}
        {!failed && media.kind === 'video-file' && (
          <video ref={video} src={item.url} poster={item.url.replace(/\.(mp4|webm)$/, '.webp')} muted playsInline preload="metadata" onEnded={ended} onError={() => setFailed(true)} aria-label={item.title || 'Lesson video'} />
        )}
        {!failed && media.kind === 'video-link' && started && src && (
          <iframe
            ref={frame}
            src={src}
            title={item.title || 'Lesson video'}
            referrerPolicy="strict-origin-when-cross-origin"
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            sandbox="allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox"
          />
        )}
        {!failed && media.kind === 'video-link' && !started && (
          <button type="button" className="watch-card__poster" onClick={play} aria-label={`Play video: ${item.title || 'Lesson video'}`}>
            <span className="watch-card__disc" aria-hidden="true"><Icon name="play" size={28} /></span>
            <span aria-hidden="true">Tap to load the video</span>
          </button>
        )}
      </div>

      <div className="watch-card__controls">
        <button type="button" className="watch-card__button is-primary" onClick={play} disabled={failed}><Icon name="play" size={18} /> Play</button>
        <button type="button" className="watch-card__button" onClick={pause} disabled={failed || !playing}>Pause</button>
      </div>

      {item.description && <p className="watch-card__description"><strong>What you will see:</strong> {item.description}</p>}
      <p className="watch-card__credit">
        {item.credit && <span>{item.credit}</span>}
        {source && <a href={source} target="_blank" rel="noopener noreferrer">Open the source</a>}
      </p>
    </section>
  );
}
