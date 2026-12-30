import Icon from '../../common/Icon.jsx';
import { CARD_ROWS, catLabel } from '../../../utils/pestId.js';
import { useEditMarks, useEditMode } from '../edit/editMode.js';
import { groupOf, slotsOf } from './labText.js';
import { OptionPic, Silhouette, SlotIcon } from './pestPics.jsx';

/**
 * The Field Card. On top, the SLOTS: one per body part the level's key asks
 * about (legs, wings, mouth, body covering…), each with its icon. A slot
 * lights up when that part is found on the photo, and the silhouette fills
 * in. Below, "More facts": other parts found, and facts that cannot be
 * pointed at on a photo (damage, habitat…) as "Read it" chips.
 */
export function FieldCard({ data, specimen, found, onChip, busy, needCat, lit, revealedCount }) {
  const ed = useEditMarks();
  const at = `specimens.${specimen.id}.features`;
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
  const facts = (got) => got.filter((f) => f.title || f.text || !f.pid.startsWith('@')).map((f) => (
    <span key={f.pid} className="pid-fieldcard__fact"><b {...ed(`${at}.${f.pid}.title`)}>{f.title}.</b> <span {...ed(`${at}.${f.pid}.text`)}>{f.text}</span></span>
  ));
  const chipButton = (chip) => (
    <button type="button" className="pid-chipbtn" onClick={() => onChip(chip.id)} disabled={busy} data-tour="chip" data-own-sound>
      <Icon name="eye" size={14} /> Read it <small>{nextFree ? 'free' : `−${data.revealPenalty}`}</small>
    </button>
  );
  return (
    <div className="pid-fieldcard" data-tour="fieldcard">
      {slots.length > 0 && (
        <div className="pid-fieldcard__top">
          <Silhouette group={group} share={slots.length ? litCount / slots.length : 0} />
          <p><strong>{litCount} of {slots.length}</strong> key parts found<span>Tap each part on the photo.</span></p>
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
                  {facts(got)}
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
                    {facts(got)}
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
 * part just found, then its question. A question whose part is not found yet is
 * not shown: the panel only says which part to find next. Big picture answers, the reason when a
 * branch is wrong, the stamp at the end, then the species cards. "Your path"
 * (collapsed) lists every answer so far.
 */
export function KeyPanel({ data, specimen, state, foundCats, onAnswer, onBack, onSpecies, busy, just = null, onPhoto = null }) {
  const ed = useEditMarks();
  const view = useEditMode()?.view;
  const mine = `specimens.${specimen.id}`;
  const key = data.key;
  const group = groupOf(data, specimen);
  const k = state?.key ?? {};
  const path = k.path ?? [];
  const at = k.done || k.shown ? null : (k.at ?? key.start);
  const node = at ? key.nodes[at] : null;
  const locked = Boolean(node?.needs) && !foundCats.includes(node.needs);
  const sp = state?.species ?? {};
  const keyOver = Boolean(k.done || k.shown);
  const shownPath = k.shown ? (k.shownPath ?? path) : path;
  const needLabel = node?.needs ? catLabel(node.needs, group).toLowerCase() : '';
  const now = keyOver ? 'result' : locked ? 'look' : 'answer';
  const resultOf = (n, o) => (o?.result ? key.results[o.result]?.label : null);
  return (
    <div className="pid-key" data-tour="key">
      {just && !keyOver && (
        <p className="pid-just" role="status" data-just>
          <Icon name="check-circle" size={18} /> <span><b>{just.title}.</b> {just.text}{just.free === false && just.cost ? <small> (−{just.cost})</small> : null}</span>
        </p>
      )}
      {key.note && <p className="pid-key__note"><Icon name="info" size={14} /> <span {...ed('key.note')}>{key.note}</span></p>}
      <KeyStrip now={now} />
      {node && (
        <section className={`pid-key__now ${state?.wrong ? 'is-wrong' : ''}`} key={at} aria-live="polite">
          <h4 tabIndex={-1} data-autofocus data-question><span className="pid-key__n">{path.length + 1}</span> {locked ? `Next, find the ${needLabel}` : <span {...ed(`key.nodes.${at}.q`)}>{node.q}</span>}</h4>
          {locked ? (
            <div className="pid-lock" data-tour="lock">
              <span className="pid-lock__icon"><SlotIcon cat={node.needs} group={group} size={30} /></span>
              <div className="pid-lock__text">
                <p className="pid-lock__how">The next question is about the {needLabel}. Tap {node.needs === 'wings' ? 'the body where wings grow' : 'that part'} on the photo and the question opens. Stuck? Press Show me.</p>
              </div>
            </div>
          ) : state?.wrong ? (
            <div className="pid-wrong" role="alert">
              <p><Icon name="x-circle" size={16} /> <strong>Not this one.</strong> <span {...ed(`key.nodes.${at}.options.${state.wrong.option}.whyNot`)}>{state.wrong.whyNot}</span></p>
              <p className="pid-muted">{state.wrong.triesLeft} {state.wrong.triesLeft === 1 ? 'try' : 'tries'} left · −{data.tryPenalty} points</p>
              <button type="button" className="pid-btn" onClick={onBack} data-autofocus><Icon name="arrow-left" size={16} /> Try again</button>
            </div>
          ) : (
            <div className={`pid-key__options ${node.options.some((o) => o.pic) ? 'has-pics' : ''}`} role="group" aria-label={node.q}>
              {node.options.map((o) => (
                <button key={o.id} type="button" className="pid-keyopt" onClick={() => onAnswer(at, o.id)} disabled={busy} data-tour="key-option" data-own-sound>
                  {o.pic ? <OptionPic pic={o.pic} /> : <Icon name={o.result ? 'target' : 'arrow-right'} size={18} />}
                  <span {...ed(`key.nodes.${at}.options.${o.id}.label`)}>{o.label}</span>
                </button>
              ))}
            </div>
          )}
        </section>
      )}
      {keyOver && (
        <div className={`pid-result ${k.done ? 'is-right' : 'is-shown'}`}>
          <span className="pid-stamp" aria-hidden="true">{k.done ? 'Keyed out!' : 'Answer shown'}</span>
          <p><strong {...ed(view === 'key' ? `key.results.${k.result}.label` : `${mine}.answer.kind`)}>{k.resultLabel}</strong>{key.results[k.result]?.note ? <> · <span {...ed(`key.results.${k.result}.note`)}>{key.results[k.result].note}</span></> : ''}</p>
        </div>
      )}
      {keyOver && data.species && (
        <section className="pid-species" data-tour="species">
          <h4><span className="pid-key__n">✓</span> Which pest is it? Use the damage and habitat on the Field Card.</h4>
          {sp.done || sp.shown ? (
            <div className={`pid-result ${sp.done ? 'is-right' : 'is-shown'}`}>
              <span className="pid-stamp" aria-hidden="true">{sp.done ? 'Named!' : 'Answer shown'}</span>
              <p><strong {...ed(`${mine}.answer.species`)}>{sp.label}</strong></p>
            </div>
          ) : (
            <>
              {sp.wrong && <p className="pid-wrong" role="alert"><Icon name="x-circle" size={16} /> {sp.wrong.whyNot} <span className="pid-muted">({sp.wrong.triesLeft} {sp.wrong.triesLeft === 1 ? 'try' : 'tries'} left)</span></p>}
              <div className="pid-speciescards">
                {specimen.speciesChoices.map((id, n) => {
                  const o = data.speciesOptions.find((x) => x.id === id);
                  const gone = (sp.tried ?? []).includes(id);
                  return (
                    <button key={id} type="button" className="pid-speciescard" onClick={() => onSpecies(id)} disabled={busy || gone} data-own-sound {...(view === 'names' ? {} : ed(`${mine}.speciesChoices.${n}`))}>
                      <strong {...(view === 'names' ? ed(`speciesOptions.${id}.label`) : {})}>{o?.label ?? id}</strong>
                      {o?.note && <small {...(view === 'names' ? ed(`speciesOptions.${id}.note`) : {})}>{o.note}</small>}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </section>
      )}
      {onPhoto && <button type="button" className="pid-btn pid-tophoto" onClick={onPhoto} data-tophoto><Icon name="arrow-left" size={16} /> Back to the photo</button>}
      {state?.why && (keyOver && (!data.species || sp.done || sp.shown)) && (
        <div className="pid-why">
          <p {...ed(`${mine}.why`)}><strong>Why?</strong> {state.why}</p>
          {state.tip && <p className="pid-tip" {...ed(`${mine}.tip`)}><Icon name="lightbulb" size={14} /> {state.tip}</p>}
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
