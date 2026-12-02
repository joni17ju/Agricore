import Icon from '../../common/Icon.jsx';
import { CharacterBadge } from '../scenario/Characters.jsx';
import { LeafSpecimen, PottedPlant } from './clinicArt.jsx';

const TOOL_LABEL = { scope: 'Closer Inspection', underside: 'Underside', stem: 'Stem & Roots', microscope: 'Microscope', notes: 'Field Notes' };

/** Whether a page that answers a client is complete (what the server also requires). */
export const pageDone = (page) => Boolean(page?.status && page?.cause && page?.disease);
const pageComplete = (page) => page?.status === 'healthy' || pageDone(page);

/** The pages of the book, in order: the summary, then each examined plant (two pages, or one at a time on phones). */
export function bookPages(order, single) {
  return ['summary', ...order.flatMap((id) => (single ? [`${id}:L`, `${id}:R`] : [id]))];
}

function Sprout() {
  return (
    <svg className="pc-book__logo" viewBox="0 0 40 40" aria-hidden="true">
      <path d="M20 4 L34 10 V20 C34 29 27 35 20 37 C13 35 6 29 6 20 V10 Z" fill="#e9f7e6" stroke="#1f5a2c" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M20 30 V18" stroke="#2f8f4e" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M20 22 C14 22 12 17 13 14 C17 14 20 17 20 22 Z M20 19 C26 19 28 14 27 11 C23 11 20 14 20 19 Z" fill="#5fbf4a" stroke="#1f5a2c" strokeWidth="1.5" />
    </svg>
  );
}

/** The left page: the plant, its pinned clues and the red circles found with Closer Inspection. */
function NotesPage({ plant, page }) {
  const marks = page.marks ?? [];
  return (
    <div className="pc-page pc-page--left">
      <div className="pc-page__tag"><strong>{plant.tag}</strong></div>
      <PottedPlant crop={plant.crop} look={plant.art.look} spots={plant.art.spots} className="pc-page__sketch" />
      <h4>Clues</h4>
      {(page.clues ?? []).length ? (
        <ul className="pc-clues">{page.clues.map((c, i) => <li key={i}><span className="pc-clues__tool">{TOOL_LABEL[c.tool] ?? c.tool}</span> {c.text}</li>)}</ul>
      ) : <p className="pc-muted">Use a tool, then “Add to journal” to pin its clue here.</p>}
      {marks.length > 0 && (
        <figure className="pc-thumb">
          <div className="pc-thumb__leaf">
            <LeafSpecimen crop={plant.crop} look={plant.art.look} spots={plant.art.spots} zoom={20} review={marks.map((m, i) => <circle key={i} cx={m.x} cy={m.y} r="4" fill="none" stroke="#e0402f" strokeWidth="1.4" />)} />
          </div>
          <figcaption>{marks.length} red circle{marks.length === 1 ? '' : 's'} from Closer Inspection</figcaption>
        </figure>
      )}
    </div>
  );
}

