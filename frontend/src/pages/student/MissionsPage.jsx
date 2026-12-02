import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { GAME_TYPE_INFO } from '../../constants/gameTypes.js';
import { LESSON_STATE } from '../../constants/rules.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { listStudentMissions } from '../../services/missionService.js';
import Button from '../../components/common/Button.jsx';
import Card from '../../components/common/Card.jsx';
import { ErrorState, LoadingState, PageHeader, StatusPill } from '../../components/common/Display.jsx';
import Icon from '../../components/common/Icon.jsx';
import { ProgressBar } from '../../components/common/Progress.jsx';
import { StatePill, gameIcon } from '../../components/student/CourseMap.jsx';

/**
 * One mission card per module (manuscript Table 1: each module has one
 * mission with many levels). Opening a card shows its level map.
 */
export default function MissionsPage() {
  useDocumentTitle('Missions');
  const { user } = useAuth();
  const { data, error, isLoading, reload } = useAsync(() => listStudentMissions(user._id), [user._id]);

  if (isLoading) return <LoadingState label="Loading missions…" />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  return (
    <div className="page">
      <PageHeader
        eyebrow="Practice"
        title="Missions"
        subtitle="Each module has one mission with many levels. It unlocks when you finish every topic of the module."
      />
      {data.filter((group) => group.mission.totalLevels > 0 || group.totalLessons > 0).map((group, groupIndex) => {
        const { module, mission } = group;
        const info = GAME_TYPE_INFO[mission.mainGameType];
        const moduleLocked = group.moduleState === LESSON_STATE.LOCKED;
        const missionLocked = mission.state === LESSON_STATE.LOCKED;
        const path = `/student/modules/${module._id}/mission`;
        return (
          <Card key={module._id} className={`game-section mission-card anim-fade-up ${missionLocked ? 'game-section--locked' : ''}`} style={{ '--i': groupIndex }}>
            <div className="game-section__header">
              <span className="game-section__icon"><Icon name={missionLocked ? 'lock' : gameIcon(mission.mainGameType)} size={26} /></span>
              <div style={{ flex: 1, minWidth: 200 }}>
                <span className="page-header__eyebrow">Module {module.moduleNumber} · {info?.label} game</span>
                <h2>{mission.title}</h2>
                <p className="text-sm text-muted">{info?.shortDescription}</p>
              </div>
              <StatusPill tone={mission.totalLevels && mission.passedLevels === mission.totalLevels ? 'green' : 'neutral'} icon="target">
                {mission.passedLevels}/{mission.totalLevels} levels
              </StatusPill>
              <StatePill state={mission.state} />
            </div>
            <ProgressBar value={mission.progressPercent} size="sm" tone="green" label={`${mission.passedLevels} of ${mission.totalLevels} levels passed`} />
            <ol className="mission-card__dots" aria-label="Levels">
              {mission.levels.map((level) => (
                <li
                  key={level.mission._id}
                  className={`level-dot ${level.isPassed ? 'is-passed' : level.isAttempted ? 'is-attempted' : ''} ${level.kind === 'review' ? 'is-review' : ''}`}
                  title={`Level ${level.position}${level.kind === 'review' ? ' (review scenario)' : ''}: ${level.mission.scenarioData?.title ?? ''}${level.bestScore !== null ? ` · best ${level.bestScore}%` : ''}`}
                >
                  {level.isPassed ? <Icon name="check" size={12} strokeWidth={3} /> : level.position}
                </li>
              ))}
            </ol>
            <div className="mission-card__foot">
              {moduleLocked ? (
                <p className="text-sm text-muted"><Icon name="lock" size={14} /> Clear Module {module.moduleNumber - 1} to unlock this module.</p>
              ) : missionLocked ? (
                <p className="text-sm text-muted">
                  <Icon name="lock" size={14} /> Unlocks after every topic is finished ({group.completedLessons} of {group.totalLessons} done).{' '}
                  <Link to={`/student/modules/${module._id}`}>Go to the topics</Link>
                </p>
              ) : (
                <Button icon="target" to={path}>{mission.state === LESSON_STATE.COMPLETED ? 'Review the levels' : 'Open mission'}</Button>
              )}
            </div>
          </Card>
        );
      })}
    </div>
  );
}
