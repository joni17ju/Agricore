import Icon from '../../common/Icon.jsx';
import SpecimenPhoto, { creditText } from './SpecimenPhoto.jsx';
import './pest.css';

const Mark = ({ ok }) => <Icon name={ok ? 'check-circle' : 'x-circle'} size={16} className={ok ? 'pidr-ok' : 'pidr-miss'} />;
const STEP = { group: 'Group', order: 'Order or kind', species: 'Pest or species', action: 'Enemy or tactic' };

/**
 * The Pest Identification result: specimen by specimen, the photo, the right
 * answers (and which of yours were right), the clues that give it away, why,
 * and a management tip from the lesson.
 */
export default function PestReview({ breakdown }) {
  const review = breakdown?.review ?? [];
  if (!review.length) return null;
  const p = breakdown.penalties ?? {};
  return (
    <section className="pidr" aria-labelledby="pidr-title">
      <h2 id="pidr-title"><Icon name="search" size={20} /> Your specimens, reviewed</h2>
      <p className="pid-muted">
        {breakdown.specimens?.filter((s) => s.correct).length ?? 0} of {breakdown.total} identified fully
        {p.clues ? ` · paid clues −${p.clues}` : ''}{p.tries ? ` · extra tries −${p.tries}` : ''}{p.hints ? ` · hints −${p.hints}` : ''}
      </p>
      <ol className="pidr-list">
        {review.map((r, i) => (
          <li key={r.id} className={`pidr-item ${r.correct ? 'is-right' : ''}`}>
            <SpecimenPhoto specimen={r} thumb alt={r.dex?.common ?? `Specimen ${i + 1}`} />
            {r.photo?.credit && <small className="pid-credit">Photo: {creditText(r.photo.credit)}</small>}
            <h3>{i + 1}. {r.dex?.common}{r.dex?.scientific ? <> <em>({r.dex.scientific})</em></> : null}</h3>
            <table className="pidr-table">
              <tbody>
                {Object.entries(r.labels ?? {}).map(([step, label]) => (
                  <tr key={step}><th scope="row">{STEP[step]}</th><td><Mark ok={Boolean(r.results?.[step])} /> {label}</td></tr>
                ))}
              </tbody>
            </table>
            {r.keyClues?.length > 0 && <p><strong>The clues that give it away:</strong> {r.keyClues.map((k) => `${k.label}: ${k.text}`).join(' ')}</p>}
            {r.why && <p className="pidr-why"><strong>Why?</strong> {r.why}</p>}
            {r.tip && <p className="pidr-tip"><Icon name="lightbulb" size={14} /> {r.tip}</p>}
          </li>
        ))}
      </ol>
    </section>
  );
}
