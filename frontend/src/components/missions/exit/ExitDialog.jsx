import { useEffect, useId, useRef } from 'react';
import Icon from '../../common/Icon.jsx';
import { EXIT_TEXT, exitMessage } from './exitGuard.js';
import './exit.css';

/**
 * "Leave this mission?": the one exit confirmation shared by every game type.
 * Stay is the default (focused, Enter, Escape, a click outside); Leave goes on.
 * Focus stays inside while it is open and returns to the back arrow after.
 */
export default function ExitDialog({ saved, onStay, onLeave, returnFocus }) {
  const titleId = useId();
  const textId = useId();
  const stayRef = useRef(null);
  const boxRef = useRef(null);
  const latest = useRef({ onStay, returnFocus });
  latest.current = { onStay, returnFocus };

  useEffect(() => {
    const before = document.activeElement;
    stayRef.current?.focus({ preventScroll: true });
    return () => {
      const target = latest.current.returnFocus?.() ?? before;
      if (target?.isConnected) target.focus({ preventScroll: true });
    };
  }, []);

  // Keys are handled before anything else on the page (the game underneath gets none while this is open).
  useEffect(() => {
    const onKey = (e) => {
      const box = boxRef.current;
      if (!box) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        latest.current.onStay();
      } else if (e.key === 'Enter' && !e.target.closest?.('.exit-dialog__leave')) {
        // Enter means Stay (on Leave itself, Enter does what it says).
        e.preventDefault();
        latest.current.onStay();
      } else if (e.key === 'Tab') {
        const items = [...box.querySelectorAll('button')];
        const at = items.indexOf(document.activeElement);
        const next = e.shiftKey ? (at <= 0 ? items.length - 1 : at - 1) : (at + 1) % items.length;
        e.preventDefault();
        items[next]?.focus();
      } else if (!box.contains(e.target)) e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  return (
    <div className="exit-dialog" onMouseDown={(e) => e.target === e.currentTarget && onStay()}>
      <div ref={boxRef} className="exit-dialog__box" role="alertdialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={textId}>
        <div className="exit-dialog__badge" aria-hidden="true"><Icon name="logout" size={30} /></div>
        <h2 id={titleId}>{EXIT_TEXT.title}</h2>
        <p id={textId}>{exitMessage(saved)}</p>
        <div className="exit-dialog__actions">
          <button ref={stayRef} type="button" className="exit-dialog__stay" onClick={onStay}>{EXIT_TEXT.stay}</button>
          <button type="button" className="exit-dialog__leave" onClick={onLeave}>{EXIT_TEXT.leave}</button>
        </div>
      </div>
    </div>
  );
}
