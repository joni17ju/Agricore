import { useEffect, useRef, useState } from 'react';
import { XP_REWARD_RANGE, xpProblem } from '../../../utils/missionContent.js';
import Button from '../../common/Button.jsx';
import Icon from '../../common/Icon.jsx';
import { ModuleXpNote } from './MissionTab.jsx';

/** The XP reward of the level: a small button that opens the number, its range and what it applies to. */
export default function XpChip({ value, normal, totals, onSave }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(String(value));
  const [error, setError] = useState('');
  const box = useRef(null);
  const input = useRef(null);
  useEffect(() => { if (!open) return; setText(String(value)); setError(''); input.current?.select(); }, [open, value]);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (e.key === 'Escape' || (e.type === 'pointerdown' && !box.current?.contains(e.target))) setOpen(false); };
    document.addEventListener('keydown', close);
    document.addEventListener('pointerdown', close);
    return () => { document.removeEventListener('keydown', close); document.removeEventListener('pointerdown', close); };
  }, [open]);
  const save = (e) => {
    e.preventDefault();
    const n = text.trim() === '' ? NaN : Number(text);
    const bad = xpProblem(n) || onSave(n);
    setError(bad);
    if (!bad) setOpen(false);
  };
  return (
    <div className="mce-xp" ref={box}>
      <button type="button" className="mce-chip mce-xp__chip" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <Icon name="award" size={18} /> <strong>{value} XP</strong>{value !== normal && <span className="mce-xp__was"> default {normal}</span>} <Icon name="edit" size={14} />
        <span className="sr-only">Change the XP reward</span>
      </button>
      {open && (
        <form className="mce-xp__form" onSubmit={save} noValidate>
          <label htmlFor="mce-xp-input">XP reward of this level</label>
          <div className="mce-xp__row">
            <input id="mce-xp-input" ref={input} className="input" type="number" inputMode="numeric" min={XP_REWARD_RANGE.min} max={XP_REWARD_RANGE.max} step={1} value={text} onChange={(e) => { setText(e.target.value); setError(''); }} aria-invalid={Boolean(error)} aria-describedby="mce-xp-hint" />
            <Button type="submit" size="sm" icon="check">Set XP</Button>
          </div>
          <p id="mce-xp-hint" className={error ? 'mce-field__bad' : 'text-muted'} role={error ? 'alert' : undefined}>{error || `A whole number from ${XP_REWARD_RANGE.min} to ${XP_REWARD_RANGE.max}. The default is ${normal}.`}</p>
          <p className="mce-xp__line"><Icon name="info" size={16} /> Applies to new plays only. XP that students already have does not change.</p>
          <ModuleXpNote xp={totals} />
        </form>
      )}
    </div>
  );
}
