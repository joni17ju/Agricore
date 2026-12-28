import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import './image-inspector.css';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const TAP_MOVE = 6; // px: a pointer that moves further is a drag, not a tap
const DOUBLE_MS = 260; // a second tap within this time is a double tap
const DOUBLE_PX = 30;
const ELASTIC = 0.35; // how much an edge drag gives (0 to 1)
const ELASTIC_MAX = 48; // px
const HINT_KEY = 'agricore.inspectorHintSeen';
export const INSPECTOR_HINT = 'Drag to move. Pinch or use + and − to zoom.';

/**
 * A photo you can drag, zoom and tap: one component for every image a
 * student inspects.
 *
 * - Drag with a finger, pen or mouse (pointer capture, so a drag that leaves
 *   the photo keeps going). At 1x a drag gives a little and springs back.
 * - Zoom 1x to `maxZoom` (4x) with the wheel, a pinch, a double tap or double
 *   click (1x and 2.5x), the +, - and Reset buttons, or the keys + - 0.
 *   Zoom goes toward the pointer or the pinch centre. The photo always
 *   covers the view, so a zoomed photo can always be dragged.
 * - Arrow keys move the photo. Enter or Space taps the centre of the view.
 *   With `cursor`, the arrows move a small ring over the photo instead (at the
 *   edge the photo slides along) and Enter or Space taps where the ring is.
 * - A tap (moved at most 6 px) calls onTap({ x, y, zoom }) with x and y in
 *   percent of the photo. Children are drawn on the photo in the same
 *   percent space (marks, hotspots), so they move and scale with it.
 *
 * Props: src, alt, width and height (the photo's pixel size, for its shape),
 * placeholder (shown while loading), maxZoom, doubleZoom, onTap, onZoom,
 * start ({ x, y, z }: the photo point in the middle and the zoom to open with),
 * onView (told that same shape when the view moves), ready (false while the
 * photo's real shape is not known yet), whole (at 1x the whole photo shows in
 * the middle of the view, instead of covering it), label (for screen readers), disabled (no taps; moving still works),
 * hint (false to hide the first-open hint), children (on the photo), overlay
 * (over the view, not moving), actions (more buttons in the bar), className.
 * Ref: zoomTo(xPct, yPct, zoom), reset(), getView().
 */
