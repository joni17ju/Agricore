import { useMemo } from 'react';
import Icon from '../../common/Icon.jsx';
import { CARD_ROWS, catLabel } from '../../../utils/pestId.js';

/**
 * The Field Card: a checklist that fills in as features are found (one row
 * per body part or fact). Facts that cannot be pointed at on the photo
 * (life cycle, damage, habitat...) are caption chips: tap to read them.
 */
export function FieldCard({ data, specimen, found, onChip, busy, look, revealedCount }) {
  const rows = specimen.rows ?? CARD_ROWS[specimen.card] ?? CARD_ROWS.arthropod;
  const byCat = {};
  for (const [pid, f] of Object.entries(found ?? {})) (byCat[f.cat] ??= []).push({ pid, ...f });
  const chips = specimen.chips ?? [];
  const nextFree = data.revealPenalty === 0 || revealedCount < data.freeReveals;
  const extra = Object.keys(byCat).filter((c) => !rows.includes(c));
  return (
    <ul className="pid-fieldcard" data-tour="fieldcard">
      {[...rows, ...extra].map((cat) => {
        const got = byCat[cat] ?? [];
        const chip = chips.find((c) => c.cat === cat && !found?.[c.id]);
        return (
          <li key={cat} className={got.length ? 'is-found' : ''}>
            <span className="pid-fieldcard__tick" aria-hidden="true">{got.length ? <Icon name="check" size={14} /> : null}</span>
            <span className="pid-fieldcard__body">
              <strong>{catLabel(cat, specimen.card)}</strong>
              {got.map((f) => <span key={f.pid} className="pid-fieldcard__fact"><b>{f.title}.</b> {f.text}</span>)}
              {!got.length && !chip && <span className="pid-muted">Find it with the lens.</span>}
              {chip && (
                <button type="button" className={`pid-chipbtn ${look?.id === chip.id ? 'is-look' : ''}`} onClick={() => onChip(chip.id)} disabled={busy} data-tour="chip" data-own-sound>
                  <Icon name="eye" size={14} /> Read it <small>{nextFree ? 'free' : `−${data.revealPenalty}`}</small>
                </button>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** A small diagram of the whole key: questions as dots, answers as leaves; the student's path lights up. */
function KeyTree({ keyData, path, at, result }) {
  const layout = useMemo(() => {
    const nodes = [];
    const edges = [];
    let leaf = 0;
    const place = (id, depth) => {
      const n = keyData.nodes[id];
      const kids = (n?.options ?? []).map((o) => {
        if (o.next) return { ...place(o.next, depth + 1), via: o.id };
        const x = leaf;
        leaf += 1;
        const node = { id: `${id}:${o.id}`, x, depth: depth + 1, result: o.result, via: o.id };
        nodes.push(node);
        return node;
      });
      const x = kids.length ? kids.reduce((s, k) => s + k.x, 0) / kids.length : leaf++;
      const me = { id, x, depth, question: true };
      nodes.push(me);
      for (const k of kids) edges.push({ from: me, to: k, via: k.via });
      return me;
    };
    if (keyData.start) place(keyData.start, 0);
    const maxDepth = Math.max(1, ...nodes.map((n) => n.depth));
    return { nodes, edges, width: Math.max(1, leaf), maxDepth };
  }, [keyData]);
  const taken = new Set(path.map((p) => `${p.node}>${p.option}`));
  const W = Math.max(160, layout.width * 34);
  const H = layout.maxDepth * 34 + 20;
  const px = (n) => 17 + n.x * ((W - 34) / Math.max(1, layout.width - 1));
  const py = (n) => 12 + n.depth * 34;
  return (
    <svg className="pid-keytree" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`The key: ${path.length} question${path.length === 1 ? '' : 's'} answered${result ? `, ended at ${result}` : ''}.`}>
      {layout.edges.map((e) => {
        const on = taken.has(`${e.from.id}>${e.via}`);
        return <line key={`${e.from.id}-${e.via}`} x1={px(e.from)} y1={py(e.from)} x2={px(e.to)} y2={py(e.to)} className={on ? 'is-on' : ''} />;
      })}
      {layout.nodes.map((n) => {
        const on = n.question ? (path.some((p) => p.node === n.id) || n.id === at) : result && taken.has(n.id.replace(':', '>'));
        return n.question
          ? <circle key={n.id} cx={px(n)} cy={py(n)} r={n.id === at ? 8 : 6} className={`q ${on ? 'is-on' : ''} ${n.id === at ? 'is-at' : ''}`} />
          : <rect key={n.id} x={px(n) - 6} y={py(n) - 6} width="12" height="12" rx="3" className={`r ${on ? 'is-on' : ''}`} />;
      })}
    </svg>
  );
}

/**
 * The identification key for one specimen: the path so far, the current
 * question (locked until the feature it needs is on the Field Card), the
 * reason when a branch is wrong, the stamp at the end, then the species cards.
 */
export function KeyPanel({ data, specimen, state, foundCats, onAnswer, onBack, onSpecies, onLook, busy, looksLeft }) {
  const key = data.key;
  const k = state?.key ?? {};
  const path = k.path ?? [];
  const at = k.done || k.shown ? null : (k.at ?? key.start);
  const node = at ? key.nodes[at] : null;
  const locked = node?.needs && !foundCats.includes(node.needs);
  const removed = state?.removed?.[at] ?? [];
  const sp = state?.species ?? {};
  const keyOver = k.done || k.shown;
  const shownPath = k.shown ? (k.shownPath ?? path) : path;
  return (
    <div className="pid-key" data-tour="key">
      <KeyTree keyData={key} path={shownPath} at={at} result={k.result ?? null} />
      <ol className="pid-key__path">
        {shownPath.map((p, i) => {
          const n = key.nodes[p.node];
          const o = n?.options.find((x) => x.id === p.option);
          return (
            <li key={`${p.node}-${i}`} className="pid-key__step">
              <span className="pid-key__q">{n?.q}</span>
              <span className="pid-key__a"><Icon name="check" size={14} /> {o?.label}</span>
            </li>
          );
        })}
      </ol>
      {node && (
        <section className={`pid-key__now ${state?.wrong ? 'is-wrong' : ''}`} key={at} aria-live="polite">
          <h4><span className="pid-key__n">{path.length + 1}</span> {node.q}</h4>
          {locked ? (
            <div className="pid-lock" data-tour="lock">
              <Icon name="lock" size={18} />
              <p>{node.lock || `Find the ${catLabel(node.needs, specimen.card).toLowerCase()} first: zoom in on the photo.`}</p>
              {onLook && <button type="button" className="pid-linkbtn" onClick={onLook} disabled={busy || looksLeft <= 0}>Look again ({looksLeft} left)</button>}
            </div>
          ) : state?.wrong ? (
            <div className="pid-wrong" role="alert">
              <p><Icon name="x-circle" size={16} /> <strong>Not this branch.</strong> {state.wrong.whyNot}</p>
              <p className="pid-muted">{state.wrong.triesLeft} {state.wrong.triesLeft === 1 ? 'try' : 'tries'} left · −{data.tryPenalty} points</p>
              <button type="button" className="pid-btn" onClick={onBack} data-autofocus><Icon name="arrow-left" size={16} /> Go back a step</button>
            </div>
          ) : (
            <div className="pid-key__options" role="group" aria-label={node.q}>
              {node.options.map((o) => (
                <button key={o.id} type="button" className="pid-keyopt" onClick={() => onAnswer(at, o.id)} disabled={busy || removed.includes(o.id)} data-tour="key-option" data-own-sound>
                  <Icon name={o.result ? 'target' : 'arrow-right'} size={16} />
                  <span>{o.label}</span>
                </button>
              ))}
            </div>
          )}
        </section>
      )}
      {keyOver && (
        <div className={`pid-result ${k.done ? 'is-right' : 'is-shown'}`}>
          <span className="pid-stamp" aria-hidden="true">{k.done ? 'KEYED OUT' : 'ANSWER SHOWN'}</span>
          <p><strong>{k.resultLabel}</strong>{key.results[k.result]?.note ? ` · ${key.results[k.result].note}` : ''}</p>
        </div>
      )}
      {keyOver && data.species && (
        <section className="pid-species" data-tour="species">
          <h4><span className="pid-key__n">✓</span> Which pest is it? Use the damage and habitat on the Field Card.</h4>
          {sp.done || sp.shown ? (
            <div className={`pid-result ${sp.done ? 'is-right' : 'is-shown'}`}>
              <span className="pid-stamp" aria-hidden="true">{sp.done ? 'IDENTIFIED' : 'ANSWER SHOWN'}</span>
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
    </div>
  );
}
