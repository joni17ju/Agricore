import Icon from '../../../common/Icon.jsx';
import FarmScene from '../../../illustrations/FarmScene.jsx';
import GuideCharacter from '../../../illustrations/GuideCharacter.jsx';
import { useDemo, useTyped } from './liveHooks.js';

/*
 * The decision game of Modules 2 and 3 (the review levels), in miniature,
 * with the game's own parts: the farm scene of the first situation, the
 * guide and her speech bubble typing a line of it, and the level's three
 * decision cards fading up one by one. One card lifts with a neutral glow:
 * the preview never shows a best or poor outcome.
 */
const STEPS = [2400, 450, 450, 450, 800, 1600, 900];
const STILL = 4;

export default function DecisionLive({ picture, paused, still, run }) {
  const [step, cycle] = useDemo(STEPS, { paused, still, run, stillAt: STILL });
  const text = useTyped(picture.line, { restart: cycle, paused, still });
  const shown = step === 0 || step === 6 ? 0 : Math.min(step, 3);
  return (
    <div className="mi-dg">
      <div className="decision-stage mi-dg__stage">
        <FarmScene sceneKey={picture.sceneKey} />
        <div className="mi-dg__guide">
          <GuideCharacter mood="neutral" size={120} />
          <div className="speech-bubble mi-dg__bubble">{text}<span className="mi-sg__caret" /></div>
        </div>
      </div>
      <div className="decision-cards mi-dg__cards">
        {picture.choices.slice(0, 3).map((c, i) => (
          <span key={c.title} className={`decision-card mi-dg__card ${shown > i ? 'is-in' : ''} ${step === 5 && i === 1 ? 'is-lift' : ''}`}>
            <span className="decision-card__inner">
              <span className="decision-card__face decision-card__front">
                <span className="decision-card__number">{i + 1}</span>
                <span className="decision-card__icon"><Icon name={c.icon || 'sprout'} size={26} /></span>
                <strong>{c.title}</strong>
              </span>
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}
