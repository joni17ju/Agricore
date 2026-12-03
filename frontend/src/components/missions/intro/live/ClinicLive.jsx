import Icon from '../../../common/Icon.jsx';
import { CharacterBadge } from '../../scenario/Characters.jsx';
import { Sprout } from '../../clinic/Book.jsx';
import { Greenhouse, LeafSpecimen, PottedPlant } from '../../clinic/clinicArt.jsx';
import { useDemo } from './liveHooks.js';
import '../../clinic/clinic.css';

/*
 * Module 2 (the Plant Clinic), in miniature, drawn with the game's own art:
 * the greenhouse and its shelf of this level's plants (swaying), the tool
 * column (the microscope only where the level has it), the examining stage,
 * a client request sliding in as a notification and the journal book.
 *
 * The demo: a plant moves to the stage, Zoom lights up, the scope slides
 * over a leaf and zooms in until a hidden spot appears, and a red circle is
 * drawn on it; the request arrives; the book turns a page. The leaf's spot
 * is a made-up practice spot (like the tutorial's), never one of the
 * level's real symptoms.
 */
const TOOLS = {
  scope: { label: 'Zoom', icon: 'zoom-in' },
  underside: { label: 'Underside', icon: 'refresh' },
  stem: { label: 'Stem & Roots', icon: 'sprout' },
  microscope: { label: 'Micro­scope', icon: 'microscope' },
  notes: { label: 'Field Notes', icon: 'clipboard' },
};
const PRACTICE_SPOT = { id: 'demo', x: 62, y: 42, r: 3.2, look: 'brown-spot', minZoom: 3 };
const STEPS = [1400, 900, 700, 900, 1200, 1100, 1600, 1300];
const STILL = 5; // the scope zoomed in, the red circle on the spot

export default function ClinicLive({ picture, paused, still, run }) {
  const [step] = useDemo(STEPS, { paused, still, run, stillAt: STILL });
  const plants = picture.plants.slice(0, 6);
  const chosen = plants[0];
  const tools = picture.tools.filter((t) => TOOLS[t]);
  const request = picture.request;
  const onStage = step >= 1;
  const scope = step >= 3;
  const zoomed = step >= 4;
  const marked = step >= 5;
  const notify = step >= 6 || still;
  const flip = step === 7;
  return (
    <div className="pc mi-pc">
      <nav className="mi-pc__tools">
        {tools.map((t) => (
          <span key={t} className={`pc-tool ${t === 'scope' && step >= 2 ? 'is-on' : ''}`}>
            <span className="pc-tool__icon"><Icon name={TOOLS[t].icon} size={18} /></span>
            <span className="pc-tool__label">{TOOLS[t].label}</span>
          </span>
        ))}
      </nav>
      <section className="pc-house mi-pc__house">
        <Greenhouse />
        <div className="mi-pc__shelf">
          {plants.map((p, i) => (
            <span key={i} className={`pc-shelfplant ${i === 0 && onStage ? 'is-picked' : ''}`}>
              <PottedPlant crop={p.crop} look={p.look} />
              <span className="pc-tag">{p.tag}</span>
            </span>
          ))}
        </div>
      </section>
      <section className="pc-stage mi-pc__stage">
        {chosen && (
          <div className={`mi-pc__table ${onStage ? 'is-on' : ''} ${scope ? 'is-scope' : ''}`}>
            <PottedPlant crop={chosen.crop} look={chosen.look} />
          </div>
        )}
        <div className={`mi-pc__lens ${scope ? 'is-on' : ''} ${zoomed ? 'is-zoomed' : ''}`}>
          <div className="mi-pc__leaf">
            <LeafSpecimen crop={chosen?.crop ?? 'tomato'} look="healthy" spots={[PRACTICE_SPOT]} zoom={zoomed ? 5 : 1} />
          </div>
          <svg className={`mi-pc__mark ${marked ? 'is-on' : ''}`} viewBox="0 0 100 100"><circle cx="50" cy="50" r="13" /></svg>
          <span className="mi-pc__zoom">{zoomed ? '5×' : '1×'}</span>
        </div>
      </section>
      <aside className="mi-pc__side">
        {request && (
          <div className={`pc-note-card is-clamped mi-pc__note ${notify ? 'is-in' : ''}`}>
            <span className="pc-note-card__main">
              <CharacterBadge id={request.avatar || 'ramon'} expression="thinking" />
              <span className="pc-note-card__body">
                <span className="pc-note-card__who"><strong>{request.from}</strong><span className="pc-chip is-open">Open</span></span>
                <span className="pc-note-card__msg">{request.text}</span>
              </span>
            </span>
          </div>
        )}
        <div className={`mi-pc__book ${flip ? 'is-flip' : ''}`}>
          <span className="pc-book-closed__cover"><Sprout /></span>
          <span className="mi-pc__page" />
          <strong>Journal</strong>
        </div>
      </aside>
    </div>
  );
}
