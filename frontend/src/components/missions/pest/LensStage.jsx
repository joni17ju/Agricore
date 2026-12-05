import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Icon from '../../common/Icon.jsx';
import { SpecimenIllustration } from './pestArt.jsx';
import { PHOTO_BASE } from './SpecimenPhoto.jsx';

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 8;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Where the photo sits inside the stage (object-fit: contain), in pixels. */
function fitBox(stage, natural) {
  if (!stage.w || !stage.h || !natural.w || !natural.h) return null;
  const a = natural.w / natural.h;
  const iw = stage.w / stage.h > a ? stage.h * a : stage.w;
  const ih = iw / a;
  return { iw, ih, ox: (stage.w - iw) / 2, oy: (stage.h - ih) / 2 };
}

/**
 * The hand lens over a real specimen photo. The student drags the round lens
 * (or taps the photo to place it), and zooms from 1× to 8× with the slider,
 * the + and − buttons, a pinch or the mouse wheel. With the keyboard: arrow
 * keys move the lens (Shift: faster), + and − zoom, Enter examines what is
 * under the lens.
 *
 * A body part (hotspot) shows only inside the lens, and only once the zoom
 * reaches the level it needs: then a soft pulsing ring appears on it and
 * tapping it asks the server for the feature (onReveal). Hotspots already
 * found keep a small tick on the photo.
 *
 * `guide` is the free "Go find" target: the lens moves and zooms there (once
 * per guide, by its key) and a pulsing area with a small arrow marks the
 * spot. `look` is the paid "Show me where" target: a pulsing ring right on
 * the body part. Both stay still under reduced motion.
 * The parent remounts it for each specimen (key), so the lens starts in the
 * middle at 2×.
 */
