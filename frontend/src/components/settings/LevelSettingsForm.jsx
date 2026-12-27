import { useEffect, useState } from 'react';
import './gameSettings.css';
import Button from '../common/Button.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { GAME_SETTINGS } from '../../constants/gameSettings.js';
import { saveLevelSettings } from '../../services/gameSettingsService.js';

/*
 * The settings of one mission level for one section (pass mark, time per specimen, tries per
 * photo, show this level). Moved here from the old Game settings page; it saves to the same
 * API and the same fields (PUT /api/game-settings/:missionId with { sectionId, values }).
 */
const say = (key, v) => (GAME_SETTINGS[key].type === 'boolean' ? (v ? 'shown' : 'hidden') : `${v}${GAME_SETTINGS[key].unit === '%' ? '' : ' '}${GAME_SETTINGS[key].unit}`);

/** One level's form: labels, help text, range, default, Reset to default, the published switch. */
export function LevelSettingsForm({ level, sectionId, onSaved }) {
  const toast = useToast();
  const [values, setValues] = useState(level.values);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { setValues(level.values); setError(''); }, [level]);
  const dirty = level.keys.some((k) => values[k] !== level.values[k]);

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const result = await saveLevelSettings(level.missionId, sectionId, values);
      toast.success(result.changes.length
        ? `Saved. ${result.changes.map((c) => `${c.label}: ${say(c.key, c.from)} to ${say(c.key, c.to)}`).join('. ')}.`
        : 'Saved. Nothing changed.');
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="gs-form" onSubmit={save} aria-label={`Settings for ${level.title}`}>
      {level.keys.map((key) => {
        const def = GAME_SETTINGS[key];
        const id = `gs-${level.missionId}-${key}`;
        const isDefault = values[key] === level.defaults[key];
        if (def.type === 'boolean') {
          return (
            <div className="gs-field gs-field--switch" key={key}>
              <label className="gs-switch" htmlFor={id}>
                <input id={id} type="checkbox" role="switch" checked={values[key]} onChange={(e) => setValues({ ...values, [key]: e.target.checked })} aria-describedby={`${id}-help`} />
                <span className="gs-switch__track" aria-hidden="true"><span className="gs-switch__thumb" /></span>
                <span className="gs-switch__label">{def.label}: <strong>{values[key] ? 'shown' : 'hidden'}</strong></span>
              </label>
              <p className="gs-help" id={`${id}-help`}>{def.help}</p>
            </div>
          );
        }
        return (
          <div className="gs-field" key={key}>
            <label className="gs-label" htmlFor={id}>{def.label} <span className="gs-unit">({def.unit})</span></label>
            <div className="gs-row">
              <input
                id={id}
                className="input gs-number"
                type="number"
                inputMode="numeric"
                min={def.min}
                max={def.max}
                step={def.step}
                value={values[key]}
                onChange={(e) => setValues({ ...values, [key]: e.target.value === '' ? '' : Number(e.target.value) })}
                aria-describedby={`${id}-help`}
              />
              <Button type="button" variant="ghost" className="touch-44" icon="undo" disabled={isDefault} onClick={() => setValues({ ...values, [key]: level.defaults[key] })}>Reset to default</Button>
            </div>
            <p className="gs-help" id={`${id}-help`}>
              {def.help} From {def.min} to {def.max}{def.step > 1 ? `, in steps of ${def.step}` : ''}. Default for this level: {level.defaults[key]}.
            </p>
          </div>
        );
      })}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="gs-actions">
        <Button type="submit" className="touch-44" icon="save" isLoading={saving} disabled={!dirty}>Save settings</Button>
        {dirty && <Button type="button" variant="ghost" className="touch-44" onClick={() => setValues(level.values)}>Undo changes</Button>}
      </div>
    </form>
  );
}
