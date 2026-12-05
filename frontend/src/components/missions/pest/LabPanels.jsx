import Icon from '../../common/Icon.jsx';
import { CARD_ROWS, catLabel } from '../../../utils/pestId.js';
import { groupOf, slotsOf } from './labText.js';
import { OptionPic, Silhouette, SlotIcon } from './pestPics.jsx';

/**
 * The Field Card. On top, the SLOTS: one per body part the level's key asks
 * about (legs, wings, mouth, body covering…), each with its icon. A slot
 * lights up when that part is found on the photo, and the silhouette fills
 * in. Below, "More facts": other parts found, and facts that cannot be
 * pointed at on a photo (damage, habitat…) as "Read it" chips.
 */
export function FieldCard({ data, specimen, found, onChip, busy, look, needCat, lit, revealedCount }) {
  const group = groupOf(data, specimen);
  const slots = slotsOf(data);
  const byCat = {};
  for (const [pid, f] of Object.entries(found ?? {})) (byCat[f.cat] ??= []).push({ pid, ...f });
  const chips = specimen.chips ?? [];
  const nextFree = data.revealPenalty === 0 || revealedCount < data.freeReveals;
  const chipFor = (cat) => chips.find((c) => c.cat === cat && !found?.[c.id]);
  const order = CARD_ROWS[group === 'vertebrate' ? 'vertebrate' : 'arthropod'] ?? [];
  const moreCats = [...new Set([...Object.keys(byCat), ...chips.filter((c) => !found?.[c.id]).map((c) => c.cat)])]
    .filter((c) => !slots.includes(c))
    .sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99));
  const litCount = slots.filter((c) => byCat[c]?.length).length;
  const chipButton = (chip) => (
    <button type="button" className={`pid-chipbtn ${look?.id === chip.id ? 'is-look' : ''}`} onClick={() => onChip(chip.id)} disabled={busy} data-tour="chip" data-own-sound>
      <Icon name="eye" size={14} /> Read it <small>{nextFree ? 'free' : `−${data.revealPenalty}`}</small>
    </button>
  );
  return (
    <div className="pid-fieldcard" data-tour="fieldcard">
      {slots.length > 0 && (
        <div className="pid-fieldcard__top">
          <Silhouette group={group} share={slots.length ? litCount / slots.length : 0} />
          <p><strong>{litCount} of {slots.length}</strong> parts found<span>Find each part on the photo.</span></p>
        </div>
      )}
      {slots.length > 0 && (
        <ul className="pid-slots" aria-label="Parts the key asks about">
          {slots.map((cat) => {
            const got = byCat[cat] ?? [];
            const chip = chipFor(cat);
            const label = catLabel(cat, group);
            return (
              <li key={cat} className={`pid-slot ${got.length ? 'is-found' : ''} ${needCat === cat && !got.length ? 'is-need' : ''} ${lit?.cat === cat ? 'is-lit' : ''}`} data-slot={cat}>
                <span className="pid-slot__icon" key={lit?.cat === cat ? lit.key : 'icon'}><SlotIcon cat={cat} group={group} /></span>
                <span className="pid-slot__body">
                  <strong>{label}{got.length ? <Icon name="check" size={14} className="pid-slot__tick" /> : null}</strong>
                  {got.map((f) => <span key={f.pid} className="pid-fieldcard__fact"><b>{f.title}.</b> {f.text}</span>)}
                  {!got.length && !chip && <span className="pid-muted">Not found yet.</span>}
                  {!got.length && chip && chipButton(chip)}
                </span>
                <span className="visually-hidden">{got.length ? 'found' : 'not found yet'}</span>
              </li>
            );
          })}
        </ul>
      )}
      {moreCats.length > 0 && (
        <>
          <h4 className="pid-fieldcard__more-h">More facts</h4>
          <ul className="pid-fieldcard__more">
            {moreCats.map((cat) => {
              const got = byCat[cat] ?? [];
              const chip = chipFor(cat);
              return (
                <li key={cat} className={got.length ? 'is-found' : ''}>
                  <span className="pid-slot__icon is-small"><SlotIcon cat={cat} group={group} size={18} /></span>
                  <span className="pid-slot__body">
                    <strong>{catLabel(cat, group)}</strong>
                    {got.map((f) => <span key={f.pid} className="pid-fieldcard__fact"><b>{f.title}.</b> {f.text}</span>)}
                    {!got.length && chip && chipButton(chip)}
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}

/** The three steps of one question: Look (find the part), Answer, Result. */
function KeyStrip({ now }) {
  const steps = [['look', 'Look'], ['answer', 'Answer'], ['result', 'Result']];
  const at = steps.findIndex(([id]) => id === now);
  return (
    <ol className="pid-keystrip" aria-label="Steps of the key">
      {steps.map(([id, label], i) => (
        <li key={id} className={i < at ? 'is-done' : i === at ? 'is-now' : ''} aria-current={i === at ? 'step' : undefined}>
          <span className="pid-keystrip__n" aria-hidden="true">{i < at || (id === 'result' && now === 'result') ? <Icon name="check" size={12} /> : i + 1}</span>
          {label}
        </li>
      ))}
    </ol>
  );
}

/**
 * The identification key for one specimen, one question at a time: the
 * current question (locked until the part it needs is on the Field Card, with
 * "Go find" and "Show me where"), big picture answers, the reason when a
 * branch is wrong, the stamp at the end, then the species cards. "Your path"
 * (collapsed) lists every answer so far.
 */
export function KeyPanel({ data, specimen, state, foundCats, onAnswer, onBack, onSpecies, onGoFind, onShowMe, busy, looksLeft, isDemo }) {
  const key = data.key;
  const group = groupOf(data, specimen);
  const k = state?.key ?? {};
  const path = k.path ?? [];
  const at = k.done || k.shown ? null : (k.at ?? key.start);
  const node = at ? key.nodes[at] : null;
  const locked = Boolean(node?.needs) && !foundCats.includes(node.needs);
  const removed = state?.removed?.[at] ?? [];
  const sp = state?.species ?? {};
  const keyOver = Boolean(k.done || k.shown);
  const shownPath = k.shown ? (k.shownPath ?? path) : path;
  const needLabel = node?.needs ? catLabel(node.needs, group).toLowerCase() : '';
  const now = keyOver ? 'result' : locked ? 'look' : 'answer';
  const resultOf = (n, o) => (o?.result ? key.results[o.result]?.label : null);
  return (
    <div className="pid-key" data-tour="key">
      <p className="pid-key__promise">Look closely at the photo to answer each question.</p>
      {key.note && <p className="pid-key__note"><Icon name="info" size={14} /> {key.note}</p>}
      <KeyStrip now={now} />
      {node && (
        <section className={`pid-key__now ${state?.wrong ? 'is-wrong' : ''}`} key={at} aria-live="polite">
          <h4><span className="pid-key__n">{path.length + 1}</span> {node.q}</h4>
          {locked ? (
            <div className="pid-lock" data-tour="lock">
              <span className="pid-lock__icon"><SlotIcon cat={node.needs} group={group} size={30} /></span>
              <div className="pid-lock__text">
                <p className="pid-lock__title"><Icon name="lock" size={14} /> Find the {needLabel} first.</p>
                <p className="pid-lock__count">0 of 1 found</p>
              </div>
              <button type="button" className="pid-btn is-primary pid-gofind" onClick={onGoFind} disabled={busy} data-tour="gofind" data-own-sound>
                <Icon name="search" size={18} /> Go find the {needLabel}
              </button>
              {onShowMe && (
                <button type="button" className="pid-linkbtn pid-showme" onClick={onShowMe} disabled={busy || looksLeft <= 0} aria-label={`Show me where: a ring on the part${isDemo ? '' : ` (${looksLeft} left, ${data.lookPenalty} points each)`}`}>
                  <Icon name="eye" size={14} /> Show me where {!isDemo && <small>−{data.lookPenalty} pts · {looksLeft} left</small>}
                </button>
              )}
            </div>
          ) : state?.wrong ? (
            <div className="pid-wrong" role="alert">
              <p><Icon name="x-circle" size={16} /> <strong>Not this one.</strong> {state.wrong.whyNot}</p>
              <p className="pid-muted">{state.wrong.triesLeft} {state.wrong.triesLeft === 1 ? 'try' : 'tries'} left · −{data.tryPenalty} points</p>
              <button type="button" className="pid-btn" onClick={onBack} data-autofocus><Icon name="arrow-left" size={16} /> Try again</button>
            </div>
          ) : (
            <div className={`pid-key__options ${node.options.some((o) => o.pic) ? 'has-pics' : ''}`} role="group" aria-label={node.q}>
              {node.options.map((o) => (
                <button key={o.id} type="button" className="pid-keyopt" onClick={() => onAnswer(at, o.id)} disabled={busy || removed.includes(o.id)} data-tour="key-option" data-own-sound>
                  {o.pic ? <OptionPic pic={o.pic} /> : <Icon name={o.result ? 'target' : 'arrow-right'} size={18} />}
                  <span>{o.label}</span>
                </button>
              ))}
            </div>
          )}
        </section>
      )}
      {keyOver && (
        <div className={`pid-result ${k.done ? 'is-right' : 'is-shown'}`}>
          <span className="pid-stamp" aria-hidden="true">{k.done ? 'Keyed out!' : 'Answer shown'}</span>
          <p><strong>{k.resultLabel}</strong>{key.results[k.result]?.note ? ` · ${key.results[k.result].note}` : ''}</p>
        </div>
      )}
      {keyOver && data.species && (
        <section className="pid-species" data-tour="species">
          <h4><span className="pid-key__n">✓</span> Which pest is it? Use the damage and habitat on the Field Card.</h4>
          {sp.done || sp.shown ? (
            <div className={`pid-result ${sp.done ? 'is-right' : 'is-shown'}`}>
              <span className="pid-stamp" aria-hidden="true">{sp.done ? 'Named!' : 'Answer shown'}</span>
              <p><strong>{sp.label}</strong></p>
            </div>
          ) : (
            <>
              {sp.wrong && <p className="pid-wrong" role="alert"><Icon name="x-circle" size={16} /> {sp.wrong.whyNot} <span className="pid-muted">({sp.wrong.triesLeft} {sp.wrong.triesLeft === 1 ? 'try' : 'tries'} left)</span></p>}
              <div className="pid-speciescards">
                {specimen.speciesChoices.map((id) => {
                  const o = data.speciesOptions.find((x) => x.id === id);
                  const gone = (sp.removed ?? []).includes(id) || (sp.tried ?? []).includes(id);
                  return (
                    <button key={id} type="button" className="pid-speciescard" onClick={() => onSpecies(id)} disabled={busy || gone} data-own-sound>
                      <strong>{o?.label ?? id}</strong>
                      {o?.note && <small>{o.note}</small>}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </section>
      )}
      {state?.why && (keyOver && (!data.species || sp.done || sp.shown)) && (
        <div className="pid-why">
          <p><strong>Why?</strong> {state.why}</p>
          {state.tip && <p className="pid-tip"><Icon name="lightbulb" size={14} /> {state.tip}</p>}
        </div>
      )}
      {shownPath.length > 0 && (
        <details className="pid-keypath">
          <summary>Your path <span className="pid-count">{shownPath.length}</span></summary>
          <ol>
            {shownPath.map((p, i) => {
              const n = key.nodes[p.node];
              const o = n?.options.find((x) => x.id === p.option);
              const res = resultOf(n, o);
              return (
                <li key={`${p.node}-${i}`}>
                  <span className="pid-keypath__q">{n?.q}</span>
                  <span className="pid-keypath__a"><Icon name="check" size={12} /> {o?.label}{res ? `: ${res}` : ''}</span>
                </li>
              );
            })}
          </ol>
        </details>
      )}
    </div>
  );
}
