import { useEffect, useRef, useState } from 'react';
import Icon from '../../common/Icon.jsx';
import ImageInspector, { InspectorSpot } from '../../common/ImageInspector.jsx';
import { SpecimenIllustration } from './pestArt.jsx';
import { PHOTO_BASE } from './SpecimenPhoto.jsx';
import { NUDGE_MS, nextSpot, spotAt } from './lensSpots.js';

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 4;
const SHOW_ZOOM = 2.5;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/**
 * The specimen photo in the smooth inspector (the same one as the Plant
 * Clinic): drag, pinch, wheel, + and −, Reset and double tap, 1x to 4x. Every
 * body part the student can find has a soft pulsing ring on the photo at
 * every zoom; the rings move and scale with the photo and are always at
 * least 44 px to tap. A found part shows a check.
 *
 * Never stuck: a progress line ("2 of 5 parts found"), a "Show me" button
 * that rings the next part and zooms gently to it, and after 15 seconds with
 * no new find the next ring pulses by itself. Show me costs nothing.
 *
 * Tapping a ring asks the server for the part (onReveal). The parent opens
 * the key question by itself when the part unlocks it.
 * The parent remounts it for each specimen (key).
 */
export default function LensStage({ specimen, found, onReveal, busy, sound, calm }) {
  const inspector = useRef(null);
  const [nudge, setNudge] = useState(null);
  const [natural, setNatural] = useState({ w: 3, h: 2 });
  const photo = specimen?.photo;
  const src = photo?.file ? `${PHOTO_BASE}${photo.file}` : null;
  const spots = specimen?.hotspots ?? [];
  const done = spots.filter((h) => found?.[h.id]).length;
  const next = nextSpot(spots, found);
  const nextId = next?.id ?? null;

  // The photo's own shape (for the view's shape and the 44 px tap areas).
  useEffect(() => {
    if (!src) return undefined;
    let live = true;
    const img = new Image();
    img.onload = () => { if (live && img.naturalWidth) setNatural({ w: img.naturalWidth, h: img.naturalHeight }); };
    img.src = src;
    return () => { live = false; };
  }, [src]);

  // A soft nudge: no new find for a while, so the next ring pulses.
  useEffect(() => {
    setNudge(null);
    if (!nextId || busy) return undefined;
    const t = window.setTimeout(() => setNudge(nextId), NUDGE_MS);
    return () => window.clearTimeout(t);
  }, [nextId, done, busy]);

  const reveal = (h) => {
    if (busy || !h) return;
    setNudge(null);
    sound?.pickup?.();
    onReveal(h.id);
  };
  const showMe = () => {
    if (!next) return;
    setNudge(next.id);
    sound?.click?.();
    inspector.current?.zoomTo(next.x, next.y, clamp(Math.max(next.zoom ?? 0, SHOW_ZOOM), MIN_ZOOM, MAX_ZOOM));
  };

  const status = !spots.length
    ? 'Look closely at the specimen.'
    : next
      ? `${done} of ${spots.length} parts found. Tap a glowing ring to look closely.`
      : `All ${spots.length} parts found.`;

  return (
    <div className={`pid-lab-stage ${calm ? 'is-calm' : ''}`} data-tour="lens">
      <ImageInspector
        ref={inspector}
        className="pid-ii"
        src={src}
        width={natural.w}
        height={natural.h}
        maxZoom={MAX_ZOOM}
        label="Specimen photo"
        disabled={busy}
        hint={false}
        onTap={(hit) => reveal(spotAt(spots, hit))}
        fallback={<div className="pid-lens-illus"><SpecimenIllustration kind={specimen?.illustration?.kind} /></div>}
        actions={next && (
          <button type="button" className="ii__btn ii__btn--text pid-showme" onClick={showMe} disabled={busy} data-showme>
            <Icon name="search" size={18} /> Show me
          </button>
        )}
      >
        {spots.map((h) => {
          const isFound = Boolean(found?.[h.id]);
          return (
            <InspectorSpot
              key={h.id}
              x={h.x}
              y={h.y}
              r={h.r}
              pulse={!isFound && !calm}
              className={`pid-ring ${isFound ? 'is-found' : ''} ${nudge === h.id ? 'is-nudge' : ''}`}
              data-hot={h.id}
              data-tour="hotspot"
              title={isFound ? found[h.id]?.title : undefined}
              aria-hidden="true"
            >
              {isFound && <Icon name="check" size={14} />}
            </InspectorSpot>
          );
        })}
      </ImageInspector>
      <p id="pid-lens-status" className={`pid-lens-status ${next ? '' : 'is-found'}`} aria-live="polite" data-progress>{status}</p>
      {photo?.credit && <p className="pid-credit">Photo: {photo.credit.author} · {photo.credit.licence}{photo.credit.page && <> · <a href={photo.credit.page} target="_blank" rel="noreferrer noopener">source</a></>}</p>}
    </div>
  );
}
