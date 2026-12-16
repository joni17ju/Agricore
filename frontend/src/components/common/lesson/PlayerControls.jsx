import Icon from '../Icon.jsx';

export const clock = (seconds) => {
  const total = Math.max(0, Math.round(seconds || 0));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

/** The same controls under every lesson video: play or pause, replay, mute, captions and position. */
export default function PlayerControls({ title, playing, ready, muted, time, length, captions, onToggle, onReplay, onMute, onCaptions, onSeek }) {
  return (
    <div className="watch-card__controls" role="group" aria-label={`Video controls: ${title}`}>
      <button type="button" className="watch-card__button is-primary" onClick={onToggle}>
        <Icon name={playing ? 'pause' : 'play'} size={18} /> {playing ? 'Pause' : 'Play'}
      </button>
      <button type="button" className="watch-card__button" onClick={onReplay} disabled={!ready}><Icon name="refresh" size={18} /> Replay</button>
      {onMute && <button type="button" className="watch-card__button" onClick={onMute} disabled={!ready} aria-pressed={muted}>{muted ? 'Sound off' : 'Mute'}</button>}
      {onCaptions && (
        <button type="button" className="watch-card__button" onClick={onCaptions} aria-pressed={captions}>{captions ? 'Captions on' : 'Captions'}</button>
      )}
      <div className="watch-card__scrub">
        <input type="range" min="0" max={Math.max(1, Math.round(length))} step="1" value={Math.round(time)} onChange={(event) => onSeek(Number(event.target.value))} disabled={!ready} aria-label="Video position" aria-valuetext={`${clock(time)} of ${clock(length)}`} />
        <span>{clock(time)} / {length ? clock(length) : '0:00'}</span>
      </div>
    </div>
  );
}
