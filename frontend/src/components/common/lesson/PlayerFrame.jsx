import { useCallback, useEffect, useRef, useState } from 'react';
import Icon from '../Icon.jsx';
import PlayerControls, { SPEEDS } from './PlayerControls.jsx';

const IDLE_MS = 3000;
const fullscreenElement = () => document.fullscreenElement ?? document.webkitFullscreenElement ?? null;
/** Element full screen is missing on iPhone Safari: there we use the expanded mode. */
export const canFullscreen = () => typeof document !== 'undefined'
  && Boolean(document.fullscreenEnabled ?? document.webkitFullscreenEnabled)
  && Boolean(HTMLElement.prototype.requestFullscreen ?? HTMLElement.prototype.webkitRequestFullscreen);

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), a[href], iframe, video, [tabindex]:not([tabindex="-1"])';

/**
 * Wraps one lesson video (screen and control bar) and adds what every source
 * shares: full screen on the wrapper (so our controls stay visible), an
 * expanded mode where full screen is missing, a control bar that fades while
 * playing, and keyboard shortcuts. The bar sits under the picture, never on it,
 * so nothing of YouTube or Vimeo is covered.
 */
export default function PlayerFrame({ title, children, controls }) {
  const stage = useRef(null);
  const [full, setFull] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [idle, setIdle] = useState(false);
  const timer = useRef(0);
  const big = full || expanded;
  const { playing } = controls;

  // The bar shows again on any movement, tap or key, and fades after a quiet moment while playing.
  const wake = useCallback(() => {
    setIdle(false);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setIdle(true), IDLE_MS);
  }, []);
  useEffect(() => {
    if (playing) wake();
    else {
      window.clearTimeout(timer.current);
      setIdle(false);
    }
    return () => window.clearTimeout(timer.current);
  }, [playing, wake]);

  useEffect(() => {
    const change = () => setFull(Boolean(stage.current) && fullscreenElement() === stage.current);
    document.addEventListener('fullscreenchange', change);
    document.addEventListener('webkitfullscreenchange', change);
    return () => {
      document.removeEventListener('fullscreenchange', change);
      document.removeEventListener('webkitfullscreenchange', change);
    };
  }, []);

  // Expanded mode: the page behind does not scroll.
  useEffect(() => {
    if (!expanded) return undefined;
    const root = document.documentElement;
    const before = root.style.overflow;
    root.style.overflow = 'hidden';
    stage.current?.focus({ preventScroll: true });
    return () => { root.style.overflow = before; };
  }, [expanded]);

  const toggleFullscreen = () => {
    const node = stage.current;
    if (full) (document.exitFullscreen ?? document.webkitExitFullscreen)?.call(document);
    else if (expanded) setExpanded(false);
    else if (canFullscreen()) (node.requestFullscreen ?? node.webkitRequestFullscreen).call(node).catch?.(() => setExpanded(true));
    else setExpanded(true);
  };
  const exit = () => {
    if (full) (document.exitFullscreen ?? document.webkitExitFullscreen)?.call(document);
    setExpanded(false);
  };

  const changeSpeed = (step) => {
    if (!controls.onSpeed) return;
    const at = SPEEDS.indexOf(controls.speed ?? 1);
    const next = SPEEDS[Math.min(SPEEDS.length - 1, Math.max(0, (at < 0 ? 1 : at) + step))];
    controls.onSpeed(next);
  };

  const onKeyDown = (event) => {
    wake();
    const tag = event.target.tagName;
    if (event.key === 'Escape') {
      if (big) {
        event.preventDefault();
        exit();
      }
      return;
    }
    if (event.key === 'Tab' && expanded) {
      // Keep focus inside the expanded player.
      const items = [...stage.current.querySelectorAll(FOCUSABLE)].filter((node) => node.offsetParent !== null || node === document.activeElement);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === stage.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    const key = event.key.toLowerCase();
    const onButton = tag === 'BUTTON' || tag === 'A';
    if ((key === ' ' && !onButton) || key === 'k') controls.onToggle();
    else if (key === 'f') toggleFullscreen();
    else if (key === 'm' && controls.onMute && controls.ready) controls.onMute();
    else if (event.key === 'ArrowLeft' && controls.ready) controls.onSeek(Math.max(0, controls.time - 5));
    else if (event.key === 'ArrowRight' && controls.ready) controls.onSeek(Math.min(controls.length || Infinity, controls.time + 5));
    else if ((event.key === 'ArrowUp' || event.key === 'ArrowDown') && controls.onVolume && controls.ready) controls.onVolume(Math.min(1, Math.max(0, Math.round(((controls.muted ? 0 : controls.volume ?? 1) + (event.key === 'ArrowUp' ? 0.1 : -0.1)) * 10) / 10)));
    else if (key === ',' || key === '<') changeSpeed(-1);
    else if (key === '.' || key === '>') changeSpeed(1);
    else return;
    event.preventDefault();
  };

  const className = ['watch-card__stage', full && 'is-full', expanded && 'is-expanded', idle && playing && 'is-idle'].filter(Boolean).join(' ');
  return (
    <div
      ref={stage}
      className={className}
      tabIndex={-1}
      role={expanded ? 'dialog' : undefined}
      aria-modal={expanded || undefined}
      aria-label={expanded ? `Video: ${title}` : undefined}
      onKeyDown={onKeyDown}
      onPointerMove={wake}
      onPointerDown={wake}
      onFocus={wake}
    >
      {expanded && (
        <button type="button" className="watch-card__close" onClick={exit} aria-label="Close the big video">
          <Icon name="x" size={22} /> Close
        </button>
      )}
      {children}
      {big && <p className="watch-card__turn" role="note">Turn your phone sideways for a bigger picture.</p>}
      <PlayerControls {...controls} full={big} onFullscreen={toggleFullscreen} />
      <p className="watch-card__keys">Keyboard shortcuts: Space or K play, F full screen, M mute, left and right arrows skip 5 seconds, up and down arrows change the volume, comma and period change speed, Esc exits.</p>
    </div>
  );
}
