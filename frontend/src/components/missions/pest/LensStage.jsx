import { useEffect, useRef, useState } from 'react';
import Icon from '../../common/Icon.jsx';
import ImageInspector, { InspectorSpot } from '../../common/ImageInspector.jsx';
import { SpecimenIllustration } from './pestArt.jsx';
import PlaceLayer from '../edit/PlaceLayer.jsx';
import { useEditMarks } from '../edit/editMode.js';
import { pestPhotoSrc } from './photoSrc.js';
import { SpecimenCredit } from './SpecimenPhoto.jsx';
import { MISS_MS, SHOW_MS, nextSpot, spotAt } from './lensSpots.js';

const MAX_ZOOM = 4;

/**
 * The specimen photo in the smooth inspector (the same one as the Plant
 * Clinic): drag, pinch, wheel, + and −, Reset and double tap, 1x to 4x.
 *
 * The photo starts clean: nothing on it, and nothing in the page, says where
 * the body parts are. A tap on (or near) a part marks it as found, with a
 * still dashed circle and a check, and the parent opens its question. A tap
 * anywhere else gives a soft ripple and "Not here. Keep looking.", at no cost.
 * "Show me" rings one part for 3 seconds, then the ring is gone. Show me
 * costs nothing.
 *
 * With a keyboard: arrows move a ring over the photo, Enter looks there.
 * `views` keeps each specimen's zoom and place while the game is open.
 * The parent remounts it for each specimen (key).
 */
export default function LensStage({ specimen, found, need, onReveal, busy, sound, calm, views }) {
  const inspector = useRef(null);
  const [hint, setHint] = useState(null); // { id, key }: the ring of Show me
  const [miss, setMiss] = useState(null); // { x, y, key }: a tap on no part
  const [natural, setNatural] = useState(null);
  const photo = specimen?.photo;
  const src = pestPhotoSrc(photo);
  const ed = useEditMarks();
  const photoKey = `specimens.${specimen?.id}.photo`;
  const spots = specimen?.hotspots ?? [];
  const done = spots.filter((h) => found?.[h.id]).length;
  const next = nextSpot(spots, found);

  // The photo's own shape (for the view's shape and the tap areas).
  useEffect(() => {
    if (!src) return undefined;
    let live = true;
    const img = new Image();
    img.onload = () => { if (live && img.naturalWidth) setNatural({ w: img.naturalWidth, h: img.naturalHeight }); };
    img.src = src;
    return () => { live = false; };
  }, [src]);

  useEffect(() => {
    if (!hint) return undefined;
    const t = window.setTimeout(() => setHint(null), SHOW_MS);
    return () => window.clearTimeout(t);
  }, [hint]);
  useEffect(() => {
    if (!miss) return undefined;
    const t = window.setTimeout(() => setMiss(null), MISS_MS);
    return () => window.clearTimeout(t);
  }, [miss]);

  const look = (hit) => {
    if (busy) return;
    const spot = spotAt(spots, hit, found);
    if (!spot) {
      if (spots.length) setMiss({ x: hit.x, y: hit.y, key: Date.now() });
      sound?.click?.();
      return;
    }
    setHint(null);
    setMiss(null);
    sound?.pickup?.();
    onReveal(spot.id);
  };
  const showMe = () => {
    if (!next) return;
    setMiss(null);
    setHint({ id: next.id, key: Date.now() });
    sound?.click?.();
    // The zoom stays; the photo only slides when the part is out of view.
    const v = inspector.current?.getView();
    if (!v) return;
    const x = v.tx + (next.x / 100) * v.baseW * v.z;
    const y = v.ty + (next.y / 100) * v.baseH * v.z;
    if (x < 30 || y < 30 || x > v.w - 30 || y > v.h - 30) inspector.current.zoomTo(next.x, next.y, v.z);
  };

  const status = !spots.length
    ? 'Look closely at the specimen.'
    : miss
      ? 'Not here. Keep looking.'
      : hint
        ? 'Look at the ring, then tap that part.'
        : next
          ? `${done} of ${spots.length} parts found. ${need === 'wings' ? 'Tap where wings grow.' : need ? `Tap the ${need}.` : 'Tap a body part.'}`
          : `All ${spots.length} parts found.`;

  return (
    <div className={`pid-lab-stage ${calm ? 'is-calm' : ''}`} data-tour="lens" {...ed(photoKey)}>
      <ImageInspector
        ref={inspector}
        className="pid-ii"
        src={src}
        width={natural?.w ?? 3}
        height={natural?.h ?? 2}
        maxZoom={MAX_ZOOM}
        alt={photo?.alt ?? ''}
        label={photo?.alt ? `Specimen photo: ${photo.alt}` : 'Specimen photo'}
        disabled={busy}
        hint={false}
        cursor
        whole
        start={views?.current?.[specimen?.id]}
        onView={(v) => { if (views && specimen && (natural || !src)) views.current[specimen.id] = v; }}
        ready={Boolean(natural) || !src}
        onTap={look}
        fallback={<div className="pid-lens-illus"><SpecimenIllustration kind={specimen?.illustration?.kind} /></div>}
        actions={next && (
          <button type="button" className="ii__btn ii__btn--text pid-showme" onClick={showMe} disabled={busy} aria-label="Show me: next part hint" data-showme>
            <Icon name="search" size={18} /> Show me
          </button>
        )}
      >
        {spots.filter((h) => found?.[h.id]).map((h) => (
          <InspectorSpot key={h.id} x={h.x} y={h.y} r={h.r} pulse={false} className="pid-mark" data-found={h.id} aria-hidden="true">
            <Icon name="check" size={14} />
          </InspectorSpot>
        ))}
        {hint && next?.id === hint.id && <InspectorSpot key={hint.key} x={next.x} y={next.y} r={next.r} pulse={false} className="pid-hintring" data-hint aria-hidden="true" />}
        {miss && <span key={miss.key} className="pid-miss" style={{ left: `${miss.x}%`, top: `${miss.y}%` }} data-miss aria-hidden="true" />}
        <PlaceLayer photo={photoKey} kind="spot" />
      </ImageInspector>
      <p id="pid-lens-status" className={`pid-lens-status ${miss ? 'is-miss' : next ? '' : 'is-found'}`} aria-live="polite" data-progress>{status}</p>
      {photo?.credit && <SpecimenCredit credit={photo.credit} className="pid-lens-info" />}
    </div>
  );
}
