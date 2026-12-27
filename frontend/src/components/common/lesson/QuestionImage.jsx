import { useState } from 'react';
import Icon from '../Icon.jsx';
import PhotoInfo from '../PhotoInfo.jsx';
import FigureDialog from './FigureDialog.jsx';
import { API_BASE_URL } from '../../../services/apiClient.js';
import './question-image.css';

/**
 * Where a question picture loads from: an uploaded picture (served by its
 * random key, with a small version for lists), one of the lesson's figures,
 * or a local url (editor previews and tests). null when there is none.
 */
export function imageSources(image, assets = {}) {
  if (!image) return null;
  if (image.pictureId) {
    const src = `${API_BASE_URL}/lesson-pictures/${image.pictureId}`;
    return { src, thumb: `${src}?size=thumb` };
  }
  if (image.assetId) {
    const asset = assets?.[image.assetId];
    return asset?.url ? { src: asset.url } : { src: '' };
  }
  if (image.url) return { src: image.url, thumb: image.thumbUrl };
  return null;
}

const ratioOf = (image, fallback) => (image?.width > 0 && image?.height > 0 ? `${image.width} / ${image.height}` : fallback);

/**
 * A picture in a question, a choice, an item, a group, a case or a flip card.
 * It keeps its shape with a reserved box (no jump while it loads), loads
 * lazily, never grows wider than its place, and shows a calm box with its
 * description if it cannot load (never a broken icon).
 *
 * size: 'question' (full width, tap to enlarge, credit under it) or 'small'
 *       (inside a choice or item: a fixed box, cropped to fit).
 */
export default function QuestionImage({ image, assets, size = 'question', zoom = size === 'question' }) {
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(null);
  const sources = imageSources(image, assets);
  if (!sources) return null;
  const alt = image.alt || 'Picture';
  const small = size !== 'question';
  const ratio = small ? undefined : ratioOf(image, '4 / 3');
  const broken = failed || !sources.src;
  const img = broken ? (
    <span className="qi-missing" role="img" aria-label={alt}>
      <Icon name="image" size={small ? 18 : 24} />
      <span>{alt}</span>
    </span>
  ) : (
    <img
      src={small && sources.thumb ? sources.thumb : sources.src}
      srcSet={sources.thumb && !small ? `${sources.thumb} 480w, ${sources.src} 1600w` : undefined}
      sizes={sources.thumb && !small ? '(max-width: 520px) 100vw, 480px' : undefined}
      alt={alt}
      loading="lazy"
      decoding="async"
      width={image.width || undefined}
      height={image.height || undefined}
      onError={() => setFailed(true)}
    />
  );
  return (
    <figure className={`qi qi--${small ? 'small' : 'question'}`}>
      <span className="qi__frame" style={ratio ? { aspectRatio: ratio } : undefined}>
        {img}
        {zoom && !broken && (
          <button type="button" className="qi__zoom" aria-label={`Make the picture bigger: ${alt}`} onClick={(event) => { event.stopPropagation(); setOpen({ src: sources.src, alt, caption: image.caption, opener: event.currentTarget }); }}>
            <Icon name="expand" size={18} />
          </button>
        )}
        {image.credit && !small && <PhotoInfo text={image.credit} className="photo-info--on" />}
      </span>
      {open && <FigureDialog figure={open} onClose={() => setOpen(null)} />}
    </figure>
  );
}
