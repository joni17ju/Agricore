import { useEffect, useId, useRef, useState } from 'react';
import Icon from '../Icon.jsx';

export const clock = (seconds) => {
  const total = Math.max(0, Math.round(seconds || 0));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

export const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
export const speedText = (value) => `${value}x`;

/** The speaker icon follows the state: muted, low or high. */
export const volumeIcon = (muted, volume) => (muted || volume === 0 ? 'volume-off' : volume < 0.5 ? 'volume-low' : 'volume-high');

/** One icon button: a full name for screen readers and a tooltip (hover and keyboard focus, never on touch). */
function IconButton({ label, shortcut, icon, size = 20, className = '', pressed, tipAlign, children, ...props }) {
  return (
    <button type="button" className={`watch-card__button ${className}`} aria-label={label} aria-pressed={pressed} {...props}>
      <span className="watch-card__disc-icon">{children ?? <Icon name={icon} size={size} />}</span>
      <span className={`watch-card__tip ${tipAlign ? `is-${tipAlign}` : ''}`} aria-hidden="true">
        {label}{shortcut && <kbd>{shortcut}</kbd>}
      </span>
    </button>
  );
}

/** The speed pill ("1x") and its small menu. */
function SpeedMenu({ speed, ready, onSpeed }) {
  const [open, setOpen] = useState(false);
  const wrapper = useRef(null);
  const button = useRef(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return undefined;
    wrapper.current?.querySelector('[aria-checked="true"]')?.focus();
    const away = (event) => { if (!wrapper.current?.contains(event.target)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);

  const close = (focusButton = true) => {
    setOpen(false);
    if (focusButton) button.current?.focus();
  };
  const pick = (value) => {
    onSpeed(value);
    close();
  };
  const onMenuKey = (event) => {
    const items = [...wrapper.current.querySelectorAll('[role="menuitemradio"]')];
    const at = items.indexOf(document.activeElement);
    if (event.key === 'Escape') close();
    else if (event.key === 'Tab') setOpen(false);
    else if (event.key === 'ArrowDown') items[(at + 1) % items.length].focus();
    else if (event.key === 'ArrowUp') items[(at - 1 + items.length) % items.length].focus();
    else if (event.key === 'Home') items[0].focus();
    else if (event.key === 'End') items[items.length - 1].focus();
    else return;
    // The player's own shortcuts (arrows seek, Escape leaves full screen) must not also run.
    if (event.key !== 'Tab') {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  return (
    <div className="watch-card__speed" ref={wrapper}>
      <button
        ref={button}
        type="button"
        className="watch-card__pill"
        aria-label="Playback speed"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        disabled={!ready}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="watch-card__pill-face">{speedText(speed)}</span>
        <span className="watch-card__tip" aria-hidden="true">Playback speed<kbd>, .</kbd></span>
      </button>
      {open && (
        <div className="watch-card__menu" id={menuId} role="menu" aria-label="Playback speed" onKeyDown={onMenuKey}>
          {SPEEDS.map((value) => (
            <button key={value} type="button" role="menuitemradio" aria-checked={value === speed} tabIndex={value === speed ? 0 : -1} onClick={() => pick(value)}>
              {speedText(value)}
              {value === speed && <Icon name="check" size={16} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Says what changed, politely, for screen readers (it is not shown). */
function useAnnounce({ playing, muted, speed, full }) {
  const [message, setMessage] = useState('');
  const before = useRef({ playing, muted, speed, full });
  useEffect(() => {
    const was = before.current;
    if (was.playing !== playing) setMessage(playing ? 'Playing' : 'Paused');
    else if (was.muted !== muted) setMessage(muted ? 'Sound off' : 'Sound on');
    else if (was.speed !== speed) setMessage(`Speed ${speedText(speed)}`);
    else if (was.full !== full) setMessage(full ? 'Full screen' : 'Left full screen');
    before.current = { playing, muted, speed, full };
  }, [playing, muted, speed, full]);
  return message;
}

/**
 * The same compact control bar under every lesson video, in one row: play or pause, replay,
 * mute, a short volume slider (not on phones), then speed, captions, picture in picture and
 * full screen on the right. Icon buttons only (the speed pill shows "1x"). A control is shown
 * only when the player can do it (its handler is set). The position bar is a thin line below.
 */
export default function PlayerControls({
  title, playing, ready, muted, time, length, captions, volume = 1, speed = 1, full = false,
  onToggle, onReplay, onMute, onVolume, onSpeed, onCaptions, onPip, onFullscreen, onSeek,
}) {
  const message = useAnnounce({ playing, muted, speed, full });
  return (
    <div className="watch-card__controls" role="group" aria-label={`Video controls: ${title}`}>
      <div className="watch-card__row">
        <IconButton label={playing ? 'Pause' : 'Play'} shortcut="K" icon={playing ? 'pause' : 'play'} className="is-primary" pressed={playing} onClick={onToggle} tipAlign="start" />
        <IconButton label="Replay from the start" icon="refresh" onClick={onReplay} disabled={!ready} />
        {onMute && <IconButton label={muted ? 'Unmute' : 'Mute'} shortcut="M" icon={volumeIcon(muted, volume)} pressed={muted} onClick={onMute} disabled={!ready} />}
        {onVolume && (
          <label className="watch-card__volume">
            <span className="watch-card__sr">Volume</span>
            <input type="range" min="0" max="100" step="5" value={Math.round((muted ? 0 : volume) * 100)} onChange={(event) => onVolume(Number(event.target.value) / 100)} disabled={!ready} aria-label="Volume" />
          </label>
        )}
        <span className="watch-card__spacer" />
        {onSpeed && <SpeedMenu speed={speed} ready={ready} onSpeed={onSpeed} />}
        {onCaptions && <IconButton label="Captions" icon="captions" pressed={captions} onClick={onCaptions} />}
        {onPip && <IconButton label="Picture in picture" icon="pip" className="watch-card__pip" onClick={onPip} disabled={!ready} />}
        {onFullscreen && <IconButton label={full ? 'Exit full screen' : 'Full screen'} shortcut="F" icon={full ? 'collapse' : 'expand'} className="watch-card__full" pressed={full} onClick={onFullscreen} tipAlign="end" />}
      </div>
      <div className="watch-card__scrub">
        <input type="range" min="0" max={Math.max(1, Math.round(length))} step="1" value={Math.round(time)} onChange={(event) => onSeek(Number(event.target.value))} disabled={!ready} aria-label="Video position" aria-valuetext={`${clock(time)} of ${clock(length)}`} />
        <span>{clock(time)} / {length ? clock(length) : '0:00'}</span>
      </div>
      <span className="watch-card__sr" role="status" aria-live="polite">{message}</span>
    </div>
  );
}
