import { useState } from 'react';
import { useEditMarks, useEditMode } from '../edit/editMode.js';
import Icon from '../../common/Icon.jsx';
import { CharacterBadge } from '../scenario/Characters.jsx';
import { NO_REQUEST, pageMissing } from '../../../utils/plantClinic.js';
import { LeafPhoto, PlantThumb, leafShot } from './clinicArt.jsx';

/** The symptom choices in two groups, as the lessons teach them. */
const SYMPTOM_KINDS = [['symptom', 'Symptoms (changes in the plant)'], ['sign', 'Signs (the pathogen itself)']];

/**
 * A hand drawn pencil tick (graphite gray, round ends, a slightly uneven
 * double stroke). It draws itself in 200 ms when checked; no motion when
 * reduced motion is on (clinic.css).
 */
export function PencilTick() {
  return (
    <svg className="pc-tick" viewBox="0 0 24 24" focusable="false" aria-hidden="true">
      <path className="pc-tick__lead" pathLength="1" d="M3.8 12.9c1.4 1.1 2.9 2.7 4.3 4.9.3.5.7.5 1 0 2.6-5.1 6.3-9.6 11.2-13.3" />
      <path className="pc-tick__grain" pathLength="1" d="M4.6 12.2c1.5 1.3 2.8 3 4 5 2.8-5.3 6.6-9.6 11-12.6" />
    </svg>
  );
}

/** A plant's journal photo: its square thumbnail, or (older levels) its own cut-out photo. */
export const thumbOf = (p) => p?.thumb ?? (p?.plantPhoto ? { src: p.plantPhoto.small || p.plantPhoto.src } : null);

const TOOL_LABEL = { scope: 'Closer Inspection', stem: 'Stem & Roots', microscope: 'Microscope', notes: 'Field Notes' };

/** Whether a page has every answer it needs to be submitted (the server checks the same rule). */
export const pageReady = (page) => pageMissing(page).length === 0;
/** Kept for older callers: a page that answers a client is ready. */
export const pageDone = pageReady;

/** The pages of the book, in order: the summary, then one page per examined plant. */
export function bookPages(order) {
  return ['summary', ...order];
}

/** The journal cover mark: the book icon (UI, not a plant picture). */
export function JournalMark() {
  return <Icon name="book" size={22} className="pc-book__logo" />;
}

/** A page's result: "4 of 5 correct", green (all), amber (half or more) or red. */
export function resultTone(r) {
  if (!r?.submitted) return 'none';
  const n = r.fields.length;
  return r.rightCount === n ? 'good' : r.rightCount * 2 >= n ? 'mid' : 'bad';
}
export function ResultBadge({ r, className = '' }) {
  const tone = resultTone(r);
  if (tone === 'none') return <span className={`pc-result is-none ${className}`}><Icon name="info" size={14} /> Not submitted</span>;
  return (
    <span className={`pc-result is-${tone} ${className}`}>
      <Icon name={tone === 'good' ? 'check-circle' : tone === 'mid' ? 'alert' : 'x-circle'} size={14} />
      {r.rightCount} of {r.fields.length} correct
    </span>
  );
}

/** Points of one part, "+7 of 8" (the same numbers as the result panel). */
export function Pts({ pt }) {
  if (!pt) return null;
  return <span className={`pc-pts ${pt.earned > 0 ? 'is-earned' : ''}`}>{pt.earned > 0 ? '+' : ''}{pt.earned} of {pt.possible} pts</span>;
}

/** Beside a form field after the level: right or wrong, its points, the correct answer when wrong, and a Guess tag. */
function Verdict({ f, pt = null }) {
  if (!f) return null;
  return (
    <span className="pc-verdict" data-field={f.id}>
      <span className={`pc-vmark ${f.right ? 'is-right' : 'is-wrong'}`}>
        <Icon name={f.right ? 'check' : 'x'} size={13} /><span className="sr-only">{f.right ? 'Right' : 'Wrong'}</span>
      </span>
      <Pts pt={pt} />
      {!f.right && <span className="pc-answer-tag"><span className="sr-only">Correct answer: </span>{f.correct}</span>}
      {f.guess && <span className={`pc-guess ${f.right ? 'is-lucky' : ''}`}>{f.right ? 'Lucky guess' : 'Guess'}</span>}
    </span>
  );
}

