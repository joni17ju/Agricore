import { useCallback, useEffect, useMemo, useState } from 'react';
import '../../components/settings/gameSettings.css';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import Button from '../../components/common/Button.jsx';
import Card from '../../components/common/Card.jsx';
import Icon from '../../components/common/Icon.jsx';
import { SelectInput } from '../../components/common/Form.jsx';
import { EmptyState, ErrorState, LoadingState, PageHeader, StatusPill } from '../../components/common/Display.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { formatDay, formatWhen } from '../../components/instructor/EditorLine.jsx';
import { CHANGES_NOTE, GAME_SETTINGS } from '../../constants/gameSettings.js';
import { getSectionSettings, listSettingSections, saveLevelSettings } from '../../services/gameSettingsService.js';
import { formatSectionLabel } from '../../utils/sectionLabel.js';

const say = (key, v) => (GAME_SETTINGS[key].type === 'boolean' ? (v ? 'shown' : 'hidden') : `${v}${GAME_SETTINGS[key].unit === '%' ? '' : ' '}${GAME_SETTINGS[key].unit}`);

/** One level's form: labels, help text, range, default, Reset to default, the published switch. */
function LevelForm({ level, sectionId, onSaved }) {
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

/** Section, then module card, then levels, then the form. */
export default function GameSettingsPage() {
  useDocumentTitle('Game settings');
  const [sections, setSections] = useState(null);
  const [sectionId, setSectionId] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [moduleId, setModuleId] = useState('');
  const [missionId, setMissionId] = useState('');

  useEffect(() => {
    listSettingSections()
      .then((list) => { setSections(list); if (list[0]) setSectionId(String(list[0]._id)); })
      .catch(setError);
  }, []);

  const load = useCallback(async () => {
    if (!sectionId) return;
    setError(null);
    try {
      setData(await getSectionSettings(sectionId));
    } catch (err) {
      setError(err);
    }
  }, [sectionId]);
  useEffect(() => { setData(null); load(); }, [load]);

  const module = useMemo(() => data?.modules.find((m) => String(m._id) === moduleId) ?? null, [data, moduleId]);
  const level = module?.levels.find((l) => String(l.missionId) === missionId) ?? null;

  if (error && !data) return <ErrorState error={error} onRetry={load} />;
  if (!sections) return <LoadingState label="Loading your sections…" />;

  return (
    <div className="page gs-page">
      <PageHeader title="Game settings" subtitle="Change a few numbers for a section's games. The questions, answers and game content stay the same." />
      <p className="gs-note" role="note"><Icon name="info" size={18} /> {CHANGES_NOTE}</p>
      {sections.length === 0 ? (
        <EmptyState icon="settings" title="No sections yet" message="Game settings are set per section. You have no section yet." />
      ) : (
        <>
          <div className="gs-section-pick">
            <SelectInput
              label="Section"
              value={sectionId}
              onChange={(e) => { setSectionId(e.target.value); setModuleId(''); setMissionId(''); }}
              options={sections.map((s) => ({ value: String(s._id), label: formatSectionLabel(s) }))}
            />
          </div>
          {!data && <LoadingState compact label="Loading the settings…" />}
          {data && (
            <div className="gs-layout">
              <nav className="gs-modules" aria-label="Modules">
                {data.modules.map((m) => {
                  const changed = m.levels.filter((l) => Object.keys(l.overrides).length).length;
                  return (
                    <button key={m._id} type="button" className={`gs-module ${String(m._id) === moduleId ? 'is-active' : ''}`} aria-pressed={String(m._id) === moduleId} onClick={() => { setModuleId(String(m._id)); setMissionId(''); }}>
                      <span className="gs-module__num">Module {m.moduleNumber}</span>
                      <span className="gs-module__title">{m.title}</span>
                      <span className="gs-module__meta">{m.levels.length} level{m.levels.length === 1 ? '' : 's'}{changed ? ` · ${changed} changed` : ''}</span>
                    </button>
                  );
                })}
              </nav>
              <div className="gs-detail">
                {!module && <p className="text-muted">Pick a module to see its levels.</p>}
                {module && (
                  <Card title={`Module ${module.moduleNumber}: ${module.title}`}>
                    <ol className="gs-levels" aria-label="Levels">
                      {module.levels.map((l) => (
                        <li key={l.missionId}>
                          <button type="button" className={`gs-level ${String(l.missionId) === missionId ? 'is-active' : ''}`} aria-expanded={String(l.missionId) === missionId} onClick={() => setMissionId(String(l.missionId) === missionId ? '' : String(l.missionId))}>
                            <span className="gs-level__title">Level {l.position}: {l.title}</span>
                            <span className="gs-level__pills">
                              {l.values.published === false && <StatusPill tone="amber">Hidden</StatusPill>}
                              {Object.keys(l.overrides).length > 0 ? <StatusPill tone="blue">Changed</StatusPill> : <StatusPill tone="neutral">Default</StatusPill>}
                            </span>
                          </button>
                          {l.lastChange && (
                            <p className="editor-line gs-last-change">
                              Last changed by <span className="editor-line__name" title={l.lastChange.name} tabIndex={0}>{l.lastChange.name}</span> on <time dateTime={l.lastChange.at} title={formatWhen(l.lastChange.at)}>{formatDay(l.lastChange.at)}</time>
                            </p>
                          )}
                          {String(l.missionId) === missionId && level && <LevelForm level={level} sectionId={sectionId} onSaved={load} />}
                        </li>
                      ))}
                    </ol>
                  </Card>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
