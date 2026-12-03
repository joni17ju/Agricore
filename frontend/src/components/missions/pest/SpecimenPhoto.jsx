import { SpecimenIllustration } from './pestArt.jsx';

export const PHOTO_BASE = '/images/entomology/module-3/';

/** Short credit text for a photo: author and licence (CC BY attribution). */
export const creditText = (credit) => (credit ? `${credit.author || 'Unknown'} · ${credit.licence || ''}`.trim() : '');

/**
 * A specimen's real photo (never filtered or edited), or its labelled
 * fallback illustration. `thumb` uses the 480 px version (cards, Pest Dex).
 */
export default function SpecimenPhoto({ specimen, thumb = false, credit = false, onCredits, className = '', alt = '' }) {
  const photo = specimen?.photo;
  if (!photo?.file) return <div className={`pid-photo is-illus ${className}`}><SpecimenIllustration kind={specimen?.illustration?.kind} /></div>;
  const src = `${PHOTO_BASE}${thumb ? `thumbs/${photo.file}` : photo.file}`;
  return (
    <figure className={`pid-photo ${className}`}>
      <img src={src} alt={alt} loading="lazy" decoding="async" draggable={false} />
      {credit && photo.credit && (
        <figcaption className="pid-credit">
          Photo: {creditText(photo.credit)}
          {photo.credit.page && <> · <a href={photo.credit.page} target="_blank" rel="noreferrer noopener">source</a></>}
          {onCredits && <> · <button type="button" className="pid-linkbtn" onClick={onCredits}>All credits</button></>}
        </figcaption>
      )}
    </figure>
  );
}
