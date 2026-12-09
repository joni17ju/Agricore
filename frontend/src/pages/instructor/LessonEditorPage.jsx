import { Suspense, lazy, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useBreadcrumb } from '../../context/BreadcrumbContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { deleteLesson, getLessonForEditing, updateLesson } from '../../services/lessonService.js';
import { invalidateCourse } from '../../services/serviceContext.js';
import { ChangeNoteInput, conflictMessage, useSharedChangeNotice } from '../../components/history/SaveHelpers.jsx';
import { getCourseStructure } from '../../services/moduleService.js';
import Button from '../../components/common/Button.jsx';
import Card from '../../components/common/Card.jsx';
import { ErrorState, LoadingState, StatusPill } from '../../components/common/Display.jsx';
import { TextInput } from '../../components/common/Form.jsx';
import Icon from '../../components/common/Icon.jsx';
import { ConfirmDialog } from '../../components/common/Modal.jsx';
import { sanitizeHtml } from '../../components/common/SafeHtml.jsx';
import Tabs from '../../components/common/Tabs.jsx';
import LessonLivePreview from '../../components/instructor/LessonLivePreview.jsx';
import LessonThemeGallery from '../../components/instructor/LessonThemeGallery.jsx';
import MediaManager from '../../components/instructor/MediaManager.jsx';
import { UploadModal } from '../../components/instructor/MediaManager.jsx';
import { MissionManager } from '../../components/instructor/MissionManager.jsx';
import { gameIcon } from '../../components/student/CourseMap.jsx';
import LessonDocument, { LessonFooter } from '../../components/common/lesson/LessonDocument.jsx';
import { SHOW_FIGURE_TOOLS } from '../../constants/editorFeatures.js';
import { GAME_TYPE_INFO } from '../../constants/gameTypes.js';
import { normalizeLessonTheme } from '../../constants/lessonThemes.js';
import ContentManagedNote from '../../components/instructor/ContentManagedNote.jsx';
import HistoryDrawer from '../../components/history/HistoryDrawer.jsx';
import { EditorLineFull } from '../../components/instructor/EditorLine.jsx';
import { canEditCourseContent } from '../../utils/contentPermission.js';
import { missionCode } from '../../utils/format.js';

/**
 * The editor bundles Tiptap, so it is loaded only when an instructor actually
 * opens a lesson — students never download it.
 */
const RichTextEditor = lazy(() => import('../../components/instructor/RichTextEditor.jsx'));

/** Step 3: the lesson content editor, opened as its own page. */
export default function LessonEditorPage() {
  const { moduleId, lessonId } = useParams();
  const { data: structure, error, isLoading, reload } = useAsync(getCourseStructure, []);
  const toast = useToast();
  const navigate = useNavigate();

  const moduleEntry = structure?.find((item) => item.module._id === moduleId);
  const lessonEntry = moduleEntry?.lessons.find((item) => item.lesson._id === lessonId);

  useDocumentTitle(lessonEntry?.lesson.title ?? 'Lesson');
  useBreadcrumb(
    moduleEntry && lessonEntry
      ? [
          { label: 'Modules', to: '/instructor/modules' },
          { label: `Module ${moduleEntry.module.moduleNumber}`, to: `/instructor/modules/${moduleId}` },
          { label: lessonEntry.lesson.title },
        ]
      : null,
  );

  if (isLoading && !structure) return <LoadingState label="Loading lesson…" />;
  if (error) return <ErrorState error={error} onRetry={reload} backTo={`/instructor/modules/${moduleId}`} />;
  if (!lessonEntry) {
    return <ErrorState error={{ status: 404, message: 'Lesson not found.' }} backTo={`/instructor/modules/${moduleId}`} />;
  }

  return (
    <div className="page">
      <LessonWorkspace
        key={lessonEntry.lesson._id}
        structure={structure}
        moduleEntry={moduleEntry}
        lessonEntry={lessonEntry}
        onChanged={reload}
        onDeleted={() => navigate(`/instructor/modules/${moduleId}`)}
        toast={toast}
      />
    </div>
  );
}

