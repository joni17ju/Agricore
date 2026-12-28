import { useEffect, useId, useRef, useState } from 'react';
import Icon from '../../common/Icon.jsx';
import { ProgressRing } from '../../common/Progress.jsx';
import LevelActions from '../labelling/LevelActions.jsx';
import { LeafPhoto, PhotoCredits, PottedPlant, leafShot } from './clinicArt.jsx';
import { Pts, ResultBadge, SymptomLines } from './Book.jsx';
import { xpShares } from '../../../utils/plantClinic.js';
import { useDialog } from './clinicLayout.js';

const PASS_MARK = 70;
const FIELD_SHORT = { status: 'Status', symptoms: 'Symptoms', cause: 'Cause', disease: 'Disease or problem', match: 'Client' };

/** Stars for a level: one for passing, two from 85, three from 95. */
export const clinicStars = (score) => (score >= 95 ? 3 : score >= 85 ? 2 : score >= PASS_MARK ? 1 : 0);

/**
 * Two or three tips tied to the lessons, from what went wrong (then from the
 * management tips of the pages that were not fully right). Each has a short
 * form for the summary line.
 */
export function clinicTips(breakdown) {
  const tips = [];
  const review = (breakdown?.review ?? []).filter((r) => r.submitted);
  const requests = breakdown?.requests ?? [];
  const marks = breakdown?.marks ?? {};
  const fieldWrong = (id) => review.some((r) => r.fields.some((f) => f.id === id && !f.right));
  if ((marks.required ?? 0) > (marks.found ?? 0)) tips.push({ icon: 'zoom-in', short: 'Zoom in and circle every hidden symptom.', text: 'Zoom in further with Closer Inspection and circle every symptom: some only show when you zoom in, and a circle counts only at the zoom where the symptom shows.' });
  if (requests.some((r) => !r.match)) tips.push({ icon: 'clipboard', short: 'Match each client by crop and symptoms.', text: 'Read each client\'s message and field history again, then find the plant that matches it: the same crop and the same symptoms.' });
  if (requests.some((r) => r.match && (r.cause === false || !r.disease)) || fieldWrong('cause') || fieldWrong('disease')) tips.push({ icon: 'microscope', short: 'Use the zoom, microscope and stem to name the disease.', text: 'Tell the causes apart with the right tool: spores or fungal threads (zoom, microscope) point to a fungus, ooze from a cut stem to a bacterium, mosaic with no pathogen seen to a virus, galls on the roots to nematodes, and the weather or care in the field notes to an abiotic problem.' });
  if (fieldWrong('status')) tips.push({ icon: 'search', short: 'Look twice before calling a plant healthy or sick.', text: 'Look twice before calling a plant sick or healthy: tears, dust and water drops are not symptoms, but small spots at high magnification are.' });
  if (breakdown?.fields?.guesses) tips.push({ icon: 'book', short: 'Pin a clue from a tool before you decide.', text: 'Pin a clue from a tool before you decide: an answer with no clue is a guess, even when it turns out right.' });
  if ((breakdown?.toolUses ?? 0) > (breakdown?.toolPar ?? Infinity)) tips.push({ icon: 'target', short: 'Pick the tool that fits the problem.', text: 'Choose the tool that fits the problem: the limited tools work best when the zoom scope and the field notes have already narrowed it down.' });
  for (const r of review) if (r.tip && r.fields.some((f) => !f.right)) tips.push({ icon: 'lightbulb', short: null, text: `${r.tag}: ${r.tip}` });
  if (tips.length < 2) tips.push({ icon: 'sprout', short: 'Think of the disease triangle: host, pathogen, environment.', text: 'Keep thinking of the disease triangle: a susceptible host, a pathogen and the right environment are all needed for disease.' });
  if (tips.length < 2) tips.push({ icon: 'lightbulb', short: 'Zoom in on every client\'s plant first.', text: 'Use the zoom scope on every client\'s plant first: it is free and often shows the first clue.' });
  return tips.slice(0, 3);
}

/** Whether motion is off (reduced motion, the game's calm mode, or rendering on the server). */
const isCalm = () => typeof window === 'undefined'
  || Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  || Boolean(document.querySelector('.pc.is-calm'));

/** A gentle count-up from 0 to the value when the panel opens (the value at once when motion is off). */
function useCountUp(value) {
  const [calm] = useState(isCalm);
  const [shown, setShown] = useState(calm ? value : 0);
  useEffect(() => {
    if (calm) return undefined;
    let raf = 0;
    const start = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - start) / 700);
      setShown(Math.round(value * (1 - (1 - k) ** 3)));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, calm]);
  return calm ? value : shown;
}

