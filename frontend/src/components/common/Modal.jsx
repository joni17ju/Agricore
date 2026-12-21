import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Button, { IconButton } from './Button.jsx';

const CLOSE_ANIMATION_MS = 180;
// Open dialogs, newest last: only the top one answers Esc and Tab (a dialog can open over another).
const openDialogs = [];
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Accessible modal with fade/scale transitions.
 * Stays mounted briefly after `isOpen` turns false so the exit animation can play.
 */
/**
 * `bare` drops the header, footer and body padding and hands the whole surface
 * to `children`. Used by layouts that supply their own chrome — the split auth
 * panel puts its close button inside its own right-hand column — while still
 * getting this component's focus handling, Escape key, scroll lock and
 * open/close animation.
 */
export default function Modal({
  isOpen,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  dismissible = true,
  bare = false,
  label,
  // "drawer": slides in from the right edge, full height (same focus trap and Esc).
  placement = 'center',
  // Extra class on the dialog surface (for a drawer with its own sizes).
  className = '',
}) {
  const [isRendered, setIsRendered] = useState(isOpen);
  // Unique per dialog, so two dialogs open at once never share a title id.
  const titleId = useId();
  const dialogRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  // Where the focus was when the dialog opened, read before a field inside it
  // takes the focus (autoFocus), so closing hands it back to the right place.
  const openerRef = useRef(null);
  const wasOpenRef = useRef(false);
  if (isOpen && !wasOpenRef.current && typeof document !== 'undefined') openerRef.current = document.activeElement;
  wasOpenRef.current = isOpen;

  useEffect(() => {
    if (isOpen) {
      setIsRendered(true);
      return undefined;
    }
    const timeout = setTimeout(() => setIsRendered(false), CLOSE_ANIMATION_MS);
    return () => clearTimeout(timeout);
  }, [isOpen]);

  useEffect(() => {
    // Waits for the dialog to be in the page (it mounts one render after isOpen), so it can take the focus.
    if (!isOpen || !isRendered) return undefined;
    const previousFocus = openerRef.current && !dialogRef.current?.contains(openerRef.current) ? openerRef.current : document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // A field that asked for the focus (autoFocus) keeps it; otherwise the dialog takes it.
    if (!dialogRef.current?.contains(document.activeElement)) dialogRef.current?.focus();
    const me = dialogRef;
    openDialogs.push(me);

    const onKeyDown = (event) => {
      if (openDialogs[openDialogs.length - 1] !== me) return;
      if (event.key === 'Escape' && dismissible) {
        onCloseRef.current?.();
        return;
      }
      // Keep Tab inside the dialog (a focus trap), so keyboard users never land behind it.
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusable = [...dialogRef.current.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (focusable.length === 0) {
        event.preventDefault();
        dialogRef.current.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const inside = dialogRef.current.contains(document.activeElement);
      if (event.shiftKey && (document.activeElement === first || !inside || document.activeElement === dialogRef.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !inside)) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
      openDialogs.splice(openDialogs.indexOf(me), 1);
      previousFocus?.focus?.();
    };
  }, [isOpen, isRendered, dismissible]);

  if (!isRendered) return null;

  return createPortal(
    <div
      className={`modal-backdrop ${placement === 'drawer' ? 'modal-backdrop--drawer' : ''} ${isOpen ? 'is-open' : 'is-closing'}`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && dismissible) onClose?.();
      }}
    >
      <div
        ref={dialogRef}
        className={`modal modal--${size} ${placement === 'drawer' ? 'modal--drawer' : ''} ${bare ? 'modal--bare' : ''} ${className}`}
        role="dialog"
        aria-modal="true"
        // Without a rendered title there is nothing to point aria-labelledby at.
        {...(bare ? { 'aria-label': label ?? 'Dialog' } : { 'aria-labelledby': titleId })}
        tabIndex={-1}
      >
        {!bare && (
          <header className="modal__header">
            <div>
              <h2 id={titleId} className="modal__title">{title}</h2>
              {description && <p className="modal__description">{description}</p>}
            </div>
            {dismissible && <IconButton icon="x" label="Close" onClick={onClose} />}
          </header>
        )}
        {bare ? children : <div className="modal__body">{children}</div>}
        {!bare && footer && <footer className="modal__footer">{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
}

export function ConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Confirm',
  variant = 'danger',
  isLoading = false,
}) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>Cancel</Button>
          <Button variant={variant} onClick={onConfirm} isLoading={isLoading}>{confirmLabel}</Button>
        </>
      }
    >
      <p className="text-muted">{message}</p>
    </Modal>
  );
}
