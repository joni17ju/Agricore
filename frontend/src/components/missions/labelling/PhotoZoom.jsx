import { useCallback, useEffect, useRef, useState } from 'react';
import Icon from '../../common/Icon.jsx';

const MIN = 1;
const MAX = 5;
const STEP = 1.5;
/** How close one tap on a number goes. */
const PART_ZOOM = 2.5;
/** How long the smooth move to a part takes (none under reduced motion, see the CSS). */
const GLIDE_MS = 320;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/**
 * A closer look at a round's photo: zoom with the + and - buttons, a pinch,
 * the mouse wheel or the keyboard (+, -, arrow keys, 0), and drag to move
 * around. The numbered pins show where each box points: one tap, click, or
 * Enter or Space on a number glides to that part (about 2.5x, centred on it).
 * The round X (or Escape) closes it in one tap. It opens over the stage and
 * does not change the board, so the cards, tries and timer stay as they are.
 */
export default function PhotoZoom({ src, alt, width, height, pins, credit, onClose }) {
  const viewRef = useRef(null);
  const closeRef = useRef(null);
  const [view, setView] = useState({ s: 1, x: 0, y: 0 });
  // True for a moment while the view glides to a part.
  const [gliding, setGliding] = useState(false);
  const glideTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(glideTimer.current), []);
  const pointers = useRef(new Map());
  const gesture = useRef(null);

  // Keep the photo inside the view: it can never be pushed fully out of sight.
  const fit = useCallback((next) => {
    const el = viewRef.current;
    if (!el) return next;
    const s = clamp(next.s, MIN, MAX);
    const maxX = ((s - 1) * el.clientWidth) / 2;
    const maxY = ((s - 1) * el.clientHeight) / 2;
    return { s, x: clamp(next.x, -maxX, maxX), y: clamp(next.y, -maxY, maxY) };
  }, []);

  /** Zoom by `factor` keeping the point (cx, cy), measured from the view's centre, still. */
  const zoomAt = useCallback((factor, cx = 0, cy = 0) => {
    setView((v) => {
      const s = clamp(v.s * factor, MIN, MAX);
      const k = s / v.s;
      return fit({ s, x: cx - (cx - v.x) * k, y: cy - (cy - v.y) * k });
    });
  }, [fit]);
  const reset = () => setView({ s: 1, x: 0, y: 0 });

  /** Glides to one numbered part and centres it, about 2.5x. */
  const zoomToPin = (event) => {
    const el = viewRef.current;
    if (!el) return;
    const pin = event.currentTarget.getBoundingClientRect();
    const box = el.getBoundingClientRect();
    setView((v) => {
      // Where the part sits at scale 1, measured from the view's centre.
      const px = (pin.left + pin.width / 2 - box.left - box.width / 2 - v.x) / v.s;
      const py = (pin.top + pin.height / 2 - box.top - box.height / 2 - v.y) / v.s;
      const s = Math.max(v.s, PART_ZOOM);
      return fit({ s, x: -px * s, y: -py * s });
    });
    setGliding(true);
    window.clearTimeout(glideTimer.current);
    glideTimer.current = window.setTimeout(() => setGliding(false), GLIDE_MS);
  };

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === '+' || e.key === '=') zoomAt(STEP);
      else if (e.key === '-' || e.key === '_') zoomAt(1 / STEP);
      else if (e.key === '0') reset();
      else if (e.key.startsWith('Arrow')) {
        const d = 40;
        const dx = e.key === 'ArrowLeft' ? d : e.key === 'ArrowRight' ? -d : 0;
        const dy = e.key === 'ArrowUp' ? d : e.key === 'ArrowDown' ? -d : 0;
        if (!dx && !dy) return;
        e.preventDefault();
        setView((v) => fit({ ...v, x: v.x + dx, y: v.y + dy }));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, zoomAt, fit]);

  // The wheel needs a non-passive listener so the page does not scroll behind the dialog.
  useEffect(() => {
    const el = viewRef.current;
    if (!el) return undefined;
    const onWheel = (e) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  const centre = (p) => {
    const r = viewRef.current.getBoundingClientRect();
    return { x: p.x - r.left - r.width / 2, y: p.y - r.top - r.height / 2 };
  };
  const onPointerDown = (e) => {
    /*
     * A press on a number or a button is a tap, not a drag: capturing the
     * pointer here sent its click to the view instead, so a number could only
     * be used by double clicking the photo. Leave those to their own click.
     */
    if (e.target.closest?.('button')) return;
    viewRef.current.setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...pointers.current.values()];
    gesture.current = pts.length === 2
      ? { kind: 'pinch', dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), view }
      : { kind: 'pan', start: { x: e.clientX, y: e.clientY }, view };
  };
  const onPointerMove = (e) => {
    if (!pointers.current.has(e.pointerId) || !gesture.current) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    const pts = [...pointers.current.values()];
    if (g.kind === 'pinch' && pts.length === 2) {
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const mid = centre({ x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 });
      const s = clamp(g.view.s * (dist / Math.max(1, g.dist)), MIN, MAX);
      const k = s / g.view.s;
      setView(fit({ s, x: mid.x - (mid.x - g.view.x) * k, y: mid.y - (mid.y - g.view.y) * k }));
    } else if (g.kind === 'pan') {
      setView(fit({ ...g.view, x: g.view.x + e.clientX - g.start.x, y: g.view.y + e.clientY - g.start.y }));
    }
  };
  const onPointerUp = (e) => {
    pointers.current.delete(e.pointerId);
    const rest = [...pointers.current.values()];
    gesture.current = rest.length === 1 ? { kind: 'pan', start: rest[0], view } : null;
  };

  const pct = Math.round(view.s * 100);
  return (
    <div className="lab-zoom" role="dialog" aria-modal="true" aria-label={`Zoomed photo: ${alt}`}>
      <div className="lab-zoom__bar">
        <span className="lab-zoom__title">{alt}</span>
        <div className="lab-zoom__tools">
          <button type="button" className="lab-zoom__btn" onClick={() => zoomAt(1 / STEP)} disabled={view.s <= MIN} aria-label="Zoom out"><Icon name="minus" size={18} /></button>
          <span className="lab-zoom__level" aria-live="polite">{pct}%</span>
          <button type="button" className="lab-zoom__btn" onClick={() => zoomAt(STEP)} disabled={view.s >= MAX} aria-label="Zoom in"><Icon name="plus" size={18} /></button>
          <button type="button" className="lab-zoom__btn lab-zoom__btn--text" onClick={reset} disabled={view.s === 1 && !view.x && !view.y}>Reset view</button>
          <button type="button" ref={closeRef} className="lab-zoom__btn lab-zoom__btn--text is-close" onClick={onClose}>Close</button>
        </div>
      </div>
      <div
        ref={viewRef}
        className={`lab-zoom__view ${view.s > 1 ? 'is-zoomed' : ''}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={(e) => { const c = centre({ x: e.clientX, y: e.clientY }); if (view.s > 1) reset(); else zoomAt(2.5, c.x, c.y); }}
      >
        {/* Always above the photo: closes zoom and resets the view in one tap. */}
        <button type="button" className="lab-zoom__x" onClick={onClose} aria-label="Close zoom">
          <Icon name="x" size={22} />
        </button>
        <div className={`lab-zoom__layer ${gliding ? 'is-gliding' : ''}`} style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})` }}>
          <div className="lab-zoom__frame" style={width && height ? { aspectRatio: `${width} / ${height}` } : undefined}>
            <img src={src} alt={alt} width={width || undefined} height={height || undefined} draggable={false} />
            {pins.map((p) => (
              <button
                type="button"
                key={p.id}
                className="lab-zoom__pin"
                style={{ left: `${p.x}%`, top: `${p.y}%`, transform: `translate(-50%, -50%) scale(${1 / view.s})` }}
                onClick={zoomToPin}
                aria-label={`Zoom to part ${p.n}`}
              >
                {p.n}
              </button>
            ))}
          </div>
        </div>
      </div>
      <p className="lab-zoom__help">Tap a number to zoom to that part. Pinch, scroll or use the zoom buttons to look closer. Drag to move around. {credit}</p>
    </div>
  );
}
