/**
 * Credits for the module cover photos (CC BY and CC BY-SA ask for them).
 * They are read from public/images/modules/credits.json, once per visit, and
 * shown only for a module whose cover is the photo shipped with the app (not
 * one an instructor uploaded). The credit sits behind a small "Photo credit"
 * button on each cover; every credit is also listed on the Photo credits page.
 */
import { useEffect, useId, useRef, useState } from 'react';
import Icon from '../common/Icon.jsx';
import { moduleCoverSrc } from './CourseMap.jsx';

let creditsRequest = null;
export function loadCoverCredits() {
  creditsRequest ??= fetch('/images/modules/credits.json')
    .then((r) => (r.ok ? r.json() : { covers: [] }))
    .then((j) => j.covers ?? [])
    .catch(() => {
      creditsRequest = null;
      return [];
    });
  return creditsRequest;
}

/** The credit of one module's shipped cover photo, or null. */
export function useCoverCredit(module) {
  const [all, setAll] = useState([]);
  useEffect(() => {
    let live = true;
    loadCoverCredits().then((list) => live && setAll(list));
    return () => {
      live = false;
    };
  }, []);
  return module ? all.find((c) => moduleCoverSrc(module) === `/images/modules/${c.file}`) ?? null : null;
}

export const viaCommons = (credit) => /commons\.wikimedia\.org/.test(credit?.source ?? '');

/** The lines of one credit: photographer, licence (linked) and source (linked). */
export function CreditLines({ credit }) {
  return (
    <>
      <span className="cover-credit__line"><span className="cover-credit__key">Photo:</span> {credit.author}</span>
      <span className="cover-credit__line">
        <span className="cover-credit__key">License:</span>{' '}
        <a href={credit.licenceUrl} target="_blank" rel="noopener noreferrer license">{credit.licence}</a>
      </span>
      <span className="cover-credit__line">
        <span className="cover-credit__key">Source:</span>{' '}
        <a href={credit.source} target="_blank" rel="noopener noreferrer">{viaCommons(credit) ? 'Wikimedia Commons page' : 'photo page'}</a>
        {viaCommons(credit) && ' (via Wikimedia Commons, cropped)'}
      </span>
    </>
  );
}

/**
 * A small round "Photo credit" button on a module cover (a 44 px tap area around a small
 * circle). It opens a popover with the credit; Esc or a tap outside closes it.
 */
export function CoverCreditButton({ module, className = '' }) {
  const credit = useCoverCredit(module);
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const id = useId();
  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => {
      if (event.type === 'keydown' ? event.key === 'Escape' : !ref.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);
  if (!credit) return null;
  return (
    <span className={`cover-credit ${className}`} ref={ref}>
      <button
        type="button"
        className="cover-credit__btn"
        aria-label="Photo credit"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={(event) => { event.preventDefault(); event.stopPropagation(); setOpen((v) => !v); }}
      >
        <span className="cover-credit__dot" aria-hidden="true"><Icon name="info" size={14} /></span>
      </button>
      {open && (
        <span className="cover-credit__pop" id={id} role="note">
          <strong className="cover-credit__title">Photo credit</strong>
          <CreditLines credit={credit} />
        </span>
      )}
    </span>
  );
}
