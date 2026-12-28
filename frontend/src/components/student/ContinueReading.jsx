/**
 * Student dashboard: the hero's Continue button, the "Continue reading"
 * carousel of modules and the Next Mission card. The data comes from the
 * dashboard request (backend/utils/continueReading.js).
 */
import { useEffect, useRef, useState } from 'react';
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
  if (m.state === 'completed') return `/student/modules/${m.moduleId}`;
  return `/student/modules/${m.moduleId}`;
}

const STATE_INFO = Object.freeze({
  'in-progress': { label: 'In progress', icon: 'play', action: 'Continue', variant: 'primary' },
  'not-started': { label: 'Not started', icon: 'clock', action: 'Start', variant: 'primary' },
  completed: { label: 'Completed', icon: 'check-circle', action: 'Review', variant: 'secondary' },
});

/** The round icon on the cover: check, play or an empty circle. */
function StateIcon({ state }) {
  if (state === 'not-started') return <span className="cr-state cr-state--empty" aria-hidden="true" />;
  return <span className={`cr-state cr-state--${state}`} aria-hidden="true"><Icon name={STATE_INFO[state].icon} size={16} /></span>;
}

function missionLine(module) {
  const { mission, state } = module;
  if (mission.state === 'none') return null;
  if (mission.state === 'cleared') return { icon: 'check-circle', text: 'Mission cleared', tone: 'done' };
  if (mission.state === 'locked') return { icon: 'lock', text: 'Locked: read the whole module to unlock', tone: 'locked' };
  const text = `Mission: ${mission.passed} of ${mission.total} levels passed`;
  return { icon: 'target', text, tone: state === 'completed' ? 'done' : 'open' };
}

function Cover({ module, size = 'md' }) {
  return (
    <span className={`cr-cover cr-cover--${size}`} aria-hidden="true">
      {module.coverImage
        ? <img src={module.coverImage} alt="" loading="lazy" decoding="async" />
        : <Icon name="sprout" size={size === 'sm' ? 22 : 40} />}
    </span>
  );
}

function ModuleCard({ module }) {
  const info = STATE_INFO[module.state];
  const percent = module.lessonsTotal ? Math.round((module.lessonsRead / module.lessonsTotal) * 100) : 0;
  const done = module.state === 'completed';
  const mission = missionLine(module);
  const progressText = done ? 'All lessons read' : `${module.lessonsRead} of ${module.lessonsTotal} lessons read, ${percent}%`;
  return (
    <li className="cr-track__item">
      <Link
        className={`cr-card cr-card--${module.state}`}
        to={moduleHref(module)}
        aria-label={`${info.action} Module ${module.moduleNumber}: ${module.title}. ${info.label}. ${progressText}.`}
      >
        <span className="cr-card__cover">
          <Cover module={module} />
          <span className="cr-card__tag">Module {module.moduleNumber}</span>
          <StateIcon state={module.state} />
        </span>
        <span className="cr-card__body">
          <span className={`cr-status cr-status--${module.state}`}><Icon name={info.icon} size={14} /> {info.label}</span>
          <span className="cr-card__title">{module.title}</span>
          <span className="cr-card__progress">
            <ProgressBar value={done ? 100 : percent} size="sm" />
            <span className="cr-card__meta">{progressText}</span>
          </span>
          {!done && module.nextLesson && <span className="cr-card__next">Next: {module.nextLesson.title}</span>}
          {mission && <span className={`cr-card__mission cr-card__mission--${mission.tone}`}><Icon name={mission.icon} size={14} /> {mission.text}</span>}
        </span>
        <span className="cr-card__footer">
          <span className={`btn btn--${info.variant} cr-card__action`}>{info.action} <Icon name="arrow-right" size={16} /></span>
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
        <span className="cr-card__tag cr-card__tag--plain">Your first step</span>
        <span className="cr-start__title">Start Module {module.moduleNumber}: {module.title}</span>
        <span className="cr-card__meta">{module.lessonsTotal} short lessons. Read them, then play the mission.</span>
        <span className="btn btn--primary cr-card__action">Start <Icon name="arrow-right" size={16} /></span>
      </span>
    </Link>
  );
}

const FILTERS = Object.freeze([
  { value: 'all', label: 'All' },
  { value: 'in-progress', label: 'In progress' },
  { value: 'not-started', label: 'Not started' },
  { value: 'completed', label: 'Completed' },
]);
const EMPTY_TEXT = Object.freeze({
  all: 'No modules yet. Check back soon.',
  'in-progress': 'No module in progress. Pick one under Not started.',
  'not-started': 'You have started every module. Great work!',
  completed: 'No completed modules yet. Finish a module to see it here.',
});

