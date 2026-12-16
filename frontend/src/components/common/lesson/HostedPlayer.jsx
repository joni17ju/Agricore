import { useRef, useState } from 'react';
import Icon from '../Icon.jsx';
import PlayerFrame from './PlayerFrame.jsx';

/**
 * A video file shipped with the app: no logo, no overlay, our own controls.
 * Nothing is downloaded before Play (preload none). At the end it goes back
 * to the start and shows the poster again.
 */
export default function HostedPlayer({ src, title, source }) {
  const video = useRef(null);
  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(0);
  const [failed, setFailed] = useState(false);
  const captions = video.current?.textTracks?.length > 0;
  const [showCaptions, setShowCaptions] = useState(false);
  const [volume, setVolume] = useState(1);
  const [speed, setSpeed] = useState(1);
  const pip = typeof document !== 'undefined' && document.pictureInPictureEnabled;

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
    node.playbackRate = speed;
    setStarted(false);
    setTime(0);
  };
  const toggleCaptions = () => {
    const track = video.current.textTracks[0];
    track.mode = showCaptions ? 'hidden' : 'showing';
    setShowCaptions(!showCaptions);
  };

  const changeVolume = (value) => {
    video.current.volume = value;
    video.current.muted = value === 0;
    setVolume(value);
    setMuted(value === 0);
  };
  const changeSpeed = (value) => {
    video.current.playbackRate = value;
    setSpeed(value);
  };
  const togglePip = () => {
    if (document.pictureInPictureElement) document.exitPictureInPicture().catch(() => {});
    else video.current.requestPictureInPicture?.().catch(() => {});
  };
  const link = source || src;

  if (failed) {
    return (
      <div className="watch-card__screen">
        <p className="watch-card__failed" role="status">
          This video could not play. {link && <a href={link} target="_blank" rel="noopener noreferrer">Open the source</a>}
        </p>
      </div>
    );
  }

  return (
    <PlayerFrame
      title={title}
      controls={{
        title, playing, ready: started, muted, time, length, captions: showCaptions, volume, speed,
        onToggle: toggle, onReplay: replay,
        onMute: () => { video.current.muted = !muted; setMuted(!muted); },
        onVolume: changeVolume,
        onSpeed: changeSpeed,
        onCaptions: captions ? toggleCaptions : null,
        onPip: pip ? togglePip : null,
        onSeek: (value) => { video.current.currentTime = value; setTime(value); },
      }}
    >
      <div className="watch-card__screen">
        {(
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
        {!started && (
          <button type="button" className="watch-card__poster is-clear" onClick={toggle} aria-label={`Play video: ${title}`}>
            <span className="watch-card__disc" aria-hidden="true"><Icon name="play" size={28} /></span>
          </button>
        )}
      </div>
    </PlayerFrame>
  );
}