export default function LensStage({ specimen, found, onReveal, look, guide, busy, sound, calm, tour }) {
  const stageRef = useRef(null);
  const [stage, setStage] = useState({ w: 0, h: 0 });
  const [natural, setNatural] = useState({ w: 0, h: 0 });
  const [lens, setLens] = useState({ x: 50, y: 50 });
  const [zoom, setZoom] = useState(2);
  // "Go find": move and zoom the lens to the guide once (state adjusted during render, keyed by the guide).
  const [movedFor, setMovedFor] = useState(null);
  if (guide?.kind === 'hotspot' && guide.key !== movedFor) {
    setMovedFor(guide.key);
    setLens({ x: clamp(guide.x, 0, 100), y: clamp(guide.y, 0, 100) });
    setZoom(clamp(Math.ceil(Math.max(guide.zoom, 1) * 2) / 2, MIN_ZOOM, MAX_ZOOM));
  }
  const pointers = useRef(new Map());
  const drag = useRef(null);
  const pinch = useRef(null);
  const seen = useRef(new Set());
  const photo = specimen?.photo;
  const src = photo?.file ? `${PHOTO_BASE}${photo.file}` : null;

  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return undefined;
    const measure = () => setStage({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, []);

  const box = src ? fitBox(stage, natural) : fitBox(stage, { w: 1, h: 1 });
  const L = box ? clamp(Math.min(box.iw, box.ih) * 0.42, 110, 250) : 160;
  const cx = box ? box.ox + (lens.x / 100) * box.iw : 0;
  const cy = box ? box.oy + (lens.y / 100) * box.ih : 0;

  /** Each hotspot's place inside the lens and whether it can be seen there. */
  const spots = (specimen?.hotspots ?? []).map((h) => {
    if (!box) return { ...h, inLens: false };
    const hx = L / 2 + ((h.x - lens.x) / 100) * box.iw * zoom;
    const hy = L / 2 + ((h.y - lens.y) / 100) * box.ih * zoom;
    const rr = Math.max(22, Math.min(L / 2 - 6, (h.r / 100) * box.iw * zoom));
    const d = Math.hypot(hx - L / 2, hy - L / 2);
    const inLens = d <= L / 2 - 4;
    return { ...h, hx, hy, rr, inLens, ready: inLens && zoom >= h.zoom - 0.01, near: inLens && zoom < h.zoom - 0.01, found: Boolean(found?.[h.id]) };
  });
  const visible = spots.filter((h) => h.ready && !h.found);
  const nearOnly = !visible.length && spots.some((h) => h.near && !h.found);

  // A sound when a new body part comes into view.
  useEffect(() => {
    for (const h of visible) {
      if (!seen.current.has(h.id)) {
        seen.current.add(h.id);
        sound?.pickup?.();
      }
    }
  });

  const moveTo = useCallback((clientX, clientY, offset = { dx: 0, dy: 0 }) => {
    const el = stageRef.current;
    if (!el || !box) return;
    const r = el.getBoundingClientRect();
    const x = ((clientX - r.left - offset.dx - box.ox) / box.iw) * 100;
    const y = ((clientY - r.top - offset.dy - box.oy) / box.ih) * 100;
    setLens({ x: clamp(x, 0, 100), y: clamp(y, 0, 100) });
  }, [box]);
  const setZ = useCallback((z) => setZoom((old) => {
    const next = clamp(Math.round(z * 4) / 4, MIN_ZOOM, MAX_ZOOM);
    if (Math.abs(next - old) >= 0.5) sound?.click?.();
    return next;
  }), [sound]);

  const onPointerDown = (e) => {
    if (e.target.closest('.pid-hot')) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    e.currentTarget.setPointerCapture?.(e.pointerId);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), z: zoom };
      drag.current = null;
      return;
    }
    const r = stageRef.current.getBoundingClientRect();
    const px = e.clientX - r.left;
    const py = e.clientY - r.top;
    const onLens = Math.hypot(px - cx, py - cy) <= L / 2;
    // On the lens: drag it from where it was held; on the photo: the lens jumps there.
    drag.current = onLens ? { dx: px - cx, dy: py - cy, x: e.clientX, y: e.clientY, onLens: true } : { dx: 0, dy: 0 };
    if (!onLens) moveTo(e.clientX, e.clientY);
    sound?.click?.();
  };
  const onPointerMove = (e) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      setZ(pinch.current.z * (Math.hypot(a.x - b.x, a.y - b.y) / Math.max(1, pinch.current.d)));
      return;
    }
    if (drag.current) moveTo(e.clientX, e.clientY, drag.current);
  };
  const onPointerUp = (e) => {
    // A tap on the lens itself (no drag) moves the lens there too.
    const d = drag.current;
    if (d?.onLens && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) moveTo(e.clientX, e.clientY);
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (!pointers.current.size) drag.current = null;
  };
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return undefined;
    const wheel = (e) => {
      e.preventDefault();
      setZ(zoom + (e.deltaY < 0 ? 0.5 : -0.5));
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [zoom, setZ]);

  const reveal = (h) => {
    if (busy || !h) return;
    onReveal(h.id);
  };
  const onKeyDown = (e) => {
    const step = e.shiftKey ? 8 : 2;
    const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (moves[e.key]) {
      e.preventDefault();
      setLens((l) => ({ x: clamp(l.x + moves[e.key][0], 0, 100), y: clamp(l.y + moves[e.key][1], 0, 100) }));
    } else if (e.key === '+' || e.key === '=') { e.preventDefault(); setZ(zoom + 0.5); }
    else if (e.key === '-' || e.key === '_') { e.preventDefault(); setZ(zoom - 0.5); }
    else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      reveal(visible.sort((a, b) => Math.hypot(a.hx - L / 2, a.hy - L / 2) - Math.hypot(b.hx - L / 2, b.hy - L / 2))[0]);
    }
  };

  const status = visible.length
    ? `${visible.length === 1 ? 'A body part is' : `${visible.length} body parts are`} under the lens: tap the glowing ring${visible.length === 1 ? '' : 's'} (or press Enter) to examine.`
    : nearOnly ? 'Something is here: zoom in more to see it.'
      : guide?.kind === 'hotspot' && !found?.[guide.id] ? 'Look inside the pulsing circle: zoom or move the lens a little.' : 'Move the lens over the specimen and zoom in to find its body parts.';

  return (
    <div className="pid-lab-stage">
      <div
        ref={stageRef}
        className={`pid-lens-area ${calm ? 'is-calm' : ''}`}
        tabIndex={0}
        role="group"
        aria-roledescription="hand lens"
        aria-label={`Specimen photo with a hand lens at ${zoom}×. Arrow keys move the lens, plus and minus zoom, Enter examines what is under it.`}
        aria-describedby="pid-lens-status"
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        data-tour="lens"
      >
        {src ? (
          <img className="pid-lens-photo" src={src} alt="" draggable={false} onLoad={(e) => setNatural({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })} />
        ) : (
          <div className="pid-lens-illus"><SpecimenIllustration kind={specimen?.illustration?.kind} /></div>
        )}
        {box && spots.filter((h) => h.found).map((h) => (
          <span key={h.id} className="pid-foundmark" style={{ left: box.ox + (h.x / 100) * box.iw, top: box.oy + (h.y / 100) * box.ih }} title={found[h.id]?.title}>
            <Icon name="check" size={12} />
          </span>
        ))}
        {box && guide?.kind === 'hotspot' && !found?.[guide.id] && (
          <span className="pid-guidemark" style={{ left: box.ox + (guide.x / 100) * box.iw, top: box.oy + (guide.y / 100) * box.ih, width: Math.max(64, ((guide.r ?? 6) / 100) * box.iw * 4), height: Math.max(64, ((guide.r ?? 6) / 100) * box.iw * 4) }} aria-hidden="true" data-guide={guide.id}>
            <span className="pid-guidemark__arrow"><Icon name="arrow-down" size={22} /></span>
          </span>
        )}
        {box && look?.kind === 'hotspot' && !found?.[look.id] && (
          <span className="pid-lookmark" style={{ left: box.ox + (look.x / 100) * box.iw, top: box.oy + (look.y / 100) * box.ih, width: Math.max(36, ((look.r ?? 5) / 100) * box.iw * 2), height: Math.max(36, ((look.r ?? 5) / 100) * box.iw * 2) }}>
            <span>Here · zoom {look.zoom}×</span>
          </span>
        )}
        {box && (
          <div
            className="pid-lens"
            style={{ width: L, height: L, transform: `translate(${cx - L / 2}px, ${cy - L / 2}px)` }}
            data-tour="lens-glass"
          >
            {src && (
              <img
                className="pid-lens-zoom"
                src={src}
                alt=""
                draggable={false}
                style={{ width: box.iw * zoom, height: box.ih * zoom, transform: `translate(${L / 2 - (lens.x / 100) * box.iw * zoom}px, ${L / 2 - (lens.y / 100) * box.ih * zoom}px)` }}
              />
            )}
            {spots.filter((h) => (h.ready && !h.found) || h.near).map((h) => (
              h.ready ? (
                <button
                  key={h.id}
                  type="button"
                  className="pid-hot"
                  style={{ left: h.hx, top: h.hy, width: h.rr * 2, height: h.rr * 2 }}
                  onClick={() => reveal(h)}
                  disabled={busy}
                  aria-label="A body part: examine it"
                  data-tour="hotspot"
                  data-hot={h.id}
                  data-own-sound
                >
                  <span aria-hidden="true" />
                </button>
              ) : (
                <span key={h.id} className="pid-hot-near" style={{ left: h.hx, top: h.hy, width: h.rr * 2, height: h.rr * 2 }} aria-hidden="true" />
              )
            ))}
            <span className="pid-lens-rim" aria-hidden="true" />
          </div>
        )}
      </div>
      <div className="pid-lens-bar" data-tour="zoom">
        <button type="button" className="pid-roundbtn" onClick={() => setZ(zoom - 0.5)} disabled={zoom <= MIN_ZOOM} aria-label="Zoom out"><Icon name="minus" size={18} /></button>
        <label className="pid-zoom">
          <span className="visually-hidden">Zoom</span>
          <input type="range" min={MIN_ZOOM} max={MAX_ZOOM} step={0.5} value={zoom} onChange={(e) => setZ(Number(e.target.value))} aria-valuetext={`${zoom} times`} />
        </label>
        <button type="button" className="pid-roundbtn" onClick={() => setZ(zoom + 0.5)} disabled={zoom >= MAX_ZOOM} aria-label="Zoom in"><Icon name="plus" size={18} /></button>
        <strong className="pid-zoom__value" aria-hidden="true">{zoom}×</strong>
        {tour}
      </div>
      <p id="pid-lens-status" className={`pid-lens-status ${visible.length ? 'is-found' : ''}`} aria-live="polite">{status}</p>
      {photo?.credit && <p className="pid-credit">Photo: {photo.credit.author} · {photo.credit.licence}{photo.credit.page && <> · <a href={photo.credit.page} target="_blank" rel="noreferrer noopener">source</a></>}</p>}
    </div>
  );
}
