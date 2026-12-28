import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import Icon from '../Icon.jsx';
import ZoomPicture from './ZoomPicture.jsx';

/**
 * An enlarged figure with zoom buttons. Focus stays inside the dialog, Esc,
 * the close button or a click on the dark backdrop closes it, and focus
 * returns to the figure that opened it.
 *
 * @param {{ src: string, alt: string, number?: string, caption?: string, opener?: HTMLElement } | null} figure
 */
export default function FigureDialog({ figure, onClose }) {
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!figure) return undefined;
    const opener = figure.opener ?? document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current?.();
      } else if (event.key === 'Tab') {
        const focusable = [...(dialogRef.current?.querySelectorAll('button:not(:disabled)') ?? [])];
        if (!focusable.length) return;
        const at = focusable.indexOf(document.activeElement);
        event.preventDefault();
        focusable[(at + (event.shiftKey ? -1 : 1) + focusable.length) % focusable.length].focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      opener?.focus?.();
    };
  }, [figure]);

  if (!figure) return null;
  const label = figure.number ? `Figure ${figure.number}` : 'Enlarged figure';

  return createPortal(
    <div ref={dialogRef} className="figure-dialog" role="dialog" aria-modal="true" aria-label={label} onClick={() => onCloseRef.current?.()}>
      <figure className="figure-dialog__plate" onClick={(event) => event.stopPropagation()}>
        <ZoomPicture src={figure.src} alt={figure.alt} />
        {(figure.number || figure.caption) && (
          <figcaption>
            {figure.number && <span className="lesson-figure__num">Figure {figure.number}. </span>}
            {figure.caption}
          </figcaption>
        )}
      </figure>
      <button ref={closeRef} type="button" className="figure-dialog__close" aria-label="Close enlarged figure" onClick={() => onCloseRef.current?.()}>
        <Icon name="x" size={20} />
      </button>
    </div>,
    document.body,
  );
}
