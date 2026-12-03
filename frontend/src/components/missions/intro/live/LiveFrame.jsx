import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useReducedMotion } from './liveHooks.js';

/*
 * The frame every live game preview on the mission intro shares:
 *
 *  - SCALING: the miniature is drawn at a fixed design size (like a small
 *    copy of the game screen) and scaled to COVER the frame: never
 *    distorted; on a narrow or short frame the edges are cropped.
 *  - PAUSING: the demo stops while the frame is off screen or the tab is
 *    hidden (no timers run, CSS animations are paused).
 *  - REDUCED MOTION: one still frame, no animation at all.
 *  - REPLAY: a tap (or click) on the preview starts the demo again.
 *  - DECORATIVE: aria-hidden; the caption under it is the text alternative.
 *
 * children is a function ({ paused, still, run }) => the miniature, where
 * `run` changes on every replay.
 */
export default function LiveFrame({ kind, width = 640, height = 400, children }) {
  const ref = useRef(null);
  const [scale, setScale] = useState(null);
  const [visible, setVisible] = useState(true);
  const [tabHidden, setTabHidden] = useState(() => typeof document !== 'undefined' && document.visibilityState === 'hidden');
  const [run, setRun] = useState(0);
  const still = useReducedMotion();

  // Cover the frame: the larger of the two ratios, centred.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const fit = () => {
      const r = el.getBoundingClientRect();
      if (r.width && r.height) setScale(Math.max(r.width / width, r.height / height));
    };
    fit();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [width, height]);

  // Off screen: pause.
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.05 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Tab hidden: pause.
  useEffect(() => {
    const change = () => setTabHidden(document.visibilityState === 'hidden');
    document.addEventListener('visibilitychange', change);
    return () => document.removeEventListener('visibilitychange', change);
  }, []);

  const paused = !visible || tabHidden;
  return (
    <div
      ref={ref}
      className={`mi-live mi-live--${kind} ${paused ? 'is-paused' : ''} ${still ? 'is-still' : ''}`}
      data-preview={kind}
      aria-hidden="true"
      onClick={() => setRun((n) => n + 1)}
    >
      <div
        className="mi-live__stage"
        style={{ width, height, transform: `translate(-50%, -50%) scale(${scale ?? 1})`, visibility: scale ? undefined : 'hidden' }}
      >
        {children({ paused, still, run })}
      </div>
    </div>
  );
}
