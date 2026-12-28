import { useLayoutEffect, useRef, useState } from 'react';
import Icon from '../Icon.jsx';

const STEPS = [1, 1.5, 2, 3, 4];

/**
 * The picture inside an enlarge view, with zoom buttons. At 1x the whole
 * picture fits; bigger, it scrolls inside its own frame. The middle of the
 * view stays in the middle when the zoom changes.
 */
export default function ZoomPicture({ src, alt }) {
  const [step, setStep] = useState(0);
  const viewRef = useRef(null);
  const imgRef = useRef(null);
  const fitRef = useRef(0);
  const middleRef = useRef(null);
  const zoom = STEPS[step];

  const go = (next) => {
    const view = viewRef.current;
    if (step === 0) fitRef.current = imgRef.current?.clientWidth ?? 0;
    if (view?.scrollWidth) middleRef.current = [(view.scrollLeft + view.clientWidth / 2) / view.scrollWidth, (view.scrollTop + view.clientHeight / 2) / view.scrollHeight];
    setStep(Math.min(STEPS.length - 1, Math.max(0, next)));
  };

  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!view || !middleRef.current) return; // it opens at its top
    view.scrollLeft = middleRef.current[0] * view.scrollWidth - view.clientWidth / 2;
    view.scrollTop = middleRef.current[1] * view.scrollHeight - view.clientHeight / 2;
  }, [step]);

  return (
    <div className="zoom-picture">
      <div ref={viewRef} className="zoom-picture__view">
        <img ref={imgRef} src={src} alt={alt} style={step > 0 && fitRef.current ? { width: `${fitRef.current * zoom}px`, maxWidth: 'none', maxHeight: 'none' } : undefined} />
      </div>
      <div className="zoom-picture__bar" role="group" aria-label="Zoom the picture">
        <button type="button" aria-label="Zoom out" disabled={step === 0} onClick={() => go(step - 1)}><Icon name="minus" size={20} /></button>
        <span aria-live="polite">{Math.round(zoom * 100)}%</span>
        <button type="button" aria-label="Zoom in" disabled={step === STEPS.length - 1} onClick={() => go(step + 1)}><Icon name="plus" size={20} /></button>
        <button type="button" className="zoom-picture__fit" disabled={step === 0} onClick={() => go(0)}>Fit</button>
      </div>
    </div>
  );
}
