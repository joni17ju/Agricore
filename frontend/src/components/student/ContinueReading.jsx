/**
 * Student dashboard: the hero's Continue button, the "Continue reading"
 * carousel of modules and the Next Mission card. The data comes from the
 * dashboard request (backend/utils/continueReading.js).
 */
import { useRef } from 'react';
import { Link } from 'react-router-dom';
import Button from '../common/Button.jsx';
import Card from '../common/Card.jsx';
import Icon from '../common/Icon.jsx';
import { ProgressBar } from '../common/Progress.jsx';
import './continue-reading.css';

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Where a lesson opens: at the saved 4 A's step when there is one. */
export const lessonHref = (lessonId, stage = null) => `/student/lessons/${lessonId}${stage ? `#${stage}` : ''}`;

/** The address the Continue target opens. */
export function continueHref(target) {
  if (!target) return '/student/modules';
  if (target.kind === 'mission') return `/student/modules/${target.moduleId}/mission`;
  return lessonHref(target.lessonId, target.stage);
}

/** The hero button's words: a new student starts, a finished one reviews. */
export function continueLabel(reading) {
  if (!reading?.continueTarget) return 'Continue reading';
  if (reading.isNew) return `Start Module ${reading.continueTarget.moduleNumber}`;
  if (reading.continueTarget.kind === 'review') return 'Review lessons';
  return 'Continue reading';
}

export function HeroContinueButton({ reading }) {
  if (!reading?.continueTarget) return null;
  return (
    <Button className="welcome-banner__continue touch-44" variant="soft" icon="book" to={continueHref(reading.continueTarget)}>
      {continueLabel(reading)}
    </Button>
  );
}

function moduleHref(m) {
  if (m.nextLesson) return lessonHref(m.nextLesson.lessonId, m.nextLesson.position?.stage);
  if (m.mission.state === 'open') return `/student/modules/${m.moduleId}/mission`;
  return `/student/modules/${m.moduleId}`;
}

function missionChip(mission) {
  if (mission.state === 'none') return null;
  if (mission.state === 'locked') return { icon: 'lock', text: 'Locked: read the whole module to unlock', tone: 'locked' };
  if (mission.state === 'cleared') return { icon: 'check-circle', text: `Mission: all ${mission.total} levels passed`, tone: 'done' };
  return { icon: 'target', text: `Mission: ${mission.passed} of ${mission.total} levels passed`, tone: 'open' };
}

function Cover({ module, size = 'md' }) {
  return (
    <span className={`cr-cover cr-cover--${size}`} aria-hidden="true">
      {module.coverImage
        ? <img src={module.coverImage} alt="" loading="lazy" decoding="async" />
        : <Icon name="sprout" size={size === 'sm' ? 22 : 36} />}
    </span>
  );
}

function ModuleCard({ module }) {
  const started = module.state === 'in-progress';
  const chip = missionChip(module.mission);
  const action = started ? 'Continue' : 'Start';
  return (
    <li className="cr-track__item">
      <Link className="cr-card" to={moduleHref(module)} aria-label={`${action} Module ${module.moduleNumber}: ${module.title}. ${module.lessonsRead} of ${module.lessonsTotal} lessons read.`}>
        <Cover module={module} />
        <span className="cr-card__body">
          <span className="cr-card__tag">Module {module.moduleNumber}</span>
          <span className="cr-card__title">{module.title}</span>
          <ProgressBar value={module.lessonsTotal ? (module.lessonsRead / module.lessonsTotal) * 100 : 0} size="sm" />
          <span className="cr-card__meta">{module.lessonsRead} of {module.lessonsTotal} lessons read</span>
          {module.nextLesson && <span className="cr-card__next">Next: {module.nextLesson.title}</span>}
          {chip && <span className={`cr-chip cr-chip--${chip.tone}`}><Icon name={chip.icon} size={14} /> {chip.text}</span>}
          <span className="cr-card__action btn btn--primary btn--sm">{action} <Icon name="arrow-right" size={16} /></span>
        </span>
      </Link>
    </li>
  );
}

/** A brand new student: one large friendly card. */
function StartCard({ module }) {
  return (
    <Link className="cr-start" to={moduleHref(module)}>
      <Cover module={module} size="lg" />
      <span className="cr-start__body">
        <span className="cr-card__tag">Your first step</span>
        <span className="cr-start__title">Start Module {module.moduleNumber}: {module.title}</span>
        <span className="cr-card__meta">{module.lessonsTotal} short lessons. Read them, then play the mission.</span>
        <span className="cr-card__action btn btn--primary">Start <Icon name="arrow-right" size={16} /></span>
      </span>
    </Link>
  );
}

