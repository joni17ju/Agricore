import { useMemo, useRef, useState } from 'react';
import Icon from '../../common/Icon.jsx';
import { GAME_TYPES, TYPE_FILTERS } from '../../../constants/fourAGames.js';
import PracticeArt from './illustrations.jsx';

/**
 * Step 1: the practice type gallery. A radio card group: Tab moves into the
 * group (to the picked card, or the first one), the arrow keys move between
 * cards and pick them, like any radio group. A search box and filter chips
 * narrow the list.
 */
export default function TypeGallery({ stageKey, value, onPick, disabled = false, stageLabel }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const refs = useRef({});
  const all = GAME_TYPES[stageKey] ?? [];
  const chips = TYPE_FILTERS.filter((chip) => chip.key === 'all' || all.some((type) => type.filters.includes(chip.key)));
  const shown = useMemo(() => {
    const words = query.trim().toLowerCase();
    return all.filter((type) => (filter === 'all' || type.filters.includes(filter))
      && (!words || `${type.label} ${type.text} ${type.bestFor}`.toLowerCase().includes(words)));
  }, [all, query, filter]);
  const focusKey = shown.some((type) => type.key === value) ? value : shown[0]?.key;

  const onKey = (event, index) => {
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!by) return;
    event.preventDefault();
    const next = shown[(index + by + shown.length) % shown.length];
    refs.current[next.key]?.focus();
    if (!disabled) onPick(next.key);
  };

  return (
    <div className="se-gallery">
      <div className="se-gallery__tools">
        <label className="se-search">
          <span className="visually-hidden">Search practice types</span>
          <Icon name="search" size={18} />
          <input type="search" value={query} placeholder="Search practice types" onChange={(e) => setQuery(e.target.value)} />
        </label>
        <div className="se-chips" role="group" aria-label="Filter practice types">
          {chips.map((chip) => (
            <button key={chip.key} type="button" className={`se-chip${filter === chip.key ? ' is-on' : ''}`} aria-pressed={filter === chip.key} onClick={() => setFilter(chip.key)}>
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      {shown.length ? (
        <div className="se-cards" role="radiogroup" aria-label={`Practice types for ${stageLabel}`} aria-disabled={disabled || undefined}>
          {shown.map((type, index) => {
            const on = value === type.key;
            return (
              <div
                key={type.key}
                ref={(node) => { refs.current[type.key] = node; }}
                role="radio"
                aria-checked={on}
                aria-disabled={disabled || undefined}
                aria-label={`${type.label}. ${type.text} Best for ${type.bestFor}.`}
                tabIndex={type.key === focusKey ? 0 : -1}
                className={`se-type${on ? ' is-on' : ''}${disabled ? ' is-locked' : ''}`}
                data-type={type.key}
                onClick={() => !disabled && onPick(type.key)}
                onKeyDown={(event) => {
                  if ((event.key === ' ' || event.key === 'Enter') && !disabled) { event.preventDefault(); onPick(type.key); }
                  onKey(event, index);
                }}
              >
                <span className="se-type__art"><PracticeArt type={type.key} /></span>
                <span className="se-type__body">
                  <span className="se-type__title">{type.label}</span>
                  <span className="se-type__text">{type.text}</span>
                  <span className="se-pill">Best for: {type.bestFor}</span>
                </span>
                {on && <span className="se-type__check" aria-hidden="true"><Icon name="check" size={16} /></span>}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="se-empty">
          <span className="se-empty__art"><PracticeArt type="" /></span>
          <p>No practice type matches that search.</p>
          <button type="button" className="se-link" onClick={() => { setQuery(''); setFilter('all'); }}>Show all practice types</button>
        </div>
      )}
    </div>
  );
}
