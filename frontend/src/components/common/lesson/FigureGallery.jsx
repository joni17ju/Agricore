import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import Icon from '../Icon.jsx';
import PhotoInfo from '../PhotoInfo.jsx';
import ZoomPicture from './ZoomPicture.jsx';

/** The small (i) button of a figure whose license asks for a credit (it opens the credit). */
export function FigureCredit({ item }) {
  if (!item.credit) return null;
  return <PhotoInfo text={item.credit} source={item.creditUrl} className="lesson-figcard__info" label={`About this picture${item.title ? `: ${item.title}` : ''}`} />;
}

/**
 * The lesson's pictures, one at a time and larger. Esc or the close button
 * closes it; the arrow keys (and the buttons) step to the previous or next
 * picture; Tab stays inside the dialog; focus returns to the picture that
 * opened it. A click on the dark backdrop closes it too.
 *
 * @param {Array<{ assetId, url, title, caption, credit, creditUrl }>} items
 * @param {number|null} index  the open picture, or null when closed
 */
export default function FigureGallery({ items, index, opener, onIndex, onClose }) {
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const isOpen = index !== null && index !== undefined && Boolean(items[index]);
  const count = items.length;

  // While open: no page scroll behind it, focus on the close button, and
  // back to the opener afterwards.
  useEffect(() => {
    if (!isOpen) return undefined;
    const returnTo = opener ?? document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      returnTo?.focus?.();
    };
  }, [isOpen, opener]);

  // Esc closes, the arrows step, Tab stays inside the dialog.
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      } else if ((event.key === 'ArrowRight' || event.key === 'ArrowLeft') && count > 1) {
        event.preventDefault();
        onIndex((index + (event.key === 'ArrowRight' ? 1 : -1) + count) % count);
      } else if (event.key === 'Tab') {
        const focusable = [...(dialogRef.current?.querySelectorAll('button:not(:disabled), a[href]') ?? [])];
        if (!focusable.length) return;
        const at = focusable.indexOf(document.activeElement);
        event.preventDefault();
        focusable[(at + (event.shiftKey ? -1 : 1) + focusable.length) % focusable.length].focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, index, count, onIndex, onClose]);

  if (!isOpen) return null;
  const item = items[index];
  const many = items.length > 1;
  const stop = (event) => event.stopPropagation();

  return createPortal(
    <div ref={dialogRef} className="figure-dialog figure-gallery" role="dialog" aria-modal="true" aria-label={item.title || 'Figure'} onClick={onClose}>
      <figure className="figure-dialog__plate" onClick={stop}>
        <ZoomPicture key={item.url} src={item.url} alt={item.title || ''} />
        <figcaption>
          {item.title && <strong className="figure-gallery__title">{item.title}</strong>}
          {item.caption && <span> {item.caption}</span>}
          {many && <span className="figure-gallery__count"> ({index + 1} of {items.length})</span>}
          <FigureCredit item={item} />
        </figcaption>
      </figure>
      {many && (
        <>
          <button type="button" className="figure-gallery__step figure-gallery__step--prev" aria-label="Previous figure" onClick={(e) => { stop(e); onIndex((index - 1 + items.length) % items.length); }}>
            <Icon name="chevron-left" size={22} />
          </button>
          <button type="button" className="figure-gallery__step figure-gallery__step--next" aria-label="Next figure" onClick={(e) => { stop(e); onIndex((index + 1) % items.length); }}>
            <Icon name="chevron-right" size={22} />
          </button>
        </>
      )}
      <button ref={closeRef} type="button" className="figure-dialog__close" aria-label="Close enlarged figure" onClick={(e) => { stop(e); onClose(); }}>
        <Icon name="x" size={20} />
      </button>
    </div>,
    document.body,
  );
}
