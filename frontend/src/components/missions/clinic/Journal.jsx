import Icon from '../../common/Icon.jsx';
import { CharacterBadge } from '../scenario/Characters.jsx';
import { PottedPlant } from './clinicArt.jsx';

const TOOL_LABEL = { scope: 'Closer Inspection', smell: 'Smell', touch: 'Touch', underside: 'Underside', roots: 'Roots', microscope: 'Microscope', compare: 'Compare' };

/** Whether a page that answers a client is complete (what the server also requires). */
export const pageDone = (page) => Boolean(page?.status && page?.cause && page?.disease);

/**
 * The journal: a notebook page per examined plant with the pinned clues, a
 * Healthy or Sick call, the symptoms, the likely cause, the disease, and
 * which client's plant it is. Tabs flip the pages.
 */
export default function Journal({ data, plants, pages, order, current, onPage, onChange, submitted, onSubmit, canSubmit, missing, flipKey }) {
  const plant = plants.find((p) => p.id === current) ?? null;
  const page = plant ? pages[plant.id] ?? {} : null;
  const set = (patch) => onChange(plant.id, { ...page, ...patch });
  const taken = (reqId) => Object.entries(pages).some(([id, pg]) => id !== plant?.id && pg?.request === reqId);
  const at = order.indexOf(current);
  return (
    <section className="pc-journal" aria-label="Journal" data-tour="journal">
      <header className="pc-journal__head">
        <h2><Icon name="book" size={18} /> Journal</h2>
        <div className="pc-journal__tabs" role="tablist" aria-label="Journal pages">
          {order.map((id, i) => {
            const p = plants.find((x) => x.id === id);
            const done = pageDone(pages[id]) || pages[id]?.status === 'healthy';
            return (
              <button key={id} type="button" role="tab" aria-selected={id === current} className={`pc-tab ${id === current ? 'is-on' : ''} ${done ? 'is-done' : ''}`} onClick={() => onPage(id)}>
                {i + 1}<span className="sr-only">: {p?.tag}{done ? ', filled' : ''}</span>
              </button>
            );
          })}
        </div>
      </header>

      {!plant && <p className="pc-journal__empty">Examine a plant with a tool to start its page.</p>}
      {plant && (
        <div key={`${plant.id}-${flipKey}`} className="pc-page" role="tabpanel" aria-label={`Page for ${plant.tag}`}>
          <div className="pc-page__title">
            <PottedPlant crop={plant.crop} look={plant.art.look} spots={plant.art.spots} className="pc-page__pic" />
            <div>
              <strong>{plant.tag}</strong>
              <small>Page {at + 1} of {order.length}</small>
            </div>
            <div className="pc-page__flip">
              <button type="button" className="pc-iconbtn" onClick={() => onPage(order[at - 1])} disabled={at <= 0} aria-label="Previous page"><Icon name="chevron-left" size={18} /></button>
              <button type="button" className="pc-iconbtn" onClick={() => onPage(order[at + 1])} disabled={at >= order.length - 1} aria-label="Next page"><Icon name="chevron-right" size={18} /></button>
            </div>
            {submitted && <span className="pc-stamp" aria-hidden="true">SENT</span>}
          </div>

          <fieldset className="pc-field" disabled={submitted}>
            <legend>Clues</legend>
            {(page.clues ?? []).length ? (
              <ul className="pc-clues">{page.clues.map((c, i) => <li key={i}><span className="pc-clues__tool">{TOOL_LABEL[c.tool] ?? c.tool}</span> {c.text}</li>)}</ul>
            ) : <p className="pc-muted">Use a tool, then “Add to journal” to pin its clue here.</p>}
            {(page.marks ?? []).length > 0 && <p className="pc-muted"><Icon name="target" size={14} /> {page.marks.length} red circle{page.marks.length === 1 ? '' : 's'} marked with the zoom scope.</p>}
          </fieldset>

          <fieldset className="pc-field" disabled={submitted} data-tour="journal-status">
            <legend>Is the plant healthy or sick?</legend>
            <div className="pc-seg" role="radiogroup">
              {['healthy', 'sick'].map((v) => (
                <label key={v} className={`pc-seg__opt ${page.status === v ? 'is-on' : ''}`}>
                  <input type="radio" name={`st-${plant.id}`} value={v} checked={page.status === v} onChange={() => set(v === 'healthy' ? { status: v, cause: undefined, disease: 'none', symptoms: [], request: page.request ? undefined : page.request } : { status: v, disease: page.disease === 'none' ? undefined : page.disease })} />
                  <Icon name={v === 'healthy' ? 'check-circle' : 'alert'} size={16} /> {v === 'healthy' ? 'Healthy' : 'Sick'}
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
                        {o.label}
                      </label>
                    );
                  })}
                </div>
              </fieldset>
              <div className="pc-row">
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
              </div>
              <fieldset className="pc-field" disabled={submitted}>
                <legend>Match to a client request</legend>
                <div className="pc-reqpick">
                  <label className={`pc-reqopt ${!page.request ? 'is-on' : ''}`}>
                    <input type="radio" name={`rq-${plant.id}`} checked={!page.request} onChange={() => set({ request: undefined })} /> None
                  </label>
                  {data.requests.map((q, i) => (
                    <label key={q.id} className={`pc-reqopt ${page.request === q.id ? 'is-on' : ''} ${taken(q.id) ? 'is-taken' : ''}`}>
                      <input type="radio" name={`rq-${plant.id}`} checked={page.request === q.id} onChange={() => set({ request: q.id })} />
                      <CharacterBadge id={q.avatar || 'ramon'} expression="neutral" />
                      <span>Request {i + 1}: {q.from}{taken(q.id) ? ' (on another page: it will move here)' : ''}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </>
          )}
        </div>
      )}

      <footer className="pc-journal__foot" data-tour="journal-foot">
        {!submitted && (
          <>
            <p className="pc-muted" aria-live="polite">{canSubmit ? 'Every client has a finished page. Ready to submit!' : missing}</p>
            <button type="button" className="pc-submit" onClick={onSubmit} disabled={!canSubmit}>
              <Icon name="check" size={18} /> Submit diagnosis
            </button>
          </>
        )}
      </footer>
    </section>
  );
}
