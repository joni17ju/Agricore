import { useEffect, useRef, useState } from 'react';
import Icon from '../../common/Icon.jsx';
import GreenField from './GreenField.jsx';
import { Plant, TrayIcon } from './pestArt.jsx';
import { useEditMarks } from '../edit/editMode.js';
import { pestPhotoSrc } from './photoSrc.js';

/** A real photo cropped into a circle around its focus point. */
export function Medallion({ photo, label, className = '', mark = undefined }) {
  const src = pestPhotoSrc(photo, true);
  if (!src) return <span className={`pid-medal ${className}`} aria-hidden="true"><Icon name="bug" size={22} /></span>;
  const [fx, fy] = photo.focus ?? [50, 50];
  return (
    <span className={`pid-medal ${className}`} {...mark}>
      <img
        src={src}
        alt={label ?? ''}
        draggable={false}
        style={{ objectPosition: `${fx}% ${fy}%`, transformOrigin: `${fx}% ${fy}%`, transform: `scale(${photo.scale ?? 1})` }}
      />
    </span>
  );
}

function TrayFace({ card, mark = undefined }) {
  return card.photo ? <Medallion photo={card.photo} className="is-tray" mark={mark} /> : <span className="pid-medal is-tray is-icon"><TrayIcon name={card.icon} /></span>;
}

/**
 * Field defence: the pests sit on their crop plants in a still green field;
 * the tray holds natural enemies (their real photos) and tactics (drawings).
 * Drag a card onto a pest, or tap a card and then a pest, or use Tab and
 * Enter (a card, then a pest). The server decides; a right match plays a
 * short flight onto the pest and a line on how it helps; a wrong one shakes
 * gently with the reason.
 */