const ImageInspector = forwardRef(function ImageInspector(
  { src = null, alt = '', width = 1, height = 1, placeholder = null, maxZoom = 4, doubleZoom = 2.5, onTap, onZoom, label = '', disabled = false, hint = true, children, overlay = null, actions = null, className = '', fallback = null, busy = false, cursor = false, start = null, onView, ready: shapeReady = true, whole = false },
  ref,
) {
  const viewRef = useRef(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  // view: zoom z, and the photo's top-left corner (tx, ty) in view pixels.
  const [view, setView] = useState({ z: 1, tx: 0, ty: 0 });
  const [anim, setAnim] = useState(false);
  const [grabbing, setGrabbing] = useState(false);
  const [ring, setRing] = useState(null); // the keyboard ring, in view pixels
  const [loaded, setLoaded] = useState({ src: null, ok: false });
  const [showHint, setShowHint] = useState(() => {
    if (!hint) return false;
    try {
      return window.localStorage.getItem(HINT_KEY) !== '1';
    } catch {
      return true;
    }
  });
  const pointers = useRef(new Map());
  const gesture = useRef(null);
  const lastTap = useRef(null);
  const tapTimer = useRef(null);
  const viewNow = useRef(view);
  // Pointer moves are drawn once per animation frame (no work between frames).
  const frame = useRef(0);
  const pending = useRef(null);
  if (!pending.current) viewNow.current = view;
  const schedule = (v) => {
    pending.current = v;
    viewNow.current = v;
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      if (pending.current) setView(pending.current);
      pending.current = null;
    });
  };
  const flush = () => {
    if (frame.current) cancelAnimationFrame(frame.current);
    frame.current = 0;
    if (pending.current) setView(pending.current);
    pending.current = null;
  };
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const aspect = width > 0 && height > 0 ? width / height : 1;
  // Base size: the photo covers the view at 1x (whole: it fits inside the view).
  const base = (() => {
    if (!box.w || !box.h) return { w: 0, h: 0 };
    const s = whole ? Math.min(box.w / aspect, box.h) : Math.max(box.w / aspect, box.h);
    return { w: s * aspect, h: s };
  })();

  /** Keep the photo covering the view (a side shorter than the view stays centred). With give, allow a little overshoot (rubber band). */
  const limit = useCallback(
    (v, give = false) => {
      const z = clamp(v.z, 1, maxZoom);
      const W = base.w * z;
      const H = base.h * z;
      const band = (t, lo, hi) => {
        if (!give) return clamp(t, lo, hi);
        if (t > hi) return hi + Math.min(ELASTIC_MAX, (t - hi) * ELASTIC);
        if (t < lo) return lo - Math.min(ELASTIC_MAX, (lo - t) * ELASTIC);
        return t;
      };
      const side = (t, view, photo) => (photo < view ? band(t, (view - photo) / 2, (view - photo) / 2) : band(t, view - photo, 0));
      return { z, tx: side(v.tx, box.w, W), ty: side(v.ty, box.h, H) };
    },
    [base.w, base.h, box.w, box.h, maxZoom],
  );

  /** Zoom to z keeping the view point (px, py) still. */
  const zoomAt = useCallback(
    (z, px, py, smooth = true) => {
      const v = viewNow.current;
      const nz = clamp(z, 1, maxZoom);
      const ux = (px - v.tx) / v.z;
      const uy = (py - v.ty) / v.z;
      setAnim(smooth);
      setView(limit({ z: nz, tx: px - ux * nz, ty: py - uy * nz }));
    },
    [limit, maxZoom],
  );

  const hideHint = useCallback(() => {
    setShowHint((on) => {
      if (on) {
        try {
          window.localStorage.setItem(HINT_KEY, '1');
        } catch {
          /* private mode: the hint simply shows again next time */
        }
      }
      return false;
    });
  }, []);

  // Size of the view (and keep the photo inside it when that changes).
  useLayoutEffect(() => {
    const el = viewRef.current;
    if (!el) return undefined;
    const measure = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // The zoom and the point in the middle stay when the view or the photo changes size.
  const shape = useRef(null);
  useEffect(() => {
    const old = shape.current;
    if (box.w && base.w) shape.current = { box, base: { w: base.w, h: base.h } };
    setView((v) => {
      if (!old || !base.w) return limit(v);
      const cx = (old.box.w / 2 - v.tx) / (old.base.w * v.z);
      const cy = (old.box.h / 2 - v.ty) / (old.base.h * v.z);
      return limit({ z: v.z, tx: box.w / 2 - cx * base.w * v.z, ty: box.h / 2 - cy * base.h * v.z });
    });
  }, [limit, box, base.w, base.h]);

  // A new photo starts at 1x.
  useEffect(() => {
    setAnim(false);
    setView({ z: 1, tx: 0, ty: 0 });
  }, [src]);
  useEffect(() => {
    setView((v) => (v.z === 1 && v.tx === 0 && v.ty === 0 ? limit({ z: 1, tx: (box.w - base.w) / 2, ty: (box.h - base.h) / 2 }) : v));
  }, [box.w, box.h, base.w, base.h, limit, src]);

  // Open where the caller left it, once the photo's shape is known; then keep the caller told.
  const opening = useRef(start);
  const tell = useRef(onView);
  useEffect(() => { tell.current = onView; }, [onView]);
  useEffect(() => {
    if (!shapeReady || !box.w || !base.w) return;
    const at = opening.current;
    if (at) {
      opening.current = null;
      setAnim(false);
      setView(limit({ z: at.z, tx: box.w / 2 - (at.x / 100) * base.w * at.z, ty: box.h / 2 - (at.y / 100) * base.h * at.z }));
      return;
    }
    tell.current?.({ x: ((box.w / 2 - view.tx) / (base.w * view.z)) * 100, y: ((box.h / 2 - view.ty) / (base.h * view.z)) * 100, z: view.z });
  }, [view, shapeReady, box.w, box.h, base.w, base.h, limit]);

  useEffect(() => {
    onZoom?.(Math.round(view.z * 10) / 10);
  }, [view.z, onZoom]);

  // The photo is used only if it loads.
  useEffect(() => {
    if (!src) return undefined;
    let live = true;
    const img = new Image();
    img.onload = () => live && setLoaded({ src, ok: true });
    img.onerror = () => live && setLoaded({ src, ok: false });
    img.src = src;
    return () => {
      live = false;
    };
  }, [src]);
  const ready = Boolean(src) && loaded.src === src;
  const photoOk = ready && loaded.ok;

  // Wheel zoom (not passive, so the page does not scroll under the photo).
  useEffect(() => {
    const el = viewRef.current;
    if (!el) return undefined;
    const onWheel = (e) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const v = viewNow.current;
      const step = Math.exp(-clamp(e.deltaY, -120, 120) * 0.0025);
      hideHint();
      zoomAt(v.z * step, e.clientX - r.left, e.clientY - r.top, false);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAt, hideHint]);

  useEffect(() => () => clearTimeout(tapTimer.current), []);

  const toPhoto = (px, py) => {
    const v = viewNow.current;
    return {
      x: Math.round(clamp(((px - v.tx) / (base.w * v.z)) * 100, 0, 100) * 10) / 10,
      y: Math.round(clamp(((py - v.ty) / (base.h * v.z)) * 100, 0, 100) * 10) / 10,
      zoom: Math.round(v.z * 10) / 10,
      // The photo's size on screen now (px), so a caller can keep a 44 px tap area.
      pxW: base.w * v.z,
      pxH: base.h * v.z,
    };
  };
  const local = (e) => {
    const r = viewRef.current.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const startGesture = () => {
    const pts = [...pointers.current.values()];
    const v = viewNow.current;
    if (pts.length >= 2) {
      const [a, b] = pts;
      gesture.current = { kind: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, v, moved: true };
    } else if (pts.length === 1) {
      gesture.current = { kind: 'drag', x: pts[0].x, y: pts[0].y, v, moved: false, t: Date.now() };
    } else gesture.current = null;
  };

  const onPointerDown = (e) => {
    if (e.button !== undefined && e.button > 0) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* a pointer that cannot be captured still works while it stays on the photo */
    }
    flush();
    setRing(null);
    pointers.current.set(e.pointerId, local(e));
    setAnim(false);
    setGrabbing(true);
    const had = gesture.current;
    startGesture();
    if (had?.moved && gesture.current) gesture.current.moved = true; // a pinch that drops to one finger is not a tap
  };

  const onPointerMove = (e) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, local(e));
    const g = gesture.current;
    if (!g) return;
    const pts = [...pointers.current.values()];
    if (g.kind === 'pinch' && pts.length >= 2) {
      const [a, b] = pts;
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const nz = clamp(g.v.z * (d / g.d), 1, maxZoom);
      const ux = (g.mx - g.v.tx) / g.v.z;
      const uy = (g.my - g.v.ty) / g.v.z;
      hideHint();
      schedule(limit({ z: nz, tx: mx - ux * nz, ty: my - uy * nz }, true));
      return;
    }
    if (g.kind === 'drag') {
      const dx = pts[0].x - g.x;
      const dy = pts[0].y - g.y;
      if (!g.moved && Math.hypot(dx, dy) > TAP_MOVE) {
        g.moved = true;
        hideHint();
      }
      if (g.moved) schedule(limit({ z: g.v.z, tx: g.v.tx + dx, ty: g.v.ty + dy }, true));
    }
  };

  const tapAt = (p) => {
    const now = Date.now();
    const prev = lastTap.current;
    if (prev && now - prev.t < DOUBLE_MS && Math.hypot(prev.x - p.x, prev.y - p.y) < DOUBLE_PX) {
      // Double tap: toggle 1x and doubleZoom at that point (the first tap is not counted).
      clearTimeout(tapTimer.current);
      lastTap.current = null;
      const v = viewNow.current;
      hideHint();
      zoomAt(v.z > 1.05 ? 1 : doubleZoom, p.x, p.y, true);
      return;
    }
    lastTap.current = { t: now, x: p.x, y: p.y };
    const hit = toPhoto(p.x, p.y);
    clearTimeout(tapTimer.current);
    tapTimer.current = setTimeout(() => {
      lastTap.current = null;
      if (!disabled) onTap?.(hit);
    }, DOUBLE_MS);
  };

  const endPointer = (e, cancelled = false) => {
    if (!pointers.current.has(e.pointerId)) return;
    flush();
    pointers.current.delete(e.pointerId);
    const g = gesture.current;
    if (pointers.current.size > 0) {
      startGesture();
      if (gesture.current) gesture.current.moved = true;
      return;
    }
    gesture.current = null;
    setGrabbing(false);
    // Spring back inside the limits.
    setAnim(true);
    setView((v) => limit(v));
    // A tap counts where the pointer went down (where the student aimed).
    if (!cancelled && g?.kind === 'drag' && !g.moved) tapAt({ x: g.x, y: g.y });
  };

  const zoomBy = (f) => {
    hideHint();
    zoomAt(viewNow.current.z * f, box.w / 2, box.h / 2, true);
  };
  const reset = () => {
    hideHint();
    setAnim(true);
    setView(limit({ z: 1, tx: (box.w - base.w) / 2, ty: (box.h - base.h) / 2 }));
  };

  const onKeyDown = (e) => {
    const step = Math.max(24, box.w * 0.1);
    const moves = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    if (moves[e.key] && cursor) {
      e.preventDefault();
      hideHint();
      const by = Math.max(12, box.w * 0.04);
      const edge = 24;
      const at = ring ?? { x: box.w / 2, y: box.h / 2 };
      const want = { x: at.x - Math.sign(moves[e.key][0]) * by, y: at.y - Math.sign(moves[e.key][1]) * by };
      const to = { x: clamp(want.x, edge, box.w - edge), y: clamp(want.y, edge, box.h - edge) };
      setAnim(true);
      setView((v) => limit({ z: v.z, tx: v.tx - (want.x - to.x) * 2, ty: v.ty - (want.y - to.y) * 2 }));
      // At 1x the photo cannot slide, so the ring may go up to the very edge.
      setRing(view.z > 1.001 ? to : { x: clamp(want.x, 2, box.w - 2), y: clamp(want.y, 2, box.h - 2) });
    } else if (moves[e.key]) {
      e.preventDefault();
      hideHint();
      setAnim(true);
      setView((v) => limit({ z: v.z, tx: v.tx + moves[e.key][0], ty: v.ty + moves[e.key][1] }));
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      zoomBy(1.5);
    } else if (e.key === '-' || e.key === '_') {
      e.preventDefault();
      zoomBy(1 / 1.5);
    } else if (e.key === '0') {
      e.preventDefault();
      reset();
    } else if ((e.key === 'Enter' || e.key === ' ') && !disabled) {
      e.preventDefault();
      const at = (cursor && ring) || { x: box.w / 2, y: box.h / 2 };
      if (cursor) setRing(at);
      onTap?.(toPhoto(at.x, at.y));
    }
  };

  useImperativeHandle(ref, () => ({
    zoomTo: (xPct, yPct, z) => {
      // Bring the photo point (xPct, yPct) to the middle of the view at zoom z.
      const nz = clamp(z, 1, maxZoom);
      setAnim(true);
      setView(limit({ z: nz, tx: box.w / 2 - (xPct / 100) * base.w * nz, ty: box.h / 2 - (yPct / 100) * base.h * nz }));
    },
    reset,
    getView: () => ({ ...viewNow.current, w: box.w, h: box.h, baseW: base.w, baseH: base.h }),
  }));

  const z = view.z;
  const zoomText = `${Math.round(z * 10) / 10}x`;
  return (
    <div className={`ii ${className}`} style={{ '--ii-aspect': aspect }}>
      <div
        ref={viewRef}
        className={`ii__view ${grabbing ? 'is-grabbing' : ''}`}
        role="application"
        tabIndex={0}
        aria-label={`${label || alt}. Zoom ${zoomText}. ${cursor ? 'Drag to move. The arrow keys move a ring over the photo, Enter looks there' : 'Drag or use the arrow keys to move'}, plus and minus to zoom, 0 to reset${onTap && !cursor ? ', Enter to tap the middle' : ''}.`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(e) => endPointer(e)}
        onPointerCancel={(e) => endPointer(e, true)}
        onLostPointerCapture={(e) => endPointer(e, true)}
        onKeyDown={onKeyDown}
        data-own-sound
      >
        <div
          className={`ii__layer ${anim ? 'is-anim' : ''}`}
          style={{ width: base.w || '100%', height: base.h || '100%', transform: `translate3d(${view.tx}px, ${view.ty}px, 0) scale(${z})`, '--ii-z': z }}
          onTransitionEnd={() => setAnim(false)}
        >
          {busy || (src && !ready)
            ? (placeholder ? <img className="ii__img ii__img--ph" src={placeholder} alt="" draggable="false" /> : <div className="ii__wait" aria-hidden="true" />)
            : photoOk
              ? <img className="ii__img" src={src} alt={alt} width={width} height={height} draggable="false" decoding="async" />
              : fallback}
          <div className="ii__over">{children}</div>
        </div>
        {ring && <span className="ii__cursor" style={{ left: ring.x, top: ring.y }} aria-hidden="true" />}
        {overlay}
        {showHint && <p className="ii__hint" aria-hidden="true">{INSPECTOR_HINT}</p>}
        <span className="ii__zoom" aria-hidden="true">{zoomText}</span>
      </div>
      <div className="ii__bar" role="group" aria-label="Zoom">
        <button type="button" className="ii__btn" onClick={() => zoomBy(1 / 1.5)} disabled={z <= 1.001} aria-label="Zoom out"><Icon name="minus" size={20} /></button>
        <button type="button" className="ii__btn ii__btn--text" onClick={reset} disabled={z <= 1.001 && Math.abs(view.tx - (box.w - base.w) / 2) < 1 && Math.abs(view.ty - (box.h - base.h) / 2) < 1}>Reset</button>
        <button type="button" className="ii__btn" onClick={() => zoomBy(1.5)} disabled={z >= maxZoom - 0.001} aria-label="Zoom in"><Icon name="plus" size={20} /></button>
        {actions}
      </div>
    </div>
  );
});

export default ImageInspector;

/**
 * A hotspot on an ImageInspector photo: at least a 44 px hit area at any
 * zoom (the photo layer sets --ii-z), with a soft pulse ring. x, y and r are
 * percent of the photo width.
 */
export function InspectorSpot({ x, y, r = 4, pulse = true, className = '', children, ...rest }) {
  return (
    <span className={`ii-spot ${pulse ? 'is-pulse' : ''} ${className}`} style={{ left: `${x}%`, top: `${y}%`, width: `max(${r * 2}%, calc(44px / var(--ii-z, 1)))` }} {...rest}>
      {children}
    </span>
  );
}
