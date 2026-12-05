import Icon from '../../common/Icon.jsx';
import SpecimenPhoto, { creditText } from './SpecimenPhoto.jsx';
import './pest.css';

const Mark = ({ ok }) => <Icon name={ok ? 'check-circle' : 'x-circle'} size={16} className={ok ? 'pidr-ok' : 'pidr-miss'} />;

/**
 * The Bug Lab result: specimen by specimen, the photo, the order or kind and
 * the species (and whether yours were right), the path through the key, the
 * features (found or missed), why and a tip; then the field defence. Older
 * results (the earlier Pest Identification game) still show their answers.
 */
export default function PestReview({ breakdown }) {
  const review = breakdown?.review ?? [];
  if (!review.length) return null;
  const p = breakdown.penalties ?? {};
  const pen = [
    p.reveals ? `extra reveals −${p.reveals}` : null,
    p.tries ? `wrong answers −${p.tries}` : null,
    p.defense ? `wrong matches −${p.defense}` : null,
    p.hints ? `hints −${p.hints}` : null,
    p.looks ? `"Look again" −${p.looks}` : null,
    p.clues ? `paid clues −${p.clues}` : null,
  ].filter(Boolean);
  return (
    <section className="pidr" aria-labelledby="pidr-title">
      <h2 id="pidr-title"><Icon name="search" size={20} /> Your specimens, reviewed</h2>
      <p className="pid-muted">
        {breakdown.specimens?.filter((s) => s.correct).length ?? 0} of {breakdown.total} identified fully{pen.length ? ` · ${pen.join(' · ')}` : ''}
      </p>
      <ol className="pidr-list">
        {review.map((r, i) => (
          <li key={r.id} className={`pidr-item ${r.correct ? 'is-right' : ''}`}>
            <SpecimenPhoto specimen={r} thumb alt={r.dex?.common ?? `Specimen ${i + 1}`} />
            {r.photo?.credit && <small className="pid-credit">Photo: {creditText(r.photo.credit)}</small>}
            <h3>{i + 1}. {r.dex?.common}{r.dex?.scientific ? <> <em>({r.dex.scientific})</em></> : null}</h3>
            <table className="pidr-table">
              <tbody>
                {r.kind && <tr><th scope="row">Order or kind</th><td><Mark ok={r.kind.right} /> {r.kind.label}</td></tr>}
                {r.species && <tr><th scope="row">Pest or species</th><td><Mark ok={r.species.right} /> {r.species.label}</td></tr>}
                {!r.kind && Object.entries(r.labels ?? {}).map(([step, label]) => (
                  <tr key={step}><th scope="row">{step}</th><td><Mark ok={Boolean(r.results?.[step])} /> {label}</td></tr>
                ))}
              </tbody>
            </table>
            {r.path?.length > 0 && (
              <details className="pidr-path">
                <summary>The path through the key</summary>
                <ol>{r.path.map((s, j) => <li key={j}>{s.q} <b>{s.a}</b></li>)}</ol>
              </details>
            )}
            {r.features?.length > 0 && (
              <ul className="pidr-features">
                {r.features.map((f) => <li key={f.title} className={f.found ? 'is-found' : ''}><Icon name={f.found ? 'check' : 'eye-off'} size={12} /> {f.title}</li>)}
              </ul>
            )}
            {r.keyClues?.length > 0 && <p><strong>The clues that give it away:</strong> {r.keyClues.map((k) => `${k.label}: ${k.text}`).join(' ')}</p>}
            {r.why && <p className="pidr-why"><strong>Why?</strong> {r.why}</p>}
            {r.tip && <p className="pidr-tip"><Icon name="lightbulb" size={14} /> {r.tip}</p>}
          </li>
        ))}
      </ol>
      {breakdown.defense?.length > 0 && (
        <>
          <h3 className="pidr-sub"><Icon name="shield" size={18} /> Field defence</h3>
          <ul className="pidr-defense">
            {breakdown.defense.map((d) => <li key={d.id}><Mark ok={d.done} /> {d.label}{d.wrong ? ` · ${d.wrong} wrong match${d.wrong === 1 ? '' : 'es'}` : ''}{d.shown ? ' · answer shown' : ''}</li>)}
          </ul>
        </>
      )}
    </section>
  );
}
