import { Link, useLocation, useParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { GAME_TYPES, GAME_TYPE_INFO, missionGameType } from '../../constants/gameTypes.js';
import { LESSON_STATE } from '../../constants/rules.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { getStudentModule } from '../../services/progressService.js';
import { getModuleReading } from '../../services/moduleService.js';
import ReadingLock from '../../components/student/ReadingLock.jsx';
import Button from '../../components/common/Button.jsx';
import { ErrorState, LoadingState, PageHeader } from '../../components/common/Display.jsx';
import Icon from '../../components/common/Icon.jsx';
import { ProgressBar } from '../../components/common/Progress.jsx';
import { StatePill, gameIcon } from '../../components/student/CourseMap.jsx';

/** One level on the map: a numbered stop that opens the level when it is unlocked. */
function LevelStop({ level, module, index }) {
  const locked = level.state === LESSON_STATE.LOCKED;
  const type = missionGameType(module, level.mission);
  const body = (
    <>
      <span className={`level-stop__dot is-${level.state}`} aria-hidden="true">
        {level.isPassed ? <Icon name="check" size={18} strokeWidth={3} /> : locked ? <Icon name="lock" size={15} /> : level.position}
      </span>
      <span className="level-stop__text">
        <span className="level-stop__kicker">Level {level.position}{level.kind === 'review' ? ' · Review scenario' : ''}</span>
        <strong>{level.mission.scenarioData?.title ?? `Level ${level.position}`}</strong>
        <small>
          {GAME_TYPE_INFO[type]?.label ?? type} · {level.lesson.title}
        </small>
      </span>
      <span className="level-stop__score">
        {level.bestScore !== null ? `${level.bestScore}%` : locked ? '' : `+${level.mission.maxXP} XP`}
      </span>
    </>
  );
  const className = `level-stop is-${level.state} ${level.kind === 'review' ? 'is-review' : ''} anim-fade-up`;
  return (
    <li style={{ '--i': index }}>
      {locked ? (
        <div className={className} aria-disabled="true" aria-label={`Level ${level.position}: locked`}>{body}</div>
      ) : (
        <Link
          to={`/student/missions/${level.mission._id}/play`}
          className={className}
          aria-label={`Level ${level.position}: ${level.mission.scenarioData?.title ?? ''}${level.isPassed ? `, passed${level.bestScore !== null ? `, best ${level.bestScore}%` : ''}` : ', play'}`}
        >
          {body}
        </Link>
      )}
    </li>
  );
}

/**
 * A module's one mission (manuscript Table 1): the level map. Levels of the
 * module's main game come first, then any other game's levels as "Review
 * scenarios". It unlocks once every topic of the module is finished; each
 * level opens when the one before it is passed.
 */
export default function ModuleMissionPage() {
  const { moduleId } = useParams();
  const { user } = useAuth();
  // "Finish module" on the last level comes back here with a celebration.
  const finished = useLocation().state?.moduleFinished === true;
  const { data: entry, error, isLoading, reload } = useAsync(() => getStudentModule(user._id, moduleId), [user._id, moduleId]);
  const { data: reading } = useAsync(() => getModuleReading(moduleId), [moduleId]);
  const gated = Boolean(reading && !reading.unlocked);
  useDocumentTitle(entry ? entry.mission.title : 'Mission');

  if (isLoading) return <LoadingState label="Loading mission…" />;
  if (error) return <ErrorState error={error} onRetry={reload} backTo="/student/missions" />;

  const { module, mission } = entry;
  if (entry.state === LESSON_STATE.LOCKED) {
    return <ErrorState error={{ status: 403, message: `Clear Module ${module.moduleNumber - 1} to unlock this module and its mission.` }} backTo="/student/missions" />;
  }
  const main = mission.levels.filter((level) => level.kind === 'main');
  // Module 3's main levels are the photo Pest Identification game: name it (and offer the Pest Dex).
  const pestGame = main.some((level) => missionGameType(module, level.mission) === GAME_TYPES.PEST_ID);
  const shownType = pestGame ? GAME_TYPES.PEST_ID : mission.mainGameType;
  const info = GAME_TYPE_INFO[shownType];
  const review = mission.levels.filter((level) => level.kind === 'review');
  const next = gated ? null : mission.levels.find((level) => !level.isPassed && level.state !== LESSON_STATE.LOCKED);
  const unfinished = entry.lessons.filter((lesson) => lesson.state !== LESSON_STATE.COMPLETED);

  return (
    <div className="page">
      <PageHeader title="Mission" backTo="/student/missions" backLabel="All missions" />

      {finished && (
        <section className="module-finished anim-pop" role="status">
          <div className="leaf-confetti" aria-hidden="true">
            {Array.from({ length: 14 }, (_, i) => (
              <span key={i} style={{ '--x': `${(i * 37) % 100}%`, '--delay': `${(i % 7) * 120}ms`, '--drift': `${((i % 5) - 2) * 30}px`, '--turn': `${180 + i * 30}deg` }} />
            ))}
          </div>
          <Icon name="trophy" size={30} />
          <div>
            <strong>{entry.isCleared ? `${mission.title} complete!` : 'Last level passed!'}</strong>
            <p>{entry.isCleared ? 'Every level is passed. Well done!' : `Pass the remaining levels (${mission.totalLevels - mission.passedLevels} left) to clear the module.`}</p>
          </div>
        </section>
      )}

      <section className="module-hero mission-hero anim-fade-up">
        <div className="module-hero__row">
          <div>
            <span className="mission-hero__kicker"><Icon name={gameIcon(shownType)} size={14} /> {info?.label} game</span>
            <h1>{mission.title}</h1>
            <p>{mission.passedLevels} of {mission.totalLevels} levels passed</p>
          </div>
          <StatePill state={mission.state} />
        </div>
        <ProgressBar value={mission.progressPercent} size="md" label={`${mission.passedLevels} of ${mission.totalLevels} levels passed`} />
        <p>{info?.shortDescription}</p>
        {(next || pestGame) && (
          <div className="mission-hero__actions">
            {next && (
              <Button size="lg" icon="play" to={`/student/missions/${next.mission._id}/play`}>
                {mission.passedLevels ? 'Continue' : 'Start'}: Level {next.position}
              </Button>
            )}
            {pestGame && <Button variant="secondary" icon="book" to="/student/pest-dex">Pest Dex</Button>}
          </div>
        )}
      </section>

      {gated && <ReadingLock reading={reading} />}

      {!mission.isUnlocked && !gated && (
        <section className="mission-locked anim-fade-up" role="note">
          <Icon name="lock" size={22} />
          <div>
            <h2>Finish the topics to unlock this mission</h2>
            <p>{entry.completedLessons} of {entry.totalLessons} topics finished. Read each topic to the end and press <strong>I finished this topic</strong>.</p>
            <ul>
              {unfinished.map((lessonEntry) => (
                <li key={lessonEntry.lesson._id}>
                  {lessonEntry.state === LESSON_STATE.LOCKED ? (
                    <span className="text-muted"><Icon name="lock" size={13} /> Topic {lessonEntry.lesson.lessonNumber}: {lessonEntry.lesson.title}</span>
                  ) : (
                    <Link to={`/student/lessons/${lessonEntry.lesson._id}`}><Icon name="book" size={13} /> Topic {lessonEntry.lesson.lessonNumber}: {lessonEntry.lesson.title}</Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {mission.totalLevels === 0 ? (
        <p className="text-muted">This module has no mission levels yet.</p>
      ) : (
        <>
          <section className="level-map" aria-label={`${mission.title}: levels`}>
            <h2 className="level-map__title"><Icon name={gameIcon(shownType)} size={18} /> {info?.label} levels</h2>
            <ol className="level-map__path">
              {main.map((level, i) => <LevelStop key={level.mission._id} level={gated ? { ...level, state: LESSON_STATE.LOCKED } : level} module={module} index={i} />)}
            </ol>
          </section>
          {review.length > 0 && (
            <section className="level-map level-map--review" aria-label="Review scenarios">
              <h2 className="level-map__title"><Icon name="refresh" size={18} /> Review scenarios</h2>
              <p className="text-sm text-muted">Extra levels that review the topics with another kind of game. They count toward the mission like every other level.</p>
              <ol className="level-map__path">
                {review.map((level, i) => <LevelStop key={level.mission._id} level={gated ? { ...level, state: LESSON_STATE.LOCKED } : level} module={module} index={main.length + i} />)}
              </ol>
            </section>
          )}
        </>
      )}
    </div>
  );
}