export function ContinueReadingSection({ reading }) {
  const track = useRef(null);
  const [filter, setFilter] = useState(null);
  const [edge, setEdge] = useState({ start: true, end: false });
  const [current, setCurrent] = useState(0);
  const panel = useRef(null);
  const list = reading?.modules ?? [];
  const count = (state) => list.filter((m) => m.state === state).length;
  const chosen = filter ?? (count('in-progress') > 0 ? 'in-progress' : 'all');
  const shown = chosen === 'all' ? list : list.filter((m) => m.state === chosen);

  const measure = () => {
    const node = track.current;
    if (!node) return;
    const atEnd = node.scrollLeft + node.clientWidth >= node.scrollWidth - 2;
    setEdge({ start: node.scrollLeft <= 2, end: atEnd });
    // The dots follow the card nearest the left edge (the last dot at the end).
    const items = [...node.querySelectorAll('.cr-track__item')];
    if (items.length === 0) return;
    if (atEnd) { setCurrent(items.length - 1); return; }
    const left = node.getBoundingClientRect().left;
    let best = 0;
    items.forEach((item, i) => { if (Math.abs(item.getBoundingClientRect().left - left) < Math.abs(items[best].getBoundingClientRect().left - left)) best = i; });
    setCurrent(best);
  };
  // While the carousel is on screen on a phone the back to top button hides, so it never covers a card.
  useEffect(() => {
    const node = panel.current;
    if (!node || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(([entry]) => document.body.classList.toggle('cr-in-view', entry.isIntersecting), { threshold: 0.05 });
    observer.observe(node);
    return () => { observer.disconnect(); document.body.classList.remove('cr-in-view'); };
  }, []);
  useEffect(() => {
    measure();
    const node = track.current;
    if (!node) return undefined;
    node.scrollTo?.({ left: 0 });
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [chosen, list.length]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!reading || list.length === 0) return null;

  const scroll = (direction) => {
    const node = track.current;
    if (!node) return;
    const item = node.querySelector('.cr-track__item');
    const step = item ? item.getBoundingClientRect().width + 16 : node.clientWidth * 0.8;
    node.scrollBy({ left: direction * step, behavior: reducedMotion() ? 'auto' : 'smooth' });
  };
  const goTo = (index) => {
    const item = track.current?.querySelectorAll('.cr-track__item')[index];
    if (!item) return;
    track.current.scrollTo({ left: item.offsetLeft - track.current.offsetLeft - (parseFloat(getComputedStyle(track.current).scrollPaddingLeft) || 0), behavior: reducedMotion() ? 'auto' : 'smooth' });
  };
  const onKey = (event) => {
    if (event.key === 'ArrowRight') { event.preventDefault(); scroll(1); }
    if (event.key === 'ArrowLeft') { event.preventDefault(); scroll(-1); }
  };

  return (
    <section className="continue-reading anim-fade-up" aria-labelledby="continue-reading-title" ref={panel}>
      <header className="continue-reading__head">
        <div className="continue-reading__heading">
          <h2 id="continue-reading-title" className="continue-reading__title"><Icon name="book" size={20} /> Continue reading</h2>
          <span className="continue-reading__count">{list.length} {list.length === 1 ? 'module' : 'modules'}</span>
        </div>
        {!reading.isNew && (
          <div className="continue-reading__tools">
            <div className="cr-filters" role="group" aria-label="Show modules">
              {FILTERS.map((item) => (
                <button key={item.value} type="button" className={`cr-filter${chosen === item.value ? ' is-active' : ''}`} aria-pressed={chosen === item.value} onClick={() => setFilter(item.value)}>
                  {item.label}
                </button>
              ))}
            </div>
            <div className="continue-reading__arrows" role="group" aria-label="Scroll the modules">
              <button type="button" className="icon-btn icon-btn--outline touch-44" aria-label="Previous modules" aria-controls="continue-reading-track" disabled={edge.start} onClick={() => scroll(-1)}><Icon name="chevron-left" size={20} /></button>
              <button type="button" className="icon-btn icon-btn--outline touch-44" aria-label="Next modules" aria-controls="continue-reading-track" disabled={edge.end} onClick={() => scroll(1)}><Icon name="chevron-right" size={20} /></button>
            </div>
          </div>
        )}
      </header>
      {reading.isNew && list[0] ? <StartCard module={list[0]} /> : shown.length === 0 ? (
        <p className="cr-empty" role="status"><Icon name="sprout" size={18} /> {EMPTY_TEXT[chosen]}</p>
      ) : (
        <div role="region" aria-label="Modules carousel. Use the left and right arrow keys to scroll.">
          <ul id="continue-reading-track" className="cr-track" ref={track} tabIndex={0} onKeyDown={onKey} onScroll={measure}>
            {shown.map((module) => <ModuleCard key={module.moduleId} module={module} />)}
          </ul>
          {shown.length > 1 && (
            <div className="cr-dots" role="group" aria-label="Choose a card">
              {shown.map((module, i) => (
                <button key={module.moduleId} type="button" className={`cr-dot${i === current ? ' is-current' : ''}`} aria-label={`Card ${i + 1} of ${shown.length}`} aria-current={i === current ? 'true' : undefined} onClick={() => goTo(i)}><span /></button>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/** The levels of the next mission as small dots: passed, current, still to play. */
function LevelPath({ total, passed, current }) {
  if (!total) return null;
  return (
    <ol className="level-path" aria-label={`Level ${current} of ${total}, ${passed} passed`}>
      {Array.from({ length: total }, (_, i) => {
        const n = i + 1;
        const state = n < current || n <= passed ? 'is-done' : n === current ? 'is-current' : '';
        return <li key={n} className={`level-path__dot ${state}`} aria-hidden="true">{state === 'is-done' ? <Icon name="check" size={12} strokeWidth={3} /> : n}</li>;
      })}
    </ol>
  );
}

/**
 * Next Mission (in the place of the old Current Module card). Every state
 * fills the card: open shows the level path, the best score and Play; locked
 * says what to read; all cleared shows the best score of each module. The
 * button or link sits at the bottom, in line with the other cards.
 */
export function NextMissionCard({ next, index = 0 }) {
  if (!next) return null;
  if (next.state === 'open') {
    return (
      <Card title="Next Mission" icon="target" className="anim-fade-up next-mission dash-card" style={{ '--i': index }}>
        <p className="next-mission__where">Module {next.moduleNumber}{next.moduleTitle ? `: ${next.moduleTitle}` : ''}</p>
        <h3 className="next-mission__title">{next.title}</h3>
        <LevelPath total={next.levelsTotal} passed={next.levelsPassed} current={next.level} />
        <dl className="next-mission__facts">
          <div><dt>Level</dt><dd>{next.level}{next.levelsTotal ? ` of ${next.levelsTotal}` : ''}</dd></div>
          <div><dt>Best score</dt><dd>{Number.isFinite(next.bestScore) ? `${next.bestScore}%` : 'Not played yet'}</dd></div>
          <div><dt>Reward</dt><dd><Icon name="star" size={14} /> Up to {next.xp} XP</dd></div>
        </dl>
        {next.practices && <p className="text-muted next-mission__line">You will practice: {next.practices}</p>}
        <div className="dash-card__foot">
          <Button icon="play" className="touch-44" to={`/student/missions/${next.missionId}/play`}>Play</Button>
        </div>
      </Card>
    );
  }
  if (next.state === 'locked') {
    return (
      <Card title="Next Mission" icon="target" className="anim-fade-up next-mission dash-card" style={{ '--i': index }}>
        <p className="next-mission__lock"><Icon name="lock" size={22} /> <span>Finish all topics of Module {next.moduleNumber} to unlock.</span></p>
        <p className="text-muted next-mission__line">Module {next.moduleNumber}: {next.moduleTitle}. {next.lessonsLeft} {next.lessonsLeft === 1 ? 'topic' : 'topics'} left to read.</p>
        <div className="dash-card__foot">
          {next.nextLesson && <Link className="next-mission__link touch-44" to={lessonHref(next.nextLesson.lessonId, next.nextLesson.stage)}>Continue reading <Icon name="arrow-right" size={16} /></Link>}
        </div>
      </Card>
    );
  }
  const highlights = Array.isArray(next.highlights) ? next.highlights : [];
  return (
    <Card title="Next Mission" icon="target" className="anim-fade-up next-mission dash-card" style={{ '--i': index }}>
      <p className="next-mission__lock next-mission__lock--done"><Icon name="trophy" size={22} /> <span>Great job! All missions cleared.</span></p>
      {highlights.length > 0 ? (
        <ul className="next-mission__best" aria-label="Your best score in each module">
          {highlights.map((h) => (
            <li key={h.moduleNumber}><span>Module {h.moduleNumber}</span><strong>{h.bestScore}%</strong></li>
          ))}
        </ul>
      ) : null}
      <p className="text-muted next-mission__line next-mission__tip"><Icon name="lightbulb" size={16} /> Play any level again to beat your best score.</p>
      {next.suggestion && <p className="text-muted next-mission__line">Next up: Module {next.suggestion.moduleNumber}, {next.suggestion.title}.</p>}
      <div className="dash-card__foot">
        <Link className="next-mission__link touch-44" to="/student/leaderboard">See the leaderboard <Icon name="arrow-right" size={16} /></Link>
      </div>
    </Card>
  );
}
