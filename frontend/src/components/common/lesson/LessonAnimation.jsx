import { useEffect, useMemo, useState } from 'react';
import Icon from '../Icon.jsx';
import { Shape } from '../../../animations/draw.jsx';
import { ANIMATIONS } from '../../../animations/index.js';
import './lesson-animation.css';

export const STEP_MS = 3000;

const useReducedMotion = () => {
  const [reduced, setReduced] = useState(() => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches));
  useEffect(() => {
    const query = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!query) return undefined;
    const change = () => setReduced(query.matches);
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
  }, []);
  return reduced;
};

/**
 * One scene. An item keeps its key from scene to scene, so it moves; where a
 * scene leaves it out it fades where it was (or where it will appear).
 */
export function Stage({ definition, step, label }) {
  const keys = useMemo(() => [...new Set(definition.steps.flatMap(([, items]) => items.map((item) => item[0])))], [definition]);
  const find = (index, key) => definition.steps[index]?.[1].find((item) => item[0] === key);
  return (
    <svg viewBox="0 0 320 200" role="img" aria-label={label} className="lesson-anim__svg">
      <rect width="320" height="200" fill="#f4faef" />
      {keys.map((key) => {
        let item = find(step, key);
        const shown = Boolean(item);
        for (let i = step - 1; !item && i >= 0; i -= 1) item = find(i, key);
        for (let i = step + 1; !item && i < definition.steps.length; i += 1) item = find(i, key);
        const [, name, x, y, options = {}] = item;
        const { s = 1, r = 0, o = 1, ...props } = options;
        return (
          <g key={key} className="lesson-anim__item" style={{ transform: `translate(${x}px, ${y}px) rotate(${r}deg) scale(${s})`, opacity: shown ? o : 0 }}>
            <Shape name={name} {...props} />
          </g>
        );
      })}
    </svg>
  );
}

/**
 * An original lesson animation: scenes with a caption each. It starts paused on
 * the first scene and stops on the last. With reduced motion there is no Play:
 * the student moves through still scenes.
 */
export default function LessonAnimation({ animationId, title }) {
  const [definition, setDefinition] = useState(null);
  const [failed, setFailed] = useState(false);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const reduced = useReducedMotion();

  useEffect(() => {
    let live = true;
    const load = ANIMATIONS[animationId];
    if (!load) {
      setFailed(true);
      return undefined;
    }
    load().then((module) => { if (live) setDefinition(module.default); }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [animationId]);

  const last = (definition?.steps.length ?? 1) - 1;
  useEffect(() => {
    if (!playing || reduced) return undefined;
    if (step >= last) {
      setPlaying(false);
      return undefined;
    }
    const timer = window.setTimeout(() => setStep((current) => current + 1), STEP_MS);
    return () => window.clearTimeout(timer);
  }, [playing, reduced, step, last]);

  if (failed) return <p className="lesson-anim__failed" role="status">This animation could not load. Read the description below.</p>;

  const go = (next) => {
    setPlaying(false);
    setStep(Math.min(last, Math.max(0, next)));
  };
  const play = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (step >= last) setStep(0);
    setPlaying(true);
  };
  const replay = () => {
    setStep(0);
    setPlaying(!reduced);
  };
  const caption = definition?.steps[step]?.[0] ?? 'Loading the animation…';

  return (
    <div className={`lesson-anim${reduced ? ' is-still' : ''}`}>
      <div className="lesson-anim__screen">{definition && <Stage definition={definition} step={step} label={`${title}. ${caption}`} />}</div>
      <p className="lesson-anim__step" aria-live="polite">{definition ? <><strong>Step {step + 1} of {last + 1}.</strong> {caption}</> : caption}</p>
      <div className="watch-card__controls" role="group" aria-label={`Animation controls: ${title}`}>
        {!reduced && (
          <button type="button" data-anim="play" className="watch-card__button is-primary" onClick={play} disabled={!definition}>
            <Icon name={playing ? 'pause' : 'play'} size={18} /> {playing ? 'Pause' : 'Play'}
          </button>
        )}
        <button type="button" data-anim="previous" className="watch-card__button" onClick={() => go(step - 1)} disabled={!definition || step === 0}><Icon name="chevron-left" size={18} /> Back</button>
        <button type="button" data-anim="next" className={`watch-card__button${reduced ? ' is-primary' : ''}`} onClick={() => go(step + 1)} disabled={!definition || step >= last}>Next <Icon name="chevron-right" size={18} /></button>
        <button type="button" data-anim="replay" className="watch-card__button" onClick={replay} disabled={!definition}><Icon name="refresh" size={18} /> Replay</button>
        <div className="watch-card__scrub">
          <input type="range" min="1" max={last + 1} step="1" value={step + 1} onChange={(event) => go(Number(event.target.value) - 1)} disabled={!definition} aria-label="Animation step" aria-valuetext={`Step ${step + 1} of ${last + 1}: ${caption}`} />
        </div>
      </div>
    </div>
  );
}
