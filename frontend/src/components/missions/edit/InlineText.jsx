import { useEffect, useLayoutEffect, useRef, useState } from 'react';

const COPY = ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'lineHeight', 'letterSpacing', 'textAlign', 'textTransform'];

/**
 * Click to edit in place: a text box exactly over the text on the game screen,
 * in the same letters. Enter or leaving the box saves, Shift and Enter makes a
 * new line in a long text, Esc cancels. Plain text only, with a counter.
 */
export default function InlineText({ doc, element, field, value, onSave, onClose }) {
  const ref = useRef(null);
  const done = useRef(false);
  const [text, setText] = useState(value ?? '');
  const [error, setError] = useState('');
  const [box, setBox] = useState(null);

  useLayoutEffect(() => {
    const place = () => {
      const r = element.getBoundingClientRect();
      const win = doc.defaultView;
      const width = Math.min(Math.max(r.width + 16, 280), win.innerWidth - 16);
      const height = Math.max(r.height + 12, field.kind === 'long' ? 84 : 44);
      setBox({
        left: Math.max(8, Math.min(r.left - 8, win.innerWidth - width - 8)),
        top: Math.max(8, Math.min(r.top - 6, win.innerHeight - height - 60)),
        width, height,
      });
    };
    place();
    doc.addEventListener('scroll', place, true);
    return () => doc.removeEventListener('scroll', place, true);
  }, [doc, element, field.kind]);
  const isPlaced = Boolean(box);
  useEffect(() => {
    if (!isPlaced) return;
    ref.current?.focus();
    ref.current?.select();
  }, [isPlaced]);

  const finish = (keep) => {
    if (done.current) return;
    if (keep && text !== (value ?? '')) {
      const bad = onSave(text);
      if (bad) { setError(bad); ref.current?.focus(); return; }
    }
    done.current = true;
    onClose();
  };
  if (!box) return null;
  const view = doc.defaultView.getComputedStyle(element);
  const look = Object.fromEntries(COPY.map((k) => [k, view[k]]));
  if (parseFloat(look.fontSize) < 16) look.fontSize = '16px';
  return (
    <div className="edit-inline" data-edit-tool style={{ left: box.left, top: box.top, width: box.width }}>
      <textarea
        ref={ref} value={text} aria-label={field.label} aria-invalid={Boolean(error)} rows={1}
        style={{ ...look, minHeight: box.height }}
        onChange={(e) => { setText(e.target.value); setError(''); }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Escape') { e.preventDefault(); finish(false); }
          else if (e.key === 'Enter' && !(e.shiftKey && field.kind === 'long')) { e.preventDefault(); finish(true); }
        }}
        onBlur={() => finish(true)}
      />
      <p className={`edit-inline__foot ${text.length > field.limit || error ? 'is-bad' : ''}`} role={error ? 'alert' : undefined}>
        <span>{error || (field.kind === 'long' ? 'Enter saves. Shift and Enter: new line. Esc cancels.' : 'Enter saves. Esc cancels.')}</span>
        <span>{text.length} / {field.limit}</span>
      </p>
    </div>
  );
}
