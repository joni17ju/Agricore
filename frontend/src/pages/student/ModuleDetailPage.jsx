import { useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { GAME_TYPE_INFO } from '../../constants/gameTypes.js';
import { LESSON_STATE } from '../../constants/rules.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { useSeenUnlocks } from '../../hooks/useSeenUnlocks.js';
import { getStudentModule } from '../../services/progressService.js';
import Button from '../../components/common/Button.jsx';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../../components/common/Display.jsx';
import Icon from '../../components/common/Icon.jsx';
import { ProgressBar } from '../../components/common/Progress.jsx';
import { StatePill, TopicCard, gameIcon, moduleCoverSrc, moduleDescription } from '../../components/student/CourseMap.jsx';
import { CoverCreditButton } from '../../components/student/CoverCredits.jsx';
import { playLabel } from '../../utils/playLabel.js';

export default function ModuleDetailPage() {
  const { moduleId } = useParams();
  const { user } = useAuth();
  const { data: entry, error, isLoading, reload } = useAsync(() => getStudentModule(user._id, moduleId), [user._id, moduleId]);
  const unlocks = useSeenUnlocks(user._id, 'topics');
  useDocumentTitle(entry ? `Module ${entry.module.moduleNumber}` : 'Module');

  useEffect(() => {
    if (!entry) return undefined;
    const ids = entry.lessons.filter((l) => l.state !== LESSON_STATE.LOCKED).map((l) => l.lesson._id);
    const timeout = setTimeout(() => unlocks.markSeen(ids), 1800);
    return () => clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry]);

  if (isLoading) return <LoadingState label="Loading module…" />;
  if (error) return <ErrorState error={error} onRetry={reload} backTo="/student/modules" />;

  const { module } = entry;
  if (entry.state === LESSON_STATE.LOCKED) {
    return <ErrorState error={{ status: 403, message: `Clear Module ${module.moduleNumber - 1} to unlock this module.` }} backTo="/student/modules" />;
  }

  return (
    <div className="page">
      <PageHeader title="Course Modules" backTo="/student/modules" backLabel="Back to modules" />

      {/* The module's cover image behind a dark wash, so the white text stays readable; the green gradient shows if it cannot load. */}
      <section className="module-hero module-hero--cover anim-fade-up" style={{ '--module-cover': `url("${moduleCoverSrc(module)}")` }}>
        <div className="module-hero__row">
          <div>
            <h1>Module {module.moduleNumber}: {module.title}</h1>
          </div>
          <StatePill state={entry.state} />
        </div>
        {/* A green bar on a light track that shows on the photo, with the count and the percent. */}
        <ProgressBar
          value={entry.progressPercent}
          size="lg"
          tone="green"
          className="module-hero__progress"
          label={`${entry.completedLessons} of ${entry.totalLessons} topics cleared`}
          showValue
        />
        <CoverCreditButton module={module} className="module-hero__credit" />
        <p>
          <Icon name={gameIcon(module.gameType)} size={14} style={{ display: 'inline', verticalAlign: '-2px' }} /> {GAME_TYPE_INFO[module.gameType].label} game ·{' '}
          {moduleDescription(module)}
        </p>
      </section>

      {/* A module an instructor has created but not filled in yet. */}
      {entry.lessons.length === 0 && (
        <EmptyState
          icon="file"
          title="No topics yet"
          message="Your instructor is still preparing this module. Check back soon."
        />
      )}

      <div className="topic-grid">
        {entry.lessons.map((lessonEntry, index) => (
          <TopicCard
            key={lessonEntry.lesson._id}
            entry={lessonEntry}
            module={module}
            index={index + 1}
            playUnlock={unlocks.hasSeenAny && lessonEntry.lesson.lessonNumber > 1 && unlocks.isNewlyUnlocked(lessonEntry.lesson._id, lessonEntry.state !== LESSON_STATE.LOCKED)}
          />
        ))}
      </div>

      {/* The module's one mission (manuscript Table 1), after its topics. */}
      {entry.mission.totalLevels > 0 && (
        <section className={`module-mission-card anim-fade-up ${entry.mission.isUnlocked ? '' : 'is-locked'}`} aria-labelledby="module-mission-title">
          <span className="module-mission-card__icon"><Icon name={entry.mission.isUnlocked ? gameIcon(entry.mission.mainGameType) : 'lock'} size={26} /></span>
          <div className="module-mission-card__body">
            <span className="page-header__eyebrow">{entry.mission.gameLabel} game · {entry.mission.totalLevels} levels</span>
            <h2 id="module-mission-title">{entry.mission.title}</h2>
            <ProgressBar value={entry.mission.progressPercent} size="sm" tone="green" label={`${entry.mission.passedLevels} of ${entry.mission.totalLevels} levels passed`} showValue />
            {!entry.mission.isUnlocked && (
              <p className="text-sm text-muted">
                <Icon name="lock" size={14} /> Unlocks after you finish every topic above ({entry.completedLessons} of {entry.totalLessons} done).
              </p>
            )}
          </div>
          {entry.mission.isUnlocked && (
            <Button icon={entry.mission.state === LESSON_STATE.COMPLETED ? 'refresh' : 'play'} to={`/student/modules/${module._id}/mission`}>
              {playLabel({ passed: entry.mission.state === LESSON_STATE.COMPLETED, started: entry.mission.levels.some((l) => l.isPassed || l.isAttempted) })}
            </Button>
          )}
        </section>
      )}
    </div>
  );
}
