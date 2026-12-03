import Icon from '../../../common/Icon.jsx';
import PestIllustration, { hasPestIllustration } from '../../../illustrations/PestIllustration.jsx';
import MatchingGame from '../../matching/MatchingGame.jsx';
import { useDemo } from './liveHooks.js';

/*
 * The matching game (Module 3 before its Pest Identification rebuild; still
 * used by any matching level), in miniature, with the game's own board:
 * the TARGET PEST card ("What is this pest?") and the level's three columns,
 * whose option cards flip up one column at a time. Then an EXAMPLE pair
 * that is not part of the level (a bird is not an insect) snaps together
 * with a match line and a sparkle, so nothing gives away the level's
 * answers.
 */
const STEPS = [900, 650, 650, 650, 900, 1300, 1500];
const STILL = 5;

function Thumb({ imageKey }) {
  if (hasPestIllustration(imageKey)) return <PestIllustration imageKey={imageKey} size={30} />;
  return <span className="match-option__icon"><Icon name={MatchingGame.optionIcons?.[imageKey] ?? 'leaf'} size={16} /></span>;
}

export default function MatchingLive({ picture, paused, still, run }) {
  const [step] = useDemo(STEPS, { paused, still, run, stillAt: STILL });
  const columns = picture.columns.slice(0, 3);
  const up = step >= 1 ? Math.min(step, columns.length) : 0;
  const pair = step >= 5;
  return (
    <div className="mi-mg">
      <section className={`match-target mi-mg__target ${step >= 1 ? 'is-up' : ''}`}>
        <div className="match-target__label"><Icon name="target" size={14} /> TARGET PEST</div>
        <div className="match-target__image"><PestIllustration imageKey={picture.target} size={120} /></div>
        <strong className="mi-mg__q">What is this pest?</strong>
      </section>
      {columns.map((c, i) => (
        <section key={c.title} className="match-column mi-mg__col" style={{ '--i': i }}>
          <header className="match-column__header"><span className="match-column__number">{i + 1}</span><h3>{c.title}</h3></header>
          <div className="mi-mg__options">
            {c.options.slice(0, 3).map((o, j) => (
              <span key={o.label} className={`mi-mg__card ${up > i ? 'is-up' : ''}`} style={{ '--j': j }}>
                <span className="match-option mi-mg__face"><Thumb imageKey={o.imageKey} /><span className="match-option__text"><strong>{o.label}</strong></span></span>
                <span className="mi-mg__back" />
              </span>
            ))}
          </div>
        </section>
      ))}
      <div className={`mi-mg__example ${step >= 4 ? 'is-in' : ''} ${pair ? 'is-paired' : ''}`}>
        <span className="mi-mg__tag">Example</span>
        <span className="mi-mg__pest"><PestIllustration imageKey={picture.example.imageKey} size={40} /> {picture.example.name}</span>
        <svg className="mi-mg__line" viewBox="0 0 100 10" preserveAspectRatio="none"><path d="M0 5 H100" /></svg>
        <span className="mi-mg__answer"><Icon name="check" size={14} /> {picture.example.match}</span>
        {pair && <span className="mi-mg__spark" />}
      </div>
    </div>
  );
}
