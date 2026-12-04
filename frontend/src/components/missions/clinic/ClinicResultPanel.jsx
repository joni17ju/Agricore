import { useId, useRef, useState } from 'react';
import Icon from '../../common/Icon.jsx';
import { ProgressRing } from '../../common/Progress.jsx';
import { CharacterBadge } from '../scenario/Characters.jsx';
import LevelActions from '../labelling/LevelActions.jsx';
import { LeafSpecimen, PottedPlant } from './clinicArt.jsx';
import { Pts, ResultBadge, SymptomLines } from './Book.jsx';
import { xpShares } from '../../../utils/plantClinic.js';
import { useDialog } from './clinicLayout.js';

const PASS_MARK = 70;
const FIELD_SHORT = { status: 'Status', symptoms: 'Symptoms', cause: 'Cause', disease: 'Disease', match: 'Client' };

/** Stars for a level: one for passing, two from 85, three from 95. */
export const clinicStars = (score) => (score >= 95 ? 3 : score >= 85 ? 2 : score >= PASS_MARK ? 1 : 0);

/**
 * Two or three tips tied to the lessons, from what went wrong (then from the
 * management tips of the pages that were not fully right).
 */
export function clinicTips(breakdown) {
  const tips = [];
  const review = (breakdown?.review ?? []).filter((r) => r.submitted);
  const requests = breakdown?.requests ?? [];
  const marks = breakdown?.marks ?? {};
  const fieldWrong = (id) => review.some((r) => r.fields.some((f) => f.id === id && !f.right));
  if ((marks.required ?? 0) > (marks.found ?? 0)) tips.push({ icon: 'zoom-in', text: 'Zoom in further with Closer Inspection and circle every symptom: some only show at 10× or 20×, and a circle counts only at the magnification where the symptom shows.' });
  if (requests.some((r) => !r.match)) tips.push({ icon: 'clipboard', text: 'Read each client\'s message and field history again, then find the plant that matches it: the same crop and the same symptoms.' });
  if (requests.some((r) => r.match && (!r.cause || !r.disease)) || fieldWrong('cause') || fieldWrong('disease')) tips.push({ icon: 'microscope', text: 'Tell the causes apart with the right tool: spores or fungal threads (underside, microscope) point to a fungus, ooze from a cut stem to a bacterium, mosaic with no pathogen seen to a virus, galls on the roots to nematodes, and the weather or care in the field notes to an abiotic problem.' });
  if (fieldWrong('status')) tips.push({ icon: 'search', text: 'Look twice before calling a plant sick or healthy: tears, dust and water drops are not symptoms, but small spots at high magnification are.' });
  if (breakdown?.fields?.guesses) tips.push({ icon: 'book', text: 'Pin a clue from a tool before you decide: an answer with no clue is a guess, even when it turns out right.' });
  if ((breakdown?.toolUses ?? 0) > (breakdown?.toolPar ?? Infinity)) tips.push({ icon: 'target', text: 'Choose the tool that fits the problem: the limited tools work best when the zoom scope and the field notes have already narrowed it down.' });
  for (const r of review) if (r.tip && r.fields.some((f) => !f.right)) tips.push({ icon: 'lightbulb', text: `${r.tag}: ${r.tip}` });
  if (tips.length < 2) tips.push({ icon: 'sprout', text: 'Keep thinking of the disease triangle: a susceptible host, a pathogen and the right environment are all needed for disease.' });
  if (tips.length < 2) tips.push({ icon: 'lightbulb', text: 'Use the zoom scope on every client\'s plant first: it is free and often shows the first clue.' });
  return tips.slice(0, 3);
}

function Field({ f }) {
  return (
    <tr className={f.right ? 'is-right' : 'is-wrong'}>
      <th scope="row">{f.label}</th>
      <td>
        <span className={`pc-vmark ${f.right ? 'is-right' : 'is-wrong'}`}><Icon name={f.right ? 'check' : 'x'} size={12} /><span className="sr-only">{f.right ? 'Right' : 'Wrong'}</span></span>{' '}
        {f.answered ?? <em>not answered</em>}
        {f.guess && <> <span className={`pc-guess ${f.right ? 'is-lucky' : ''}`}>{f.right ? 'Lucky guess' : 'Guess'}</span></>}
      </td>
      <td>{f.right ? <span className="pc-muted">—</span> : <span className="pc-answer-tag">{f.correct}</span>}</td>
    </tr>
  );
}

