import { useEffect, useRef, useState } from 'react';
import Icon from '../../common/Icon.jsx';
import { ZOOM_STEPS } from '../../../utils/plantClinic.js';
import { LeafSpecimen, leafShot } from './clinicArt.jsx';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/**
 * "Closer Inspection": the zoom scope (1× to 20×) over one leaf. Drag to
 * move, the buttons (or + and −) to zoom, tap to put a red circle on a
 * symptom (tap a circle again to remove it). Each mark remembers the
 * magnification it was made at: the server counts a mark only at or above
 * the symptom's own magnification.
 */
export default function ZoomScope({ plant, photo = null, waiting = false, marks, onMarks, onZoom, disabled = false }) {
  const [zi, setZi] = useState(0);
  const [center, setCenter] = useState({ x: 50, y: 50 });
  // The leaf photo (from the hand lens clue), or an older level's photo pair.
  const leaf = leafShot(photo) ?? (plant.photo?.base ? plant.photo : null);
  const leafSrc = leaf?.base ?? null;
  const [shot, setShot] = useState({ src: null, ok: false, done: false });
  const photoOk = Boolean(leafSrc) && shot.src === leafSrc && shot.ok;
  const loading = waiting || (Boolean(leafSrc) && !(shot.src === leafSrc && shot.done));
  const boxRef = useRef(null);
  const drag = useRef(null);
  const zoom = ZOOM_STEPS[zi];

  // A photo is used only if it loads; otherwise the drawing (photos are optional).
  useEffect(() => {
    if (!leafSrc) return undefined;
    let live = true;
    const img = new Image();
    img.onload = () => live && setShot({ src: leafSrc, ok: true, done: true });
    img.onerror = () => live && setShot({ src: leafSrc, ok: false, done: true });
    img.src = leafSrc;
    return () => {
      live = false;
    };
  }, [leafSrc]);

  useEffect(() => onZoom?.(zoom), [zoom, onZoom]);
  const half = 50 / zoom;
  const fix = (c) => ({ x: clamp(c.x, half, 100 - half), y: clamp(c.y, half, 100 - half) });
  const setZoomIndex = (i) => {
    const next = clamp(i, 0, ZOOM_STEPS.length - 1);
    setZi(next);
    setCenter((c) => {
      const h = 50 / ZOOM_STEPS[next];
      return { x: clamp(c.x, h, 100 - h), y: clamp(c.y, h, 100 - h) };
    });
  };

  const toLeaf = (e) => {
    const r = boxRef.current.getBoundingClientRect();
    return { x: center.x + ((e.clientX - r.left) / r.width - 0.5) * (100 / zoom), y: center.y + ((e.clientY - r.top) / r.height - 0.5) * (100 / zoom) };
  };
  const toggleMark = (p) => {
    if (disabled) return;
    const near = marks.findIndex((m) => Math.hypot(m.x - p.x, m.y - p.y) <= Math.max(1.2, 5 / zoom));
    if (near > -1) onMarks(marks.filter((_, i) => i !== near), 'remove');
    else if (marks.length < 12) onMarks([...marks, { x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10, zoom }], 'add');
  };

  const onPointerDown = (e) => {
    drag.current = { x: e.clientX, y: e.clientY, c: center, moved: false };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (Math.hypot(dx, dy) > 6) d.moved = true;
    if (!d.moved) return;
    const r = boxRef.current.getBoundingClientRect();
    setCenter(fix({ x: d.c.x - (dx / r.width) * (100 / zoom), y: d.c.y - (dy / r.height) * (100 / zoom) }));
  };
  const onPointerUp = (e) => {
    const d = drag.current;
    drag.current = null;
    if (d && !d.moved) toggleMark(toLeaf(e));
  };
  const onKeyDown = (e) => {
    const step = 10 / zoom;
    const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (moves[e.key]) {
      e.preventDefault();
      setCenter((c) => fix({ x: c.x + moves[e.key][0], y: c.y + moves[e.key][1] }));
    } else if (e.key === '+' || e.key === '=') setZoomIndex(zi + 1);
    else if (e.key === '-' || e.key === '_') setZoomIndex(zi - 1);
    else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      toggleMark(center);
    }
  };

  const size = `${zoom * 100}%`;
  const markR = Math.max(0.5, 4 / zoom);
  return (
    <div className="pc-scope" data-tour="scope">
      <div className="pc-scope__cell">
        <div
          ref={boxRef}
          className="pc-scope__lens"
          role="application"
          tabIndex={0}
          aria-label={`${photoOk ? "Leaf of the client's plant. " : ''}Zoom scope at ${zoom} times. Drag or use the arrow keys to move, plus and minus to zoom, Enter to mark the centre. ${marks.length} marks.`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => (drag.current = null)}
          onKeyDown={onKeyDown}
          data-own-sound
        >
          <div
            className="pc-scope__content"
            style={{ width: size, height: size, transform: `translate(${50 / zoom - center.x}%, ${50 / zoom - center.y}%)`, '--zoom': zoom }}
          >
            {loading
              ? <div className="pc-leaf pc-leaf--wait" aria-hidden="true" />
              : <LeafSpecimen crop={plant.crop} look={plant.art.look} spots={plant.art.spots} zoom={zoom} photo={photoOk ? leaf : null} />}
            <svg className="pc-scope__marks" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              {marks.map((m, i) => <circle key={i} cx={m.x} cy={m.y} r={markR} className="pc-mark" strokeWidth={Math.max(0.12, 0.7 / zoom)} />)}
            </svg>
          </div>
          <span className="pc-scope__cross" aria-hidden="true" />
          <span className="pc-scope__zoom" aria-hidden="true">{zoom}×</span>
        </div>
      </div>
      <div className="pc-scope__bar" role="group" aria-label="Magnification">
        <button type="button" className="pc-iconbtn" onClick={() => setZoomIndex(zi - 1)} disabled={zi === 0} aria-label="Zoom out"><Icon name="minus" size={18} /></button>
        {ZOOM_STEPS.map((z, i) => (
          <button key={z} type="button" className={`pc-zbtn ${i === zi ? 'is-on' : ''}`} onClick={() => setZoomIndex(i)} aria-pressed={i === zi}>{z}×</button>
        ))}
        <button type="button" className="pc-iconbtn" onClick={() => setZoomIndex(zi + 1)} disabled={zi === ZOOM_STEPS.length - 1} aria-label="Zoom in"><Icon name="plus" size={18} /></button>
      </div>
    </div>
  );
}
