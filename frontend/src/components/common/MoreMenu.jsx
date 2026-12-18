import { useEffect, useId, useRef, useState } from 'react';
import Icon from './Icon.jsx';

/**
 * A three dots button with a short list of actions (History, Discard, Archive...).
 * Closes on a choice, a click outside or Escape. Each item: { label, icon, onClick, danger, disabled, hidden }.
 */
export default function MoreMenu({ items, label = 'More actions', className = '' }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const button = useRef(null);
  const id = useId();
  const visible = items.filter((item) => item && !item.hidden);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (event) => { if (!box.current?.contains(event.target)) setOpen(false); };
    const onKey = (event) => { if (event.key === 'Escape') { setOpen(false); button.current?.focus(); } };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    box.current?.querySelector('[role="menuitem"]:not(:disabled)')?.focus();
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!visible.length) return null;
  return (
    <div className={`more-menu ${className}`} ref={box}>
      <button
        ref={button}
        type="button"
        className="more-menu__button"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        <Icon name="more" size={20} />
      </button>
      {open && (
        <ul className="more-menu__list" role="menu" id={id} aria-label={label}>
          {visible.map((item) => (
            <li key={item.label} role="none">
              <button
                type="button"
                role="menuitem"
                className={`more-menu__item${item.danger ? ' is-danger' : ''}`}
                disabled={item.disabled}
                title={item.title}
                onClick={() => { setOpen(false); item.onClick(); }}
              >
                {item.icon && <Icon name={item.icon} size={16} />}
                <span>{item.label}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
