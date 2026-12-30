import { useEffect } from 'react';
import { formatClock, missionCode } from '../../utils/format.js';
import { useMissionSound } from './sound/MissionSound.jsx';
import Button from '../common/Button.jsx';
import { CountUp, StatusPill } from '../common/Display.jsx';
import Icon from '../common/Icon.jsx';
import { ProgressBar, ProgressRing } from '../common/Progress.jsx';
import BadgeTile from '../student/BadgeTile.jsx';
import { NextStepActions } from '../student/LessonNextStep.jsx';
import { missionGameType } from '../../constants/gameTypes.js';
import { useEditMarks } from './edit/editMode.js';
import { describeFeedback } from './missionFeedback.js';
import PopulationSeason from './population/PopulationSeason.jsx';
import IpmSeasonReport from './ipmfarm/IpmSeasonReport.jsx';
import LabellingReview from './labelling/LabellingReview.jsx';
import ClinicReview from './clinic/ClinicReview.jsx';
import PestReview from './pest/PestReview.jsx';
import LevelActions from './labelling/LevelActions.jsx';

const LEAVES = Array.from({ length: 14 }, (_, i) => i);

function nextStepLink(nextStep) {
  if (!nextStep) return null;
  if (nextStep.mission) {
    return { to: `/student/missions/${nextStep.mission._id}/play`, label: 'Next Level' };
  }
  return { to: `/student/lessons/${nextStep.lesson._id}`, label: 'Next Topic' };
}

/**
 * The Bug Lab clock on the result screen (from the server): the time, the
 * speed bonus, and this run's XP split. Only a better total than the best
 * run so far adds XP, so "XP added" can be smaller than the run's total.
 */
function SpeedSplit({ timer, isPassed, xpEarned }) {
  const bonus = Math.round((Number(timer.speedFactor) || 0) * 100);
  const total = (Number(timer.accuracyXP) || 0) + (Number(timer.speedBonusXP) || 0);
  return (
    <dl className="mission-result__speed" aria-label="Time and speed bonus">
      <div><dt><Icon name="clock" size={14} /> Time</dt><dd>{formatClock(Math.round(timer.timeSpentSeconds ?? 0))} <small>of {formatClock(timer.limitSeconds ?? 0)}</small></dd></div>
      <div><dt><Icon name="flame" size={14} /> Speed bonus</dt><dd>{bonus}%</dd></div>
      <div><dt><Icon name="target" size={14} /> Accuracy XP</dt><dd>{isPassed ? timer.accuracyXP : 0}</dd></div>
      <div><dt><Icon name="star" size={14} /> Speed bonus XP</dt><dd>{isPassed ? timer.speedBonusXP : 0}</dd></div>
      {isPassed && xpEarned < total && xpEarned > 0 && <p className="text-muted">This run is worth {total} XP. You get the {xpEarned} XP that beats your best run.</p>}
    </dl>
  );
}

