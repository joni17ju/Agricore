import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import FieldControl from '../../components/instructor/missionContent/FieldControl.jsx';
import NewTerm from '../../components/instructor/missionContent/NewTerm.jsx';
import PhotoDialog from '../../components/instructor/missionContent/PhotoDialog.jsx';
import VersionsDrawer from '../../components/instructor/missionContent/VersionsDrawer.jsx';
import XpChip from '../../components/instructor/missionContent/XpChip.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useContentEditor } from '../../components/instructor/missionContent/useContentEditor.js';
import { relativeTime } from '../../components/instructor/EditorLine.jsx';
import Button, { IconButton } from '../../components/common/Button.jsx';
import { ErrorState, LoadingState } from '../../components/common/Display.jsx';
import Icon from '../../components/common/Icon.jsx';
import { ConfirmDialog } from '../../components/common/Modal.jsx';
import EditStage from '../../components/missions/edit/EditStage.jsx';
import GameScreen, { hasScreen } from '../../components/missions/edit/GameScreen.jsx';
import InlineText from '../../components/missions/edit/InlineText.jsx';
import PhotoMenu from '../../components/missions/edit/PhotoMenu.jsx';
import { moduleGameLabel } from '../../constants/gameTypes.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard.js';
import { portalBase } from '../../utils/portalBase.js';
import '../../components/instructor/missionContent/missionContent.css';

const WIDE = '(min-width: 1024px)';
function useWide() {
  const [wide, setWide] = useState(() => window.matchMedia(WIDE).matches);
  useEffect(() => {
    const m = window.matchMedia(WIDE);
    const on = () => setWide(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return wide;
}

/** A number for each version of the content on screen. */
const ids = new WeakMap();
let lastId = 0;
const idOf = (data) => {
  if (!ids.has(data)) { lastId += 1; ids.set(data, lastId); }
  return ids.get(data);
};

/** "Saved just now", in words, always up to date. */
function SaveState({ save, isDirty }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 30000); return () => clearInterval(t); }, []);
  const state = save.status === 'error' || save.status === 'conflict' ? 'bad' : save.status === 'saving' ? 'busy' : isDirty ? 'dirty' : 'good';
  const text = { bad: 'Not saved', busy: 'Saving…', dirty: 'Not saved yet', good: save.at ? `Saved ${relativeTime(save.at)}` : 'No changes yet' }[state];
  return <span className={`mce-save is-${state}`} role="status" aria-live="polite"><Icon name={{ bad: 'alert', busy: 'refresh', dirty: 'edit', good: 'check' }[state]} size={16} /> {text}</span>;
}

/** What a field holds now, in one short line for the list. */
function summary(field, data) {
  const v = field.get(data);
  if (field.kind === 'photo') return v ? v.alt : 'No photo';
  if (field.kind === 'spot' || field.kind === 'pin') return v ? 'On the photo' : 'No place yet';
  if (field.kind === 'answers') return field.options.filter((o) => v?.includes(o.value)).map((o) => o.label).join(', ') || 'Nothing chosen';
  if (field.options) return field.options.find((o) => o.value === v)?.label ?? 'Nothing chosen';
  return v || 'Empty';
}

/** On a phone the row of screens scrolls: the open one stays in it. */
const showPill = (el) => { if (el && el.parentElement.scrollWidth > el.parentElement.clientWidth) el.parentElement.scrollLeft = el.offsetLeft - el.parentElement.offsetLeft - 60; };

/**
 * On a phone the game screen stays above the form. Once the person scrolls
 * down to the fields it takes less room, so a field and the keyboard fit too.
 */
function useSmallStage(ref, on) {
  const [small, setSmall] = useState(false);
  useEffect(() => {
    if (!on) return undefined;
    const look = () => { if (ref.current) setSmall(-ref.current.getBoundingClientRect().top >= window.innerHeight * 0.18); };
    look();
    window.addEventListener('scroll', look, { passive: true });
    window.addEventListener('resize', look);
    return () => { window.removeEventListener('scroll', look); window.removeEventListener('resize', look); };
  }, [ref, on]);
  return on && small;
}

/**
 * The mission content editor: the real game screen in edit mode with the list
 * of what can be changed next to it (laptops), or a form with the game screen
 * above it (phones and tablets). Only words, pictures, places, right answers
 * and the XP reward can change; the rules of the game are locked.
 */
