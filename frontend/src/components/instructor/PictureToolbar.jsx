import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { TextSelection } from '@tiptap/pm/state';
import Icon from '../common/Icon.jsx';
import { SIZE_LABELS, pictureAt } from './editorFigure.jsx';
import { roomForBar } from './BlockToolbar.jsx';

const GAP = 6;

function Tool({ icon, label, onClick, pressed, text, disabled = false }) {
  return (
    <button
      type="button"
      className={`rte__tool block-bar__tool${text ? ' rte__tool--wide' : ''}${pressed ? ' is-active' : ''}`}
      title={label}
      aria-label={label}
      aria-pressed={pressed === undefined ? undefined : pressed}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
    >
      {icon && <Icon name={icon} size={16} />}
      {text && <span>{text}</span>}
    </button>
  );
}

/**
 * The bar over a selected picture (any picture: inserted, AI made, pasted,
 * inside a box or a list): Replace, Size, Align, Caption, Alt text, Photo
 * credit, Link, Edit, move, copy and Remove. Tab from a selected picture
 * reaches it; Escape goes back to the picture.
 */
export default function PictureToolbar({ editor, surfaceRef, onReplace, onDetails, onRemove }) {
  const barRef = useRef(null);
  const [focused, setFocused] = useState(editor.isFocused);
  const [focusInside, setFocusInside] = useState(false);
  const [place, setPlace] = useState(null);

  useEffect(() => {
    const onFocus = () => setFocused(true);
    const onBlur = () => setFocused(false);
    editor.on('focus', onFocus);
    editor.on('blur', onBlur);
    return () => { editor.off('focus', onFocus); editor.off('blur', onBlur); };
  }, [editor]);

  const picture = pictureAt(editor.state);
  const show = Boolean(picture) && (focused || focusInside);

  const roomRef = useRef(false);
  useLayoutEffect(() => {
    if (!show) {
      // Give back the room this bar asked for (only once, so the other bar keeps its own).
      if (roomRef.current) roomForBar(surfaceRef.current, 0);
      roomRef.current = false;
      return;
    }
    roomRef.current = true;
    const surface = surfaceRef.current;
    const dom = editor.view.nodeDOM(picture.pos);
    const bar = barRef.current;
    if (!surface || !(dom instanceof Element) || !bar) return;
    const s = surface.getBoundingClientRect();
    const r = dom.getBoundingClientRect();
    let top = r.top - s.top + surface.scrollTop - bar.offsetHeight - GAP;
    if (top < surface.scrollTop) top = r.bottom - s.top + surface.scrollTop + GAP;
    const next = { top: Math.round(top), left: Math.max(0, Math.round(Math.min(r.left - s.left, s.width - bar.offsetWidth))) };
    roomForBar(surface, next.top + bar.offsetHeight);
    setPlace((prev) => (prev && prev.top === next.top && prev.left === next.left ? prev : next));
  });

  if (!show) return null;
  const { node, pos } = picture;
  const a = node.attrs;
  const set = (attrs) => () => editor.chain().focus().command(({ tr }) => { tr.setNodeMarkup(pos, undefined, { ...a, ...attrs }); return true; }).setNodeSelection(pos).run();
  const toCaption = () => editor.chain().focus().command(({ tr }) => { tr.setSelection(TextSelection.create(tr.doc, pos + 1 + node.content.size)); return true; }).run();
  const move = (direction) => () => editor.chain().focus().command(({ state, tr }) => {
    const $pos = state.doc.resolve(pos);
    const parent = $pos.parent;
    const index = $pos.index();
    const target = index + direction;
    if (target < 0 || target >= parent.childCount) return false;
    const neighbour = parent.child(target).nodeSize;
    tr.delete(pos, pos + node.nodeSize);
    const at = direction < 0 ? pos - neighbour : pos + neighbour;
    tr.insert(at, node);
    tr.setSelection(TextSelection.near(tr.doc.resolve(at)));
    return true;
  }).run();
  const canMove = (direction) => {
    const $pos = editor.state.doc.resolve(pos);
    const target = $pos.index() + direction;
    return target >= 0 && target < $pos.parent.childCount;
  };
  const duplicate = () => editor.chain().focus().command(({ tr }) => { tr.insert(pos + node.nodeSize, node.copy(node.content)); return true; }).setNodeSelection(pos + node.nodeSize).run();

  const onKeyDown = (event) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    editor.chain().focus().setNodeSelection(pos).run();
  };

  return (
    <div
      ref={barRef}
      className="block-bar picture-bar"
      role="toolbar"
      aria-label="Picture tools"
      style={place ? { top: place.top, left: place.left } : { visibility: 'hidden' }}
      onKeyDown={onKeyDown}
      onFocus={() => setFocusInside(true)}
      onBlur={(event) => { if (!barRef.current?.contains(event.relatedTarget)) setFocusInside(false); }}
    >
      <span className="block-bar__name">Picture</span>
      <Tool icon="upload" label="Replace picture" text="Replace" onClick={() => onReplace(pos)} />
      <span className="block-bar__group" role="group" aria-label="Size">
        {Object.entries(SIZE_LABELS).map(([size, label]) => (
          <Tool key={size} label={`Size: ${label}`} text={size === 'full' ? 'Full' : label[0]} pressed={a.size === size} onClick={set({ size })} />
        ))}
      </span>
      <span className="block-bar__group" role="group" aria-label="Align">
        {['left', 'center', 'right'].map((align) => (
          <Tool key={align} icon={`align-${align}`} label={`Align ${align}`} pressed={a.align === align} onClick={set({ align })} />
        ))}
      </span>
      <span className="block-bar__group" role="group" aria-label="Words">
        <Tool icon="captions" label="Caption" onClick={toCaption} />
        <Tool icon="eye" label={a.alt ? 'Alt text' : 'Alt text (missing)'} text="Alt" onClick={() => onDetails(pos, 'alt')} />
        <Tool icon="camera" label="Photo credit" onClick={() => onDetails(pos, 'credit')} />
        <Tool icon="link" label="Link" onClick={() => onDetails(pos, 'href')} />
        <Tool icon="edit" label="Edit caption and alt text" text="Edit" onClick={() => onDetails(pos, 'caption')} />
      </span>
      <span className="block-bar__group" role="group" aria-label="Picture">
        <Tool icon="arrow-up" label="Move picture up" onClick={move(-1)} disabled={!canMove(-1)} />
        <Tool icon="arrow-down" label="Move picture down" onClick={move(1)} disabled={!canMove(1)} />
        <Tool icon="copy" label="Duplicate picture" onClick={duplicate} />
        <Tool icon="trash" label="Remove picture" onClick={() => onRemove(pos)} />
      </span>
    </div>
  );
}
