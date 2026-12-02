import Icon from '../../common/Icon.jsx';
import { LeafSpecimen, PottedPlant } from './clinicArt.jsx';
import './clinic.css';

const Mark = ({ ok }) => <Icon name={ok ? 'check-circle' : 'x-circle'} size={16} className={ok ? 'pcr-ok' : 'pcr-miss'} />;

/**
 * The Plant Clinic result: page by page, what was right, the correct
 * diagnosis, the symptoms (circled on the leaf, with the magnification they
 * needed), and why, with a management tip from the lesson.
 */
export default function ClinicReview({ breakdown, mission }) {
  const review = breakdown?.review ?? [];
  if (!breakdown?.clinic || !review.length) return null;
  const plants = mission?.scenarioData?.plants ?? [];
  const requests = mission?.scenarioData?.requests ?? [];
  const parts = breakdown.parts ?? {};
  return (
    <section className="pcr" aria-labelledby="pcr-title">
      <h2 id="pcr-title"><Icon name="book" size={20} /> Your clinic journal, reviewed</h2>
      <ul className="pcr-parts">
        <li>Client diagnoses <strong>{parts.requests ?? 0}/45</strong></li>
        <li>Healthy or sick <strong>{parts.status ?? 0}/10</strong></li>
        <li>Symptoms ticked <strong>{parts.symptoms ?? 0}/10</strong></li>
        <li>Symptoms circled <strong>{parts.marks ?? 0}/25</strong> ({breakdown.marks?.found ?? 0} of {breakdown.marks?.required ?? 0})</li>
        <li>Tools used wisely <strong>{parts.tools ?? 0}/10</strong> ({breakdown.toolUses} uses, {breakdown.toolPar} or fewer is best)</li>
        {parts.wrongMarks < 0 && <li>Circles on healthy tissue <strong>{parts.wrongMarks}</strong></li>}
        {parts.hints < 0 && <li>Hints <strong>{parts.hints}</strong></li>}
      </ul>
      <ol className="pcr-pages">
        {review.map((r) => {
          const plant = plants.find((p) => p.id === r.plantId);
          const q = requests.find((x) => x.id === r.request);
          return (
            <li key={r.plantId} className="pcr-page">
              <header>
                {plant && <PottedPlant crop={plant.crop} look={plant.art.look} spots={plant.art.spots} className="pcr-pic" />}
                <div>
                  <h3>{r.tag}</h3>
                  {q && <p className="pc-muted">The plant of {q.from}</p>}
                </div>
              </header>
              <table className="pcr-table">
                <thead><tr><th scope="col" /><th scope="col">Your page</th><th scope="col">Correct</th></tr></thead>
                <tbody>
                  <tr><th scope="row">Status</th><td><Mark ok={r.right.status} /> {r.answered.status ?? 'not written'}</td><td>{r.correct.status}</td></tr>
                  {r.correct.status === 'sick' && <tr><th scope="row">Cause</th><td><Mark ok={r.right.cause} /> {r.answered.cause ?? '—'}</td><td>{r.correct.cause}</td></tr>}
                  {r.correct.status === 'sick' && <tr><th scope="row">Disease</th><td><Mark ok={r.right.disease} /> {r.answered.disease ?? '—'}</td><td>{r.correct.disease}</td></tr>}
                </tbody>
              </table>
              {r.correct.pathogen && <p><strong>Cause:</strong> {r.correct.pathogen}</p>}
              {r.correct.symptoms.length > 0 && <p><strong>Symptoms and signs:</strong> {r.correct.symptoms.join(', ')}</p>}
              {plant && r.symptoms.length > 0 && (
                <figure className="pcr-leaf">
                  <div className="pcr-leaf__box">
                    <LeafSpecimen
                      crop={plant.crop}
                      look={plant.art.look}
                      spots={plant.art.spots}
                      zoom={20}
                      photo={plant.photo ?? null}
                      review={r.symptoms.map((s) => (
                        <g key={s.spot}>
                          <circle cx={s.x} cy={s.y} r={s.r + 3} fill="none" stroke={s.found ? '#1f8a45' : '#e0402f'} strokeWidth="1.2" strokeDasharray={s.found ? undefined : '2 1.5'} />
                          {s.minZoom > 1 && <text x={s.x + s.r + 3.5} y={s.y - s.r} fontSize="4.5" fontWeight="900" fill="#2f3a2a">{s.minZoom}×</text>}
                        </g>
                      ))}
                    />
                  </div>
                  <figcaption>
                    {r.symptoms.map((s) => <span key={s.spot} className={s.found ? 'pcr-ok' : 'pcr-miss'}><Mark ok={s.found} /> {s.name}{s.minZoom > 1 ? ` (from ${s.minZoom}×)` : ''}</span>)}
                  </figcaption>
                </figure>
              )}
              {r.why && <p className="pcr-why"><strong>Why?</strong> {r.why}</p>}
              {r.tip && <p className="pcr-tip"><Icon name="lightbulb" size={16} /> <strong>Management tip:</strong> {r.tip}</p>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