export default function MissionContentPage() {
  const { moduleId, missionId } = useParams();
  const editor = useContentEditor(missionId);
  const { user } = useAuth();
  const { level, data, content, problems, save, isDirty } = editor;
  const navigate = useNavigate();
  const toast = useToast();
  const wide = useWide();
  const [view, setView] = useState('intro');
  const [selected, setSelected] = useState(null);
  const [state, setState] = useState({}); // what the game screen has open, so the selected part can be seen
  const [touched, setTouched] = useState(null); // the element that was clicked on the game screen
  const [inline, setInline] = useState(false);
  const [photo, setPhoto] = useState(null); // { field, part }
  const [panel, setPanel] = useState(null); // 'history' | 'publish' | 'discard'
  const [showLocked, setShowLocked] = useState(false);
  const [showFixes, setShowFixes] = useState(false);
  const [busy, setBusy] = useState(false);
  const listRef = useRef(null);
  const mainRef = useRef(null);
  const smallStage = useSmallStage(mainRef, !wide && Boolean(level));
  const guard = useUnsavedChangesGuard(isDirty || save.status === 'saving');
  const backTo = `${portalBase()}/course-content/${moduleId}?tab=mission`;
  useDocumentTitle(level ? `Edit Level ${level.position}` : 'Edit mission');

  const fields = useMemo(() => new Map(content.fields.map((f) => [f.key, f])), [content]);
  const keys = useMemo(() => new Set(fields.keys()), [fields]);
  const inView = useMemo(() => content.fields.filter((f) => f.view === view), [content, view]);
  // Under the field itself: without the name of the screen and of the field.
  const problemOf = useMemo(() => new Map([...problems].reverse().map((p) => {
    const text = p.message.replace(/^[^:]*: /, '');
    const name = `${fields.get(p.key)?.label}: `;
    const own = text.startsWith(name) ? text.slice(name.length) : text;
    return [p.key, own.charAt(0).toUpperCase() + own.slice(1)];
  })), [problems, fields]);
  const field = selected ? fields.get(selected) : null;
  // The options that are right now, marked on the game screen.
  const correct = useMemo(() => new Set(content.fields.filter((f) => f.kind === 'answer' && f.mark).flatMap((f) => [f.mark(f.get(data))])), [content, data]);
  // A new screen, or new content: the game is drawn again from the start.
  const screenKey = `${view}:${JSON.stringify(state)}:${data ? idOf(data) : 0}`;

  const { undo, redo, saveNow } = editor;
  useEffect(() => {
    const onKey = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const k = e.key.toLowerCase();
      const typing = e.target.matches?.('input, textarea, select');
      if (k === 's') { e.preventDefault(); saveNow(); }
      else if (!typing && k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
      else if (!typing && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); redo(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [undo, redo, saveNow]);

  /** Opens a field, wherever the click came from: the game screen (with its element), the list or "things to fix". */
  const pick = useCallback((key, element = null) => {
    const f = fields.get(key);
    if (!f) return;
    setView(f.view);
    setSelected(key);
    // A part that was clicked on the game screen is there already: the screen stays as it is (and a drag goes on).
    if (!element || f.view !== view) setState(f.state ?? {});
    setTouched(element);
    setInline(Boolean(element) && (f.kind === 'text' || f.kind === 'long'));
    if (!element || f.kind !== 'text') requestAnimationFrame(() => listRef.current?.querySelector(`[data-field="${CSS.escape(key)}"]`)?.scrollIntoView({ block: 'nearest' }));
  }, [fields, view]);
  const goTo = (key) => {
    if (key === '@xp') return;
    pick(key);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const row = listRef.current?.querySelector(`[data-field="${CSS.escape(key)}"]`);
      row?.scrollIntoView({ block: 'center' });
      row?.querySelector('input, textarea, select, button.edit-slot, .mce-field__buttons button')?.focus({ preventScroll: true });
    }));
  };
  const changeView = (id) => {
    // A screen with one text only opens at that text.
    const own = content.fields.filter((f) => f.view === id);
    setView(id); setState({}); setSelected(own.length === 1 ? own[0].key : null); setTouched(null); setInline(false);
  };

  if (editor.error) return <div className="page"><ErrorState error={editor.error} onRetry={editor.reload} backTo={backTo} /></div>;
  if (!level) return <LoadingState label="Loading the editor…" />;

  /** Publish, restore, reset and discard: one at a time, with the result in words. */
  const run = async (action, done) => {
    setBusy(true);
    try {
      await action();
      setPanel(null);
      setSelected(null);
      toast.success(done);
    } catch (err) {
      toast.error(err.message);
      if (err.code === 'content_incomplete') setShowFixes(true);
    } finally {
      setBusy(false);
    }
  };
  const askPublish = () => { if (problems.length) setShowFixes(true); else setPanel('publish'); };
  const views = content.views;
  const screen = hasScreen(level.gameType, view);
  const missionName = moduleGameLabel(level.gameType);

  const stage = screen && (
    <EditStage
      keys={keys} correct={correct} selected={selected} onSelect={pick} fit={wide ? 'width' : 'scroll'} screenKey={screenKey} label={`Game screen of Level ${level.position}`}
      context={{ fields, data, view, problems: problemOf, selected, onSelect: pick, onSave: editor.setField }}
      overlay={(doc) => (
        <>
          {inline && field && touched?.isConnected && <InlineText key={selected} doc={doc} element={touched} field={field} value={field.get(data)} onSave={(v) => editor.setField(selected, v)} onClose={() => { setInline(false); setTouched(null); }} />}
          {field?.kind === 'photo' && touched?.isConnected && field.get(data) && <PhotoMenu key={selected} doc={doc} element={touched} label={field.label} onPick={(part) => setPhoto({ field, part })} />}
        </>
      )}
    >
      <GameScreen level={level} data={data} maxXP={editor.maxXP} view={view} state={state} />
    </EditStage>
  );

  const fixes = problems.length > 0 && (
    <section className={`mce-fixes ${showFixes ? 'is-open' : ''}`} aria-label="Things to fix">
      <button type="button" className="mce-fixes__head" aria-expanded={showFixes} onClick={() => setShowFixes((v) => !v)}>
        <Icon name="alert" size={18} /> <strong>{problems.length} {problems.length === 1 ? 'thing' : 'things'} to fix</strong> <span>before you can publish</span> <Icon name={showFixes ? 'chevron-up' : 'chevron-down'} size={18} />
      </button>
      {showFixes && <ol>{problems.map((p, i) => <li key={`${p.key}-${i}`}><button type="button" className="mce-link" onClick={() => goTo(p.key)}>{p.message}</button></li>)}</ol>}
    </section>
  );

  return (
    <div className={`mce ${wide ? 'is-wide' : 'is-form'}`}>
      <header className="mce-top">
        <div className="mce-top__where">
          <Link to={backTo} className="mce-back" aria-label="Back to the Mission tab"><Icon name="arrow-left" size={20} /></Link>
          <nav aria-label="Breadcrumb" className="mce-crumbs">
            <Link to={`${portalBase()}/course-content`}>Course Content</Link> <Icon name="chevron-right" size={14} />
            <Link to={`${portalBase()}/course-content/${moduleId}`}>Module {level.module.moduleNumber}</Link> <Icon name="chevron-right" size={14} />
            <Link to={backTo}>Mission</Link> <Icon name="chevron-right" size={14} />
            <strong aria-current="page">Level {level.position}</strong>
          </nav>
        </div>
        <div className="mce-top__tools">
          <SaveState save={save} isDirty={isDirty} />
          <IconButton icon="undo" label="Undo" onClick={undo} disabled={!editor.canUndo} />
          <IconButton icon="redo" label="Redo" onClick={redo} disabled={!editor.canRedo} />
          <Button variant="secondary" size="sm" icon="clock" onClick={() => setPanel('history')}>History</Button>
          <Button variant="secondary" size="sm" icon="save" onClick={saveNow} disabled={!isDirty || save.status === 'conflict'} isLoading={save.status === 'saving'}>Save draft</Button>
          <Button size="sm" icon="upload" onClick={askPublish} disabled={!editor.canPublish || busy || save.status === 'conflict'}>Publish</Button>
        </div>
      </header>

      <p className="mce-banner"><Icon name="edit" size={18} /> <span><strong>Editing {missionName}, Level {level.position}.</strong> Click any text or picture to change it. The game rules cannot be changed here.</span></p>
      {save.status === 'conflict' && (
        <div className="mce-alert" role="alert">
          <Icon name="alert" size={20} /> <p>{save.message}</p>
          <Button size="sm" variant="secondary" onClick={editor.reload}>Load the newest</Button>
          <Button size="sm" variant="secondary" onClick={editor.keepMine}>Keep mine</Button>
        </div>
      )}
      {save.status === 'error' && <div className="mce-alert" role="alert"><Icon name="alert" size={20} /> <p>Your changes are not saved: {save.message}</p><Button size="sm" variant="secondary" onClick={saveNow}>Save again</Button></div>}

      <div className="mce-bar">
        <div className="mce-views" role="tablist" aria-label="Screens of this level">
          {views.map((v) => {
            const bad = problems.some((p) => p.view === v.id && p.key !== '@xp');
            return (
              <button key={v.id} type="button" role="tab" aria-selected={view === v.id} ref={view === v.id ? showPill : undefined} className={`mce-view ${view === v.id ? 'is-active' : ''}`} onClick={() => changeView(v.id)}>
                {v.label}{bad && <><Icon name="alert" size={16} /><span className="sr-only"> (something to fix)</span></>}
              </button>
            );
          })}
        </div>
        <XpChip value={editor.maxXP} normal={level.defaultXP} totals={editor.xp} onSave={editor.setXp} />
      </div>

      <div ref={mainRef} className={`mce-main ${screen ? '' : 'has-no-screen'}`}>
        {screen && <div className={`mce-stage ${smallStage ? 'is-small' : ''}`}>{stage}</div>}
        <aside className="mce-panel" aria-label="What you can change">
          {fixes}
          <h2 className="mce-panel__title">{views.find((v) => v.id === view)?.label}</h2>
          <ul className="mce-list" ref={listRef}>
            {inView.map((f) => {
              const open = !wide || !screen || f.key === selected;
              const bad = problemOf.get(f.key);
              return (
                <li key={f.key} data-field={f.key} className={`${f.key === selected ? 'is-selected' : ''} ${bad ? 'is-bad' : ''}`} onFocusCapture={wide ? undefined : () => { if (selected !== f.key) { setSelected(f.key); setState(f.state ?? {}); setTouched(null); } }}>
                  {open
                    ? <FieldControl field={f} data={data} problem={bad} onSave={editor.setField} onPhoto={(fld, part) => setPhoto({ field: fld, part })} autoFocus={wide && f.key === selected && !inline && !touched} />
                    : <button type="button" className="mce-row" onClick={() => pick(f.key)}><span className="mce-row__label">{f.label}{bad && <Icon name="alert" size={16} />}</span><span className="mce-row__value">{summary(f, data)}</span></button>}
                  {f.key === selected && f.term && user?.role === 'admin' && <NewTerm kind={f.term} onAdded={(terms, id) => { editor.setTerms(terms); if (id) editor.setField(f.key, id); }} />}
                </li>
              );
            })}
          </ul>
          <section className="mce-locked">
            <button type="button" className="mce-locked__head" aria-expanded={showLocked} onClick={() => setShowLocked((v) => !v)}><Icon name="lock" size={18} /> <strong>Game rules: locked</strong> <Icon name={showLocked ? 'chevron-up' : 'chevron-down'} size={18} /></button>
            {showLocked && (
              <ul>{content.locked.map((x) => <li key={x.label} className="mce-chip" title={x.reason}><Icon name="lock" size={14} /> {x.label}: {x.value} <span className="mce-chip__why">{x.reason}</span></li>)}</ul>
            )}
          </section>
          {level.draft && <Button variant="ghost" size="sm" icon="trash" onClick={() => setPanel('discard')} className="mce-discard">Throw away this draft</Button>}
        </aside>
      </div>

      {photo && <PhotoDialog field={photo.field} value={photo.field.get(data)} missionId={level.missionId} part={photo.part} onSave={(v) => editor.setField(photo.field.key, v)} onClose={() => { setPhoto(null); setTouched(null); }} />}
      {panel === 'history' && <VersionsDrawer missionId={level.missionId} busy={busy} isDefault={!level.current || level.current.isDefault} onClose={() => setPanel(null)}
        onRestore={(n) => run(() => editor.restore(n), `Version ${n} is live again.`)} onReset={() => run(editor.reset, 'The default content is live again.')} />}
      <ConfirmDialog isOpen={panel === 'publish'} onClose={() => setPanel(null)} variant="primary" isLoading={busy} title={`Publish Level ${level.position}?`} confirmLabel="Publish"
        message="New plays use this content right away. Students who are playing now keep the version they started with. Past results and XP stay the same." onConfirm={() => run(editor.publish, 'Published. New plays use this content.')} />
      <ConfirmDialog isOpen={panel === 'discard'} onClose={() => setPanel(null)} isLoading={busy} title="Throw away this draft?" confirmLabel="Throw away"
        message="The level goes back to what students see now. This cannot be undone." onConfirm={() => run(editor.discard, 'The draft is gone.')} />
      <ConfirmDialog isOpen={Boolean(guard.pendingHref)} onClose={guard.cancelLeave} variant="primary" title="Save your changes first?" confirmLabel="Save and leave"
        message="Your last changes are not saved yet." onConfirm={async () => { if (await saveNow()) { const to = guard.pendingHref; guard.cancelLeave(); navigate(to); } else guard.cancelLeave(); }} />
    </div>
  );
}
