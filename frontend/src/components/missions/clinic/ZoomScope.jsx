import { forwardRef, useCallback, useImperativeHandle, useRef, useState } from 'react';
import ImageInspector from '../../common/ImageInspector.jsx';
import { LeafSpecimen, leafShot } from './clinicArt.jsx';

export const SCOPE_MAX_ZOOM = 4;

/**
 * "Closer Inspection": the leaf photo in the image inspector (1x to 4x).
 * Drag to move, pinch, the wheel or + and - to zoom, double tap to zoom in
 * or out. Tap to put a red circle on a symptom (tap a circle again to
 * remove it). Each mark remembers the zoom it was made at: the server counts
 * a mark only at or above the symptom's own zoom.
 * Ref: zoomTo(x, y, zoom) moves the photo to a point (the hint uses it).
 */
const ZoomScope = forwardRef(function ZoomScope({ plant, photo = null, waiting = false, marks, onMarks, onZoom, disabled = false, children }, ref) {
  const inspector = useRef(null);
  const [zoom, setZoom] = useState(1);
  // The leaf photo (from the hand lens clue), or an older level's photo pair.
  const leaf = leafShot(photo) ?? (plant.photo?.base ? plant.photo : null);
  const src = photo?.src ?? leaf?.base ?? null;
  const w = photo?.w || 1;
  const h = photo?.h || 1;

  const handleZoom = useCallback(
    (z) => {
      setZoom(z);
      onZoom?.(z);
    },
    [onZoom],
  );

  const toggleMark = ({ x, y, zoom: z }) => {
    if (disabled) return;
    const near = marks.findIndex((m) => Math.hypot(m.x - x, m.y - y) <= Math.max(1.5, 5 / z));
    if (near > -1) onMarks(marks.filter((_, i) => i !== near), 'remove', { x, y, zoom: z });
    else if (marks.length < 12) onMarks([...marks, { x, y, zoom: z }], 'add', { x, y, zoom: z });
  };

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
        width={w}
        height={h}
        alt="Leaf of the client's plant"
        label={`Leaf of the client's plant. ${marks.length} marks`}
        maxZoom={SCOPE_MAX_ZOOM}
        busy={waiting}
        onTap={toggleMark}
        onZoom={handleZoom}
        disabled={disabled}
        fallback={<LeafSpecimen crop={plant.crop} look={plant.art.look} spots={plant.art.spots} zoom={zoom} photo={null} />}
      >
        {marks.map((m, i) => (
          <span key={`${m.x}:${m.y}:${i}`} className="pc-mark" style={{ left: `${m.x}%`, top: `${m.y}%` }} />
        ))}
        {children}
      </ImageInspector>
    </div>
  );
});

export default ZoomScope;
