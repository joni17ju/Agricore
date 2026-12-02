import { memo } from 'react';
import { PARTS } from './sceneParts.jsx';
import { SCENES } from './scenes.js';
import { useImageOverride } from './useImageOverride.js';

/** One layer: its image file when one exists, otherwise the drawn part. */
function Layer({ sceneId, name, part, props, variant }) {
  const image = useImageOverride([`/images/scenes/module-1/${sceneId}/${name}`]);
  if (image) return <img className="sc-layer sc-layer--image" src={image} alt="" draggable={false} />;
  const Part = PARTS[part];
  if (!Part) return null;
  return (
    <svg className={`sc-layer sc-layer--${part}`} viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
      <Part variant={variant} {...props} />
    </svg>
  );
}

/**
 * A full-stage cartoon scene: the scene's layers back to front, the time of
 * day (variant), and the outcome mood (good: brighter sky, golden crops, the
 * pests fly away, coins; bad: darker, the pests multiply, dry leaves).
 */
function Scene({ sceneId, variant = 'day', outcome = null, label, camera = null }) {
  const def = SCENES[sceneId] ?? SCENES['corn-field'];
  return (
    <div className={`sc sc--${sceneId} is-${variant} ${outcome ? `is-${outcome}` : ''} ${camera ? `is-cam-${camera}` : ''}`} role="img" aria-label={label ?? def.title}>
      {def.layers.map(([part, props = {}], i) => (
        <Layer key={`${part}-${i}`} sceneId={sceneId} name={props.name ?? part} part={part} props={props} variant={variant} />
      ))}
      <Layer sceneId={sceneId} name="fx" part="fx" props={{}} variant={variant} />
      <div className="sc-tint" aria-hidden="true" />
    </div>
  );
}

export default memo(Scene);