/** After the level: each hidden symptom (found, with its points, or missed) and the circles on healthy tissue. */
export function SymptomLines({ pts, className = '' }) {
  if (!pts || (!pts.symptoms.length && !pts.wrongMarks?.count)) return null;
  return (
    <ul className={`pc-symlines ${className}`}>
      {pts.symptoms.map((s) => (
        <li key={s.spot} className={s.found ? 'is-found' : 'is-missed'}>
          <Icon name={s.found ? 'check-circle' : 'x-circle'} size={14} />
          <span className="pc-symlines__name">{s.name}{s.found ? ' found' : ' missed'}</span>
          <span className="pc-pts">{s.found ? `+${s.earned}` : '0'} of {s.possible} pts</span>
        </li>
      ))}
      {pts.wrongMarks?.count > 0 && (
        <li className="is-penalty">
          <Icon name="alert" size={14} />
          <span className="pc-symlines__name">{pts.wrongMarks.count} circle{pts.wrongMarks.count === 1 ? '' : 's'} on healthy tissue</span>
          <span className="pc-pts">−{pts.wrongMarks.penalty} pts</span>
        </li>
      )}
    </ul>
  );
}

/** The left page: the plant and its pinned clues (after the level: the leaf with any symptom missed, dashed). */
function NotesPage({ plant, page, result, pts = null, fresh = null }) {
  const symptoms = result?.symptoms ?? [];
  const showLeaf = Boolean(result) && symptoms.length > 0;
  return (
    <div className="pc-page pc-page--left">
      <div className="pc-page__head">
        <div className="pc-page__tag"><strong>{plant.tag}</strong></div>
        {result && <ResultBadge r={result} className="pc-page__result" />}
      </div>
      <PlantThumb thumb={thumbOf(plant)} alt={`Photo of ${plant.tag}`} className="pc-page__sketch" />
      <h4>Clues</h4>
      {(page.clues ?? []).length ? (
        <ul className="pc-clues">{page.clues.map((c, i) => <li key={fresh?.tool === c.tool ? `${i}-${fresh.key}` : i} className={fresh?.tool === c.tool ? 'is-new' : undefined}><span className="pc-clues__tool">{TOOL_LABEL[c.tool] ?? c.tool}</span> {c.text}</li>)}</ul>
      ) : <p className="pc-muted">Use a tool, then “Add to journal” to pin its clue here.</p>}
      {showLeaf && (
        <figure className="pc-thumb">
          <div className="pc-thumb__leaf">
            <LeafPhoto
              alt={`Leaf of ${plant.tag}`}
              photo={leafShot(plant.leafShot)}
              review={[
                ...(result ? symptoms.filter((s) => !s.found).map((s) => <ellipse key={s.spot} className="pc-missed" cx={s.x} cy={s.y} rx={(s.rx ?? s.r) + 3} ry={(s.ry ?? s.r) + 3} fill="none" stroke="#7a5a00" strokeWidth="1.2" strokeDasharray="2 1.5" />) : []),
              ]}
            />
          </div>
          <figcaption>
            {result && symptoms.length > 0 && <>Found {symptoms.filter((s) => s.found).length} of {symptoms.length} symptoms{symptoms.some((s) => !s.found) ? ' (missed ones dashed)' : ''}</>}
          </figcaption>
        </figure>
      )}
      {result && <SymptomLines pts={pts} className="pc-symlines--page" />}
    </div>
  );
}

/**
 * The right page: the diagnosis form (real inputs with labels; the choices
 * look hand-marked). Locked once submitted; after the level, each field shows
 * its verdict.
 */
