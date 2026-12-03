import Icon from '../../../common/Icon.jsx';
import { useDemo } from './liveHooks.js';

/*
 * Module 3 (Pest Identification), in miniature: the level's real specimen
 * photos flip in one by one, one card lifts, the clue panel opens and a
 * clue unlocks (a general recognition tip, never this level's answer), a
 * step is chosen and checked, and the Pest Dex counts one more.
 */
const STEPS = [500, 450, 450, 450, 900, 1300, 1100, 1200, 1500];
const STILL = 6;
const BASE = '/images/entomology/module-3/';

export default function PestLive({ picture, paused, still, run }) {
  const [step] = useDemo(STEPS, { paused, still, run, stillAt: STILL });
  const cards = picture.specimens.slice(0, 4);
  const shown = Math.min(step, 4);
  const lifted = step >= 4 && step <= 7;
  return (
    <div className="mi-pid">
      <div className="mi-pid__board">
        {cards.map((s, i) => (
          <span key={i} className={`mi-pid__card ${shown > i ? 'is-in' : ''} ${lifted && i === 1 ? 'is-lift' : ''}`}>
            {s.thumb ? <img src={`${BASE}${s.thumb}`} alt="" loading="lazy" decoding="async" /> : <span className="mi-pid__illus"><Icon name="bug" size={40} /></span>}
            <span className="mi-pid__slot"><small>Order:</small> {step >= 7 && i === 1 ? '✓' : '—'}</span>
          </span>
        ))}
      </div>
      <div className={`mi-pid__panel ${step >= 5 ? 'is-in' : ''}`}>
        <span className="mi-pid__clues">
          <span className={`mi-pid__clue ${step >= 6 ? 'is-open' : ''}`}><Icon name="bug" size={14} /> Legs and body</span>
          <span className="mi-pid__clue"><Icon name="search" size={14} /> Mouthparts</span>
          <span className="mi-pid__clue"><Icon name="eye" size={14} /> Antennae</span>
        </span>
        <span className={`mi-pid__text ${step >= 6 ? 'is-in' : ''}`}>Count the legs: six means insect; eight means spider or mite.</span>
        <span className="mi-pid__steps">
          <span className={`mi-pid__chip ${step >= 7 ? 'is-on' : ''}`}>Insect</span>
          <span className="mi-pid__chip">Spider or mite</span>
          <span className="mi-pid__chip">Vertebrate</span>
        </span>
        <span className={`mi-pid__check ${step >= 7 ? 'is-done' : ''}`}><Icon name="check" size={14} /> {step >= 7 ? 'Identified!' : 'Check'}</span>
      </div>
      <span className={`mi-pid__dex ${step === 8 ? 'is-pop' : ''}`}><Icon name="book" size={22} /><b>{step >= 8 ? '+1' : ''}</b></span>
    </div>
  );
}