function Tile({ tone, icon, label, value }) {
  const shown = useCountUp(value);
  return (
    <div className={`pcp-tile is-${tone}`} role="group" aria-label={`${label}: ${value}`}>
      <span className="pcp-tile__icon" aria-hidden="true">{icon}</span>
      <strong className="pcp-tile__n" aria-hidden="true">{shown}</strong>
      <span className="pcp-tile__label" aria-hidden="true">{label}</span>
    </div>
  );
}

/** One diagnosis in the summary: a real button that opens its details. */
function DiagnosisCard({ r, plant, client, pts, xp, onOpen, btnRef }) {
  const right = r.rightCount;
  const n = r.fields.length;
  const name = `${r.tag}, ${right} of ${n} correct${pts ? `, ${pts.earned} of ${pts.possible} points` : ''}, open details`;
  return (
    <li className="pcp-card">
      <button type="button" className="pcp-card__btn" onClick={onOpen} aria-label={name} ref={btnRef} data-plant={r.plantId}>
        {plant && <PottedPlant crop={plant.crop} look={plant.art.look} spots={plant.art.spots} className="pcp-card__pic" photo={plant.plantPhoto} />}
        <span className="pcp-card__main">
          <span className="pcp-card__name">{r.tag}</span>
          <span className="pcp-card__client">{client ? `for ${client}` : 'extra practice'}</span>
          <span className="pcp-card__row">
            <ResultBadge r={r} className="pcp-card__badge" />
            {pts && <span className="pcp-card__pts"><strong>{pts.earned}</strong> of {pts.possible} pts · <strong>+{xp}</strong> XP</span>}
          </span>
          <span className="pcp-card__dots" aria-hidden="true">
            {r.fields.map((f) => (
              <span key={f.id} className={`pcp-dot ${f.right ? 'is-right' : 'is-wrong'}`} title={`${f.label}: ${f.right ? 'right' : 'wrong'}`}>
                <Icon name={f.right ? 'check' : 'x'} size={11} /> {FIELD_SHORT[f.id] ?? f.label}
              </span>
            ))}
          </span>
        </span>
        <Icon name="chevron-right" size={20} className="pcp-card__chev" />
      </button>
    </li>
  );
}