export default function DefenseField({ defense, state, onMatch, busy, calm, sound, say = null }) {
  const ed = useEditMarks();
  const [picked, setPicked] = useState(null);
  const [ghost, setGhost] = useState(null);
  const [flight, setFlight] = useState(null);
  const [shake, setShake] = useState(null);
  const [said, setSaid] = useState(say);
  const drag = useRef(null);
  const fieldRef = useRef(null);
  const flights = useRef(0);
  const left = defense.pests.filter((p) => !(state[p.id]?.done || state[p.id]?.shown)).length;

  useEffect(() => {
    if (!flight) return undefined;
    const t = window.setTimeout(() => setFlight(null), calm ? 50 : 900);
    return () => window.clearTimeout(t);
  }, [flight, calm]);
  useEffect(() => {
    if (!shake) return undefined;
    const t = window.setTimeout(() => setShake(null), 550);
    return () => window.clearTimeout(t);
  }, [shake]);

  const match = async (pestId, cardId, fromRect) => {
    if (busy || !pestId || !cardId) return;
    const p = state[pestId];
    if (p?.done || p?.shown) return;
    const card = defense.tray.find((c) => c.id === cardId);
    const pestEl = fieldRef.current?.querySelector(`[data-pest="${pestId}"] .pid-medal`);
    const to = pestEl?.getBoundingClientRect();
    const from = fromRect ?? fieldRef.current?.querySelector(`[data-card="${cardId}"] .pid-medal`)?.getBoundingClientRect();
    setPicked(null);
    const r = await onMatch(pestId, cardId);
    if (!r) return;
    const pest = defense.pests.find((x) => x.id === pestId);
    if (r.correct) setSaid({ tone: 'good', text: `${card?.label} → ${pest?.label}: ${r.how}` });
    else if (r.shown) setSaid({ tone: 'shown', text: `${pest?.label}: the answer was ${r.shown.label}. ${r.shown.how ?? ''}` });
    else setSaid({ tone: 'bad', text: `${card?.label} → ${pest?.label}: ${r.whyNot}` });
    if (r.correct) {
      if (from && to && !calm) { flights.current += 1; setFlight({ card, motion: r.motion ?? card?.motion ?? 'fly', from, to, key: flights.current }); }
      sound?.correct?.();
    } else {
      setShake(pestId);
      sound?.wrong?.();
    }
  };

  const onDown = (e, card) => {
    if (busy) return;
    drag.current = { id: card.id, x: e.clientX, y: e.clientY, moved: false, rect: e.currentTarget.querySelector('.pid-medal')?.getBoundingClientRect() };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onMove = (e, card) => {
    const d = drag.current;
    if (!d || d.id !== card.id) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8) {
      d.moved = true;
      sound?.lift?.();
    }
    if (d.moved) setGhost({ card, x: e.clientX, y: e.clientY });
  };
  const onUp = (e, card) => {
    const d = drag.current;
    drag.current = null;
    setGhost(null);
    if (!d || d.id !== card.id) return;
    if (!d.moved) {
      // A tap: pick the card (tap a pest next).
      setPicked((p) => (p === card.id ? null : card.id));
      sound?.click?.();
      return;
    }
    const target = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-pest]');
    if (target) match(target.dataset.pest, card.id, { left: e.clientX - 30, top: e.clientY - 30, width: 60, height: 60 });
  };

  return (
    <div className="pid-defense" data-tour="defense">
      <div className="pid-defense__field" ref={fieldRef}>
        <GreenField variant="field" className="pid-defense__bg" />
        <p className={`pid-defense__intro ${said ? `is-${said.tone}` : ''}`} role="status">
          {said ? <><Icon name={said.tone === 'good' ? 'check-circle' : said.tone === 'bad' ? 'x-circle' : 'eye'} size={16} /> <span {...ed(said.key)}>{said.text}</span></> : <span {...ed('defense.intro')}>{defense.intro || 'Drag the right natural enemy or tactic onto each pest.'}</span>} <strong>{left} to go.</strong>
        </p>
        <ul className="pid-plots">
          {defense.pests.map((p) => {
            const s = state[p.id] ?? {};
            const over = s.done || s.shown;
            return (
              <li key={p.id} className={`pid-plot ${s.done ? 'is-done' : s.shown ? 'is-shown' : ''} ${shake === p.id ? 'is-shake' : ''}`} data-pest={p.id}>
                <Plant kind={p.plant} />
                <button
                  type="button"
                  className={`pid-plot__pest ${picked ? 'is-target' : ''}`}
                  onClick={() => (picked ? match(p.id, picked) : null)}
                  disabled={busy || over}
                  aria-label={`${p.label}${over ? (s.done ? ': handled' : ': answer shown') : picked ? ': drop the chosen card here' : ''}`}
                  data-own-sound
                >
                  <Medallion photo={p.photo} mark={ed(`defense.pests.${p.id}.photo`)} />
                  {over && <span className="pid-plot__badge" aria-hidden="true"><Icon name={s.done ? 'check' : 'eye'} size={16} /></span>}
                </button>
                <span className="pid-plot__label" {...ed(`defense.pests.${p.id}.label`)}>{p.label}</span>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="pid-tray" role="group" aria-label="Natural enemies and tactics" data-tour="tray">
        {defense.tray.map((c) => (
          <button
            key={c.id}
            type="button"
            className={`pid-traycard ${picked === c.id ? 'is-picked' : ''} is-${c.kind}`}
            data-card={c.id}
            title={c.label}
            onPointerDown={(e) => onDown(e, c)}
            onPointerMove={(e) => onMove(e, c)}
            onPointerUp={(e) => onUp(e, c)}
            onPointerCancel={() => { drag.current = null; setGhost(null); }}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPicked((p) => (p === c.id ? null : c.id)); } }}
            aria-pressed={picked === c.id}
            disabled={busy}
            data-own-sound
          >
            <TrayFace card={c} mark={ed(`defense.tray.${c.id}.photo`)} />
            <span {...ed(`defense.tray.${c.id}.label`)}>{c.label}</span>
          </button>
        ))}
        <p className="pid-muted pid-tray__help">{picked ? `Now tap the pest for "${defense.tray.find((c) => c.id === picked)?.label}".` : 'Drag a card onto a pest, or tap a card and then a pest.'}</p>
      </div>
      {ghost && (
        <span className="pid-ghost" style={{ left: ghost.x, top: ghost.y }} aria-hidden="true"><TrayFace card={ghost.card} /></span>
      )}
      {flight && (
        <span
          key={flight.key}
          className={`pid-flight is-${flight.motion}`}
          style={{
            left: flight.from.left, top: flight.from.top,
            '--dx': `${flight.to.left + flight.to.width / 2 - (flight.from.left + flight.from.width / 2)}px`,
            '--dy': `${flight.to.top + flight.to.height / 2 - (flight.from.top + flight.from.height / 2)}px`,
          }}
          aria-hidden="true"
        >
          <TrayFace card={flight.card} />
        </span>
      )}
    </div>
  );
}
