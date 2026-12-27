/**
 * The small round (i) button on a photo whose license asks for a credit
 * (CC BY, CC BY-SA and similar). It opens a small box with the author, the
 * license (linked) and the source page. Photos that need no credit (CC0,
 * public domain, our own) get no button at all.
 *
 * The box is drawn on the page body (a portal) with fixed positioning, kept
 * inside the screen, so a card or panel that hides overflow does not cut it
 * off. Esc, a tap outside, a scroll or a resize closes it.
 */
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon.jsx';
import { licenceIn, licenceUrlOf, needsCredit } from '../../utils/photoCredit.js';
import './photoInfo.css';

export { needsCredit, licenceIn, licenceUrlOf };

const viaCommons = (url) => /commons\.wikimedia\.org/.test(url ?? '');

/**
 * @param {object} props
 * @param {string} [props.author]      who took the photo
 * @param {string} [props.licence]     e.g. "CC BY-SA 4.0" (read from `text` when missing)
 * @param {string} [props.licenceUrl]  link to the license (made from `licence` when missing)
 * @param {string} [props.source]      the photo's own page
 * @param {string} [props.text]        a ready credit line, used when there is no author
 * @param {string} [props.label]       what the button says to a screen reader
 */
export default function PhotoInfo({ author, licence, licenceUrl, source, text, label = 'About this photo', className = '' }) {
  const lic = licence || licenceIn(text);
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState(null);
  const ref = useRef(null);
  const popRef = useRef(null);
  const id = useId();

  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => {
      if (event.type === 'keydown') {
        if (event.key === 'Escape') {
          event.stopPropagation();
          setOpen(false);
          ref.current?.querySelector('button')?.focus();
        }
        return;
      }
      if (event.type === 'pointerdown' && (ref.current?.contains(event.target) || popRef.current?.contains(event.target))) return;
      if (event.type === 'scroll' && popRef.current?.contains(event.target)) return;
      setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close, true);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close, true);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  // Place the box above the button (below it near the top), inside the screen.
  // Measured once per opening: the box lives on the page body, so nothing moves it.
  useLayoutEffect(() => {
    if (!open || place || !ref.current || !popRef.current) return;
    const button = ref.current.getBoundingClientRect();
    const pop = popRef.current.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    const left = Math.min(Math.max(8, button.right - pop.width), Math.max(8, vw - pop.width - 8));
    const top = button.top - pop.height - 4 >= 8 ? button.top - pop.height - 4 : Math.min(button.bottom + 4, Math.max(8, vh - pop.height - 8));
    setPlace({ left, top });
  }, [open, place]);

  if (lic ? !needsCredit(lic) : !(text || author)) return null;
  const licUrl = licenceUrl || licenceUrlOf(lic);
  const toggle = (event) => {
    event.preventDefault();
    event.stopPropagation();
    setPlace(null);
    setOpen((v) => !v);
  };

  return (
    <span className={`photo-info ${className}`} ref={ref} onClick={(event) => event.stopPropagation()}>
      <button type="button" className="photo-info__btn" aria-label={label} title={label} aria-expanded={open} aria-controls={open ? id : undefined} onClick={toggle}>
        <span className="photo-info__dot" aria-hidden="true"><Icon name="info" size={14} /></span>
      </button>
      {open && createPortal(
        <span
          ref={popRef}
          className="photo-info__pop"
          id={id}
          role="note"
          style={place ? { left: place.left, top: place.top } : { left: 0, top: 0, visibility: 'hidden' }}
          onClick={(event) => event.stopPropagation()}
        >
          <span className="photo-info__line">{author ? <><span className="photo-info__key">Photo:</span> {author}</> : text}</span>
          {lic && (
            <span className="photo-info__line">
              <span className="photo-info__key">License:</span>{' '}
              {licUrl ? <a href={licUrl} target="_blank" rel="noopener noreferrer license">{lic}</a> : lic}
            </span>
          )}
          {source && (
            <span className="photo-info__line">
              <span className="photo-info__key">Source:</span>{' '}
              <a href={source} target="_blank" rel="noopener noreferrer">{viaCommons(source) ? 'Wikimedia Commons page' : 'photo page'}</a>
            </span>
          )}
        </span>,
        document.body,
      )}
    </span>
  );
}