/** The right page: the diagnosis form (real inputs with labels; the choices look hand-marked). */
function FormPage({ data, plant, page, pages, set, submitted }) {
  const taken = (reqId) => Object.entries(pages).some(([id, pg]) => id !== plant.id && pg?.request === reqId);
  return (
    <div className="pc-page pc-page--right">
      {pageComplete(page) && <span className={`pc-stamp ${submitted ? 'is-sent' : ''}`} aria-hidden="true">{submitted ? 'SENT' : 'DONE'}</span>}
      <fieldset className="pc-field" disabled={submitted} data-tour="journal-status">
        <legend>Healthy or sick?</legend>
        <div className="pc-seg" role="radiogroup">
          {['healthy', 'sick'].map((v) => (
            <label key={v} className={`pc-seg__opt ${page.status === v ? 'is-on' : ''}`}>
              <input type="radio" name={`st-${plant.id}`} value={v} checked={page.status === v} onChange={() => set(v === 'healthy' ? { status: v, cause: undefined, disease: 'none', symptoms: [], request: undefined } : { status: v, disease: page.disease === 'none' ? undefined : page.disease })} />
              <span className="pc-hand">{v === 'healthy' ? 'Healthy' : 'Sick'}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {page.status === 'sick' && (
        <>
          <fieldset className="pc-field" disabled={submitted}>
            <legend>Symptoms and signs</legend>
            <div className="pc-checks">
              {data.symptomOptions.map((o) => {
                const on = (page.symptoms ?? []).includes(o.id);
                return (
                  <label key={o.id} className={`pc-check ${on ? 'is-on' : ''}`}>
                    <input type="checkbox" checked={on} onChange={() => set({ symptoms: on ? page.symptoms.filter((x) => x !== o.id) : [...(page.symptoms ?? []), o.id] })} />
                    <span>{o.label}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
          <label className="pc-select">
            <span>Likely cause</span>
            <select value={page.cause ?? ''} onChange={(e) => set({ cause: e.target.value || undefined })} disabled={submitted}>
              <option value="">Choose…</option>
              {data.causes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="pc-select">
            <span>Disease or problem</span>
            <select value={page.disease ?? ''} onChange={(e) => set({ disease: e.target.value || undefined })} disabled={submitted}>
              <option value="">Choose…</option>
              {data.diseaseOptions.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </label>
          <fieldset className="pc-field" disabled={submitted}>
            <legend>Match to a client request</legend>
            <div className="pc-reqpick">
              <label className={`pc-reqopt ${!page.request ? 'is-on' : ''}`}>
                <input type="radio" name={`rq-${plant.id}`} checked={!page.request} onChange={() => set({ request: undefined })} /> <span>None</span>
              </label>
              {data.requests.map((q) => (
                <label key={q.id} className={`pc-reqopt ${page.request === q.id ? 'is-on' : ''}`}>
                  <input type="radio" name={`rq-${plant.id}`} checked={page.request === q.id} onChange={() => set({ request: q.id })} />
                  <CharacterBadge id={q.avatar || 'ramon'} expression="neutral" />
                  <span className="pc-hand">{q.from}{taken(q.id) ? ' (moves here)' : ''}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </>
      )}
    </div>
  );
}

/** The summary at the front of the book: every plant examined, and every client. */
function SummaryPage({ data, plants, pages, order, statusOf, onPage }) {
  return (
    <div className="pc-page pc-page--summary">
      <h4>Clinic journal</h4>
      <ol className="pc-summary">
        {order.length === 0 && <li className="pc-muted">No plants examined yet.</li>}
        {order.map((id) => {
          const p = plants.find((x) => x.id === id);
          const done = pageComplete(pages[id]);
          return (
            <li key={id}>
              <button type="button" className="pc-linkbtn" onClick={() => onPage(id)}>{p?.tag ?? id}</button>
              <span className={`pc-chip is-${done ? 'answered' : pages[id]?.status ? 'diagnosing' : 'open'}`}>{done ? 'Complete' : pages[id]?.status ? 'In progress' : 'Not started'}</span>
            </li>
          );
        })}
      </ol>
      <h4>Clients</h4>
      <ul className="pc-summary">
        {data.requests.map((q) => <li key={q.id}><span>{q.from}</span><span className={`pc-chip is-${statusOf(q.id)}`}>{{ open: 'Open', diagnosing: 'Diagnosing', answered: 'Answered' }[statusOf(q.id)]}</span></li>)}
      </ul>
    </div>
  );
}

/**
 * The journal as a book: closed, a small book with a page counter; open, a
 * two-page spread per examined plant (one page at a time on phones), ribbon
 * bookmarks for each plant, arrows that flip the pages, and Submit diagnosis
 * on the last page once every client has a finished page.
 */
export default function Book({ data, plants, pages, order, page, onPage, onChange, open, onOpen, submitted, onSubmit, canSubmit, missing, statusOf, single, flipKey }) {
  const list = bookPages(order, single);
  const at = Math.max(0, list.indexOf(page));
  const key = list[at] ?? 'summary';
  const [plantId, side] = key.includes(':') ? key.split(':') : [key, null];
  const plant = plants.find((p) => p.id === plantId) ?? null;
  const pg = plant ? pages[plant.id] ?? {} : null;
  const set = (patch) => onChange(plant.id, { ...pg, ...patch });
  const last = at === list.length - 1;

  if (!open) {
    return (
      <button type="button" className="pc-book-closed" onClick={() => onOpen(true)} data-tour="book" aria-label={`Open the journal book (${order.length} plant page${order.length === 1 ? '' : 's'})`}>
        <span className="pc-book-closed__cover"><Sprout /></span>
        <span className="pc-book-closed__count">{order.length}</span>
        <span className="pc-book-closed__label">Journal</span>
      </button>
    );
  }
  return (
    <section className={`pc-book ${single ? 'is-single' : ''}`} aria-label="Journal book" data-tour="book">
      <div className="pc-book__bar">
        <Sprout />
        <strong>Journal</strong>
        <button type="button" className="pc-iconbtn pc-book__close" onClick={() => onOpen(false)} aria-label="Close the book"><Icon name="chevron-down" size={18} /></button>
      </div>
      <nav className="pc-book__tabs" aria-label="Bookmarks">
        <button type="button" className={`pc-ribbon ${plantId === 'summary' ? 'is-on' : ''}`} onClick={() => onPage('summary')} aria-current={plantId === 'summary' ? 'page' : undefined}>
          <Icon name="list" size={14} /><span className="sr-only">Summary</span>
        </button>
        {order.map((id) => {
          const p = plants.find((x) => x.id === id);
          return (
            <button key={id} type="button" className={`pc-ribbon ${plantId === id ? 'is-on' : ''} ${pageComplete(pages[id]) ? 'is-done' : ''}`} onClick={() => onPage(single ? `${id}:L` : id)} aria-current={plantId === id ? 'page' : undefined} aria-label={`${p?.tag}${pageComplete(pages[id]) ? ', complete' : ''}`}>
              <PottedPlant crop={p?.crop} look={p?.art.look} className="pc-ribbon__pic" />
              {pageComplete(pages[id]) && <Icon name="check" size={12} className="pc-ribbon__check" />}
            </button>
          );
        })}
      </nav>
      <div className="pc-book__spread" key={`${key}-${flipKey}`}>
        <span className="pc-book__spine" aria-hidden="true" />
        <span className="pc-book__ribbon" aria-hidden="true" />
        {!plant && <SummaryPage data={data} plants={plants} pages={pages} order={order} statusOf={statusOf} onPage={(id) => onPage(single ? `${id}:L` : id)} />}
        {plant && (!single || side === 'L') && <NotesPage plant={plant} page={pg} />}
        {plant && (!single || side === 'R') && <FormPage data={data} plant={plant} page={pg} pages={pages} set={set} submitted={submitted} />}
      </div>
      <div className="pc-book__nav">
        <button type="button" className="pc-iconbtn" onClick={() => onPage(list[at - 1])} disabled={at === 0} aria-label="Previous page"><Icon name="chevron-left" size={20} /></button>
        <span className="pc-book__count">Page {at + 1} of {list.length}</span>
        <button type="button" className="pc-iconbtn" onClick={() => onPage(list[at + 1])} disabled={last} aria-label="Next page"><Icon name="chevron-right" size={20} /></button>
      </div>
      {!submitted && (last || key === 'summary') && (
        <div className="pc-book__submit" data-tour="journal-foot">
          <p className="pc-muted" aria-live="polite">{canSubmit ? 'Every client has a finished page. Ready to submit!' : missing}</p>
          <button type="button" className="pc-submit" onClick={onSubmit} disabled={!canSubmit}><Icon name="check" size={18} /> Submit diagnosis</button>
        </div>
      )}
    </section>
  );
}
