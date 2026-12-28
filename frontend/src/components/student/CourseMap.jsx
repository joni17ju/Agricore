/**
 * Course map pieces: module cards (linear, locked path), topic cards
 * (Proposal Fig 17) and the Learn → Practice → Apply step indicator.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { GAME_TYPE_INFO } from '../../constants/gameTypes.js';
import { LESSON_STATE } from '../../constants/rules.js';
import Button from '../common/Button.jsx';
import { StatusPill } from '../common/Display.jsx';
import Icon from '../common/Icon.jsx';
import { ProgressBar, ProgressRing } from '../common/Progress.jsx';
import { UpdatedOn } from '../instructor/EditorLine.jsx';
import { CoverCreditButton } from './CoverCredits.jsx';
import { FOUR_A_STEPS, topicSteps } from '../../utils/topicSteps.js';
import { summarizeHtml } from '../common/SafeHtml.jsx';

const GAME_ICONS = {
  'decision-making': 'scale',
  identification: 'microscope',
  matching: 'bug',
  'pest-identification': 'bug',
  'drag-and-drop': 'leaf',
  'strategy-management': 'target',
  inspection: 'zoom-in',
  'population-sim': 'trend-up',
  'ipm-farm': 'tractor',
  'photo-labelling': 'image',
};

export const gameIcon = (gameType) => GAME_ICONS[gameType] ?? 'target';

const STATE_PILLS = {
  [LESSON_STATE.COMPLETED]: { tone: 'green', icon: 'check', label: 'Cleared' },
  [LESSON_STATE.IN_PROGRESS]: { tone: 'amber', icon: 'clock', label: 'In progress' },
  [LESSON_STATE.AVAILABLE]: { tone: 'blue', icon: 'unlock', label: 'Available' },
  [LESSON_STATE.LOCKED]: { tone: 'neutral', icon: 'lock', label: 'Locked' },
};

export function StatePill({ state, labels = {} }) {
  const pill = STATE_PILLS[state];
  return <StatusPill tone={pill.tone} icon={pill.icon}>{labels[state] ?? pill.label}</StatusPill>;
}

/** Lock icon that bursts open once when an item unlocks for the first time. */
export function UnlockBurst({ play }) {
  if (!play) return null;
  return (
    <span className="unlock-burst" aria-hidden="true">
      <Icon name="lock" size={30} />
    </span>
  );
}

// Modules 1, 4 and 5 got new CC0 covers (WebP) on 2026-12-28. A module that
// still stores the old JPEG path is shown the new file, never the old photo.
const COVER_FILE = { 1: 'module-1-cover.webp', 2: 'module-2-cover.jpg', 3: 'module-3-cover.jpg', 4: 'module-4-cover.webp', 5: 'module-5-cover.webp' };
const RETIRED_COVER = /^\/images\/modules\/module-([145])-cover\.jpg$/;

/** The module's cover: an uploaded or installed one, else the file shipped for its number. */
export const moduleCoverSrc = (module) => {
  const stored = module.coverImage;
  if (stored) return stored.replace(RETIRED_COVER, (_, n) => `/images/modules/${COVER_FILE[n]}`);
  return `/images/modules/${COVER_FILE[module.moduleNumber] ?? `module-${module.moduleNumber}-cover.jpg`}`;
};

// What each shipped cover shows, for screen readers.
const COVER_ALT = {
  1: 'Green rice terraces in Bali, Indonesia',
  2: 'Banana leaf with black leaf streak spots',
  3: 'Green stink bug nymph on a leaf',
  4: 'A large weed growing between young crop plants in a farm field',
  5: 'A lady beetle next to a colony of aphids on a green shoot',
};

/** Alt text of a module's cover: what the shipped photo shows, else the module title. */
export const moduleCoverAlt = (module) => {
  const shipped = /^\/images\/modules\/module-\d+-cover\.(jpg|webp)$/.test(moduleCoverSrc(module));
  const what = shipped ? COVER_ALT[module.moduleNumber] : null;
  return what ? `${module.title}: ${what}` : `${module.title} cover image`;
};

/** The line under a module's title: its own description, else its game's. */
export const moduleDescription = (module) => module.description || GAME_TYPE_INFO[module.gameType]?.shortDescription || '';

// Shipped covers come in 1600 px and a 640 px copy (-sm) for phones.
const SHIPPED_COVER = /^\/images\/modules\/module-\d+-cover\.(jpg|webp)$/;

/**
 * The cover image of a module card (photos in frontend/public/images/modules,
 * credits in credits.json there). A soft dark shade at the top and bottom
 * keeps the white pill and the number circle readable. If the photo cannot
 * load, a green gradient with the module's game icon takes its place; the
 * 16:9 box is fixed, so nothing jumps while it loads.
 */
export function ModuleCover({ module, isLocked = false, eager = false }) {
  // An instructor-uploaded cover wins; otherwise the file shipped with the app.
  const source = moduleCoverSrc(module);
  // Remembering which source failed means a new cover is tried again.
  const [failed, setFailed] = useState(null);
  const hasImage = failed !== source;
  const srcSet = SHIPPED_COVER.test(source) ? `${source.replace(/\.(jpg|webp)$/, '-sm.$1')} 640w, ${source} 1920w` : undefined;

  return (
    <>
      {hasImage ? (
        <>
          <img
            className="module-card__image"
            src={source}
            srcSet={srcSet}
            sizes={srcSet ? '(max-width: 680px) 100vw, (max-width: 1080px) 50vw, 33vw' : undefined}
            alt={moduleCoverAlt(module)}
            width="1920"
            height="1080"
            loading={eager ? 'eager' : 'lazy'}
            decoding="async"
            onError={() => setFailed(source)}
          />
          <span className="module-card__shade" aria-hidden="true" />
        </>
      ) : (
        // Five tints, cycled, so a sixth or later module still gets one.
        <span className={`module-card__image module-card__image--fallback tint-${((module.moduleNumber - 1) % 5) + 1}`}>
          <Icon name={gameIcon(module.gameType)} size={34} />
        </span>
      )}
      {isLocked && (
        <span className="module-card__veil">
          <Icon name="lock" size={26} />
        </span>
      )}
    </>
  );
}

