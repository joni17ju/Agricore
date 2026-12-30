import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { PASSING_SCORE } from '../../../constants/rules.js';
import Button from '../../common/Button.jsx';
import Icon from '../../common/Icon.jsx';
import { useHowtoSkip } from '../labelling/labelHooks.js';
import { PLAY_AGAIN } from '../../../utils/playLabel.js';
import IntroArt from './IntroArt.jsx';
import './missionIntro.css';

const nothing = () => undefined;

function Expander({ label, count, children, id, startOpen = false }) {
  const [open, setOpen] = useState(startOpen);
  return (
    <div className={`mi__more ${open ? 'is-open' : ''}`}>
      <button type="button" className="mi__toggle" aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)}>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={16} /> {open ? `Hide ${label}` : `See ${label}`}
        {count ? <span className="sr-only"> ({count})</span> : null}
      </button>
      <div id={id} hidden={!open}>{children}</div>
    </div>
  );
}

/**
 * The one screen before a mission level, the same for every module: a
 * picture of the game, the level and its lesson, one goal sentence, a few
 * facts from the level data, How to play in 3–5 steps, the goals and bonus
 * challenges (folded), the pass rule, a folded keyboard line, and the
 * buttons. The main button ("Start", or "Resume" when a saved run exists)
 * stays in view at the bottom of the card.
 *
 * Games whose how-to can be turned off (the labelling games): a student who
 * ticked "Don't show again" sees only the picture, the goal and the buttons.
 */