export function ContinueReadingSection({ reading }) {
  const track = useRef(null);
  if (!reading || reading.modules.length === 0) return null;
  const active = reading.modules.filter((m) => m.state !== 'completed');
  const completed = reading.modules.filter((m) => m.state === 'completed');

  const scroll = (direction) => {
    const node = track.current;
    if (!node) return;
    const item = node.querySelector('.cr-track__item');
    const step = item ? item.getBoundingClientRect().width + 16 : node.clientWidth * 0.8;
    node.scrollBy({ left: direction * step, behavior: reducedMotion() ? 'auto' : 'smooth' });
  };
  const onKey = (event) => {
    if (event.key === 'ArrowRight') { event.preventDefault(); scroll(1); }
    if (event.key === 'ArrowLeft') { event.preventDefault(); scroll(-1); }
  };

  return (
    <section className="continue-reading anim-fade-up" aria-labelledby="continue-reading-title">
      <header className="continue-reading__head">
        <h2 id="continue-reading-title" className="continue-reading__title"><Icon name="book" size={20} /> Continue reading</h2>
        {!reading.isNew && active.length > 1 && (
          <div className="continue-reading__arrows" role="group" aria-label="Scroll the modules">
            <button type="button" className="icon-btn icon-btn--outline touch-44" aria-label="Previous modules" aria-controls="continue-reading-track" onClick={() => scroll(-1)}><Icon name="chevron-left" size={20} /></button>
            <button type="button" className="icon-btn icon-btn--outline touch-44" aria-label="Next modules" aria-controls="continue-reading-track" onClick={() => scroll(1)}><Icon name="chevron-right" size={20} /></button>
          </div>
        )}
      </header>
      {reading.isNew && active[0] ? <StartCard module={active[0]} /> : active.length > 0 && (
        <ul id="continue-reading-track" className="cr-track" ref={track} tabIndex={0} onKeyDown={onKey} aria-label="Modules to read. Use the left and right arrow keys to scroll.">
          {active.map((module) => <ModuleCard key={module.moduleId} module={module} />)}
        </ul>
      )}
      {completed.length > 0 && (
        <div className="cr-done">
          <h3 className="cr-done__title">Completed</h3>
          <ul className="cr-done__list">
            {completed.map((module) => (
              <li key={module.moduleId} className="cr-done__item">
                <Cover module={module} size="sm" />
                <span className="cr-done__name"><Icon name="check-circle" size={16} className="cr-done__check" /> Module {module.moduleNumber}: {module.title}</span>
                <Button size="sm" variant="secondary" className="touch-44" to={`/student/modules/${module.moduleId}`} aria-label={`Review Module ${module.moduleNumber}: ${module.title}`}>Review</Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/** Replaces the old Current Module card, in the same place and size. */
export function NextMissionCard({ next, index = 0 }) {
  if (!next) return null;
  if (next.state === 'open') {
    return (
      <Card title="Next Mission" icon="target" className="anim-fade-up next-mission" style={{ '--i': index }}>
        <p className="next-mission__where">Module {next.moduleNumber}, Level {next.level}</p>
        <h3 className="next-mission__title">{next.title}</h3>
        {next.practices && <p className="text-muted next-mission__line">You will practice: {next.practices}</p>}
        <p className="next-mission__xp"><Icon name="star" size={16} /> Up to {next.xp} XP</p>
        <Button icon="play" className="touch-44" to={`/student/missions/${next.missionId}/play`}>Play</Button>
      </Card>
    );
  }
  if (next.state === 'locked') {
    return (
      <Card title="Next Mission" icon="target" className="anim-fade-up next-mission" style={{ '--i': index }}>
        <p className="next-mission__lock"><Icon name="lock" size={22} /> <span>{next.message}</span></p>
        <p className="text-muted next-mission__line">Module {next.moduleNumber}: {next.moduleTitle}. {next.lessonsLeft} {next.lessonsLeft === 1 ? 'lesson' : 'lessons'} left to read.</p>
        {next.nextLesson && <Link className="next-mission__link touch-44" to={lessonHref(next.nextLesson.lessonId, next.nextLesson.stage)}>Continue reading <Icon name="arrow-right" size={16} /></Link>}
      </Card>
    );
  }
  return (
    <Card title="Next Mission" icon="target" className="anim-fade-up next-mission" style={{ '--i': index }}>
      <p className="next-mission__lock next-mission__lock--done"><Icon name="trophy" size={22} /> <span>Great job! All missions cleared.</span></p>
      {next.suggestion && <p className="text-muted next-mission__line">Next up: Module {next.suggestion.moduleNumber}, {next.suggestion.title}.</p>}
      <Link className="next-mission__link touch-44" to="/student/leaderboard">See the leaderboard <Icon name="arrow-right" size={16} /></Link>
    </Card>
  );
}