export function ModuleMapCard({ entry, index, playUnlock }) {
  const { module, state } = entry;
  const isLocked = state === LESSON_STATE.LOCKED;
  const info = GAME_TYPE_INFO[module.gameType];

  const body = (
    <>
      <div className="module-card__cover">
        <ModuleCover module={module} isLocked={isLocked} eager={index < 3} />
        <span className={`module-card__number module-card__number--${state}`}>
          {state === LESSON_STATE.COMPLETED ? <Icon name="check" size={18} strokeWidth={2.8} /> : isLocked ? <Icon name="lock" size={15} /> : module.moduleNumber}
        </span>
        <span className="module-card__state"><StatePill state={state} /></span>
        <UnlockBurst play={playUnlock} />
      </div>

      <div className="module-card__content">
        <span className="module-card__eyebrow">
          <Icon name={gameIcon(module.gameType)} size={13} />
          Module {module.moduleNumber} · {info.label}
        </span>
        <h3>{module.title}</h3>
        <p className="module-card__desc">{moduleDescription(module)}</p>
        {/* Students see when the module was last updated, never who changed it. */}
        <UpdatedOn value={entry.updatedAt ?? module.updatedAt} />

        <div className="module-card__progress">
          <ProgressBar value={entry.progressPercent} size="sm" tone="green" />
          <div className="module-card__meta">
            <span title="Topics cleared"><Icon name="book" size={14} /> {entry.completedLessons}/{entry.totalLessons}</span>
            <span title="Missions cleared"><Icon name="target" size={14} /> {entry.passedLevels}/{entry.totalLevels}</span>
            {!isLocked && <Icon name="chevron-right" size={18} className="module-card__chevron" />}
          </div>
        </div>

        {isLocked && <p className="module-card__lock-note"><Icon name="lock" size={14} /> Clear Module {module.moduleNumber - 1} to unlock</p>}
      </div>
    </>
  );

  const className = `module-card module-card--${state} anim-fade-up ${playUnlock ? 'is-unlocking' : ''}`;
  // The (i) button (only for a cover that needs a credit) sits over the cover, beside the card link (a button cannot be inside a link).
  return (
    <div className="module-card-holder" style={{ '--i': index }}>
      {isLocked ? (
        <div className={className} style={{ '--i': index }} aria-disabled="true">{body}</div>
      ) : (
        <Link to={`/student/modules/${module._id}`} className={className} style={{ '--i': index }}>{body}</Link>
      )}
      <span className="module-card-holder__cover"><CoverCreditButton module={module} /></span>
    </div>
  );
}

export function TopicCard({ entry, index, playUnlock }) {
  const { lesson, state } = entry;
  const isLocked = state === LESSON_STATE.LOCKED;
  const isFourA = lesson.contentFormat === 'four-a';
  const steps = topicSteps(entry);

  // Topics are read; the module's one mission (below the topics) unlocks when every topic is finished.
  let status;
  if (state === LESSON_STATE.COMPLETED) status = <span className="topic-card__status is-cleared"><Icon name="check-circle" size={16} /> Topic finished</span>;
  else if (isLocked) status = <span className="topic-card__status is-locked"><Icon name="lock" size={16} /> Locked. Finish the previous topic first</span>;
  else if (state === LESSON_STATE.IN_PROGRESS || steps.count > 0) status = <span className="topic-card__status is-progress"><Icon name="clock" size={16} /> In progress</span>;
  else status = <span className="topic-card__status is-ready"><Icon name="book" size={16} /> Not started</span>;

  return (
    <article className={`topic-card topic-card--${state} anim-fade-up ${playUnlock ? 'is-unlocking' : ''}`} style={{ '--i': index }}>
      <UnlockBurst play={playUnlock} />
      <div className="topic-card__head">
        <div className="topic-card__text">
          <h3>Topic {lesson.lessonNumber}: {lesson.title}</h3>
          <p className="topic-card__summary">{summarizeHtml(lesson.contentBody)}</p>
        </div>
        {isFourA && !isLocked && (
          <ProgressRing value={(steps.count / 4) * 100} size={52} stroke={6} label={`${steps.count} of 4 lesson steps done`}>
            <span className="topic-card__ring">{steps.count}/4</span>
          </ProgressRing>
        )}
      </div>
      {isFourA && !isLocked && (
        <ol className="topic-steps" aria-label="Lesson steps">
          {FOUR_A_STEPS.map((step) => (
            <li key={step.key} className={`topic-steps__step ${steps.done.has(step.key) ? 'is-done' : ''}`}>
              <span className="topic-steps__bar" aria-hidden="true" />
              <span className="topic-steps__label">{step.label}<span className="visually-hidden">{steps.done.has(step.key) ? ', done' : ', not done yet'}</span></span>
            </li>
          ))}
        </ol>
      )}

      <div className="topic-card__footer">
        {status}
        <div className="topic-card__actions">
          {isLocked ? (
            <Button variant="secondary" size="sm" icon="lock" disabled aria-label="Locked" />
          ) : (
            <Button variant={state === LESSON_STATE.COMPLETED ? 'secondary' : 'primary'} size="sm" icon="book" to={`/student/lessons/${lesson._id}`}>
              {state === LESSON_STATE.COMPLETED ? 'Read again' : 'Read topic'}
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}