export default function MissionIntro({
  intro, lessonTo = null, backTo = null, bestScore = null,
  onStart, startLabel = null, isStarting = false,
  passed = false, // the student passed this level before: the button that starts it says "Play again"
  resume = null, // { label, onResume }
  onTutorial = null,
  settings = null, // the section's effective game settings (constants/gameSettings.js)
  ed = nothing, // edit mode (components/missions/edit): marks the words that can be changed
}) {
  const uid = useId().replace(/:/g, '');
  const [skip, setSkip] = useHowtoSkip();
  const compact = intro.skippable && skip;
  const stars = intro.challenges.reduce((n, c) => n + (c.stars ?? 0), 0);
  const facts = [...intro.facts, ...(bestScore !== null && bestScore !== undefined ? [{ icon: 'trophy', text: `Best ${bestScore}%` }] : [])];
  const primary = resume
    ? { label: resume.label, onClick: resume.onResume, icon: 'refresh' }
    : { label: passed ? PLAY_AGAIN : startLabel ?? intro.primaryLabel ?? 'Start', onClick: onStart, icon: passed ? 'refresh' : 'play' };

  return (
    <div className="mi">
      <section className="mi__card" aria-labelledby={`${uid}-title`}>
        <div className="mi__banner">
          {intro.picture?.live ? (
            // Modules 1–3: a live miniature of the game (decorative); the caption is its text.
            <figure className="mi__fig">
              <div className="mi__pic is-live">
                <IntroArt picture={intro.picture} label={`Picture of the game: ${intro.title}`} />
              </div>
              <figcaption className="mi__caption"><span className="mi__chip">Preview</span><span className="sr-only"> of the game: </span>{intro.caption}</figcaption>
            </figure>
          ) : (
            <div className="mi__pic">
              <IntroArt picture={intro.picture} label={`Picture of the game: ${intro.title}`} />
            </div>
          )}
          <header className="mi__head">
            <span className="mi__kicker">{lessonTo ? <Link to={lessonTo}>{intro.kicker}</Link> : intro.kicker}</span>
            <h2 id={`${uid}-title`} {...ed('title')}>{intro.title}</h2>
            <p className="mi__goal">{intro.goal}</p>
            {facts.length > 0 && (
              <ul className="mi__facts" aria-label="This level">
                {facts.map((f) => <li key={f.text}><Icon name={f.icon} size={14} /> {f.text}</li>)}
              </ul>
            )}
          </header>
        </div>

        {compact ? (
          <p className="mi__skipped">
            <button type="button" className="mi__toggle" onClick={() => setSkip(false)}><Icon name="help" size={16} /> Show how to play</button>
          </p>
        ) : (
          <>
            <h3 className="mi__h">How to play</h3>
            <ol className={`mi__steps is-${intro.steps.length}`}>
              {intro.steps.map((s, i) => (
                <li key={s.title}>
                  <span className="mi__step-icon" aria-hidden="true"><Icon name={s.icon} size={22} /></span>
                  <strong><span className="mi__step-n">{i + 1}</span> {s.title}</strong>
                  <span>{s.text}</span>
                </li>
              ))}
            </ol>
            {intro.skippable && (
              <label className="mi__skip">
                <input type="checkbox" checked={skip} onChange={(e) => setSkip(e.target.checked)} />
                <span>Don't show how to play again</span>
              </label>
            )}

            {(intro.goals.length > 0 || intro.instructions || ed('instructions')) && (
              <div className="mi__row">
                <div className="mi__rowhead">
                  <Icon name="target" size={18} />
                  <strong>{intro.goals.length ? `${intro.goals.length} goals` : 'Your goal'}</strong>
                  <ul className="mi__chips">
                    {intro.goals.slice(0, 3).map((g) => <li key={g.id}><Icon name="check" size={12} strokeWidth={3} /> {g.chip}</li>)}
                  </ul>
                </div>
                <Expander label="all goals" count={intro.goals.length} id={`${uid}-goals`} startOpen={Boolean(ed('instructions'))}>
                  <ul className="mi__list">
                    {intro.goals.map((g) => <li key={g.id}><Icon name="check" size={14} strokeWidth={3} /> {g.text}</li>)}
                  </ul>
                  {(intro.instructions || ed('instructions')) && <p className="mi__note" {...ed('instructions')}><strong>Instructions:</strong> {intro.instructions}</p>}
                </Expander>
              </div>
            )}

            {intro.challenges.length > 0 && (
              <div className="mi__row">
                <div className="mi__rowhead">
                  <Icon name="star" size={18} />
                  <strong>Bonus: {intro.challenges.length} challenges, up to {stars} stars</strong>
                </div>
                <Expander label="challenges" count={intro.challenges.length} id={`${uid}-challenges`}>
                  <ul className="mi__list">
                    {intro.challenges.map((c) => (
                      <li key={c.id}>
                        <Icon name={c.icon} size={14} />
                        <span><strong>{c.name}</strong> <span className="mi__stars" aria-label={`${c.stars} ${c.stars === 1 ? 'star' : 'stars'}`}>{'★'.repeat(c.stars)}</span> {c.text}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mi__note">Stars are a bonus: they never change your score.</p>
                </Expander>
              </div>
            )}

            <p className="mi__pass"><Icon name="award" size={16} /> Score {settings?.passMark ?? PASSING_SCORE}% or more to pass and unlock the next level.</p>
            {(settings?.timePerSpecimenSeconds || settings?.maxTries) && (
              <p className="mi__pass mi__settings">
                <Icon name="settings" size={16} />
                {settings.timePerSpecimenSeconds ? ` ${settings.timePerSpecimenSeconds} seconds on the clock for each specimen.` : ''}
                {settings.maxTries ? ` ${settings.maxTries} ${settings.maxTries === 1 ? 'try' : 'tries'} for each photo.` : ''}
              </p>
            )}

            {intro.keys && (
              <details className="mi__keys">
                <summary>Keyboard controls</summary>
                <p>{intro.keys}</p>
              </details>
            )}
          </>
        )}

        {/* Desktop: one sticky row. Phones: only the main button stays pinned; the others sit just above it. */}
        <div className="mi__foot">
          <div className="mi__actions">
            <Button size="lg" icon={primary.icon} onClick={primary.onClick} isLoading={isStarting} disabled={isStarting} className="mi__start">
              {primary.label}
            </Button>
          </div>
          <div className="mi__more-actions">
            {resume && <Button variant="secondary" icon="play" onClick={onStart} disabled={isStarting}>{passed ? PLAY_AGAIN : startLabel ?? 'Start over'}</Button>}
            {onTutorial && <Button variant="secondary" icon="help" onClick={onTutorial} disabled={isStarting}>How to play (tutorial)</Button>}
            {backTo && <Button variant="ghost" icon="arrow-left" to={backTo}>Back to module</Button>}
          </div>
        </div>
      </section>
    </div>
  );
}
