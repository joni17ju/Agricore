import { useEffect, useRef, useState } from 'react';
import Button from '../../common/Button.jsx';
import Icon from '../../common/Icon.jsx';
import { ConfirmDialog } from '../../common/Modal.jsx';
import { convertCards, gameInfo, gameProblems, isThink, newCard, newGame } from '../../../constants/fourAGames.js';
import { FOUR_A_STAGES } from '../../../constants/fourAs.js';
import TypeGallery from './TypeGallery.jsx';
import QuestionsStep from './QuestionsStep.jsx';
import SettingsStep, { LockNote, PRACTICE_LOCKED_NOTE } from './SettingsStep.jsx';
import PracticePreview from './PracticePreview.jsx';
import PracticeArt from './illustrations.jsx';
import { PictureContext } from './PictureField.jsx';
import { FourAQuestionsEditor } from '../../common/lesson/FourAInteraction.jsx';
import './stepEditor.css';

export { PRACTICE_LOCKED_NOTE };
export const CONTENT_LOCKED_NOTE = 'Ask the program head for the permission to edit lesson content.';

export const STEPS = Object.freeze([
  { n: 1, label: 'Choose a practice type' },
  { n: 2, label: 'Add your questions' },
  { n: 3, label: 'Settings and preview' },
]);

