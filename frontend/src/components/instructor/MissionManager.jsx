/**
 * The mission levels of one lesson. The words, pictures and XP of a level are
 * changed in the mission content editor (the module's Mission tab); here the
 * administrator only adds, copies and archives levels.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useToast } from '../../context/ToastContext.jsx';
import { GAME_TYPE_INFO } from '../../constants/gameTypes.js';
import { createMission, deleteMission } from '../../services/missionService.js';
import { portalBase } from '../../utils/portalBase.js';
import { missionCode } from '../../utils/format.js';
import Button, { IconButton } from '../common/Button.jsx';
import { EmptyState } from '../common/Display.jsx';
import Icon from '../common/Icon.jsx';
import { ConfirmDialog } from '../common/Modal.jsx';
import ArchivedList from '../history/ArchivedList.jsx';

export function MissionManager({ lesson, module, missions, templateMission, canManage, onChanged }) {
  const toast = useToast();
  const [toDelete, setToDelete] = useState(null);
  const [duplicating, setDuplicating] = useState(null);
  const missionTab = `${portalBase()}/course-content/${module._id}?tab=mission`;

  /** A copy of a level at the end of this lesson. The server numbers it after the last level. */
  const copyOf = async (mission, title) => {
    setDuplicating(mission._id);
    try {
      const copy = await createMission({ lessonId: lesson._id, maxXP: mission.maxXP, scenarioData: { ...mission.scenarioData, title }, gameType: mission.gameType });
      toast.success(`Level ${copy.levelNumber} added. Change its texts and pictures in the Mission tab.`);
      onChanged();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDuplicating(null);
    }
  };
  const duplicate = (mission) => copyOf(mission, `${mission.scenarioData.title} (copy)`.slice(0, 120));

  const confirmDelete = async () => {
    try {
      const result = await deleteMission(toDelete._id);
      toast.success(`Mission level archived. Students no longer see it${result.keptAttempts ? `, and its ${result.keptAttempts} attempt(s) are kept` : ''}. You can restore it from Archived below.`);
      onChanged();
    } catch (err) {
      toast.error(err.message);
    }
    setToDelete(null);
  };

  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <p className="text-muted text-sm">
          Game type: <strong>{GAME_TYPE_INFO[module.gameType].label}</strong> for Module {module.moduleNumber}; a level marked with another game keeps it. Levels are numbered across the module.
        </p>
        <div className="row">
          <Link className="btn btn--secondary btn--sm touch-44" to={missionTab}><Icon name="edit" size={16} /> <span>Edit content</span></Link>
          {canManage && <Button size="sm" icon="plus" className="touch-44" onClick={() => copyOf(templateMission, 'New level')} disabled={!templateMission || Boolean(duplicating)}>Add Level</Button>}
        </div>
      </div>

      {missions.length === 0 ? (
        <EmptyState icon="target" title="No mission levels" message={canManage ? 'Add a level so students can practice this topic.' : 'This lesson has no mission level yet.'} />
      ) : (
        <ul className="manage-list">
          {missions.map((mission, index) => (
            <li key={mission._id} className="anim-fade-up" style={{ '--i': index }}>
              <span className="manage-list__icon"><Icon name="target" size={18} /></span>
              <div className="manage-list__text">
                <strong>{mission.scenarioData.title}</strong>
                {mission.isPublished === false && <span className="mission-unpublished" title="Hidden from students; its attempts and XP are kept"> · Unpublished</span>}
                <small>
                  {missionCode(module, mission)} · {mission.maxXP} XP
                  {mission.gameType && mission.gameType !== module.gameType ? ` · ${GAME_TYPE_INFO[mission.gameType].label} game` : ''}
                  {mission.scenarioData.timeLimitSeconds ? ` · ${mission.scenarioData.timeLimitSeconds}s timer` : ''}
                </small>
              </div>
              <div className="cell-actions">
                {canManage && <><IconButton
                  icon="copy"
                  label={`Duplicate ${mission.scenarioData.title}`}
                  size="sm"
                  disabled={duplicating === mission._id}
                  onClick={() => duplicate(mission)}
                />
                <IconButton icon="trash" label={`Archive ${mission.scenarioData.title}`} size="sm" variant="danger" onClick={() => setToDelete(mission)} /></>}
              </div>
            </li>
          ))}
        </ul>
      )}

      {canManage && <ArchivedList bare kind="mission" lessonId={lesson._id} refreshKey={missions.length} onChanged={onChanged} />}

      <ConfirmDialog
        isOpen={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        onConfirm={confirmDelete}
        title="Archive mission level?"
        message="Students no longer see this level. Their attempts and scores are kept, and you can restore it later."
        confirmLabel="Archive level"
      />
    </div>
  );
}
