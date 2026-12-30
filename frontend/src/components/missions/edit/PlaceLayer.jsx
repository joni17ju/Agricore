import { useEffect, useRef, useState } from 'react';
import Icon from '../../common/Icon.jsx';
import { useEditMode } from './editMode.js';

const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), Math.max(lo, hi));
const round = (v) => Math.round(v * 10) / 10;
const MIN_R = 1.5;
const MAX_R = 30;

/** One circle (spot) or pin on the photo. Drag it; a circle also has a handle for its size. Arrow keys move it, + and - change the size. */
function Place({ field, value, isSelected, isQuiet, problem, onSelect, onSave }) {
  const [live, setLive] = useState(null); // while it is dragged
  const drag = useRef(null);
  const el = useRef(null);
  const isSpot = field.kind === 'spot';
  const at = live ?? value;
  useEffect(() => { if (isSelected) el.current?.focus({ preventScroll: true }); }, [isSelected]);

  const photoBox = () => el.current.offsetParent.getBoundingClientRect();
  /** Keeps the whole circle (or the point of the pin) on the photo. */
  const inside = (v) => {
    const b = photoBox();
    const r = isSpot ? clamp(v.r, MIN_R, MAX_R) : 0;
    const ry = r * (b.width / b.height);
    return { x: round(clamp(v.x, r, 100 - r)), y: round(clamp(v.y, ry, 100 - ry)), ...(isSpot ? { r: round(r) } : {}) };
  };
  const down = (event, part) => {
    event.stopPropagation();
    event.preventDefault();
    onSelect(field.key, el.current);
    el.current.setPointerCapture?.(event.pointerId);
    drag.current = { part, id: event.pointerId, x: event.clientX, y: event.clientY, from: value, moved: false };
  };
  const move = (event) => {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    event.stopPropagation();
    if (!d.moved && Math.hypot(event.clientX - d.x, event.clientY - d.y) < 3) return;
    d.moved = true;
    const b = photoBox();
    const dx = ((event.clientX - d.x) / b.width) * 100;
    const dy = ((event.clientY - d.y) / b.height) * 100;
    setLive(inside(d.part === 'size' ? { ...d.from, r: d.from.r + dx } : { ...d.from, x: d.from.x + dx, y: d.from.y + dy }));
  };
  const up = (event) => {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    event.stopPropagation();
    drag.current = null;
    if (d.moved && live) onSave(field.key, live);
    setLive(null);
  };
  const onKeyDown = (event) => {
    const step = event.shiftKey ? 5 : 1;
    const by = { ArrowLeft: { x: -step }, ArrowRight: { x: step }, ArrowUp: { y: -step }, ArrowDown: { y: step }, '+': { r: 0.5 }, '=': { r: 0.5 }, '-': { r: -0.5 } }[event.key];
    if (!by || (by.r && !isSpot)) return;
    event.preventDefault();
    event.stopPropagation();
    onSave(field.key, inside({ ...value, x: value.x + (by.x ?? 0), y: value.y + (by.y ?? 0), ...(isSpot ? { r: value.r + (by.r ?? 0) } : {}) }));
  };
  return (
    <span
      ref={el} className={`edit-place is-${field.kind} ${isSelected ? 'is-on' : ''} ${isQuiet ? 'is-quiet' : ''} ${problem ? 'is-bad' : ''}`} data-edit-tool data-place={field.key}
      style={{ left: `${at.x}%`, top: `${at.y}%`, ...(isSpot ? { width: `${at.r * 2}%` } : {}) }}
      role="button" tabIndex={0} aria-pressed={isSelected}
      aria-label={`${field.name ?? field.label}. ${isSpot ? 'Drag to move. Arrow keys move the circle, plus and minus change its size.' : 'Drag to move, or use the arrow keys.'}${problem ? ` ${problem}` : ''}`}
      onPointerDown={(e) => down(e, 'move')} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      onKeyDown={onKeyDown} onFocus={() => { if (!isSelected && !drag.current) onSelect(field.key, el.current); }}
    >
      {!isSpot && <span className="edit-place__pin">{field.number ?? <Icon name="target" size={18} />}</span>}
      <span className={`edit-place__name ${at.y > 82 ? 'is-above' : ''}`}>{problem && <Icon name="alert" size={14} />} {field.name ?? field.label}</span>
      {isSpot && isSelected && <span className="edit-place__size" onPointerDown={(e) => down(e, 'size')} aria-hidden="true" />}
    </span>
  );
}

/**
 * The circles or pins of a photo, in the editor only. It sits in the same
 * layer as the game's own marks, so a place is in percent of the photo.
 * kind: 'spot' or 'pin'; photo: the key of the photo they belong to.
 */
export default function PlaceLayer({ photo, kind }) {
  const edit = useEditMode();
  if (!edit) return null;
  const list = [...edit.fields.values()].filter((f) => f.kind === kind && f.photo === photo);
  // With one selected, the names of the others would cover it: they show on hover.
  const quiet = list.some((f) => f.key === edit.selected);
  return list.map((f) => {
    const value = f.get(edit.data);
    if (!value) return null;
    return <Place key={f.key} field={f} value={value} isSelected={edit.selected === f.key} isQuiet={quiet && edit.selected !== f.key} problem={edit.problems?.get(f.key) ?? ''} onSelect={edit.onSelect} onSave={edit.onSave} />;
  });
}
