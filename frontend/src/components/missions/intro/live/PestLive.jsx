import Icon from '../../../common/Icon.jsx';
import GreenField from '../../pest/GreenField.jsx';
import { useDemo } from './liveHooks.js';

/*
 * Module 3 (the Bug Lab), in miniature: the hand lens glides over the
 * level's first real photo and zooms in, a hotspot pulses and its feature
 * goes on the Field Card, a key question unlocks and is answered, then a lady
 * beetle flies onto a pest in the still green field. Under reduced motion it
 * stays on one still frame (the question unlocked). No answer of the level is
 * shown: the feature and question are general recognition tips. The small
 * clock shows the level's time limit (it does not count down here).
 */
const STEPS = [700, 800, 900, 900, 1000, 1000, 900, 1200, 1400];
const STILL = 5;
const BASE = '/images/entomology/module-3/';

export default function PestLive({ picture, paused, still, run }) {
  const [step] = useDemo(STEPS, { paused, still, run, stillAt: STILL });
  const spot = picture.spot ?? { x: 50, y: 50 };
  const lensAt = step >= 1 ? spot : { x: 30, y: 40 };
  const zoom = step >= 2 ? 2.6 : 1.3;
  const pest = picture.pest?.file ?? picture.specimens?.[1]?.thumb?.replace('thumbs/', '');
  return (
    <div className="mi-lab">
      <div className="mi-lab__photo">
        {picture.photo ? <img src={`${BASE}thumbs/${picture.photo}`} alt="" loading="lazy" decoding="async" /> : <span className="mi-lab__illus"><Icon name="bug" size={48} /></span>}
        <span
          className="mi-lab__lens"
          style={{ left: `${lensAt.x}%`, top: `${lensAt.y}%` }}
        >
          {picture.photo && (
            <img
              src={`${BASE}thumbs/${picture.photo}`}
              alt=""
              style={{ transform: `translate(${-lensAt.x}%, ${-lensAt.y}%) scale(${zoom})`, transformOrigin: `${lensAt.x}% ${lensAt.y}%` }}
            />
          )}
          {step >= 3 && <span className="mi-lab__ring" />}
        </span>
        <span className={`mi-lab__zoom ${step >= 2 ? 'is-on' : ''}`}>{zoom}×</span>
        {picture.clock && <span className="mi-lab__clock"><Icon name="clock" size={12} /> {picture.clock}</span>}
      </div>
      <div className="mi-lab__side">
        <span className={`mi-lab__card ${step >= 4 ? 'is-in' : ''}`}><Icon name="check-circle" size={14} /> <b>Legs:</b> count them with the lens</span>
        <span className={`mi-lab__q ${step >= 5 ? 'is-open' : ''}`}>
          <Icon name={step >= 5 ? 'unlock' : 'lock'} size={14} /> How many legs does it have?
        </span>
        <span className={`mi-lab__opt ${step >= 6 ? 'is-on' : ''}`}><Icon name="arrow-right" size={12} /> 6 legs: an insect</span>
        <span className="mi-lab__opt"><Icon name="arrow-right" size={12} /> 8 legs: a spider or mite</span>
      </div>
      <div className="mi-lab__field">
        <GreenField variant="field" className="mi-lab__bg" />
        <span className={`mi-lab__pest ${step >= 8 ? 'is-cleared' : ''}`}>
          {pest ? <img src={`${BASE}thumbs/${pest}`} alt="" style={{ objectPosition: picture.pest?.focus ? `${picture.pest.focus[0]}% ${picture.pest.focus[1]}%` : 'center' }} /> : <Icon name="bug" size={20} />}
        </span>
        <span className={`mi-lab__friend ${step >= 7 ? 'is-flying' : ''}`} aria-hidden="true">
          <img src={`${BASE}thumbs/lady-beetle.webp`} alt="" style={{ objectPosition: '47% 54%' }} />
        </span>
      </div>
    </div>
  );
}
