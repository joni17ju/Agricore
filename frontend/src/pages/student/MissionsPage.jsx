import { useState } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { GAME_TYPE_INFO } from '../../constants/gameTypes.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { listStudentMissions } from '../../services/missionService.js';
import Button from '../../components/common/Button.jsx';
import { ErrorState, LoadingState, PageHeader } from '../../components/common/Display.jsx';
import Icon from '../../components/common/Icon.jsx';
import { ProgressBar } from '../../components/common/Progress.jsx';
import { gameIcon } from '../../components/student/CourseMap.jsx';
import { bestScore, levelName, levelNodes, lockReason, missionAction, missionPath, missionView, missionsSummary, nextUp, playPath } from '../../utils/missionsOverview.js';
import '../../components/student/missions.css';

/** The level path: one node per level, joined by a line, with the level name under it. */
function LevelPath({ group }) {
  const nodes = levelNodes(group);
  return (
    <ol className="mpath" aria-label={`Levels of ${group.mission.title}`}>
      {nodes.map(({ level, name, state }) => (
        <li key={level.mission._id} className={`mpath__level is-${state}`} aria-current={state === 'current' ? 'step' : undefined}>
          <span className="mpath__node" aria-hidden="true">
            {state === 'done' ? <Icon name="check" size={16} strokeWidth={3} /> : state === 'locked' ? <Icon name="lock" size={14} /> : level.position}
          </span>
          <span className="mpath__name">
            <span className="visually-hidden">Level {level.position}: </span>{name}
            <span className="visually-hidden">{state === 'done' ? ', passed' : state === 'current' ? ', play next' : state === 'locked' ? ', locked' : ''}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

function Chips({ group }) {
  const best = bestScore(group);
  return (
    <span className="mcard__chips">
      <span className="mchip"><Icon name="target" size={14} /> {group.mission.passedLevels} of {group.mission.totalLevels} levels passed</span>
      {best !== null && <span className="mchip mchip--gold"><Icon name="star" size={14} /> Best {best}%</span>}
    </span>
  );
}

function MissionCard({ group, groups, index }) {
  const view = missionView(group);
  const [open, setOpen] = useState(view !== 'cleared');
  const info = GAME_TYPE_INFO[group.mission.mainGameType];
  const action = missionAction(group);
  const lock = view === 'locked' ? lockReason(group, groups) : null;
  const titleId = `mcard-${group.module._id}`;
  const label = `Module ${group.module.moduleNumber} · ${info?.label ?? 'Mission'} game`;

  if (view === 'cleared' && !open) {
    // A cleared mission: one short row, with its levels a tap away.
    return (
      <section className="mcard mcard--cleared mcard--row anim-fade-up" style={{ '--i': index }} aria-labelledby={titleId}>
        <span className="mcard__icon is-cleared"><Icon name={gameIcon(group.mission.mainGameType)} size={22} /></span>
        <span className="mcard__rowtext">
          <span className="mcard__label">{label}</span>
          <h2 className="mcard__title" id={titleId}>{group.mission.title}</h2>
        </span>
        <span className="mcard__cleared"><Icon name="check-circle" size={16} /> Cleared</span>
        {bestScore(group) !== null && <span className="mchip mchip--gold"><Icon name="star" size={14} /> Best {bestScore(group)}%</span>}
        <Button size="sm" icon={action.icon} to={action.to} className="mcard__again" aria-label={`${action.label}: ${group.mission.title}`}>{action.label}</Button>
        <Button variant="secondary" size="sm" className="mcard__toggle" iconRight="chevron-down" aria-expanded={false} onClick={() => setOpen(true)}>Show levels</Button>
      </section>
    );
  }

  return (
    <section className={`mcard mcard--${view} anim-fade-up`} style={{ '--i': index }} aria-labelledby={titleId}>
      <div className="mcard__head">
        <span className={`mcard__icon ${view === 'locked' ? 'is-locked' : view === 'cleared' ? 'is-cleared' : ''}`}><Icon name={view === 'locked' ? 'lock' : gameIcon(group.mission.mainGameType)} size={24} /></span>
        <span className="mcard__text">
          <span className="mcard__label">{label}</span>
          <h2 className="mcard__title" id={titleId}>{group.mission.title}</h2>
          {info?.shortDescription && <span className="mcard__desc">{info.shortDescription}</span>}
        </span>
        {view === 'cleared' && (
          <Button variant="secondary" size="sm" className="mcard__toggle" iconRight="chevron-up" aria-expanded onClick={() => setOpen(false)}>Hide levels</Button>
        )}
      </div>
      <div className="mpath-scroll"><LevelPath group={group} /></div>
      <div className="mcard__foot">
        <Chips group={group} />
        {lock ? (
          <span className="mcard__lock">
            <span className="mcard__reason"><Icon name="lock" size={14} /> {lock.text}{lock.progress && <small className="mcard__progress"> ({lock.progress})</small>}</span>
            {lock.link && <Button variant="secondary" size="sm" to={lock.link.to} className="mcard__go">{lock.link.label}</Button>}
          </span>
        ) : action && (
          <Button icon={action.icon} to={action.to} className="mcard__action">{action.label}</Button>
        )}
      </div>
    </section>
  );
}

/**
 * Missions: one mission per module with its levels (manuscript Table 1). A summary, the next
 * level to play, then a card per mission with its level path. Unlock and scoring rules are the
 * server's and are not changed here.
 */
export default function MissionsPage() {
  useDocumentTitle('Missions');
  const { user } = useAuth();
  const { data, error, isLoading, reload } = useAsync(() => listStudentMissions(user._id), [user._id]);

  if (isLoading) return <LoadingState label="Loading missions…" />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const groups = data.filter((group) => group.mission.totalLevels > 0 || group.totalLessons > 0);
  const sum = missionsSummary(groups);
  const next = nextUp(groups);

  return (
    <div className="page missions">
      <PageHeader eyebrow="Practice" title="Missions" subtitle="Each module has one mission with many levels. It unlocks when you finish every topic of the module." />

      <div className="missions__top">
        <section className="msum anim-fade-up" aria-label="Your missions">
          <p className="msum__line">
            <span>Missions cleared <strong>{sum.missionsCleared} of {sum.missionsTotal}</strong></span>
            <span className="msum__sep" aria-hidden="true">|</span>
            <span>Levels passed <strong>{sum.levelsPassed} of {sum.levelsTotal}</strong></span>
          </p>
          <ProgressBar value={sum.levelsTotal ? (sum.levelsPassed / sum.levelsTotal) * 100 : 0} size="md" tone="green" label={`${sum.levelsPassed} of ${sum.levelsTotal} levels passed`} />
        </section>

        <section className="mnext anim-fade-up" aria-labelledby="mnext-title">
          <span className="mnext__icon"><Icon name={next.kind === 'all-cleared' ? 'trophy' : 'play'} size={24} /></span>
          <span className="mnext__text">
            <span className="mnext__kicker" id="mnext-title">Next up</span>
            {next.kind === 'play' && <strong className="mnext__what">Module {next.group.module.moduleNumber}, Level {next.level.position}: {levelName(next.level)}</strong>}
            {next.kind === 'all-cleared' && <strong className="mnext__what">All missions cleared. Play again to beat your best score.</strong>}
            {next.kind === 'none' && <strong className="mnext__what">Finish the topics of your next module to open its mission.</strong>}
          </span>
          {next.kind === 'play' && <Button size="lg" icon="play" to={playPath(next.level)} className="mnext__play">Play</Button>}
          {next.kind === 'all-cleared' && groups[0] && <Button size="lg" variant="secondary" icon="refresh" to={missionPath(groups[0])} className="mnext__play">Play again</Button>}
        </section>
      </div>

      <div className="missions__list">
        {groups.map((group, index) => <MissionCard key={group.module._id} group={group} groups={groups} index={index} />)}
      </div>
    </div>
  );
}
