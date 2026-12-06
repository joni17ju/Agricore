/**
 * Credits for the module cover photos (CC BY and CC BY-SA ask for them).
 * They are read from public/images/modules/credits.json, once per visit, and
 * shown only for a module whose cover is the photo shipped with the app (not
 * one an instructor uploaded).
 */
import { useEffect, useState } from 'react';
import { moduleCoverSrc } from './CourseMap.jsx';

let creditsRequest = null;
function loadCredits() {
  creditsRequest ??= fetch('/images/modules/credits.json')
    .then((r) => (r.ok ? r.json() : { covers: [] }))
    .then((j) => j.covers ?? [])
    .catch(() => {
      creditsRequest = null;
      return [];
    });
  return creditsRequest;
}

function useCoverCredits(modules) {
  const [all, setAll] = useState([]);
  useEffect(() => {
    let live = true;
    loadCredits().then((list) => live && setAll(list));
    return () => {
      live = false;
    };
  }, []);
  return modules
    .map((module) => ({ module, credit: all.find((c) => moduleCoverSrc(module) === `/images/modules/${c.file}`) }))
    .filter((x) => x.credit);
}

function CreditText({ credit }) {
  return (
    <>
      <a href={credit.source} target="_blank" rel="noopener noreferrer">{credit.author}</a>,{' '}
      <a href={credit.licenceUrl} target="_blank" rel="noopener noreferrer license">{credit.licence}</a>
    </>
  );
}

/** One small line under the module grid: "Photo credits: Module 1 · author, licence · …". */
export function CoverCredits({ modules }) {
  const items = useCoverCredits(modules);
  if (!items.length) return null;
  return (
    <p className="cover-credits">
      <span>Photo credits:</span>{' '}
      {items.map(({ module, credit }, i) => (
        <span key={module._id}>
          {i > 0 && ' · '}Module {module.moduleNumber}: <CreditText credit={credit} />
        </span>
      ))}{' '}
      (via Wikimedia Commons, cropped)
    </p>
  );
}

/** The credit of one module's cover, under its page header. */
export function CoverCredit({ module }) {
  const [item] = useCoverCredits([module]);
  if (!item) return null;
  return (
    <p className="cover-credits cover-credits--single">
      Cover photo: <CreditText credit={item.credit} /> (via Wikimedia Commons, cropped)
    </p>
  );
}
