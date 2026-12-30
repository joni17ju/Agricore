import { useLayoutEffect, useRef, useState } from 'react';
import Icon from '../../common/Icon.jsx';

const ACTIONS = [['replace', 'Replace', 'upload'], ['crop', 'Crop', 'expand'], ['alt', 'Alt text', 'edit'], ['credit', 'Credit', 'copy']];

/** The small menu on a photo of the game screen: Replace, Crop, Alt text, Credit. */
export default function PhotoMenu({ doc, element, label, onPick }) {
  const ref = useRef(null);
  const [at, setAt] = useState(null);
  useLayoutEffect(() => {
    const place = () => {
      const r = element.getBoundingClientRect();
      const win = doc.defaultView;
      const w = ref.current?.offsetWidth ?? 380;
      setAt({ left: Math.max(8, Math.min(r.left + r.width / 2 - w / 2, win.innerWidth - w - 8)), top: Math.max(8, Math.min(r.top + 10, win.innerHeight - 64)) });
    };
    place();
    doc.addEventListener('scroll', place, true);
    return () => doc.removeEventListener('scroll', place, true);
  }, [doc, element]);
  return (
    <div ref={ref} className="edit-photomenu" data-edit-tool role="toolbar" aria-label={`Change ${label}`} style={at ?? { visibility: 'hidden' }}>
      {ACTIONS.map(([part, text, icon]) => <button key={part} type="button" onClick={() => onPick(part)}><Icon name={icon} size={18} /> {text}</button>)}
    </div>
  );
}