function FormPage({ data, plant, page, pages, set, locked, result, lockedRequest, pts = null, lists = false }) {
  const ed = useEditMarks();
  const picked = useEditMode()?.selected ?? '';
  const mine = `plants.${plant.id}`;
  const draftTaken = (reqId) => Object.entries(pages).some(([id, pg]) => id !== plant.id && !pg?.locked && pg?.request === reqId);
  const f = (id) => result?.fields?.find((x) => x.id === id) ?? null;
  const p = (id) => pts?.items?.find((x) => x.id === id) ?? null;
  // After the level: fields the page needed but the form did not show (a sick plant called healthy).
  const hidden = result ? result.fields.filter((x) => x.id !== 'status' && x.id !== 'match' && page.status !== 'sick') : [];
  // A Healthy page submitted before Healthy pages could answer a client: only its client may still be chosen.
  const matchOpen = !locked || Boolean(page.amendable);
  return (
    <div className="pc-page pc-page--right">
      {locked && !result && <span className="pc-stamp is-sent" aria-hidden="true">SUBMITTED</span>}
      <fieldset className="pc-field" disabled={locked} data-tour="journal-status">
        <legend>Healthy or sick? <Verdict f={f('status')} pt={p('status')} /></legend>
        <div className="pc-seg" role="radiogroup">
          {['healthy', 'sick'].map((v) => (
            <label key={v} className={`pc-seg__opt ${page.status === v ? 'is-on' : ''}`}>
              <input type="radio" name={`st-${plant.id}`} value={v} checked={page.status === v} onChange={() => set(v === 'healthy' ? { status: v, disease: 'none', symptoms: [], request: undefined } : { status: v, disease: page.disease === 'none' ? undefined : page.disease })} />
              <span className="pc-hand">{v === 'healthy' ? 'Healthy' : 'Sick'}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {page.status === 'sick' && (
        <>
          <fieldset className="pc-field" disabled={locked} data-tour="journal-symptoms" {...(lists ? {} : ed(`${mine}.diagnosis.symptoms`))}>
            <legend>Symptoms and signs <Verdict f={f('symptoms')} pt={p('symptoms')} /></legend>
            {SYMPTOM_KINDS.map(([kind, title]) => {
              const opts = data.symptomOptions.filter((o) => (o.kind === 'sign' ? 'sign' : 'symptom') === kind);
              if (!opts.length) return null;
              return (
                <div key={kind} className="pc-checkgroup">
                  <p className="pc-checkgroup__title">{title}</p>
                  <div className="pc-checks">
                    {opts.map((o) => {
                      const on = (page.symptoms ?? []).includes(o.id);
                      return (
                        <label key={o.id} className={`pc-check ${on ? 'is-on' : ''}`} {...(lists ? ed(`symptomOptions.${data.symptomOptions.indexOf(o)}`) : {})}>
                          <input type="checkbox" className="pc-check__input" checked={on} onChange={() => set({ symptoms: on ? page.symptoms.filter((x) => x !== o.id) : [...(page.symptoms ?? []), o.id] })} />
                          <span className="pc-check__box" aria-hidden="true"><PencilTick /></span>
                          <span className="pc-check__text">
                            <span className="pc-check__term">{o.label}</span>
                            {o.meaning && <span className="pc-check__meaning"> ({o.meaning})</span>}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </fieldset>
          <label className="pc-select" {...ed(lists ? (picked.startsWith('diseaseOptions.') ? picked : 'diseaseOptions.0') : `${mine}.diagnosis.disease`)}>
            <span>Disease or problem <Verdict f={f('disease')} pt={p('disease')} /></span>
            <select value={page.disease ?? ''} onChange={(e) => set({ disease: e.target.value || undefined })} disabled={locked}>
              <option value="">Choose…</option>
              {data.diseaseOptions.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </label>
        </>
      )}
      {page.status && (
      <fieldset className={`pc-field ${page.amendable ? 'is-amend' : ''}`} disabled={!matchOpen} data-tour="journal-match">
        <legend>Match to a client request <Verdict f={f('match')} pt={p('match')} /></legend>
        {page.amendable && <p className="pc-amend-note">This page was submitted before Healthy pages could answer a client. If it answers a client, choose them and press Save the client match.</p>}
        <div className="pc-reqpick">
          <label className={`pc-reqopt ${page.request === NO_REQUEST ? 'is-on' : ''}`}>
            <input type="radio" name={`rq-${plant.id}`} checked={page.request === NO_REQUEST} onChange={() => set({ request: NO_REQUEST })} /> <span>None</span>
          </label>
          {data.requests.map((q) => {
            const answered = lockedRequest(q.id) && lockedRequest(q.id) !== plant.id;
            return (
              <label key={q.id} className={`pc-reqopt ${page.request === q.id ? 'is-on' : ''} ${answered ? 'is-answered' : ''}`}>
                <input type="radio" name={`rq-${plant.id}`} checked={page.request === q.id} onChange={() => set({ request: q.id })} disabled={answered} />
                <CharacterBadge id={q.avatar || 'ramon'} expression="neutral" />
                <span className="pc-hand">{q.from}</span>
                {answered && <span className="pc-chip is-answered"><Icon name="check" size={11} /> Answered</span>}
                {!answered && draftTaken(q.id) && <small className="pc-muted">(moves here)</small>}
              </label>
            );
          })}
        </div>
      </fieldset>
      )}
      {hidden.length > 0 && (
        <div className="pc-needed">
          <h4>What this page needed</h4>
          <ul>{hidden.map((x) => <li key={x.id}><strong>{x.label}</strong> <Verdict f={x} pt={p(x.id)} /></li>)}</ul>
        </div>
      )}
      {result?.correct?.causeLine && <p className="pc-causeline" {...ed(`${mine}.lookFor`)}><strong>{result.correct.causeLine}</strong>{result.correct.lookFor ? <> {result.correct.lookFor}</> : null}</p>}
      {result && result.fields.some((x) => !x.right) && result.why && <p className="pc-why" {...ed(`${mine}.why`)}><strong>Why?</strong> {result.why}</p>}
      {result?.guess && (
        <p className="pc-guess-note">
          <span className={`pc-guess ${result.fields.some((x) => x.right) ? 'is-lucky' : ''}`}>Guess</span>
          {' '}No clue was pinned from any tool for this plant, so these answers count as guesses{result.fields.some((x) => x.right) ? ' (the right ones are lucky guesses)' : ''}. Use the tools to be sure. Guesses do not change the score.
        </p>
      )}
    </div>
  );
}

/** The summary at the front of the book: every plant and every client; Finish level; after the level, every page's result and the totals. */
function SummaryPage({ data, plants, pages, order, statusOf, onPage, canFinish, onFinish, finishing, results, onShowResult }) {
  const answered = data.requests.filter((q) => statusOf(q.id) === 'answered').length;
  const review = results?.breakdown?.review ?? [];
  const totals = results?.breakdown?.fields ?? null;
  const rowOf = (id) => review.find((r) => r.plantId === id) ?? null;
  return (
    <div className="pc-page pc-page--summary">
      {results ? (
        <div className={`pc-finished ${results.isPassed ? 'is-pass' : 'is-fail'}`} role="status">
          <strong>{results.isPassed ? `Level passed: ${results.score}%` : `Not passed yet: ${results.score}%`}</strong>
          <p className="pc-totals"><span className="pc-total">Points: {results.breakdown?.points?.total ?? results.score} of 100</span><span className="pc-total">XP earned: +{results.xpEarned ?? 0}</span></p>
          {totals && (
            <p className="pc-totals">
              <span className="pc-total"><span className="pc-vmark is-right"><Icon name="check" size={13} /></span> Correct: {totals.correct}</span>
              <span className="pc-total"><span className="pc-vmark is-wrong"><Icon name="x" size={13} /></span> Wrong: {totals.wrong}</span>
              <span className="pc-total"><span className="pc-guess">Guess</span> Guesses: {totals.guesses}</span>
            </p>
          )}
          <p className="pc-muted">
            {results.isPassed
              ? (totals?.guesses ? 'Well done! Some answers were guesses: pin a clue from a tool next time to be sure.' : 'Well done! Every page is backed by your clues.')
              : 'Open each page to see what was right, the correct answers and why. Score 70% or more to pass.'}
          </p>
          {onShowResult && <button type="button" className="pc-finish" onClick={onShowResult}><Icon name="chart" size={18} /> See level results</button>}
        </div>
      ) : canFinish ? (
        <div className="pc-finished is-ready">
          <strong>Every client is answered.</strong>
          <p className="pc-muted">Finish the level to see the result of every page. You can still examine and submit other plants first.</p>
          <button type="button" className="pc-finish" onClick={onFinish} disabled={finishing} data-tour="finish"><Icon name="trophy" size={18} /> {finishing ? 'Scoring…' : 'Finish level'}</button>
        </div>
      ) : (
        <p className="pc-progressline"><strong>{answered} of {data.requests.length}</strong> clients answered. Submit a diagnosis for each client to finish the level.</p>
      )}
      <h4>Clinic journal</h4>
      <ol className="pc-summary">
        {order.length === 0 && <li className="pc-muted">No plants examined yet.</li>}
        {order.map((id) => {
          const p = plants.find((x) => x.id === id);
          const pg = pages[id];
          return (
            <li key={id}>
              <button type="button" className="pc-linkbtn" onClick={() => onPage(id)}>{p?.tag ?? id}</button>
              {results
                ? <ResultBadge r={rowOf(id) ?? { submitted: false }} />
                : <span className={`pc-chip is-${pg?.locked ? 'answered' : pg?.status ? 'diagnosing' : 'open'}`}>{pg?.locked ? 'Submitted' : pg?.status ? 'Draft' : 'Not started'}</span>}
            </li>
          );
        })}
      </ol>
      <h4>Clients</h4>
      <ul className="pc-summary">
        {data.requests.map((q) => <li key={q.id}><span>{q.from}</span><span className={`pc-chip is-${statusOf(q.id)}`}>{statusOf(q.id) === 'answered' && <Icon name="check" size={11} />} {{ open: 'Open', diagnosing: 'Diagnosing', answered: 'Answered' }[statusOf(q.id)]}</span></li>)}
      </ul>
    </div>
  );
}


/** The closed book: a cover with the AgriCore sprout and shield and the page count. */
export function ClosedBook({ count, onOpen, pop = 0 }) {
  return (
    <button type="button" className="pc-book-closed" onClick={onOpen} data-tour="book" data-journal-target="" aria-label={`Open the journal book (${count} plant page${count === 1 ? '' : 's'})`}>
      <span className="pc-book-closed__cover"><JournalMark /></span>
      <span key={pop} className={`pc-book-closed__count${pop ? ' is-pop' : ''}`}>{count}</span>
      <span className="pc-book-closed__label">Journal</span>
      <Icon name="chevron-up" size={18} className="pc-book-closed__chev" />
    </button>
  );
}

/**
 * The journal as a book: ribbon bookmarks for each plant, then ONE scrolling
 * page area, then a footer pinned at the bottom (what the page still needs,
 * the page arrows and that page's own Submit diagnosis). The notes page and
 * the diagnosis page sit side by side only when the book is wide enough (a
 * container query); in a narrow column they are stacked on one page. Nothing
 * scrolls sideways.
 */
export default function Book({
  data, plants, pages, order, page, onPage, onChange, onClose, statusOf, flipKey, fresh = null,
  onSubmitPage, canFinish, onFinish, finishing = false, results = null, onShowResult = null, lockedRequest, done = false, onAmend = null, sending = false, lists = false,
}) {
  const [todoOpen, setTodoOpen] = useState(false);
  const list = bookPages(order);
  const at = Math.max(0, list.indexOf(page));
  const key = list[at] ?? 'summary';
  const plant = key === 'summary' ? null : plants.find((p) => p.id === key) ?? null;
  const pg = plant ? pages[plant.id] ?? {} : null;
  const locked = Boolean(pg?.locked) || done;
  // A locked page takes no change, except the client match of an older Healthy page.
  const set = (patch) => (!locked || (pg?.amendable && !done && 'request' in patch)) && onChange(plant.id, { ...pg, ...patch });
  const pts = plant && results ? results.breakdown?.points?.rows?.find((r) => r.plantId === plant.id) ?? null : null;
  const last = at === list.length - 1;
  const result = plant && results ? results.breakdown?.review?.find((r) => r.plantId === plant.id) ?? { submitted: false, fields: [] } : null;
  const missing = plant ? pageMissing(pg) : [];
  const answered = data.requests.filter((q) => statusOf(q.id) === 'answered').length;
  // Phones: a focused field is scrolled into view inside the page, never by moving the layout.
  const keepInView = (e) => {
    const el = e.target;
    if (el?.matches?.('input, select, textarea')) window.setTimeout(() => el.scrollIntoView?.({ block: 'nearest' }), 250);
  };

  let footNote = null;
  if (results) {
    footNote = <p className="pc-book__todo is-ready"><Icon name="check-circle" size={14} /> Level finished: {plant ? 'this page shows its result.' : 'open any page to see its result.'}</p>;
  } else if (plant && pg?.locked) {
    footNote = <p className="pc-book__todo is-locked"><Icon name="lock" size={14} /> Submitted: this page is locked. Results appear when you finish the level.</p>;
  } else if (plant) {
    footNote = missing.length ? (
      <button type="button" className={`pc-book__todo ${todoOpen ? 'is-open' : ''}`} onClick={() => setTodoOpen((o) => !o)} aria-expanded={todoOpen} aria-live="polite">
        <span className="pc-book__todo-text">Still needed: {todoOpen || missing.length < 2 ? missing.join(', ') : `${missing[0]} and ${missing.length - 1} more`}.</span>
        <Icon name={todoOpen ? 'chevron-up' : 'chevron-down'} size={14} />
      </button>
    ) : <p className="pc-book__todo is-ready" aria-live="polite"><Icon name="check-circle" size={14} /> This page is ready to submit.</p>;
  } else {
    footNote = canFinish
      ? <p className="pc-book__todo is-ready" aria-live="polite"><Icon name="check-circle" size={14} /> Every client is answered. Finish the level above.</p>
      : <p className="pc-book__todo" aria-live="polite"><span className="pc-book__todo-text">{answered} of {data.requests.length} clients answered.</span></p>;
  }

  return (
    <section className="pc-book" aria-label="Journal book" data-tour="book" data-journal-target="">
      <div className="pc-book__bar">
        <JournalMark />
        <strong>Journal</strong>
        <span className="pc-book__count">Page {at + 1} of {list.length}</span>
        {onClose && <button type="button" className="pc-iconbtn pc-book__close" onClick={onClose} aria-label="Close the book"><Icon name="chevron-down" size={18} /></button>}
      </div>
      <nav className="pc-book__tabs" aria-label="Bookmarks">
        <button type="button" className={`pc-ribbon ${key === 'summary' ? 'is-on' : ''}`} onClick={() => onPage('summary')} aria-current={key === 'summary' ? 'page' : undefined} title="Summary">
          <Icon name="list" size={14} /><span className="sr-only">Summary</span>
        </button>
        {order.map((id) => {
          const p = plants.find((x) => x.id === id);
          const sent = Boolean(pages[id]?.locked);
          const r = results?.breakdown?.review?.find((x) => x.plantId === id);
          const tone = results ? resultTone(r) : null;
          return (
            <button key={id} type="button" className={`pc-ribbon ${key === id ? 'is-on' : ''} ${sent ? 'is-done' : ''} ${tone ? `is-${tone}` : ''}`} onClick={() => onPage(id)} aria-current={key === id ? 'page' : undefined} aria-label={`${p?.tag}${sent ? ', submitted' : ''}${r?.submitted ? `, ${r.rightCount} of ${r.fields.length} correct` : ''}`} title={p?.tag}>
              <PlantThumb thumb={thumbOf(p)} className="pc-ribbon__pic" />
              {sent && <Icon name="check" size={12} className="pc-ribbon__check" />}
            </button>
          );
        })}
      </nav>
      <div className={`pc-book__spread ${plant ? 'is-plant' : 'is-summary'} ${pg?.locked ? 'is-locked' : ''}`} key={`${key}-${flipKey}`} onFocusCapture={keepInView}>
        <span className="pc-book__spine" aria-hidden="true" />
        <span className="pc-book__ribbon" aria-hidden="true" />
        {!plant && <SummaryPage data={data} plants={plants} pages={pages} order={order} statusOf={statusOf} onPage={onPage} canFinish={canFinish} onFinish={onFinish} finishing={finishing} results={results} onShowResult={onShowResult} />}
        {plant && <NotesPage plant={plant} page={pg} result={result} pts={pts} fresh={fresh?.plantId === plant.id ? fresh : null} />}
        {plant && <FormPage data={data} plant={plant} page={pg} pages={pages} set={set} locked={locked} result={result} lockedRequest={lockedRequest} pts={pts} lists={lists} />}
      </div>
      <div className="pc-book__foot" data-tour="journal-foot">
        {footNote}
        <div className="pc-book__nav">
          <button type="button" className="pc-iconbtn" onClick={() => onPage(list[at - 1])} disabled={at === 0} aria-label="Previous page"><Icon name="chevron-left" size={20} /></button>
          <button type="button" className="pc-iconbtn" onClick={() => onPage(list[at + 1])} disabled={last} aria-label="Next page"><Icon name="chevron-right" size={20} /></button>
          {plant && pg?.locked && pg?.amendable && !results && !done && onAmend && (
            <button type="button" className="pc-submit" onClick={() => onAmend(plant.id)} disabled={sending || !pg.request || pg.request === NO_REQUEST}>
              <Icon name="check" size={18} /> Save the client match
            </button>
          )}
          {plant && !pg?.locked && !results && !done && (
            <button type="button" className="pc-submit" onClick={() => onSubmitPage(plant.id)} disabled={missing.length > 0} data-tour="journal-submit" aria-describedby={undefined}>
              <Icon name="check" size={18} /> Submit diagnosis
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
