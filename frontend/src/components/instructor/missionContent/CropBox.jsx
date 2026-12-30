import { useRef } from 'react';

const MIN = 0.08;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const HANDLES = [['nw', 0, 0], ['ne', 1, 0], ['sw', 0, 1], ['se', 1, 1]];

/** Drag the frame, or its corners, to choose the part of the photo to keep. Arrow keys move it, plus and minus change its size. */
export default function CropBox({ src, crop, onChange, alt }) {
  const ref = useRef(null);
  const drag = useRef(null);
  const move = (e) => {
    const d = drag.current;
    if (!d) return;
    const box = ref.current.getBoundingClientRect();
    const dx = (e.clientX - d.x) / box.width;
    const dy = (e.clientY - d.y) / box.height;
    const c = d.crop;
    if (d.handle === 'move') {
      onChange({ ...c, x: clamp(c.x + dx, 0, 1 - c.w), y: clamp(c.y + dy, 0, 1 - c.h) });
      return;
    }
    let [l, t, r, b] = [c.x, c.y, c.x + c.w, c.y + c.h];
    if (d.handle.includes('w')) l = clamp(l + dx, 0, r - MIN); else r = clamp(r + dx, l + MIN, 1);
    if (d.handle.includes('n')) t = clamp(t + dy, 0, b - MIN); else b = clamp(b + dy, t + MIN, 1);
    onChange({ x: l, y: t, w: r - l, h: b - t });
  };
  const grab = (handle) => (e) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { handle, x: e.clientX, y: e.clientY, crop };
  };
  const drop = () => { drag.current = null; };
  const onKey = (e) => {
    const s = 0.02;
    const by = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[e.key];
    if (by) {
      e.preventDefault();
      onChange({ ...crop, x: clamp(crop.x + by[0], 0, 1 - crop.w), y: clamp(crop.y + by[1], 0, 1 - crop.h) });
    } else if (e.key === '+' || e.key === '=' || e.key === '-') {
      e.preventDefault();
      const k = e.key === '-' ? 0.95 : 1 / 0.95;
      const w = clamp(crop.w * k, MIN, 1);
      const h = clamp(crop.h * k, MIN, 1);
      onChange({ w, h, x: clamp(crop.x + (crop.w - w) / 2, 0, 1 - w), y: clamp(crop.y + (crop.h - h) / 2, 0, 1 - h) });
    }
  };
  const pct = (v) => `${v * 100}%`;
  return (
    <div className="mce-crop">
      <div className="mce-crop__photo" ref={ref}>
        <img src={src} alt={alt} draggable={false} />
        <div
          className="mce-crop__frame" role="group" tabIndex={0} aria-label="Part of the photo to keep. Arrow keys move it, plus and minus change the size."
          style={{ left: pct(crop.x), top: pct(crop.y), width: pct(crop.w), height: pct(crop.h) }}
          onPointerDown={grab('move')} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop} onKeyDown={onKey}
        >
          {HANDLES.map(([name, x, y]) => (
            <span key={name} className={`mce-crop__handle is-${name}`} style={{ left: pct(x), top: pct(y) }} onPointerDown={grab(name)} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop} />
          ))}
        </div>
      </div>
    </div>
  );
}