/** The points of one diagnosis, part by part (the server's numbers), as stacked rows. */
function PointsTable({ pts }) {
  if (!pts) return null;
  return (
    <div className="pcp-points">
      <ul className="pcp-points__list">
        {pts.items.map((it) => (
          <li key={it.id} className={it.right ? 'is-right' : 'is-wrong'}>
            <span className={`pc-vmark ${it.right ? 'is-right' : 'is-wrong'}`}><Icon name={it.right ? 'check' : 'x'} size={12} /><span className="sr-only">{it.right ? 'Right' : 'Wrong'}</span></span>
            <span className="pcp-points__label">{it.label}</span>
            <Pts pt={it} />
          </li>
        ))}
      </ul>
      <SymptomLines pts={pts} />
    </div>
  );
}

/** One submitted plant: thumbnail, name, client, badge, points and XP, and a mark per field; opens to the details. */
function DiagnosisRow({ r, plant, page, client, open, onToggle, pts = null, xp = 0 }) {
  const id = useId();
  const marks = page?.marks ?? [];
  const missed = r.symptoms.filter((s) => !s.found);
  return (
    <li className={`pcp-dx ${open ? 'is-open' : ''}`}>
      <button type="button" className="pcp-dx__head" onClick={onToggle} aria-expanded={open} aria-controls={id}>
        {plant && <PottedPlant crop={plant.crop} look={plant.art.look} spots={plant.art.spots} className="pcp-dx__pic" />}
        <span className="pcp-dx__main">
          <span className="pcp-dx__name"><strong>{r.tag}</strong> <span className="pc-muted">{client ? `for ${client}` : 'no client (extra practice)'}</span></span>
          {pts && <span className="pcp-dx__pts"><strong>{pts.earned}</strong> of {pts.possible} pts · <strong>+{xp}</strong> XP</span>}
          <span className="pcp-dx__fields" aria-label="Fields">
            {r.fields.map((f) => (
              <span key={f.id} className={`pcp-fchip ${f.right ? 'is-right' : 'is-wrong'}`}>
                <Icon name={f.right ? 'check' : 'x'} size={11} /> {FIELD_SHORT[f.id] ?? f.label}<span className="sr-only">: {f.right ? 'right' : 'wrong'}</span>
              </span>
            ))}
          </span>
        </span>
        <ResultBadge r={r} className="pcp-dx__badge" />
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} className="pcp-dx__chev" />
      </button>
      {open && (
        <div className="pcp-dx__more" id={id}>
          <h4 className="pcp-sub">Points</h4>
          <PointsTable pts={pts} />
          <h4 className="pcp-sub">Your answers</h4>
          <table className="pcp-table">
            <thead><tr><th scope="col"><span className="sr-only">Field</span></th><th scope="col">Your answer</th><th scope="col">Correct answer</th></tr></thead>
            <tbody>{r.fields.map((f) => <Field key={f.id} f={f} />)}</tbody>
          </table>
          {r.guess && <p className="pc-guess-note"><span className="pc-guess">Guess</span> No clue was pinned from any tool for this plant, so these answers are guesses. Use the tools to be sure. (Guesses do not change the score.)</p>}
          {plant && r.symptoms.length > 0 && (
            <figure className="pcp-leaf">
              <div className="pcp-leaf__box">
                <LeafSpecimen
                  crop={plant.crop}
                  look={plant.art.look}
                  spots={plant.art.spots}
                  zoom={20}
                  photo={plant.photo ?? null}
                  review={[
                    ...marks.map((m, i) => <circle key={`m${i}`} cx={m.x} cy={m.y} r="4" fill="none" stroke="#e0402f" strokeWidth="1.4" />),
                    ...r.symptoms.map((s) => <circle key={s.spot} className={s.found ? '' : 'pc-missed'} cx={s.x} cy={s.y} r={s.r + 3} fill="none" stroke={s.found ? '#1f8a45' : '#7a5a00'} strokeWidth="1.2" strokeDasharray={s.found ? undefined : '2 1.5'} />),
                  ]}
                />
              </div>
              <figcaption>
                {r.symptoms.map((s) => <span key={s.spot} className={s.found ? 'pcr-ok' : 'pcr-miss'}><Icon name={s.found ? 'check-circle' : 'x-circle'} size={14} /> {s.name}{s.minZoom > 1 ? ` (from ${s.minZoom}×)` : ''}</span>)}
                {missed.length > 0 && <small className="pc-muted">Missed symptoms are dashed; your circles are red.</small>}
              </figcaption>
            </figure>
          )}
          {r.why && <p className="pc-why"><strong>Why?</strong> {r.why}</p>}
        </div>
      )}
    </li>
  );
}

/**
 * The Plant Clinic result panel: opens by itself once every client is
 * answered (and from the top bar's Results button). Its numbers are the
 * server's result, the same data the journal pages show. A dialog: focus
 * inside, Escape or the close button closes it; one scroll area, with the
 * end-of-level buttons in a bar at the bottom that never covers the content.
 */