/** The details of one diagnosis, inside the panel: points, what was wrong, the leaf, Why? and the XP share. */
function DetailView({ r, plant, page, client, pts, xp, xpTotal, index, count, onBack, onPrev, onNext, tips }) {
  const headRef = useRef(null);
  const headId = useId();
  useEffect(() => {
    headRef.current?.focus({ preventScroll: true });
  }, [r.plantId]);
  const marks = page?.marks ?? [];
  const wrong = r.fields.filter((f) => !f.right);
  const missed = r.symptoms.filter((s) => !s.found);
  return (
    <section className="pcp-drawer" aria-labelledby={headId} key={r.plantId}>
      <div className="pcp-drawer__bar">
        <button type="button" className="pcp-navbtn pcp-navbtn--back" onClick={onBack}><Icon name="arrow-left" size={18} /> Back to summary</button>
        <span className="pcp-drawer__count">{index + 1} of {count}</span>
        <button type="button" className="pcp-navbtn" onClick={onPrev} disabled={index === 0} aria-label="Previous diagnosis"><Icon name="chevron-left" size={20} /></button>
        <button type="button" className="pcp-navbtn" onClick={onNext} disabled={index === count - 1} aria-label="Next diagnosis"><Icon name="chevron-right" size={20} /></button>
      </div>
      <div className="pcp-drawer__body">
        <header className="pcp-drawer__head">
          {plant && <PottedPlant crop={plant.crop} look={plant.art.look} spots={plant.art.spots} className="pcp-drawer__pic" photo={plant.plantPhoto} />}
          <div className="pcp-drawer__title">
            <h3 id={headId} ref={headRef} tabIndex={-1}>{r.tag}</h3>
            <span className="pcp-card__client">{client ? `for ${client}` : 'extra practice (no client)'}</span>
            <span className="pcp-drawer__facts">
              <ResultBadge r={r} />
              {pts && <span className="pc-pts is-earned">{pts.earned} of {pts.possible} pts</span>}
              <span className="pcp-drawer__xp">+{xp} XP</span>
            </span>
          </div>
        </header>

        {pts && (
          <section className="pcp-block">
            <h4>Points</h4>
            <ul className="pcp-points__list">
              {pts.items.map((it) => {
                // Partly right (some of the symptoms ticked): some points, an amber mark.
                const mark = it.right ? 'right' : it.earned > 0 ? 'partial' : 'wrong';
                return (
                <li key={it.id} className={`is-${mark}`}>
                  <span className={`pc-vmark is-${mark}`}><Icon name={mark === 'right' ? 'check' : mark === 'partial' ? 'minus' : 'x'} size={12} /><span className="sr-only">{{ right: 'Right', partial: 'Partly right', wrong: 'Wrong' }[mark]}</span></span>
                  <span className="pcp-points__label">{it.label}</span>
                  <Pts pt={it} />
                </li>
                );
              })}
            </ul>
            <SymptomLines pts={pts} />
          </section>
        )}

        {r.correct?.causeLine && <p className="pc-causeline"><strong>{r.correct.causeLine}</strong>{r.correct.lookFor ? <> {r.correct.lookFor}</> : null}</p>}
        <section className="pcp-block">
          <h4>{wrong.length ? 'What to fix' : 'Your answers'}</h4>
          {wrong.length ? (
            <ul className="pcp-fix">
              {wrong.map((f) => (
                <li key={f.id}>
                  <strong>{f.label}</strong>
                  <span className="pcp-fix__you">You: {f.answered ?? 'not answered'}{f.guess && <> <span className="pc-guess">Guess</span></>}</span>
                  <span className="pc-answer-tag">Correct: {f.correct}</span>
                </li>
              ))}
            </ul>
          ) : <p className="pcp-allright"><Icon name="check-circle" size={18} /> Every answer on this page was right.</p>}
          {wrong.length > 0 && wrong.length < r.fields.length && <p className="pc-muted">Right: {r.fields.filter((f) => f.right).map((f) => f.label).join(', ')}.</p>}
          {r.guess && <p className="pc-guess-note"><span className={`pc-guess ${wrong.length < r.fields.length ? 'is-lucky' : ''}`}>{wrong.length < r.fields.length ? 'Lucky guess' : 'Guess'}</span> No clue was pinned from any tool for this plant. Use the tools to be sure. (Guesses do not change the score.)</p>}
        </section>

        {plant && r.symptoms.length > 0 && (
          <figure className="pcp-leaf">
            <div className="pcp-leaf__box">
              <LeafPhoto
                alt={`Leaf of ${plant.tag}`}
                photo={leafShot(r.photos?.leaf) ?? (plant.photo?.base ? { src: plant.photo.base } : null)}
                review={[
                  ...marks.map((m, i) => <circle key={`m${i}`} cx={m.x} cy={m.y} r="4" fill="none" stroke="#e0402f" strokeWidth="1.4" />),
                  ...r.symptoms.map((s) => <ellipse key={s.spot} className={s.found ? '' : 'pc-missed'} cx={s.x} cy={s.y} rx={(s.rx ?? s.r) + 3} ry={(s.ry ?? s.r) + 3} fill="none" stroke={s.found ? '#1f8a45' : '#7a5a00'} strokeWidth="1.2" strokeDasharray={s.found ? undefined : '2 1.5'} />),
                ]}
              />
            </div>
            <figcaption>{missed.length ? `${missed.length} hidden symptom${missed.length === 1 ? '' : 's'} missed (dashed). Your circles are red.` : 'Every hidden symptom found (green). Your circles are red.'}</figcaption>
          </figure>
        )}

        {r.why && wrong.length > 0 && <p className="pc-why"><strong>Why?</strong> {r.why}</p>}
        <PhotoCredits credits={r.credits} />
        <p className="pc-muted pcp-share">XP share: +{xp} of the +{xpTotal} XP earned, in proportion to this diagnosis&apos;s points.</p>
        {tips.length > 0 && (
          <section className="pcp-block pcp-moretips">
            <h4><Icon name="lightbulb" size={16} /> Tips for this level</h4>
            <ul>{tips.map((t, i) => <li key={i}><Icon name={t.icon} size={15} /> <span>{t.text}</span></li>)}</ul>
          </section>
        )}
      </div>
    </section>
  );
}

/**
 * The Plant Clinic result panel: opens by itself once every client is
 * answered (and from the top bar's Results button). A one-screen summary
 * (score, totals, one card per diagnosis, a short tip and the end buttons);
 * each card opens its details inside the panel. Every number is the server's
 * result, the same data the journal pages show. A dialog: focus inside;
 * Escape closes the details first, then the panel.
 */