/** Result screen after a mission attempt: score, XP, badges, unlocks and feedback. */
export default function MissionResult({ result, answers, mission, module, onRetry, isRetrying = false }) {
  const { isPassed, score, xpEarned, totalXP, level, leveledUp, newBadges, unlockedLessons, unlockedModule, moduleCleared, rankBefore, rankAfter } = result;
  const sound = useMissionSound();
  const ed = useEditMarks();

  // The server's verdict: a fanfare for a pass (70% or more), a soft try-again tone otherwise,
  // then a sparkle for each newly earned badge.
  useEffect(() => {
    if (isPassed) sound.victory();
    else sound.fail();
    const timer = newBadges?.length ? window.setTimeout(() => sound.badge(), 1100) : null;
    return () => timer && window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);
  const gameType = missionGameType(module, mission);
  const feedback = describeFeedback({ gameType, scenarioData: mission.scenarioData, breakdown: result.breakdown, answers, review: result.review });
  const next = nextStepLink(result.nextStep);
  // Passed: the same next step as the end of the lesson (next level, topic or module).
  const lessonNext = isPassed ? result.lessonNext : null;
  const nextLabel = lessonNext?.primary?.kind === 'mission' ? 'Next level' : undefined;
  const rankImproved = rankBefore && rankAfter && rankAfter < rankBefore;
  // Every game type ends with the same level buttons (utils/curriculum.js levelEndActions: next level, retry, finish module).
  const hasLevelEnd = Boolean(result.levelEnd);

  return (
    <div className={`mission-result ${isPassed ? 'is-success' : 'is-failure'}`}>
      {isPassed && (
        <div className="leaf-confetti" aria-hidden="true">
          {LEAVES.map((i) => (
            <span key={i} style={{ '--x': `${(i * 37) % 100}%`, '--delay': `${(i % 7) * 120}ms`, '--drift': `${((i % 5) - 2) * 30}px`, '--turn': `${180 + i * 30}deg` }} />
          ))}
        </div>
      )}

      <section className="mission-result__hero">
        <span className="mission-result__icon">
          <Icon name={isPassed ? 'trophy' : 'refresh'} size={34} />
        </span>
        <p className="mission-result__code">{missionCode(module, mission)} · {mission.scenarioData.title}</p>
        <h1>{isPassed ? (moduleCleared ? 'Module Cleared!' : 'Level Cleared!') : 'Not quite yet'}</h1>
        <p className="text-muted">
          {isPassed
            ? 'Great work protecting the crops. Your progress has been saved.'
            : 'You need 70% to pass. Review the feedback below and try again. Only improvements earn more XP.'}
        </p>

        <div className="mission-result__scores">
          <ProgressRing value={score} size={128} stroke={12} tone={isPassed ? 'green' : 'amber'} label={`Score ${score}%`}>
            <div>
              <strong className="mission-result__score"><CountUp value={score} />%</strong>
              <span className="mission-result__score-label">Score</span>
            </div>
          </ProgressRing>

          <div className="mission-result__xp">
            <div className="mission-result__xp-gain">
              <Icon name="star" size={22} />
              +<CountUp value={xpEarned} duration={1100} /> XP
              {xpEarned > 0 && <span className="xp-float" aria-hidden="true">+{xpEarned}</span>}
            </div>
            {xpEarned === 0 && isPassed && <small className="text-muted">Beat your best score to earn more XP.</small>}
            {result.timer && <SpeedSplit timer={result.timer} isPassed={isPassed} xpEarned={xpEarned} />}
            <ProgressBar value={level.progressPercent} tone="gold" label={`Level ${level.level}`} showValue />
            <div className="row">
              <StatusPill tone="green" icon="star">
                <CountUp value={totalXP} /> total XP
              </StatusPill>
              {leveledUp && <StatusPill tone="gold" icon="sparkles" className="anim-pop">Level up!</StatusPill>}
              {rankImproved && <StatusPill tone="blue" icon="trend-up" className="anim-pop">Rank #{rankBefore} → #{rankAfter}</StatusPill>}
            </div>
          </div>
        </div>
      </section>

      {/* The one row of end-of-level actions, right under the score and XP (utils/curriculum.js levelEndActions). */}
      {hasLevelEnd && (
        <section className="mission-result__next" aria-label="What to do next">
          <LevelActions result={result} onRetry={onRetry} isRetrying={isRetrying} />
        </section>
      )}

      {!hasLevelEnd && lessonNext?.primary && (
        <section className="mission-result__next" aria-label="What to do next">
          <NextStepActions step={{ ...lessonNext, secondary: null }} primaryLabel={nextLabel} />
        </section>
      )}

      {(unlockedModule || unlockedLessons.length > 0) && (
        <section className="mission-result__unlocks">
          {unlockedModule && (
            <div className="unlock-banner anim-pop" style={{ '--i': 1 }}>
              <span className="unlock-banner__icon"><Icon name="unlock" size={20} /></span>
              <span>Module {unlockedModule.moduleNumber}: <strong>{unlockedModule.title}</strong> unlocked!</span>
            </div>
          )}
          {unlockedLessons.map((lesson, index) => (
            <div key={lesson._id} className="unlock-banner anim-pop" style={{ '--i': index + 3 }}>
              <span className="unlock-banner__icon"><Icon name="unlock" size={20} /></span>
              <span>New topic unlocked: <strong>{lesson.title}</strong></span>
            </div>
          ))}
        </section>
      )}

      {newBadges.length > 0 && (
        <section className="mission-result__badges">
          <h2><Icon name="award" size={20} /> New badge{newBadges.length > 1 ? 's' : ''} earned</h2>
          <div className="badge-grid">
            {newBadges.map((badge, index) => (
              <BadgeTile key={badge.code} badge={{ ...badge, isEarned: true }} index={index + 2} reveal />
            ))}
          </div>
        </section>
      )}

      {gameType === 'population-sim' && <PopulationSeason breakdown={result.breakdown} />}
      {gameType === 'ipm-farm' && <IpmSeasonReport breakdown={result.breakdown} />}
      {(gameType === 'photo-labelling' || gameType === 'drag-and-drop') && <LabellingReview breakdown={result.breakdown} />}
      {gameType === 'plant-clinic' && <ClinicReview breakdown={result.breakdown} mission={mission} />}
      {gameType === 'pest-identification' && <PestReview breakdown={result.breakdown} />}

      <section className="mission-result__feedback">
        <h2><Icon name="clipboard" size={20} /> Feedback</h2>
        <ul className="feedback-list">
          {feedback.map((line, index) => (
            <li key={index} className={`feedback-list__item ${line.ok ? 'is-ok' : 'is-miss'} anim-fade-up`} style={{ '--i': index + 3 }}>
              <span className="feedback-list__icon"><Icon name={line.ok ? 'check' : 'x'} size={14} strokeWidth={2.6} /></span>
              <div>
                <strong>{line.title}</strong>
                {line.detail && <p {...ed(line.edit)}>{line.detail}</p>}
              </div>
            </li>
          ))}
        </ul>
      </section>

      {!hasLevelEnd && <footer className="mission-result__actions">
        <Button variant="secondary" icon="arrow-left" to={`/student/modules/${module._id}/mission`}>Back to the level map</Button>
        <Button variant={isPassed ? 'secondary' : 'primary'} icon="refresh" onClick={onRetry} isLoading={isRetrying}>
          {isPassed ? 'Play Again' : 'Try Again'}
        </Button>
        {isPassed && !lessonNext?.primary && next && (
          <Button size="lg" iconRight="arrow-right" to={next.to}>{next.label}</Button>
        )}
      </footer>}
    </div>
  );
}