/** "Saved just now", "Saved 3 minutes ago"... for the save status line. */
export function savedText(at, now = Date.now()) {
  if (!at) return 'Not saved yet';
  const minutes = Math.floor((now - new Date(at).getTime()) / 60000);
  if (minutes < 1) return 'Saved just now';
  if (minutes < 60) return `Saved ${minutes} ${minutes === 1 ? 'minute' : 'minutes'} ago`;
  return `Saved at ${new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
}

/** The three step header: numbered circles joined by a line; "Step 2 of 3" on phones. */
function Stepper({ step, done, onGo }) {
  return (
    <nav className="se-stepper" aria-label="Steps">
      <p className="se-stepper__compact" aria-hidden="true">
        <span>Step {step} of 3</span>
        <span className="se-stepper__name">{STEPS[step - 1].label}</span>
      </p>
      <span className="se-stepper__bar" aria-hidden="true"><span style={{ width: `${(step / 3) * 100}%` }} /></span>
      <ol className="se-stepper__list">
        {STEPS.map((item) => {
          const isDone = done(item.n) && item.n !== step;
          const current = item.n === step;
          const canGo = !current && (isDone || item.n < step);
          return (
            <li key={item.n} className={`se-step${current ? ' is-current' : ''}${isDone ? ' is-done' : ''}`}>
              <button type="button" className="se-step__button" aria-current={current ? 'step' : undefined} disabled={!canGo} onClick={() => onGo(item.n)}>
                <span className="se-step__dot" aria-hidden="true">{isDone ? <Icon name="check" size={16} /> : item.n}</span>
                <span className="se-step__label">{item.label}{isDone && <span className="visually-hidden"> (done)</span>}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function SaveStatus({ save, onRetry }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => tick((n) => n + 1), 30000);
    return () => window.clearInterval(timer);
  }, []);
  if (!save) return null;
  if (save.status === 'error') {
    return (
      <div className="se-toast" role="alert">
        <Icon name="alert" size={16} /> <span>Could not save the draft.</span>
        <button type="button" className="se-link" onClick={onRetry}>Retry</button>
      </div>
    );
  }
  const text = save.status === 'saving' ? 'Saving...' : save.status === 'dirty' ? 'Changes not saved yet' : savedText(save.at);
  return (
    <p className={`se-saved is-${save.status}`} role="status">
      <Icon name={save.status === 'saved' ? 'check-circle' : save.status === 'saving' ? 'refresh' : 'clock'} size={16} /> {text}
    </p>
  );
}

function DeviceToggle({ device, onDevice }) {
  return (
    <div className="se-seg se-seg--small" role="radiogroup" aria-label="Preview size">
      <button type="button" role="radio" aria-checked={device === 'desktop'} className={device === 'desktop' ? 'is-on' : ''} onClick={() => onDevice('desktop')}>Desktop</button>
      <button type="button" role="radio" aria-checked={device === 'phone'} className={device === 'phone' ? 'is-on' : ''} onClick={() => onDevice('phone')}>Phone</button>
    </div>
  );
}

/**
 * The step by step editor of one 4 A's section (Activity, Analysis or
 * Application): 1 Choose a practice type, 2 Add your questions, 3 Settings
 * and preview, then Done.
 *
 * It only changes the section in the lesson draft; the lesson editor page
 * saves: onAutosave after each step (a private draft), onDone for a new
 * lesson version (the draft is published, with the editor's name and time).
 *
 * pictures: the picture tools ({ upload, figures, assets }, see PictureField.jsx).
 * canGames: the gallery and the settings (permission content.games).
 * canContent: the questions, texts and pictures (permission content.edit).
 * A locked part stays visible with a lock and the reason; the server checks
 * the same keys.
 */
export default function StepEditor({
  stageKey, stage, onChange, lessonTitle = '', mediaAssets = [], missionLevels = [], Picture, pictures = null,
  canGames = true, canContent = true, onAutosave = null, onDone = null, save = null, onRetrySave = null,
}) {
  const game = stage?.game ?? null;
  const type = game?.gameType ?? '';
  const [step, setStep] = useState(type ? 2 : 1);
  const [view, setView] = useState('edit');
  const [device, setDevice] = useState('desktop');
  const [mode, setMode] = useState('try');
  const [showErrors, setShowErrors] = useState(false);
  const [pending, setPending] = useState(null);
  const [finishing, setFinishing] = useState(false);
  const bodyRef = useRef(null);
  const firstRender = useRef(true);
  const stageLabel = FOUR_A_STAGES.find((item) => item.key === stageKey)?.label ?? stageKey;
  const info = type ? gameInfo(stageKey, type) : null;
  const cards = stage?.questions ?? [];
  const problems = gameProblems(stageKey, stage);
  const done = (n) => (n === 1 ? Boolean(type) : n === 2 ? Boolean(type) && problems.length === 0 : false);

  // The new step's heading gets the focus (not on the first draw).
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    bodyRef.current?.querySelector('h2')?.focus();
  }, [step]);

  const goTo = (n) => {
    if (n === step) return;
    if (n > 1 && !type) return;
    if (step === 2 && n > 2) setShowErrors(true);
    setStep(n);
    // A draft is kept after each step.
    if (onAutosave && save?.status === 'dirty') onAutosave();
  };

  const apply = (nextType) => {
    if (!type) {
      onChange({ game: newGame(stageKey, nextType, game), questions: isThink(nextType) ? [] : [newCard(nextType)] });
      return;
    }
    const result = convertCards(cards, nextType);
    onChange({ game: newGame(stageKey, nextType, game), questions: result.cards.length || isThink(nextType) ? result.cards : [newCard(nextType)] });
  };
  const pick = (nextType) => {
    if (nextType === type) return;
    const hasWork = cards.some((card) => String(card.prompt ?? '').trim());
    if (!type || !hasWork) { apply(nextType); return; }
    setPending({ type: nextType, ...convertCards(cards, nextType) });
  };
  const confirmPick = () => {
    apply(pending.type);
    setPending(null);
  };

  const finish = async () => {
    setShowErrors(true);
    if (problems.length || !onDone) return;
    setFinishing(true);
    try { await onDone(); } finally { setFinishing(false); }
  };

  const pendingInfo = pending ? gameInfo(stageKey, pending.type) : null;
  const pendingMessage = pending ? [
    `You are changing from ${info?.label} to ${pendingInfo?.label}.`,
    pending.changed ? `${pending.changed} ${pending.changed === 1 ? 'question is' : 'questions are'} changed to fit.` : '',
    pending.kept - pending.changed > 0 ? `${pending.kept - pending.changed} ${pending.kept - pending.changed === 1 ? 'question stays' : 'questions stay'} as it is.` : '',
    pending.dropped ? `${pending.dropped} ${pending.dropped === 1 ? 'question does' : 'questions do'} not fit and will be removed.` : 'Nothing is removed.',
  ].filter(Boolean).join(' ') : '';

  return (
    <PictureContext.Provider value={pictures}>
    <div className="step-editor" data-step={step}>
      <header className="se-head">
        <div className="se-head__text">
          <p className="se-eyebrow">{stageLabel}{lessonTitle ? `, ${lessonTitle}` : ''}</p>
          {info && step > 1 && (
            <p className="se-current">
              <span className="se-current__art"><PracticeArt type={type} /></span>
              <span>Practice type: <strong>{info.label}</strong></span>
              {canGames && <button type="button" className="se-link" onClick={() => goTo(1)}>Change practice type</button>}
            </p>
          )}
        </div>
        <SaveStatus save={save} onRetry={onRetrySave} />
      </header>

      <Stepper step={step} done={done} onGo={goTo} />

      <div className="se-body" ref={bodyRef} key={step}>
        {step === 1 && (
          <section className="se-pane" aria-labelledby="se-step-title">
            <h2 id="se-step-title" tabIndex={-1} className="se-title">Choose a practice type</h2>
            <p className="se-lead">How should students practise in {stageLabel}? Pick one card. You can change it later.</p>
            {!canGames && <LockNote>{PRACTICE_LOCKED_NOTE}</LockNote>}
            <TypeGallery stageKey={stageKey} value={type} onPick={pick} disabled={!canGames} stageLabel={stageLabel} />
            {!type && cards.length > 0 && (
              <details className="se-old">
                <summary>Or keep the current questions without a practice type (older lessons)</summary>
                <fieldset className="se-fieldset" disabled={!canContent}>
                  <FourAQuestionsEditor stageKey={stageKey} questions={cards} missionLevelNumber={stage?.missionLevelNumber ?? null} onChange={(questions) => onChange({ questions })} />
                </fieldset>
              </details>
            )}
          </section>
        )}

        {step === 2 && (
          <div className="se-split" data-view={view}>
            <div className="se-tabs" role="group" aria-label="Edit or preview">
              <button type="button" className={view === 'edit' ? 'is-on' : ''} aria-pressed={view === 'edit'} onClick={() => setView('edit')}><Icon name="edit" size={16} /> Edit</button>
              <button type="button" className={view === 'preview' ? 'is-on' : ''} aria-pressed={view === 'preview'} onClick={() => setView('preview')}><Icon name="eye" size={16} /> Preview</button>
            </div>
            <section className="se-pane se-split__edit" aria-labelledby="se-step-title">
              <h2 id="se-step-title" tabIndex={-1} className="se-title">Add your questions</h2>
              {!canContent && <LockNote>{CONTENT_LOCKED_NOTE}</LockNote>}
              <fieldset className="se-fieldset" disabled={!canContent}>
                <QuestionsStep stageKey={stageKey} type={type} stage={stage} onChange={onChange} missionLevels={missionLevels} Picture={Picture} showErrors={showErrors} />
              </fieldset>
            </section>
            <aside className="se-preview" aria-label="Live preview">
              <div className="se-preview__bar">
                <span className="se-preview__title"><Icon name="eye" size={16} /> Live preview</span>
                <DeviceToggle device={device} onDevice={setDevice} />
              </div>
              <PracticePreview stageKey={stageKey} stage={stage} mediaAssets={mediaAssets} device={device} />
            </aside>
          </div>
        )}

        {step === 3 && (
          <div className="se-final">
            <section className="se-pane" aria-labelledby="se-step-title">
              <h2 id="se-step-title" tabIndex={-1} className="se-title">Settings and preview</h2>
              <SettingsStep stageKey={stageKey} game={game} onGame={(patch) => onChange({ game: { ...game, ...patch } })} canGames={canGames} />
              {problems.length > 0 ? (
                <div className="se-problems" role="status">
                  <p><Icon name="alert" size={16} /> Before you press Done, fix these:</p>
                  <ul>{problems.map((problem) => <li key={problem}>{problem}</li>)}</ul>
                  <button type="button" className="se-link" onClick={() => goTo(2)}>Go to Add your questions</button>
                </div>
              ) : <p className="se-ready" role="status"><Icon name="check-circle" size={16} /> {stageLabel} is ready. Press Done to save a new lesson version.</p>}
            </section>
            <section className="se-preview se-preview--full" aria-label="Full preview">
              <div className="se-preview__bar">
                <span className="se-preview__title"><Icon name="eye" size={16} /> Preview</span>
                <div className="se-seg se-seg--small" role="radiogroup" aria-label="Preview mode">
                  <button type="button" role="radio" aria-checked={mode === 'try'} className={mode === 'try' ? 'is-on' : ''} onClick={() => setMode('try')}>Try it</button>
                  <button type="button" role="radio" aria-checked={mode === 'look'} className={mode === 'look' ? 'is-on' : ''} onClick={() => setMode('look')}>Look</button>
                </div>
                <DeviceToggle device={device} onDevice={setDevice} />
              </div>
              <PracticePreview stageKey={stageKey} stage={stage} mediaAssets={mediaAssets} device={device} mode={mode} />
            </section>
          </div>
        )}
      </div>

      <div className="se-actions">
        {step > 1 ? <Button variant="secondary" icon="arrow-left" onClick={() => goTo(step - 1)}>Back</Button> : <span />}
        {step < 3 && <Button iconRight="arrow-right" disabled={!type} onClick={() => goTo(step + 1)}>Next</Button>}
        {step === 3 && <Button icon="check" onClick={finish} isLoading={finishing} disabled={problems.length > 0}>Done</Button>}
      </div>

      <ConfirmDialog
        isOpen={Boolean(pending)}
        onClose={() => setPending(null)}
        onConfirm={confirmPick}
        variant={pending?.dropped ? 'danger' : 'primary'}
        title={`Change to ${pendingInfo?.label ?? 'this practice type'}?`}
        message={pendingMessage}
        confirmLabel={pending?.dropped ? `Change and remove ${pending.dropped}` : 'Change the practice type'}
      />
    </div>
    </PictureContext.Provider>
  );
}
