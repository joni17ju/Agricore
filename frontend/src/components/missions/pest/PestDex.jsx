import { useEffect, useMemo, useState } from 'react';
import Icon from '../../common/Icon.jsx';
import { getPestDex } from '../../../services/missionService.js';
import { useEditMarks, useEditMode } from '../edit/editMode.js';
import { Silhouette } from './pestArt.jsx';
import SpecimenPhoto from './SpecimenPhoto.jsx';

function DexCard({ card, fresh }) {
  const ed = useEditMarks();
  const at = `specimens.${card.id}.dex`;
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
      <span className="pid-dexcard__pic"><SpecimenPhoto specimen={card} thumb credit alt={card.common} /></span>
      <strong {...ed(`${at}.common`)}>{card.common}</strong>
      {card.scientific && <em {...ed(`${at}.scientific`)}>{card.scientific}</em>}
      <span className="pid-dexcard__tags">
        {card.order && <span {...ed(`${at}.order`)}>{card.order}</span>}
        {card.group && card.group !== card.order && <span>{card.group}</span>}
        <span className={`is-${card.role}`}>{card.role === 'enemy' ? 'Natural enemy' : card.role === 'other' ? 'Not a pest' : 'Pest'}</span>
      </span>
      {card.features?.length > 0 && <p><b>Features:</b> {card.features.join('; ')}</p>}
      {!card.features?.length && card.keyClues?.length > 0 && <p><b>Key clues:</b> {card.keyClues.join('; ')}</p>}
      {card.damage && <p {...ed(`${at}.damage`)}><b>{card.role === 'enemy' ? 'What it does:' : 'Damage:'}</b> {card.damage}</p>}
      {card.enemies?.length > 0 && <p><b>{card.role === 'enemy' ? 'Attacks:' : 'Natural enemies:'}</b> {card.enemies.join(', ')}</p>}
      {card.tactics?.length > 0 && <p><b>Management:</b> {card.tactics.join('; ')}</p>}
    </li>
  );
}

/**
 * The Pest Dex: a card for every specimen of the game, filled in once the
 * student identifies it correctly (saved by the server from submitted
 * attempts), plus this play's new finds (`found`), and a silhouette until
 * then. A photo whose license asks for a credit has a small (i) button.
 */
export default function PestDex({ found = [], onClose = null }) {
  const [dex, setDex] = useState(null);
  const [error, setError] = useState(null);
  const editing = Boolean(useEditMode());
  useEffect(() => {
    if (editing) return undefined;
    let live = true;
    getPestDex().then((d) => live && setDex(d)).catch((e) => live && setError(e.message || 'The Pest Dex could not be loaded.'));
    return () => { live = false; };
  }, [editing]);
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
          <p className="pid-muted">{dex || editing ? `${count} of ${cards.length} discovered` : 'Loading…'}</p>
        </div>
        {onClose && <button type="button" className="pid-iconbtn" onClick={onClose} aria-label="Close the Pest Dex" data-autofocus><Icon name="x" size={18} /></button>}
      </header>
      {error && <p className="pid-error" role="alert">{error}</p>}
      <ul className="pid-dex__grid">{cards.map((c) => <DexCard key={c.id} card={c} fresh={freshIds.has(c.id)} />)}</ul>
    </section>
  );
}
