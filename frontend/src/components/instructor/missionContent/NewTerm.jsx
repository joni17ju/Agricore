import { useEffect, useId, useRef, useState } from 'react';
import { addMissionTerm } from '../../../services/missionContentService.js';
import Button from '../../common/Button.jsx';
import Icon from '../../common/Icon.jsx';

/** Only the admin sees this: a new word for the approved list of symptoms or diseases, used at once in this choice. */
export default function NewTerm({ kind, onAdded }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', meaning: '', sign: false });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const box = useRef(null);
  // The buttons at the end are in view too.
  useEffect(() => { if (open) box.current?.scrollIntoView({ block: 'nearest' }); }, [open]);
  const change = (part) => { setForm((f) => ({ ...f, ...part })); setError(''); };
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const name = form.name.replace(/\s+/g, ' ').trim();
      const terms = await addMissionTerm({ kind, name, ...(kind === 'symptom' ? { meaning: form.meaning, sign: form.sign } : {}) });
      const added = (kind === 'symptom' ? terms.symptoms : terms.diseases).find((t) => (t.label ?? t.name) === name);
      setOpen(false);
      setForm({ name: '', meaning: '', sign: false });
      onAdded(terms, added?.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  if (!open) return <Button size="sm" variant="ghost" icon="plus" className="mce-term__open" onClick={() => setOpen(true)}>Add a new {kind} to the list</Button>;
  return (
    <form ref={box} className="mce-term" onSubmit={save} noValidate>
      <label htmlFor={`${id}-name`}>New {kind}</label>
      <input id={`${id}-name`} className="input" value={form.name} maxLength={40} autoFocus onChange={(e) => change({ name: e.target.value })} aria-invalid={Boolean(error)} aria-describedby={`${id}-note`} />
      {kind === 'symptom' && (
        <>
          <label htmlFor={`${id}-meaning`}>What it means</label>
          <input id={`${id}-meaning`} className="input" value={form.meaning} maxLength={80} onChange={(e) => change({ meaning: e.target.value })} />
          <label className="mce-term__check"><input type="checkbox" checked={form.sign} onChange={(e) => change({ sign: e.target.checked })} /> <span>It is a sign (you can see the pathogen itself)</span></label>
        </>
      )}
      <p id={`${id}-note`} className={error ? 'mce-field__bad' : 'text-muted'} role={error ? 'alert' : undefined}>{error || <><Icon name="info" size={16} /> Every level of the Plant Clinic can use it. Check the spelling: it cannot be removed here.</>}</p>
      <div className="mce-term__buttons">
        <Button type="submit" size="sm" icon="check" isLoading={busy}>Add to the list</Button>
        <Button size="sm" variant="secondary" onClick={() => { setOpen(false); setError(''); }}>Cancel</Button>
      </div>
    </form>
  );
}
