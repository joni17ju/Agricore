import { forwardRef, useImperativeHandle, useRef } from 'react';
import ImageInspector from '../../common/ImageInspector.jsx';
import { PhotoMissing, leafShot, warnPhoto } from './clinicArt.jsx';

export const SCOPE_MAX_ZOOM = 4;

/**
 * "Closer Inspection": the leaf photo in the image inspector, to observe
 * only. Drag to move, pinch, the wheel or + and - to zoom (1x to 4x), double
 * tap to zoom in or out, Reset. Nothing on the leaf is tapped or circled:
 * what the student should notice is in the observation card under the photo.
 * Ref: zoomTo(x, y, zoom), reset().
 */
const ZoomScope = forwardRef(function ZoomScope({ plant, photo = null, waiting = false, children }, ref) {
  const inspector = useRef(null);
  // The leaf photo (from the hand lens clue), or an older level's photo pair. Never a drawn leaf.
  const src = leafShot(photo)?.src ?? plant.photo?.base ?? null;
  if (!src && !waiting) warnPhoto(null, `is missing for the leaf of ${plant.tag || 'a plant'}`);

  useImperativeHandle(ref, () => ({
    zoomTo: (x, y, z) => inspector.current?.zoomTo(x, y, z),
    reset: () => inspector.current?.reset(),
  }));

  return (
    <div className="pc-scope" data-tour="scope">
      <ImageInspector
        ref={inspector}
        className="pc-scope__ii"
        src={src}
        placeholder={photo?.small ?? null}
        width={photo?.w || 1}
        height={photo?.h || 1}
        alt={`Leaf of ${plant.tag || "the client's plant"}`}
        label={`Leaf of ${plant.tag || "the client's plant"}, to look at closely`}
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
