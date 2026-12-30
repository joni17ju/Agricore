import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CHANGES_NOTE } from '../../../constants/gameSettings.js';
import { moduleGameLabel } from '../../../constants/gameTypes.js';
import { useAsync } from '../../../hooks/useAsync.js';
import { getModuleMission } from '../../../services/missionContentService.js';
import { portalBase } from '../../../utils/portalBase.js';
import { formatSectionLabel } from '../../../utils/sectionLabel.js';
import Button from '../../common/Button.jsx';
import Card from '../../common/Card.jsx';
import { EmptyState, ErrorState, LoadingState, StatusPill } from '../../common/Display.jsx';
import { SelectInput } from '../../common/Form.jsx';
import Icon from '../../common/Icon.jsx';
import { LevelSettingsForm } from '../../settings/LevelSettingsForm.jsx';
import { formatDay, formatWhen } from '../EditorLine.jsx';
import { useLevelSettings } from './useLevelSettings.js';
import './missionTab.css';

export const MISSION_TAB_HELP = 'Change the texts, pictures and XP rewards. The game rules stay the same.';

/** The module's XP total, with a warning when it is far from the default (more than 50 percent). */
export function ModuleXpNote({ xp }) {
  return (
    <p className={`mt-xp ${xp.far ? 'is-far' : ''}`} role={xp.far ? 'alert' : undefined}>
      <Icon name={xp.far ? 'alert' : 'award'} size={18} />
      <span>
        <strong>{xp.total} XP</strong> in this module.
        {xp.total !== xp.normal && ` The default is ${xp.normal} XP.`}
        {xp.far && ' This is very different from the default. Check the XP reward of each level.'}
      </span>
    </p>
  );
}

function LevelRow({ level, moduleId, canEdit, setting, isOpen, onToggle, sectionId, onSaved }) {
  const title = level.title || `Level ${level.position}`;
  return (
    <li className="cc-mission" data-level={level.position}>
      <div className="cc-mission__row">
        <span className="cc-mission__text">
          <strong><span className="mt-level">Level {level.position}</span> {title}</strong>
          <span className="text-sm text-muted">{moduleGameLabel(level.gameType)} · {level.maxXP} XP{level.maxXP !== level.defaultXP ? ` (default ${level.defaultXP})` : ''}</span>
        </span>
        <span className="cc-mission__pills">
          {level.status === 'published' ? <StatusPill tone="green">Published</StatusPill> : <StatusPill tone="neutral">Default</StatusPill>}
          {level.hasDraft && <StatusPill tone="amber">Draft</StatusPill>}
          {setting?.values.published === false && <StatusPill tone="amber">Hidden</StatusPill>}
        </span>
        <span className="cc-mission__actions">
          {setting && (
            <Button variant="secondary" size="sm" className="touch-44" icon="settings" aria-expanded={isOpen} aria-label={`Section settings for ${title}`} onClick={onToggle}>Settings</Button>
          )}
          {canEdit && level.canEdit && (
            <Link className="btn btn--primary btn--sm touch-44" to={`${portalBase()}/course-content/${moduleId}/mission/${level.missionId}`} aria-label={`Edit content of Level ${level.position}: ${title}`}>
              <Icon name="edit" size={16} /> <span>Edit content</span>
            </Link>
          )}
        </span>
      </div>
      {level.lastChange?.at && (
        <p className="editor-line gs-last-change mt-last">
          {level.hasDraft ? 'Draft saved' : 'Published'} by <span className="editor-line__name" title={level.lastChange.by} tabIndex={0}>{level.lastChange.by}</span> on <time dateTime={level.lastChange.at} title={formatWhen(level.lastChange.at)}>{formatDay(level.lastChange.at)}</time>
        </p>
      )}
      {isOpen && setting?.lastChange && (
        <p className="editor-line gs-last-change">
          Settings changed by <span className="editor-line__name" title={setting.lastChange.name} tabIndex={0}>{setting.lastChange.name}</span> on <time dateTime={setting.lastChange.at} title={formatWhen(setting.lastChange.at)}>{formatDay(setting.lastChange.at)}</time>
        </p>
      )}
      {isOpen && setting && <LevelSettingsForm level={setting} sectionId={sectionId} onSaved={onSaved} />}
    </li>
  );
}

/**
 * The Mission tab of a module page: only this module's mission, its levels
 * and their status. "Edit content" opens the mission content editor. The
 * administrator also sets the pass mark, time, tries and "show this level"
 * for one section here.
 */
export default function MissionTab({ moduleId, isAdmin }) {
  const { data, error, isLoading, reload } = useAsync(() => getModuleMission(moduleId), [moduleId]);
  const settings = useLevelSettings(isAdmin);
  const [openId, setOpenId] = useState('');
  if (isLoading && !data) return <LoadingState label="Loading the mission…" />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const { levels, xp, canEdit } = data;
  if (levels.length === 0) return <Card title="Mission" icon="target"><EmptyState icon="target" title="No mission in this module." message="Levels appear here when students can play them." /></Card>;
  return (
    <Card title={`Mission: ${moduleGameLabel(levels[0].gameType)}`} icon="target" className="cc-missions">
      <p className="cc-tab__help">{MISSION_TAB_HELP}</p>
      {!canEdit && <p className="gs-note" role="note"><Icon name="lock" size={18} /> You can look at this list. To change a level, ask the administrator for “Edit mission content”.</p>}
      <ModuleXpNote xp={xp} />
      <ul className="cc-missions__list" aria-label="Levels of this mission">
        {levels.map((level) => {
          const id = String(level.missionId);
          return (
            <LevelRow key={id} level={level} moduleId={moduleId} canEdit={canEdit} setting={settings.levels.get(id)} sectionId={settings.sectionId}
              isOpen={openId === id} onToggle={() => setOpenId(openId === id ? '' : id)} onSaved={settings.reload} />
          );
        })}
      </ul>
      {isAdmin && settings.sections?.length > 0 && (
        <div className="mt-sections">
          <h3 className="section-heading">Settings for one section</h3>
          <div className="cc-missions__section">
            <SelectInput label="Section for the Settings buttons" value={settings.sectionId} onChange={(e) => { settings.setSectionId(e.target.value); setOpenId(''); }}
              options={settings.sections.map((s) => ({ value: String(s._id), label: formatSectionLabel(s) }))} />
          </div>
          <p className="gs-note" role="note"><Icon name="info" size={18} /> {CHANGES_NOTE}</p>
          {settings.sectionId && !settings.data && !settings.error && <LoadingState compact label="Loading the level settings…" />}
          {settings.error && <ErrorState error={settings.error} onRetry={settings.reload} />}
        </div>
      )}
    </Card>
  );
}
