import PhotoInfo from '../../common/PhotoInfo.jsx';
import { SpecimenIllustration } from './pestArt.jsx';

export const PHOTO_BASE = '/images/entomology/module-3/';


/**
 * A specimen's real photo (never filtered or edited), or its labelled
 * fallback illustration. `thumb` uses the 480 px version (cards, Pest Dex).
 * `credit` adds the small (i) button when the photo's license asks for a credit.
 */
export default function SpecimenPhoto({ specimen, thumb = false, credit = false, className = '', alt = '' }) {
  const photo = specimen?.photo;
  if (!photo?.file) return <div className={`pid-photo is-illus ${className}`}><SpecimenIllustration kind={specimen?.illustration?.kind} /></div>;
  const src = `${PHOTO_BASE}${thumb ? `thumbs/${photo.file}` : photo.file}`;
  return (
    <figure className={`pid-photo ${className}`}>
      <img src={src} alt={alt} loading="lazy" decoding="async" draggable={false} />
      {credit && photo.credit && <SpecimenCredit credit={photo.credit} className="photo-info--on" />}
    </figure>
  );
}

/** The (i) button with a specimen photo's credit (nothing for CC0 or public domain). */
export function SpecimenCredit({ credit, className = '' }) {
  if (!credit) return null;
  return <PhotoInfo author={credit.author || 'unknown'} licence={credit.licence} licenceUrl={credit.licenceUrl} source={credit.page} className={className} />;
}
