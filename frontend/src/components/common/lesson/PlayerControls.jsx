import Icon from '../Icon.jsx';

export const clock = (seconds) => {
  const total = Math.max(0, Math.round(seconds || 0));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

export const SPEEDS = [0.75, 1, 1.25, 1.5];

/**
 * The same control bar under every lesson video: play or pause, replay, the
 * position, mute and volume, speed, captions, picture in picture and full
 * screen. A control is shown only when the player can do it (its handler is set).
 */
export default function PlayerControls({
  title, playing, ready, muted, time, length, captions, volume = 1, speed = 1, full = false,
  onToggle, onReplay, onMute, onVolume, onSpeed, onCaptions, onPip, onFullscreen, onSeek,
}) {
  return (
    <div className="watch-card__controls" role="group" aria-label={`Video controls: ${title}`}>
      <button type="button" className="watch-card__button is-primary" onClick={onToggle} aria-label={playing ? 'Pause' : 'Play'}>
        <Icon name={playing ? 'pause' : 'play'} size={18} /> {playing ? 'Pause' : 'Play'}
      </button>
      <button type="button" className="watch-card__button" onClick={onReplay} disabled={!ready}><Icon name="refresh" size={18} /> Replay</button>
      {onMute && <button type="button" className="watch-card__button" onClick={onMute} disabled={!ready} aria-pressed={muted}>{muted ? 'Sound off' : 'Mute'}</button>}
      {onVolume && (
        <label className="watch-card__volume">
          <span className="watch-card__sr">Volume</span>
          <input type="range" min="0" max="100" step="5" value={Math.round((muted ? 0 : volume) * 100)} onChange={(event) => onVolume(Number(event.target.value) / 100)} disabled={!ready} aria-label="Volume" />
        </label>
      )}
      {onSpeed && (
        <label className="watch-card__speed">
          <span>Speed</span>
          <select value={speed} onChange={(event) => onSpeed(Number(event.target.value))} disabled={!ready} aria-label="Playback speed">
            {SPEEDS.map((value) => <option key={value} value={value}>{value}x</option>)}
          </select>
        </label>
      )}
      {onCaptions && (
        <button type="button" className="watch-card__button" onClick={onCaptions} aria-pressed={captions}>{captions ? 'Captions on' : 'Captions'}</button>
      )}
      {onPip && <button type="button" className="watch-card__button" onClick={onPip} disabled={!ready}>Picture in picture</button>}
      {onFullscreen && (
        <button type="button" className="watch-card__button watch-card__full" onClick={onFullscreen} aria-label={full ? 'Exit full screen' : 'Full screen'} aria-pressed={full}>
          <Icon name={full ? 'collapse' : 'expand'} size={18} /> {full ? 'Exit full screen' : 'Full screen'}
        </button>
      )}
      <div className="watch-card__scrub">
        <input type="range" min="0" max={Math.max(1, Math.round(length))} step="1" value={Math.round(time)} onChange={(event) => onSeek(Number(event.target.value))} disabled={!ready} aria-label="Video position" aria-valuetext={`${clock(time)} of ${clock(length)}`} />
        <span>{clock(time)} / {length ? clock(length) : '0:00'}</span>
      </div>
    </div>
  );
}
