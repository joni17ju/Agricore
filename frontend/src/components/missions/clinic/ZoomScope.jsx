import { forwardRef, useImperativeHandle, useRef } from 'react';
import ImageInspector from '../../common/ImageInspector.jsx';
import { useEditMarks } from '../edit/editMode.js';
import { PhotoMissing, leafShot, warnPhoto } from './clinicArt.jsx';

export const SCOPE_MAX_ZOOM = 4;

/**
 * "Closer Inspection": the leaf photo in the image inspector, to observe
 * only. Drag to move, pinch, the wheel or + and - to zoom (1x to 4x), double
 * tap to zoom in or out, Reset. Nothing on the leaf is tapped or circled:
 * what the student should notice is in the observation card under the photo.
 * With `roots` it shows the Stem and roots photo the same way, in the round
 * examination glass with a caption.
 * Ref: zoomTo(x, y, zoom), reset().
 */
const ZoomScope = forwardRef(function ZoomScope({ plant, photo = null, waiting = false, roots = false, children }, ref) {
  const inspector = useRef(null);
  const ed = useEditMarks();
  // The leaf photo (from the hand lens clue), or an older level's photo pair. Never a drawn leaf.
  const src = leafShot(photo)?.src ?? (roots ? null : plant.photo?.base) ?? null;
  const what = `${roots ? 'Stem and roots' : 'Leaf'} of ${plant.tag || "the client's plant"}`;
  if (!src && !waiting) warnPhoto(null, `is missing: ${what}`);

  useImperativeHandle(ref, () => ({
    zoomTo: (x, y, z) => inspector.current?.zoomTo(x, y, z),
    reset: () => inspector.current?.reset(),
  }));

  return (
    <div className={`pc-scope ${roots ? 'is-roots' : ''}`} data-tour="scope" {...ed(`plants.${plant.id}.photos.${roots ? 'stem' : 'leaf'}`)} style={roots && photo?.w ? { '--glass': `${Math.floor(Math.min(photo.w, photo.h) / 1.5)}px` } : undefined}>
      {roots && <p className="pc-scope__caption" aria-hidden="true">{what}</p>}
      <ImageInspector
        ref={inspector}
        className="pc-scope__ii"
        src={src}
        placeholder={photo?.small ?? null}
        width={photo?.w || 1}
        height={photo?.h || 1}
        alt={what}
        label={`${what}, to look at closely`}
        maxZoom={SCOPE_MAX_ZOOM}
        busy={waiting}
        fallback={<PhotoMissing className="pc-scope__missing" />}
      >
        {children}
      </ImageInspector>
    </div>
  );
});

export default ZoomScope;
