import { useEffect, useMemo, useState } from 'react';
import Icon from '../../common/Icon.jsx';
import { getPestDex } from '../../../services/missionService.js';
import { Silhouette } from './pestArt.jsx';
import SpecimenPhoto, { PHOTO_BASE, creditText } from './SpecimenPhoto.jsx';

/** Every photo credit of the game (CC BY attribution), from credits.json. */
export function PhotoCredits() {
  const [credits, setCredits] = useState(null);
  useEffect(() => {
    let live = true;
    fetch(`${PHOTO_BASE}credits.json`).then((r) => (r.ok ? r.json() : { photos: [] })).then((j) => live && setCredits(j.photos ?? [])).catch(() => live && setCredits([]));
    return () => { live = false; };
  }, []);
  if (!credits) return <p className="pid-muted">Loading the credits…</p>;
  if (!credits.length) return <p className="pid-muted">No photo credits yet.</p>;
  return (
    <ul className="pid-credits">
      {credits.map((c) => (
        <li key={c.file}>
          <strong>{c.species}</strong>{c.scientific ? <> (<em>{c.scientific}</em>)</> : null}: photo by {c.author}, {c.licence}
          {' · '}<a href={c.page} target="_blank" rel="noreferrer noopener">file page</a>
          {c.licenceUrl && <>{' · '}<a href={c.licenceUrl} target="_blank" rel="noreferrer noopener">licence</a></>}
        </li>
      ))}
    </ul>
  );
}

function DexCard({ card, fresh }) {
  if (!card.discovered) {
    return (
      <li className="pid-dexcard is-unknown">
        <span className="pid-dexcard__pic"><Silhouette kind={card.kind} /></span>
        <strong>???</strong>
        <small>Level {card.level} · not discovered yet</small>
      </li>
    );
  }
  return (
    <li className={`pid-dexcard ${fresh ? 'is-new' : ''}`}>
      <span className="pid-dexcard__pic"><SpecimenPhoto specimen={card} thumb alt={card.common} /></span>
      <strong>{card.common}</strong>
      {card.scientific && <em>{card.scientific}</em>}
      <span className="pid-dexcard__tags">
        {card.order && <span>{card.order}</span>}
        {card.group && card.group !== card.order && <span>{card.group}</span>}
        <span className={`is-${card.role}`}>{card.role === 'enemy' ? 'Natural enemy' : card.role === 'other' ? 'Not a pest' : 'Pest'}</span>
      </span>
      {card.features?.length > 0 && <p><b>Features:</b> {card.features.join('; ')}</p>}
      {!card.features?.length && card.keyClues?.length > 0 && <p><b>Key clues:</b> {card.keyClues.join('; ')}</p>}
      {card.damage && <p><b>{card.role === 'enemy' ? 'What it does:' : 'Damage:'}</b> {card.damage}</p>}
      {card.enemies?.length > 0 && <p><b>{card.role === 'enemy' ? 'Attacks:' : 'Natural enemies:'}</b> {card.enemies.join(', ')}</p>}
      {card.tactics?.length > 0 && <p><b>Management:</b> {card.tactics.join('; ')}</p>}
      {card.photo?.credit && <small className="pid-credit">Photo: {creditText(card.photo.credit)}</small>}
    </li>
  );
}

/**
 * The Pest Dex: a card for every specimen of the game, filled in once the
 * student identifies it correctly (saved by the server from submitted
 * attempts), plus this play's new finds (`found`), and a silhouette until
 * then. Also lists the photo credits.
 */
export default function PestDex({ found = [], onClose = null }) {
  const [dex, setDex] = useState(null);
  const [error, setError] = useState(null);
  const [tab, setTab] = useState('dex');
  useEffect(() => {
    let live = true;
    getPestDex().then((d) => live && setDex(d)).catch((e) => live && setError(e.message || 'The Pest Dex could not be loaded.'));
    return () => { live = false; };
  }, []);
  const freshIds = useMemo(() => new Set(found.map((f) => f.id)), [found]);
  const cards = useMemo(() => {
    const list = dex?.cards ?? [];
    const merged = list.map((c) => (!c.discovered && freshIds.has(c.id) ? { ...found.find((f) => f.id === c.id), discovered: true, level: c.level } : c));
    for (const f of found) if (!merged.some((c) => c.id === f.id)) merged.push({ ...f, discovered: true, level: f.level ?? '' });
    return merged;
  }, [dex, found, freshIds]);
  const count = cards.filter((c) => c.discovered).length;
  return (
    <section className="pid-dex" aria-label="Pest Dex">
      <header className="pid-dex__head">
        <span className="pid-dex__icon" aria-hidden="true"><Icon name="book" size={22} /></span>
        <div>
          <h2>Pest Dex</h2>
          <p className="pid-muted">{dex ? `${count} of ${cards.length} discovered` : 'Loading…'}</p>
        </div>
        <div className="pid-dex__tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'dex'} className={tab === 'dex' ? 'is-on' : ''} onClick={() => setTab('dex')}>Cards</button>
          <button type="button" role="tab" aria-selected={tab === 'credits'} className={tab === 'credits' ? 'is-on' : ''} onClick={() => setTab('credits')}>Photo credits</button>
        </div>
        {onClose && <button type="button" className="pid-iconbtn" onClick={onClose} aria-label="Close the Pest Dex" data-autofocus><Icon name="x" size={18} /></button>}
      </header>
      {error && <p className="pid-error" role="alert">{error}</p>}
      {tab === 'dex' ? (
        <ul className="pid-dex__grid">{cards.map((c) => <DexCard key={c.id} card={c} fresh={freshIds.has(c.id)} />)}</ul>
      ) : <PhotoCredits />}
    </section>
  );
}