/** Lesson Content Editor (Proposal Fig 25) — unchanged behaviour, now full page. */
function LessonWorkspace({ structure, moduleEntry, lessonEntry, onChanged, onDeleted, toast }) {
  const { user } = useAuth();
  const { module } = moduleEntry;
  const { lesson, missions } = lessonEntry;
  // Without course content editing the lesson opens on Preview only.
  const canEdit = canEditCourseContent(user);
  const [tab, setTab] = useState(canEdit ? 'content' : 'preview');
  const [title, setTitle] = useState(lesson.title);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [html, setHtml] = useState(lesson.contentBody);
  // The lesson's theme, and a theme being tried from the gallery (hover or focus), not yet picked.
  const savedTheme = normalizeLessonTheme(lesson.theme);
  const [theme, setTheme] = useState(savedTheme);
  const [previewTheme, setPreviewTheme] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  // An open mission editor with unsaved edits; switching tabs would unmount it.
  const [missionDirty, setMissionDirty] = useState(false);
  const [pendingTab, setPendingTab] = useState(null);
  const changeTab = (next) => {
    if (tab === 'missions' && next !== 'missions' && missionDirty) setPendingTab(next);
    else setTab(next);
  };
  const [uploadOpen, setUploadOpen] = useState(false);
  // Mirrors the editor's own mode so the Media button can behave differently in it.
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [revision, setRevision] = useState(0);
  const isDirty = html !== lesson.contentBody || title !== lesson.title || theme !== savedTheme;
  const templateMission = moduleEntry.lessons.flatMap((l) => l.missions)[0] ?? null;

  const [changeNote, setChangeNote] = useState('');
  const [conflict, setConflict] = useState(null);
  // The version this editor works on top of (edit conflict guard). Loaded fresh
  // from the server: when the cached course is older, the latest text is loaded.
  const [baseVersion, setBaseVersion] = useState(null);
  const { confirmShared, notice } = useSharedChangeNotice();
  useEffect(() => {
    if (!canEdit) return undefined;
    let live = true;
    getLessonForEditing(lesson._id).then((fresh) => {
      if (!live) return;
      setBaseVersion(fresh.currentVersion ?? 0);
      if (fresh.updatedAt && lesson.updatedAt && fresh.updatedAt !== lesson.updatedAt) {
        setTitle(fresh.title);
        setHtml(fresh.contentBody ?? '');
        setTheme(normalizeLessonTheme(fresh.theme));
        setRevision((r) => r + 1);
        invalidateCourse();
        onChanged();
      }
    }).catch(() => {});
    return () => { live = false; };
    // Only when the editor opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson._id]);

  const save = () => confirmShared(doSave);
  const doSave = async () => {
    setIsSaving(true);
    try {
      const clean = sanitizeHtml(html);
      const saved = await updateLesson(lesson._id, { title, contentBody: clean, theme, changeNote, baseVersion: baseVersion ?? undefined });
      if (saved?.currentVersion !== undefined) setBaseVersion(saved.currentVersion);
      setHtml(clean);
      setChangeNote('');
      setConflict(null);
      toast.success('Lesson saved.');
      setIsEditingTitle(false);
      onChanged();
    } catch (err) {
      const message = conflictMessage(err);
      if (message) setConflict(message);
      else toast.error(err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const remove = async () => {
    try {
      const result = await deleteLesson(lesson._id);
      toast.success(`Lesson archived. Students no longer see it${result.keptMissions ? `, and its ${result.keptMissions} mission level(s) and results are kept` : ''}. You can restore it from the module page.`);
      onDeleted();
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    /*
     * The content tab pins the card to the viewport so the lesson text scrolls
     * on its own; the Media and Missions tabs stay as tall as they need to be.
     */
    <Card className={`anim-fade-up ${tab === 'content' ? 'workspace--editor workspace--themed' : ''}`} padded={false}>
      <div className="workspace-header">
        <div className="workspace-header__crumbs">
          <Button variant="ghost" size="sm" icon="arrow-left" to={`/instructor/modules/${module._id}`}>Back to lessons</Button>
          <StatusPill tone="green" icon={gameIcon(module.gameType)}>Module {module.moduleNumber}</StatusPill>
          <span className="text-muted text-sm">{module.title} · Lesson {module.moduleNumber}.{lesson.lessonNumber}</span>
        </div>
        {isEditingTitle ? (
          <div className="workspace-header__title-edit">
            <TextInput aria-label="Lesson title" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
          </div>
        ) : (
          <h2 className="workspace-header__title">{title}</h2>
        )}
        <EditorLineFull item={lesson} />
        {canEdit && (
          <div className="row">
            <Button variant="secondary" size="sm" icon="edit" onClick={() => setIsEditingTitle((v) => !v)}>{isEditingTitle ? 'Done' : 'Edit Title'}</Button>
            <Button variant="secondary" size="sm" icon="clock" onClick={() => setHistoryOpen(true)} disabled={isDirty} title={isDirty ? 'Save or discard your changes first' : undefined}>History</Button>
            <Button variant="ghost" size="sm" icon="trash" onClick={() => setConfirmDelete(true)}>Archive</Button>
          </div>
        )}
      </div>

      {!canEdit && <div className="workspace-note"><ContentManagedNote /></div>}

      {canEdit && <div className="workspace-tabs">
        <Tabs
          value={tab}
          onChange={changeTab}
          tabs={[
            { value: 'content', label: 'Lesson Content Editor', icon: 'file' },
            { value: 'preview', label: 'Preview', icon: 'eye' },
            // The figure tools are hidden while SHOW_FIGURE_TOOLS is false (constants/editorFeatures.js).
            SHOW_FIGURE_TOOLS && { value: 'media', label: 'Figures and photos', icon: 'image', count: lesson.mediaAssets.length },
            { value: 'missions', label: 'Missions', icon: 'target', count: missions.length },
          ].filter(Boolean)}
        />
      </div>}

      <div className="workspace-body">
        {canEdit && tab === 'content' && (
          <div className="stack">
            {/* Ribbon: the Themes gallery. Below it the editor and, beside it, the live student preview. */}
            <LessonThemeGallery value={theme} onChange={setTheme} onPreview={setPreviewTheme} userId={user?._id} />
            <div className="lesson-split">
              <div className="lesson-split__editor">
                <Suspense fallback={<div className="rte rte--loading">Loading editor…</div>}>
                  <RichTextEditor
                    documentKey={`${lesson._id}-${revision}`}
                    initialHtml={html}
                    onChange={setHtml}
                    mediaImages={lesson.mediaAssets.filter((asset) => asset.type === 'image' && asset.url).map((asset) => ({ title: asset.title, url: asset.url }))}
                    onInsertMedia={() => {
                      /*
                       * In full screen the picker opens over the editor instead:
                       * switching tabs would unmount the editor and end the mode.
                       */
                      if (!isFullscreen) setTab('media');
                      setUploadOpen(true);
                    }}
                    fullscreenContext={{
                      title,
                      meta: `Module ${module.moduleNumber}, Lesson ${lesson.lessonNumber}`,
                      isDirty,
                      isSaving,
                      onSave: save,
                    }}
                    onFullscreenChange={setIsFullscreen}
                  />
                </Suspense>
              </div>
              <LessonLivePreview
                kicker={`Module ${module.moduleNumber} · Topic ${lesson.lessonNumber}`}
                context={module.title}
                title={title}
                html={html}
                mediaAssets={lesson.mediaAssets}
                theme={previewTheme ?? theme}
                isPreviewingTheme={Boolean(previewTheme) && previewTheme !== theme}
              />
            </div>
            {/* The Media picker reached from the toolbar while in full screen. */}
            <UploadModal
              lessonId={lesson._id}
              isOpen={uploadOpen && isFullscreen}
              onClose={() => setUploadOpen(false)}
              onUploaded={onChanged}
            />
            {lesson.mediaAssets.length > 0 && (
              <div className="embed-list">
                {!SHOW_FIGURE_TOOLS && <span className="embed-list__label">Figures in this lesson:</span>}
                {lesson.mediaAssets.map((asset) => (
                  <span key={asset.assetId} className="embed-list__item"><Icon name={asset.type === 'image' ? 'image' : 'video'} size={14} /> {asset.title}</span>
                ))}
              </div>
            )}
          </div>
        )}
        {tab === 'preview' && (
          <LessonPreview
            structure={structure}
            moduleEntry={moduleEntry}
            lesson={lesson}
            missions={missions}
            title={title}
            html={html}
            theme={theme}
            isDirty={isDirty}
            onEditLesson={canEdit ? () => setTab('content') : null}
            onEditMissions={canEdit ? () => setTab('missions') : null}
          />
        )}
        {canEdit && SHOW_FIGURE_TOOLS && tab === 'media' && <MediaManager lesson={lesson} onChanged={onChanged} uploadOpen={uploadOpen} onUploadOpenChange={setUploadOpen} />}
        {canEdit && tab === 'missions' && (
          <MissionManager
            lesson={lesson}
            module={module}
            missions={missions}
            templateMission={templateMission}
            moduleLevelCount={moduleEntry.lessons.reduce((sum, item) => sum + item.missions.length, 0)}
            onChanged={onChanged}
            onDirtyChange={setMissionDirty}
          />
        )}
      </div>

      {canEdit && (tab === 'content' || isDirty) && (
        <footer className="workspace-footer">
          {conflict && (
            <div className="form-error workspace-footer__conflict" role="alert">
              <Icon name="alert" size={16} /> {conflict}
              <Button variant="secondary" size="sm" onClick={() => window.location.reload()}>Reload</Button>
            </div>
          )}
          <div className="workspace-footer__note"><ChangeNoteInput value={changeNote} onChange={setChangeNote} disabled={!isDirty} /></div>
          <span className={`text-sm ${isDirty ? 'workspace-footer__dirty' : 'text-muted'}`}>
            {isDirty ? '● Unsaved changes' : 'All changes saved'}
          </span>
          <Button variant="secondary" size="sm" disabled={!isDirty} onClick={() => { setTitle(lesson.title); setHtml(lesson.contentBody); setTheme(savedTheme); setTab('content'); setRevision((r) => r + 1); }}>Discard</Button>
          <Button size="sm" icon="save" onClick={save} disabled={!isDirty} isLoading={isSaving}>Save Lesson</Button>
        </footer>
      )}

      {notice}
      <ConfirmDialog
        isOpen={Boolean(pendingTab)}
        onClose={() => setPendingTab(null)}
        onConfirm={() => {
          setMissionDirty(false);
          setTab(pendingTab);
          setPendingTab(null);
        }}
        title="Leave this mission without saving?"
        message="The mission you are editing has unsaved changes. Switching tabs throws them away."
        confirmLabel="Discard changes"
      />
      {canEdit && (
        <HistoryDrawer
          isOpen={historyOpen}
          onClose={() => setHistoryOpen(false)}
          kind="lesson"
          id={lesson._id}
          title={lesson.title}
          onRestored={({ lesson: restored }) => {
            // Show the restored content in the editor right away.
            setTitle(restored.title);
            setHtml(restored.contentBody);
            setTheme(normalizeLessonTheme(restored.theme));
            setRevision((r) => r + 1);
            onChanged();
          }}
        />
      )}

      <ConfirmDialog
        isOpen={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={remove}
        title="Archive this lesson?"
        message="Students will no longer see this lesson. Nothing is deleted: its versions, mission levels and student results are kept, and you can restore it from the module page. The other lessons are renumbered."
        confirmLabel="Archive lesson"
      />
    </Card>
  );
}

/**
 * The lesson in the student reading layout, from the content being edited
 * (unsaved changes included). The student-only parts — Learn/Practice/Apply
 * and the mission side panel — are left out; the lesson's missions are
 * listed under the content instead, with instructor actions in the footer.
 */
function LessonPreview({ structure, moduleEntry, lesson, missions, title, html, theme, isDirty, onEditLesson, onEditMissions }) {
  const { module, lessons } = moduleEntry;
  const index = lessons.findIndex((item) => item.lesson._id === lesson._id);
  const neighbour = (item, owner = module) => (item ? { to: `/instructor/modules/${owner._id}/lessons/${item.lesson._id}`, title: item.lesson.title } : null);
  // Past the ends of the module, step into the neighbouring module, as students do.
  const filled = (structure ?? []).filter((entry) => entry.lessons.length > 0);
  const at = filled.findIndex((entry) => entry.module._id === module._id);
  const previousModule = index === 0 && at > 0 ? filled[at - 1] : null;
  const nextModule = index === lessons.length - 1 && at !== -1 ? filled[at + 1] ?? null : null;
  // At a module's ends the links name the neighbouring module, as the student footer does.
  const moduleLink = (entry, item) => ({ ...neighbour(item, entry.module), title: `Module ${entry.module.moduleNumber}: ${entry.module.title}` });
  const previous = previousModule ? { ...moduleLink(previousModule, previousModule.lessons.at(-1)), label: 'Previous module' } : neighbour(lessons[index - 1]);
  const next = nextModule ? { ...moduleLink(nextModule, nextModule.lessons[0]), label: 'Next module' } : neighbour(lessons[index + 1]);

  return (
    <div className="lesson-surface lesson-preview">
      <div className="lesson-preview-banner" role="status">
        <span className="lesson-preview-banner__text"><Icon name="eye" size={16} /> You are previewing this lesson as a student.</span>
        {onEditLesson && <Button variant="secondary" size="sm" icon="edit" onClick={onEditLesson}>Back to editing</Button>}
      </div>
      <p className="lesson-preview__note">
        <Icon name="eye" size={15} />
        {isDirty ? 'Your unsaved changes, exactly as students will see them once saved.' : 'This lesson exactly as students see it.'}
        {' '}Students also see the mission panel and their progress beside it.
      </p>
      <LessonDocument
        kicker={`Module ${module.moduleNumber} · Topic ${lesson.lessonNumber}`}
        context={module.title}
        title={title}
        html={html}
        mediaAssets={lesson.mediaAssets}
        theme={theme}
        afterContent={(
          <section className="lesson-missions" aria-labelledby="lesson-missions-title">
            <h2 id="lesson-missions-title" className="lesson-missions__title">Missions for this lesson</h2>
            {missions.length === 0 ? (
              <p className="lesson-missions__empty">
                No mission yet. Students cannot complete a lesson without one.{' '}
                {onEditMissions && <button type="button" className="lesson-missions__link" onClick={onEditMissions}>Add a mission</button>}
              </p>
            ) : (
              <ol className="mission-levels">
                {missions.map((mission) => (
                  <li key={mission._id}>
                    <span className="mission-levels__code">{missionCode(module, mission)}</span>
                    <span className="mission-levels__title">{mission.scenarioData.title}</span>
                    <span className="mission-levels__meta">
                      {GAME_TYPE_INFO[mission.gameType ?? module.gameType]?.label} game · {mission.maxXP} XP
                    </span>
                    {onEditMissions && (
                      <button type="button" className="mission-levels__play" onClick={onEditMissions} aria-label={`Edit ${mission.scenarioData.title}`}>
                        Edit
                      </button>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </section>
        )}
        footer={(
          <LessonFooter
            previous={previous}
            next={next}
            previousLabel="Previous lesson"
            nextLabel="Next lesson"
            action={onEditLesson ? <Button variant="secondary" icon="edit" onClick={onEditLesson}>Edit lesson</Button> : null}
          />
        )}
      />
    </div>
  );
}