export default function ClinicResultPanel({ result, data, pages, levelTitle, bestScore = 0, onClose, onReviewJournal, onRetry, isRetrying = false }) {
  const ref = useRef(null);
  const titleId = useId();
  useDialog(ref, true, onClose);
  const breakdown = result.breakdown ?? {};
  const review = (breakdown.review ?? []).filter((r) => r.submitted);
  const totals = breakdown.fields ?? { correct: 0, wrong: 0, guesses: 0 };
  const [open, setOpen] = useState(() => new Set(review.filter((r) => r.fields.some((f) => !f.right)).slice(0, 1).map((r) => r.plantId)));
  const toggle = (id) => setOpen((s) => {
    const next = new Set(s);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
  const score = result.score ?? 0;
  const passed = Boolean(result.isPassed);
  const stars = clinicStars(score);
  const best = Math.max(score, bestScore ?? 0, result.bestScore ?? 0);
  const marks = breakdown.marks ?? {};
  const missedSymptoms = (marks.required ?? 0) > (marks.found ?? 0);
  let message;
  if (!passed) message = 'Not yet. Read the corrections below, then try the level again: you can do it.';
  else if (totals.wrong === 0 && score >= 90) message = 'Every diagnosis was right. Excellent clinic work!';
  else if (totals.wrong === 0) message = missedSymptoms ? 'Every diagnosis was right! Circle every symptom with Closer Inspection to raise your score.' : 'Every diagnosis was right! Use the tools wisely to raise your score.';
  else message = 'Well done! Open the plants marked in amber or red to learn from the slips.';
  const clientOf = (plantId) => {
    const req = pages?.[plantId]?.request;
    return data.requests.find((q) => q.id === req)?.from ?? null;
  };
  const tips = clinicTips(breakdown);
  const points = breakdown.points ?? null;
  const ptsOf = (plantId) => points?.rows?.find((x) => x.plantId === plantId) ?? null;
  const xp = Math.max(0, result.xpEarned ?? 0);
  const shares = xpShares(points, xp);
  const missedRows = (points?.rows ?? []).filter((x) => !review.some((r) => r.plantId === x.plantId) && x.possible > 0);
  // The feedback at the top: what went well, or what to do next.
  const hiddenAll = (marks.required ?? 0) > 0 && !missedSymptoms;
  const feedback = passed
    ? (hiddenAll ? 'Great diagnosing! You found the hidden symptoms.' : 'Good diagnosing! Zoom in further next time to catch every hidden symptom.')
    : 'Good start. Use Closer Inspection and the Microscope to catch hidden signs, then try again.';
  const previousBest = result.previousBest ?? null;
  const xpNote = xp > 0
    ? null
    : passed
      ? `No new XP this time: beat your best score of ${previousBest ?? best}% to earn more.`
      : 'No XP this time: score 70% or more to earn XP.';

  return (
    <>
      <div className="pcp-backdrop" aria-hidden="true" onClick={onClose} />
      <div ref={ref} className={`pcp ${passed ? 'is-pass' : 'is-fail'}`} role="dialog" aria-modal="true" aria-labelledby={titleId} data-result-panel>
        <div className="pcp__body">
          <button type="button" className="pc-iconbtn pcp__close" onClick={onClose} aria-label="Close the results"><Icon name="x" size={20} /></button>
          <header className="pcp__head">
            <p className="pcp__kicker">Level complete</p>
            <h2 id={titleId} tabIndex={-1} data-autofocus>{levelTitle}</h2>
            <p className={`pcp__feedback ${passed ? 'is-pass' : 'is-fail'}`}>{feedback}</p>
            <div className="pcp__score">
              <ProgressRing value={score} size={112} stroke={11} tone={passed ? 'green' : 'amber'} label={`Score ${score}%`}>
                <strong className="pcp__pct">{score}%</strong>
              </ProgressRing>
              <div className="pcp__facts">
                <span className={`pcp__status ${passed ? 'is-pass' : 'is-fail'}`}><Icon name={passed ? 'check-circle' : 'refresh'} size={16} /> {passed ? 'Passed' : 'Not yet'} <small>(pass mark {PASS_MARK}%)</small></span>
                <span className="pcp__stars" aria-label={`${stars} of 3 stars`}>
                  {[1, 2, 3].map((n) => <Icon key={n} name="star" size={22} className={n <= stars ? 'is-on' : ''} />)}
                </span>
                <span className="pcp__xp"><Icon name="star" size={14} /> XP earned: +{xp}</span>
                <span className="pcp__best">Best score: {best}%</span>
              </div>
            </div>
          </header>

          <section className="pcp__strip" aria-label="Summary">
            <p className="pc-totals">
              <span className="pc-total"><span className="pc-vmark is-right"><Icon name="check" size={13} /></span> Correct: {totals.correct}</span>
              <span className="pc-total"><span className="pc-vmark is-wrong"><Icon name="x" size={13} /></span> Wrong: {totals.wrong}</span>
              <span className="pc-total"><span className="pc-guess">Guess</span> Guesses: {totals.guesses}</span>
            </p>
            <p className="pcp__msg">{message}</p>
          </section>

          <section aria-labelledby={`${titleId}-dx`}>
            <h3 id={`${titleId}-dx`}>Your diagnoses</h3>
            <ol className="pcp__list">
              {review.map((r) => (
                <DiagnosisRow key={r.plantId} r={r} plant={data.plants.find((p) => p.id === r.plantId)} page={pages?.[r.plantId]} client={clientOf(r.plantId)} open={open.has(r.plantId)} onToggle={() => toggle(r.plantId)} pts={ptsOf(r.plantId)} xp={shares[r.plantId] ?? 0} />
              ))}
            </ol>
          </section>

          <section className="pcp__pxp" aria-labelledby={`${titleId}-pxp`}>
            <h3 id={`${titleId}-pxp`}><Icon name="star" size={18} /> Points and XP</h3>
            <ul className="pcp-sum">
              {review.map((r) => {
                const p = ptsOf(r.plantId);
                return p ? <li key={r.plantId}><span>{r.tag}</span><span className="pc-pts">{p.earned} of {p.possible} pts</span><span className="pcp-sum__xp">+{shares[r.plantId] ?? 0} XP</span></li> : null;
              })}
              {missedRows.map((p) => {
                const name = data.plants.find((x) => x.id === p.plantId)?.tag ?? p.plantId;
                return <li key={p.plantId} className="is-missed"><span>{name} (a client&apos;s plant, not diagnosed)</span><span className="pc-pts">{p.earned} of {p.possible} pts</span><span className="pcp-sum__xp">+{shares[p.plantId] ?? 0} XP</span></li>;
              })}
              {points && (
                <>
                  <li><span>Efficient tool use ({points.level.tools.uses} uses, {points.level.tools.par} or fewer is best)</span><span className="pc-pts">{points.level.tools.earned} of {points.level.tools.possible} pts</span><span className="pcp-sum__xp" /></li>
                  {points.level.marksFlat > 0 && <li><span>Symptoms circled</span><span className="pc-pts">{points.level.marksFlat} pts</span><span className="pcp-sum__xp" /></li>}
                  {points.level.hints.count > 0 && <li className="is-penalty"><span>{points.level.hints.count} hint{points.level.hints.count === 1 ? '' : 's'}</span><span className="pc-pts">−{points.level.hints.penalty} pts</span><span className="pcp-sum__xp" /></li>}
                  <li className="is-total"><span>Score</span><span className="pc-pts">{score} of 100</span><span className="pcp-sum__xp">+{xp} XP</span></li>
                </>
              )}
            </ul>
            {points?.floored && <p className="pc-muted">The penalties were larger than the points: the score cannot go below 0.</p>}
            {xpNote && <p className="pcp__xpnote"><Icon name="info" size={16} /> {xpNote}</p>}
            {result.levelXP != null && <p className="pc-muted">XP earned on this level so far: {result.levelXP}.</p>}
            <p className="pc-muted">Each diagnosis&apos;s XP is its share of this attempt&apos;s XP, in proportion to its points.</p>
          </section>

          <section aria-labelledby={`${titleId}-cl`}>
            <h3 id={`${titleId}-cl`}>Your clients</h3>
            <ul className="pcp__clients">
              {data.requests.map((q) => {
                const br = (breakdown.requests ?? []).find((x) => x.requestId === q.id);
                const solved = Boolean(br?.match && br?.cause && br?.disease);
                return (
                  <li key={q.id} className={`pcp-client ${solved ? 'is-solved' : 'is-again'}`}>
                    <CharacterBadge id={q.avatar || 'ramon'} expression={solved ? 'happy' : 'thinking'} />
                    <span className="pcp-client__body">
                      <span className="pcp-client__who"><strong>{q.from}</strong>
                        <span className={`pcp-client__chip ${solved ? 'is-solved' : 'is-again'}`}><Icon name={solved ? 'check' : 'refresh'} size={12} /> {solved ? 'Solved correctly' : 'Needs another look'}</span>
                      </span>
                      <span className="pcp-client__msg"><s>{q.text}</s></span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="pcp__tips" aria-labelledby={`${titleId}-tips`}>
            <h3 id={`${titleId}-tips`}><Icon name="lightbulb" size={18} /> What to improve</h3>
            <ul>{tips.map((t, i) => <li key={i}><Icon name={t.icon} size={16} /> <span>{t.text}</span></li>)}</ul>
          </section>
        </div>
        <div className="pcp__foot">
          <LevelActions result={result} onRetry={onRetry} isRetrying={isRetrying} onReviewJournal={onReviewJournal} className="pcp__actions" />
        </div>
      </div>
    </>
  );
}
