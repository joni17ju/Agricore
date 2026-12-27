/**
 * Credits of the module cover photos, read from public/images/modules/credits.json
 * once per visit. Since 2026-12-28 every cover is CC0 (attribution not
 * required), so no cover shows a button. If a cover with a CC BY or CC BY-SA
 * license is added again, its small (i) button comes back by itself.
 */
import { useEffect, useState } from 'react';
import PhotoInfo from '../common/PhotoInfo.jsx';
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

/** The small (i) button on a module cover, only when its license asks for a credit. */
export function CoverCreditButton({ module, className = '' }) {
  const credit = useCoverCredit(module);
  if (!credit || credit.attributionRequired === false) return null;
  return <PhotoInfo author={credit.author} licence={credit.licence} licenceUrl={credit.licenceUrl} source={credit.source} label="About this cover photo" className={`cover-credit ${className}`} />;
}
