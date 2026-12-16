import { useRef, useState } from 'react';
import Icon from '../Icon.jsx';
import PlayerControls from './PlayerControls.jsx';

/**
 * A video file shipped with the app: no logo, no overlay, our own controls.
 * Nothing is downloaded before Play (preload none). At the end it goes back
 * to the start and shows the poster again.
 */
export default function HostedPlayer({ src, title }) {
  const video = useRef(null);
  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(0);
  const [failed, setFailed] = useState(false);
  const captions = video.current?.textTracks?.length > 0;
  const [showCaptions, setShowCaptions] = useState(false);

  const toggle = () => {
    const node = video.current;
    setStarted(true);
    if (node.paused) node.play().catch(() => setFailed(true));
    else node.pause();
  };
  const replay = () => {
    video.current.currentTime = 0;
    video.current.play().catch(() => setFailed(true));
  };
  const ended = () => {
    const node = video.current;
    node.pause();
    node.currentTime = 0;
    node.load();
    setStarted(false);
    setTime(0);
  };
  const toggleCaptions = () => {
    const track = video.current.textTracks[0];
    track.mode = showCaptions ? 'hidden' : 'showing';
    setShowCaptions(!showCaptions);
  };

  return (
    <>
      <div className="watch-card__screen">
        {failed ? <p className="watch-card__failed" role="status">This video could not play. Open the source instead.</p> : (
          <video
            ref={video}
            src={src}
            poster={src.replace(/\.(mp4|webm)$/, '.webp')}
            preload="none"
            playsInline
            aria-label={title}
            onClick={toggle}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onLoadedMetadata={(event) => setLength(event.currentTarget.duration)}
            onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
            onEnded={ended}
            onError={() => setFailed(true)}
          />
        )}
        {!failed && !started && (
          <button type="button" className="watch-card__poster is-clear" onClick={toggle} aria-label={`Play video: ${title}`}>
            <span className="watch-card__disc" aria-hidden="true"><Icon name="play" size={28} /></span>
          </button>
        )}
      </div>
      {!failed && (
        <PlayerControls
          title={title} playing={playing} ready={started} muted={muted} time={time} length={length} captions={showCaptions}
          onToggle={toggle} onReplay={replay}
          onMute={() => { video.current.muted = !muted; setMuted(!muted); }}
          onCaptions={captions ? toggleCaptions : null}
          onSeek={(value) => { video.current.currentTime = value; setTime(value); }}
        />
      )}
    </>
  );
}
