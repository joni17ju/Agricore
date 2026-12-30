import Icon from '../../common/Icon.jsx';
import PhotoInfo from '../../common/PhotoInfo.jsx';
import WeedSpecimen from '../../illustrations/WeedSpecimen.jsx';
import './labelling.css';

function Stars({ n }) {
  return (
    <span className="lab-stars" role="img" aria-label={`${n} of 3 stars`}>
      {[0, 1, 2].map((i) => <Icon key={i} name="star" size={15} className={i < n ? 'is-on' : ''} />)}
    </span>
  );
}

/**
 * The result screen's review of a photo-labelling mission, from the server's
 * breakdown: each photo with its numbered points (green right, red wrong), the
 * right label for each, what was placed when it was wrong, and the facts.
 */
export default function LabellingReview({ breakdown }) {
  const rounds = breakdown?.rounds;
  if (!Array.isArray(rounds) || !rounds.length || !rounds[0]?.boxes) return null;
  return (
    <section className="mission-result__feedback lab-review" aria-labelledby="lab-review-title">
      <h2 id="lab-review-title"><Icon name="image" size={20} /> {rounds.some((r) => r.art) ? 'Your labels' : 'Your photos'}</h2>
      {rounds.map((r, ri) => (
        <article key={r.id} className="lab-review__round">
          <div className="lab-review__photo">
            {r.art ? <WeedSpecimen imageKey={r.art} className="lab-review__art" /> : <img src={r.image} alt={r.title} width={r.width} height={r.height} loading="lazy" />}
            {r.boxes.map((b, i) => (
              <span key={b.id} className={`lab-marker ${b.right ? 'is-right' : 'is-wrong'}`} style={{ left: `${b.x}%`, top: `${b.y}%` }} aria-hidden="true">{i + 1}</span>
            ))}
          </div>
          <div>
            <h3>
              {ri + 1}. {r.title} <Stars n={r.stars} />
              <span className="lab-review__meta">{r.score} points · {r.tries} {r.tries === 1 ? 'try' : 'tries'}{r.hints ? ` · ${r.hints} hint${r.hints === 1 ? '' : 's'}` : ''}{r.revealed ? ' · answers shown' : ''}</span>
            </h3>
            <ol>
              {r.boxes.map((b, i) => (
                <li key={b.id}>
                  <span className={`lab-facts__num ${b.right ? 'is-right' : 'is-wrong'}`}>{i + 1}</span>
                  <span>
                    <strong>{b.answer}</strong>{b.fact ? `: ${b.fact}` : ''}
                    {!b.right && <span className="lab-review__wrong">You placed: {b.placed ?? 'nothing'}</span>}
                  </span>
                </li>
              ))}
            </ol>
            {(r.credit || r.license) && <PhotoInfo author={r.credit} licence={r.license} licenceUrl={r.licenseUrl} source={r.source} className="lab-review__info" />}
          </div>
        </article>
      ))}
    </section>
  );
}