export default function ClinicResultPanel({ result, data, pages, levelTitle, bestScore = 0, onClose, onReviewJournal, onRetry, isRetrying = false, initialDetail = null }) {
  const ref = useRef(null);
  const titleId = useId();
  const cardRefs = useRef({});
  const breakdown = result.breakdown ?? {};
  const review = (breakdown.review ?? []).filter((r) => r.submitted);
  // The end-of-level summary: the leaf photos of the pages that were all right.
  const rightLeaves = review.filter((r) => r.fields.length > 0 && r.fields.every((x) => x.right) && r.photos?.leaf?.src);
  const [detail, setDetail] = useState(() => (initialDetail && review.some((r) => r.plantId === initialDetail) ? initialDetail : null));
  const lastCard = useRef(null);
  const closeDetail = () => {
    const back = detail;
    setDetail(null);
    window.setTimeout(() => cardRefs.current[back]?.focus({ preventScroll: false }), 30);
  };
  useDialog(ref, true, () => (detail ? closeDetail() : onClose()));

  const totals = breakdown.fields ?? { correct: 0, wrong: 0, guesses: 0 };
  const score = result.score ?? 0;
  const shownScore = useCountUp(score);
  const passed = Boolean(result.isPassed);
  const stars = clinicStars(score);
  const best = Math.max(score, bestScore ?? 0, result.bestScore ?? 0);
  const marks = breakdown.marks ?? {};
  const missedSymptoms = (marks.required ?? 0) > (marks.found ?? 0);
  const clientOf = (plantId) => {
    const req = pages?.[plantId]?.request;
    return data.requests.find((q) => q.id === req)?.from ?? null;
  };
  const tips = clinicTips(breakdown);
  const shortTips = tips.filter((t) => t.short).slice(0, 2);
  const points = breakdown.points ?? null;
  const ptsOf = (plantId) => points?.rows?.find((x) => x.plantId === plantId) ?? null;
  const xp = Math.max(0, result.xpEarned ?? 0);
  const shares = xpShares(points, xp);
  const missedRows = (points?.rows ?? []).filter((x) => !review.some((r) => r.plantId === x.plantId) && x.possible > 0);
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
  const at = review.findIndex((r) => r.plantId === detail);
  const open = (plantId) => {
    lastCard.current = plantId;
    setDetail(plantId);
  };

  return (
    <>
      <div className="pcp-backdrop" aria-hidden="true" onClick={onClose} />
      <div ref={ref} className={`pcp ${passed ? 'is-pass' : 'is-fail'} ${detail ? 'has-detail' : ''}`} role="dialog" aria-modal="true" aria-labelledby={titleId} data-result-panel>
        <header className="pcp__top">
          <span className="pcp__kicker">Level complete</span>
          <h2 id={titleId} tabIndex={-1} data-autofocus>{levelTitle}</h2>
          <button type="button" className="pc-iconbtn pcp__close" onClick={onClose} aria-label="Close the results"><Icon name="x" size={22} /></button>
        </header>

        <div className="pcp__stage">
          <div className="pcp__main" aria-hidden={detail ? 'true' : undefined} inert={detail ? true : undefined}>
            <div className="pcp-grid">
              <section className="pcp-left" aria-label="Your score">
                <div className="pcp-scorebox">
                <div className="pcp-ring">
                  <ProgressRing value={score} size={180} stroke={16} tone={passed ? 'green' : 'amber'} label={`Score ${score}%`}>
                    <strong className="pcp__pct" aria-hidden="true">{shownScore}%</strong>
                  </ProgressRing>
                </div>
                <div className="pcp-left__facts">
                  <span className={`pcp__status ${passed ? 'is-pass' : 'is-fail'}`}><Icon name={passed ? 'check-circle' : 'refresh'} size={20} /> {passed ? 'Passed' : 'Not yet'} <small>pass mark {PASS_MARK}%</small></span>
                  <span className="pcp__stars" aria-label={`${stars} of 3 stars`}>
                    {[1, 2, 3].map((n) => <Icon key={n} name="star" size={28} className={n <= stars ? 'is-on' : ''} />)}
                  </span>
                  <span className="pcp__xp"><Icon name="star" size={18} /> XP earned: +{xp}</span>
                  <span className="pcp__best">Best score: {best}%</span>
                </div>
                </div>
                <p className={`pcp__feedback ${passed ? 'is-pass' : 'is-fail'}`}>{feedback}</p>
                {xpNote && <p className="pcp__xpnote"><Icon name="info" size={16} /> <span>{xpNote}{result.levelXP != null ? ` XP on this level so far: ${result.levelXP}.` : ''}</span></p>}
              </section>

              <section className="pcp-right" aria-labelledby={`${titleId}-dx`}>
                <div className="pcp-tiles">
                  <Tile tone="right" icon={<Icon name="check" size={22} />} label="Correct" value={totals.correct} />
                  <Tile tone="wrong" icon={<Icon name="x" size={22} />} label="Wrong" value={totals.wrong} />
                  <Tile tone="guess" icon={<span className="pcp-tile__g">?</span>} label="Guesses" value={totals.guesses} />
                </div>
                {rightLeaves.length > 0 && (
                  <>
                    <h3 className="pcp-h3">Leaves you got right</h3>
                    <ul className="pcp-leaves">
                      {rightLeaves.map((r) => (
                        <li key={r.plantId}>
                          <img src={r.photos.leaf.small ?? r.photos.leaf.src} alt={`Leaf of ${r.tag}`} loading="lazy" decoding="async" />
                          <span>{r.tag}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                <h3 id={`${titleId}-dx`} className="pcp-h3">Your diagnoses <small>tap one for details</small></h3>
                <ol className="pcp-cards">
                  {review.map((r) => (
                    <DiagnosisCard
                      key={r.plantId}
                      r={r}
                      plant={data.plants.find((p) => p.id === r.plantId)}
                      client={clientOf(r.plantId)}
                      pts={ptsOf(r.plantId)}
                      xp={shares[r.plantId] ?? 0}
                      onOpen={() => open(r.plantId)}
                      btnRef={(el) => { cardRefs.current[r.plantId] = el; }}
                    />
                  ))}
                </ol>
                {missedRows.length > 0 && (
                  <p className="pcp-missedline"><Icon name="alert" size={15} /> Not diagnosed: {missedRows.map((p) => `${data.plants.find((x) => x.id === p.plantId)?.tag ?? p.plantId} (0 of ${p.possible} pts)`).join(', ')}</p>
                )}
                {points && (
                  <p className="pcp-levelline">
                    Whole level: tool use <strong>{points.level.tools.earned} of {points.level.tools.possible}</strong> pts
                    {points.level.marksFlat > 0 && <> · symptoms circled <strong>{points.level.marksFlat}</strong> pts</>}
                    {points.level.hints.count > 0 && <> · {points.level.hints.count} hint{points.level.hints.count === 1 ? '' : 's'} <strong>−{points.level.hints.penalty}</strong></>}
                    {' '}· score <strong>{score} of 100</strong>{points.floored ? ' (it cannot go below 0)' : ''}
                  </p>
                )}
                <ul className="pcp-clients" aria-label="Your clients">
                  {data.requests.map((q) => {
                    const br = (breakdown.requests ?? []).find((x) => x.requestId === q.id);
                    // Older results also judged a cause (false there means not solved).
                    const solved = Boolean(br?.match && br?.disease && br?.cause !== false);
                    return (
                      <li key={q.id} className={solved ? 'is-solved' : 'is-again'}>
                        <s>{q.from}</s> <span>{solved ? 'Solved correctly' : 'Needs another look'}</span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            </div>
            <p className="pcp-tip"><Icon name="lightbulb" size={18} /> <span><strong>What to improve:</strong> {shortTips.map((t) => t.short).join(' ')}</span></p>
          </div>

          {detail && at > -1 && (
            <DetailView
              r={review[at]}
              plant={data.plants.find((p) => p.id === review[at].plantId)}
              page={pages?.[review[at].plantId]}
              client={clientOf(review[at].plantId)}
              pts={ptsOf(review[at].plantId)}
              xp={shares[review[at].plantId] ?? 0}
              xpTotal={xp}
              index={at}
              count={review.length}
              onBack={closeDetail}
              onPrev={() => at > 0 && setDetail(review[at - 1].plantId)}
              onNext={() => at < review.length - 1 && setDetail(review[at + 1].plantId)}
              tips={tips}
            />
          )}
        </div>

        <div className="pcp__foot">
          <LevelActions result={result} onRetry={onRetry} isRetrying={isRetrying} onReviewJournal={onReviewJournal} className="pcp__actions" />
        </div>
      </div>
    </>
  );
}
