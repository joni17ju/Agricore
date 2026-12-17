import { Suspense, lazy, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useBreadcrumb } from '../../context/BreadcrumbContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { createFourADraft, deleteLesson, getLessonForEditing, publishFourADraft, saveFourADraft, saveLessonMedia, setLessonPublished, updateLesson } from '../../services/lessonService.js';
import { invalidateCourse } from '../../services/serviceContext.js';
import { ChangeNoteInput, conflictMessage } from '../../components/history/SaveHelpers.jsx';
import SyllabusContentNotice, { useSyllabusContent } from '../../components/instructor/SyllabusContentNotice.jsx';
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
import WatchCardEditor from '../../components/instructor/WatchCardEditor.jsx';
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
import { canManageCourseContent, isAdminUser } from '../../utils/contentPermission.js';
import { missionCode } from '../../utils/format.js';
import { copyFourAs, FOUR_A_STAGES } from '../../constants/fourAs.js';
import { FourAInteractionEditor, FourAQuestionsEditor } from '../../components/common/lesson/FourAInteraction.jsx';
import { portalBase } from '../../utils/portalBase.js';

/**
 * The editor bundles Tiptap, so it is loaded only when an instructor actually
 * opens a lesson — students never download it.
 */
const RichTextEditor = lazy(() => import('../../components/instructor/RichTextEditor.jsx'));

/** Step 3: the lesson content editor, opened as its own page. */
/**
 * Warns before the page is closed, and before an in-app link is followed,
 * while there are unsaved changes.
 */
function useLeaveWarning(active) {
  useEffect(() => {
    if (!active) return undefined;
    const beforeUnload = (event) => { event.preventDefault(); event.returnValue = ''; };
    const onClick = (event) => {
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!link || link.target === '_blank' || link.getAttribute('href').startsWith('#')) return;
      if (!window.confirm('You have unsaved changes. Leave this page and lose them?')) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener('beforeunload', beforeUnload);
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', beforeUnload);
      document.removeEventListener('click', onClick, true);
    };
  }, [active]);
}

export default function LessonEditorPage() {
  const { moduleId, lessonId } = useParams();
  const { user } = useAuth();
  const canEdit = canManageCourseContent(user);
  const adminRole = isAdminUser(user);
  const { data: structure, error, isLoading, reload } = useAsync(getCourseStructure, []);
  const syllabus = useSyllabusContent(adminRole, structure);
  const toast = useToast();
  const navigate = useNavigate();
  const modulesPath = `${portalBase()}/course-content${syllabus.search}`;
  const modulePath = `${portalBase()}/course-content/${moduleId}${syllabus.search}`;

  const byModule = new Map(structure?.map((entry) => [entry.module._id, entry]));
  const curriculum = syllabus.scoped ? syllabus.mapping.flatMap(({ moduleId: id, lessonIds }) => {
    const entry = byModule.get(id);
    if (!entry) return [];
    const byLesson = new Map(entry.lessons.filter(({ lesson }) => lesson.isPublished !== false).map((row) => [row.lesson._id, row]));
    return [{ module: entry.module, lessons: lessonIds.map((id) => byLesson.get(id)).filter(Boolean) }];
  }) : structure;
  const moduleEntry = curriculum?.find((item) => item.module._id === moduleId);
  const lessonEntry = moduleEntry?.lessons.find((item) => item.lesson._id === lessonId);

  useDocumentTitle(lessonEntry?.lesson.title ?? 'Lesson');
  useBreadcrumb(
    moduleEntry && lessonEntry
      ? [
          { label: 'Course Content', to: modulesPath },
          { label: `Module ${moduleEntry.module.moduleNumber}`, to: modulePath },
          { label: lessonEntry.lesson.title },
        ]
      : null,
  );

  if ((isLoading && !structure) || syllabus.isLoading) return <LoadingState label="Loading lesson…" />;
  if (error || syllabus.error) return <ErrorState error={error || syllabus.error} onRetry={error ? reload : syllabus.reload} backTo={modulePath} />;
  if (!lessonEntry) {
    return <ErrorState error={{ status: 404, message: 'Lesson not found in this curriculum.' }} backTo={modulePath} />;
  }

  return (
    <div className="page">
      {adminRole && <SyllabusContentNotice versions={syllabus.data} moduleId={moduleId} lessonId={lessonId} version={syllabus.version} />}
      <LessonWorkspace
        key={lessonEntry.lesson._id}
        structure={curriculum}
        search={syllabus.search}
        scoped={syllabus.scoped}
        moduleEntry={moduleEntry}
        lessonEntry={lessonEntry}
        onChanged={reload}
        onDeleted={() => navigate(modulePath)}
        toast={toast}
      />
    </div>
  );
}

/** Lesson Content Editor (Proposal Fig 25) — unchanged behaviour, now full page. */
function LessonWorkspace({ structure, moduleEntry, lessonEntry, scoped, search, onChanged, onDeleted, toast }) {
  const { user } = useAuth();
  const { module } = moduleEntry;
  const { lesson, missions } = lessonEntry;
  // Without course content editing the lesson opens on Preview only.
  const canEdit = canManageCourseContent(user);
  const showFigures = SHOW_FIGURE_TOOLS || scoped;
  const [tab, setTab] = useState(canEdit ? (new URLSearchParams(window.location.search).get('tab') === 'missions' ? 'missions' : 'content') : 'preview');
  const [title, setTitle] = useState(lesson.fourAsDraft?.title ?? lesson.title);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [html, setHtml] = useState(lesson.contentBody);
  // The lesson's theme, and a theme being tried from the gallery (hover or focus), not yet picked.
  const savedTheme = normalizeLessonTheme(lesson.theme);
  const [theme, setTheme] = useState(normalizeLessonTheme(lesson.fourAsDraft?.theme ?? lesson.theme));
  const [isFourA, setIsFourA] = useState(lesson.contentFormat === 'four-a' || Boolean(lesson.fourAsDraft));
  const [fourAs, setFourAs] = useState(() => copyFourAs(lesson.fourAsDraft?.fourAs ?? lesson.fourAs));
  const [draftMediaAssets, setDraftMediaAssets] = useState(lesson.fourAsDraft?.mediaAssets ?? lesson.mediaAssets ?? []);
  const [draftRevision, setDraftRevision] = useState(lesson.fourAsDraft?.revision ?? null);
  const [savedDraft, setSavedDraft] = useState(() => ({
    title: lesson.fourAsDraft?.title ?? lesson.title,
    theme: normalizeLessonTheme(lesson.fourAsDraft?.theme ?? lesson.theme),
    fourAs: copyFourAs(lesson.fourAsDraft?.fourAs ?? lesson.fourAs),
    mediaAssets: lesson.fourAsDraft?.mediaAssets ?? lesson.mediaAssets ?? [],
  }));
  const [activeStage, setActiveStage] = useState('activity');
  const [previewTheme, setPreviewTheme] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmUnpublish, setConfirmUnpublish] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  // An open mission editor with unsaved edits; switching tabs would unmount it.
  const [missionDirty, setMissionDirty] = useState(false);
  const [pendingTab, setPendingTab] = useState(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  // Mirrors the editor's own mode so the Media button can behave differently in it.
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [revision, setRevision] = useState(0);
  const draftValue = { title, theme, fourAs, mediaAssets: draftMediaAssets };
  const isDirty = isFourA
    ? draftRevision !== null && JSON.stringify(draftValue) !== JSON.stringify(savedDraft)
    : html !== lesson.contentBody || title !== lesson.title || theme !== savedTheme;
  useLeaveWarning(isDirty || missionDirty);
  const changeTab = (next) => {
    if (tab === 'missions' && next !== 'missions' && missionDirty) setPendingTab(next);
    else if (isFourA && draftRevision !== null && isDirty && next === 'media') setPendingTab(next);
    else setTab(next);
  };
  const editorLesson = isFourA && draftRevision !== null
    ? { ...lesson, mediaAssets: draftMediaAssets }
    : lesson;
  // The "Watch and learn" card: part of the draft in the 4 A's editor, saved at once otherwise.
  const changeWatchCards = async (nextMedia) => {
    if (isFourA) {
      setDraftMediaAssets(nextMedia);
      return;
    }
    try {
      const saved = await saveLessonMedia(lesson._id, nextMedia);
      if (saved?.currentVersion !== undefined) setBaseVersion(saved.currentVersion);
      toast.success('Video card saved.');
      onChanged();
    } catch (err) {
      toast.error(err.message);
    }
  };
  const templateMission = moduleEntry.lessons.flatMap((l) => l.missions)[0] ?? null;

  const [changeNote, setChangeNote] = useState('');
  const [conflict, setConflict] = useState(null);
  // The version this editor works on top of (edit conflict guard). Loaded fresh
  // from the server: when the cached course is older, the latest text is loaded.
  const [baseVersion, setBaseVersion] = useState(null);
  useEffect(() => {
    if (!canEdit) return undefined;
    let live = true;
    getLessonForEditing(lesson._id).then((fresh) => {
      if (!live) return;
      setBaseVersion(fresh.currentVersion ?? 0);
      if (fresh.updatedAt && lesson.updatedAt && fresh.updatedAt !== lesson.updatedAt) {
        const freshDraft = fresh.fourAsDraft;
        const freshFourAs = copyFourAs(freshDraft?.fourAs ?? fresh.fourAs);
        const freshTitle = freshDraft?.title ?? fresh.title;
        const freshTheme = normalizeLessonTheme(freshDraft?.theme ?? fresh.theme);
        const freshMedia = freshDraft?.mediaAssets ?? fresh.mediaAssets ?? [];
        setTitle(freshTitle);
        setHtml(fresh.contentBody ?? '');
        setTheme(freshTheme);
        setIsFourA(fresh.contentFormat === 'four-a' || Boolean(freshDraft));
        setFourAs(freshFourAs);
        setDraftMediaAssets(freshMedia);
        setDraftRevision(freshDraft?.revision ?? null);
        setSavedDraft({ title: freshTitle, theme: freshTheme, fourAs: freshFourAs, mediaAssets: freshMedia });
        setRevision((r) => r + 1);
        invalidateCourse();
        onChanged();
      }
    }).catch(() => {});
    return () => { live = false; };
    // Only when the editor opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson._id]);

  const save = () => doSave();
  const doSave = async () => {
    setIsSaving(true);
    try {
      if (isFourA) {
        const saved = await saveFourADraft(lesson._id, {
          title,
          theme,
          mediaAssets: draftMediaAssets,
          fourAs,
          baseDraftRevision: draftRevision,
        });
        const updated = saved.fourAsDraft;
        const nextFourAs = copyFourAs(updated.fourAs);
        const nextMedia = updated.mediaAssets ?? [];
        setFourAs(nextFourAs);
        setDraftMediaAssets(nextMedia);
        setDraftRevision(updated.revision);
        setTitle(updated.title);
        setTheme(normalizeLessonTheme(updated.theme));
        setSavedDraft({ title: updated.title, theme: normalizeLessonTheme(updated.theme), fourAs: nextFourAs, mediaAssets: nextMedia });
        setChangeNote('');
        setConflict(null);
        toast.success('4 A’s draft saved. Students still see the published lesson until you publish.');
        onChanged();
        return true;
      }
      const clean = sanitizeHtml(html);
      const saved = await updateLesson(lesson._id, { title, contentBody: clean, theme, changeNote, baseVersion: baseVersion ?? undefined });
      if (saved?.currentVersion !== undefined) setBaseVersion(saved.currentVersion);
      setHtml(clean);
      setChangeNote('');
      setConflict(null);
      toast.success('Lesson saved.');
      setIsEditingTitle(false);
      onChanged();
      return true;
    } catch (err) {
      const message = conflictMessage(err);
      if (message) setConflict(message);
      else toast.error(err.message);
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const startFourADraft = async () => {
    try {
      const saved = await createFourADraft(lesson._id);
      const draft = saved.fourAsDraft;
      const nextFourAs = copyFourAs(draft.fourAs);
      const nextMedia = draft.mediaAssets ?? [];
      const nextTheme = normalizeLessonTheme(draft.theme);
      setIsFourA(true);
      setFourAs(nextFourAs);
      setDraftMediaAssets(nextMedia);
      setDraftRevision(draft.revision);
      setTitle(draft.title);
      setTheme(nextTheme);
      setSavedDraft({ title: draft.title, theme: nextTheme, fourAs: nextFourAs, mediaAssets: nextMedia });
      setTab('content');
      onChanged();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const publish = async () => {
    setIsSaving(true);
    try {
      if (isDirty) {
        const saved = await saveFourADraft(lesson._id, {
          title,
          theme,
          mediaAssets: draftMediaAssets,
          fourAs,
          baseDraftRevision: draftRevision,
        });
        const draft = saved.fourAsDraft;
        const nextFourAs = copyFourAs(draft.fourAs);
        const nextTheme = normalizeLessonTheme(draft.theme);
        const nextMedia = draft.mediaAssets ?? [];
        setFourAs(nextFourAs);
        setTitle(draft.title);
        setTheme(nextTheme);
        setDraftMediaAssets(nextMedia);
        setDraftRevision(draft.revision);
        setSavedDraft({ title: draft.title, theme: nextTheme, fourAs: nextFourAs, mediaAssets: nextMedia });
      }
      const result = await publishFourADraft(lesson._id, { changeNote });
      setIsFourA(true);
      setFourAs(copyFourAs(result.fourAs));
      setTitle(result.title);
      setTheme(normalizeLessonTheme(result.theme));
      setDraftMediaAssets(result.mediaAssets ?? []);
      setDraftRevision(null);
      setSavedDraft({
        title: result.title,
        theme: normalizeLessonTheme(result.theme),
        fourAs: copyFourAs(result.fourAs),
        mediaAssets: result.mediaAssets ?? [],
      });
      setChangeNote('');
      setConflict(null);
      toast.success('The 4 A’s lesson is published.');
      onChanged();
    } catch (err) {
      const message = conflictMessage(err);
      if (message) setConflict(message);
      else toast.error(err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const refreshDraft = async () => {
    onChanged();
    if (!isFourA || draftRevision === null) return;
    try {
      const fresh = await getLessonForEditing(lesson._id);
      const draft = fresh.fourAsDraft;
      if (!draft) return;
      const nextFourAs = copyFourAs(draft.fourAs);
      const nextTheme = normalizeLessonTheme(draft.theme);
      const nextMedia = draft.mediaAssets ?? [];
      setTitle(draft.title);
      setTheme(nextTheme);
      setFourAs(nextFourAs);
      setDraftMediaAssets(nextMedia);
      setDraftRevision(draft.revision);
      setSavedDraft({ title: draft.title, theme: nextTheme, fourAs: nextFourAs, mediaAssets: nextMedia });
    } catch (err) {
      toast.error(err.message);
    }
  };

  const openMedia = async () => {
    if (isFourA && draftRevision !== null && isDirty && !await doSave()) return;
    if (!isFullscreen) setTab('media');
    setUploadOpen(true);
  };

  const updateStage = (stageKey, changes) => {
    setFourAs((current) => ({
      ...current,
      [stageKey]: { ...current[stageKey], ...changes },
    }));
  };

  const togglePublished = async (published) => {
    try {
      await setLessonPublished(lesson._id, published);
      toast.success(published ? 'The lesson is published. Students can see it.' : 'The lesson is unpublished. Students no longer see it.');
      onChanged();
    } catch (err) {
      toast.error(err.message);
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
          <Button variant="ghost" size="sm" icon="arrow-left" to={`${portalBase()}/course-content/${module._id}${search}`}>Back to lessons</Button>
          <StatusPill tone="green" icon={gameIcon(module.gameType)}>Module {module.moduleNumber}</StatusPill>
          <span className="text-muted text-sm">{module.title} · Lesson {module.moduleNumber}.{lesson.lessonNumber}</span>
          {isFourA && <StatusPill tone={draftRevision === null && lesson.isPublished !== false ? 'green' : 'amber'}>{draftRevision === null && lesson.isPublished !== false ? '4 A’s published' : 'Unpublished 4 A’s draft'}</StatusPill>}
          {!isFourA && lesson.isPublished === false && <StatusPill tone="amber">Draft</StatusPill>}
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
            {!isFourA && <Button variant="secondary" size="sm" icon="edit" onClick={() => setIsEditingTitle((v) => !v)}>{isEditingTitle ? 'Done' : 'Edit Title'}</Button>}
            {isFourA && draftRevision !== null && <Button variant="secondary" size="sm" icon="edit" onClick={() => setIsEditingTitle((v) => !v)}>{isEditingTitle ? 'Done' : 'Edit Title'}</Button>}
            {!isFourA && lesson.isPublished !== false && <Button variant="secondary" size="sm" icon="layers" onClick={startFourADraft}>Start 4 A’s conversion</Button>}
            {isFourA && lesson.isPublished !== false && draftRevision === null && <Button variant="secondary" size="sm" icon="edit" onClick={startFourADraft}>Start a new 4 A’s draft</Button>}
            <Button variant="secondary" size="sm" icon="clock" onClick={() => setHistoryOpen(true)} disabled={isDirty} title={isDirty ? 'Save or discard your changes first' : undefined}>History</Button>
            {(!isFourA || draftRevision === null) && !scoped && lesson.isPublished !== false && <Button variant="secondary" size="sm" icon="eye-off" onClick={() => setConfirmUnpublish(true)} disabled={isDirty}>Unpublish</Button>}
            {(!isFourA || draftRevision === null) && !scoped && lesson.isPublished === false && <Button variant="secondary" size="sm" icon="check-circle" onClick={() => togglePublished(true)} disabled={isDirty}>Publish</Button>}
            {!scoped && <Button variant="ghost" size="sm" icon="trash" onClick={() => (isDirty ? toast.error('Save your changes before archiving.') : setConfirmDelete(true))}>Archive</Button>}
          </div>
        )}
      </div>

      {!canEdit && <div className="workspace-note"><ContentManagedNote /></div>}

      {canEdit && <div className="workspace-tabs">
        <Tabs
          value={tab}
          onChange={changeTab}
          tabs={[
            { value: 'content', label: isFourA ? '4 A’s Lesson Editor' : 'Lesson Content Editor', icon: 'file' },
            { value: 'preview', label: 'Preview', icon: 'eye' },
            showFigures && (!isFourA || draftRevision !== null) && { value: 'media', label: 'Figures and photos', icon: 'image', count: editorLesson.mediaAssets.length },
            { value: 'missions', label: 'Missions', icon: 'target', count: missions.length },
          ].filter(Boolean)}
        />
      </div>}

      <div className="workspace-body">
        {canEdit && tab === 'content' && (
          <div className="stack">
            {isFourA && draftRevision === null ? (
              <Card title="Published 4 A’s lesson" icon="layers">
                <p className="text-muted">The published stages stay live while you prepare a separate draft. Start a new draft to edit or update this lesson.</p>
                <Button icon="edit" onClick={startFourADraft}>Start a new 4 A’s draft</Button>
                <LessonDocument title={title} fourAs={fourAs} mediaAssets={lesson.mediaAssets} theme={theme} />
              </Card>
            ) : (
              <>
                {isFourA && <div className="workspace-note" role="status">This draft is private. Students continue to see the last published lesson until you publish all four complete stages.</div>}
                <WatchCardEditor
                  items={editorLesson.mediaAssets}
                  note={isFourA ? 'Changes are kept with this draft. Save the draft and publish so students see them.' : 'Changes are saved right away and kept in the version history.'}
                  onSave={(assetId, patch) => changeWatchCards(editorLesson.mediaAssets.map((asset) => (asset.assetId === assetId ? { ...asset, ...patch } : asset)))}
                  onRemove={(assetId) => changeWatchCards(editorLesson.mediaAssets.filter((asset) => asset.assetId !== assetId))}
                />
                <LessonThemeGallery value={theme} onChange={setTheme} onPreview={setPreviewTheme} userId={user?._id} />
                <div className="lesson-split">
                  <div className="lesson-split__editor">
                    {isFourA ? (
                      <div className="four-a-stage-editor">
                        <p className="text-muted text-sm">{FOUR_A_STAGES.find((stage) => stage.key === activeStage)?.purpose}</p>
                        <Tabs
                          value={activeStage}
                          onChange={setActiveStage}
                          label="4 A’s stages"
                          tabs={FOUR_A_STAGES.map((stage) => ({ value: stage.key, label: stage.label }))}
                        />
                        <Suspense fallback={<div className="rte rte--loading">Loading editor…</div>}>
                          <RichTextEditor
                            key={activeStage}
                            documentKey={`${lesson._id}-${revision}-${activeStage}`}
                            initialHtml={fourAs[activeStage]?.contentBody ?? ''}
                            onChange={(contentBody) => updateStage(activeStage, { contentBody })}
                            mediaImages={editorLesson.mediaAssets.filter((asset) => asset.type === 'image' && asset.url).map((asset) => ({ title: asset.title, url: asset.url }))}
                            onInsertMedia={openMedia}
                            fullscreenContext={{
                              title,
                              meta: `Module ${module.moduleNumber}, Lesson ${lesson.lessonNumber} · ${FOUR_A_STAGES.find((stage) => stage.key === activeStage)?.label}`,
                              isDirty,
                              isSaving,
                              onSave: save,
                            }}
                            onFullscreenChange={setIsFullscreen}
                          />
                        </Suspense>
                        {['activity', 'analysis', 'application'].some((key) => Array.isArray(fourAs[key]?.questions)) ? (
                          <FourAQuestionsEditor
                            stageKey={activeStage}
                            questions={fourAs[activeStage]?.questions ?? []}
                            missionLevelNumber={fourAs.application?.missionLevelNumber ?? null}
                            onChange={(questions) => updateStage(activeStage, { questions })}
                          />
                        ) : (
                          <FourAInteractionEditor
                            stageKey={activeStage}
                            value={fourAs[activeStage]?.interaction}
                            onChange={(interaction) => updateStage(activeStage, { interaction })}
                          />
                        )}
                      </div>
                    ) : (
                      <Suspense fallback={<div className="rte rte--loading">Loading editor…</div>}>
                        <RichTextEditor
                          documentKey={`${lesson._id}-${revision}`}
                          initialHtml={html}
                          onChange={setHtml}
                          mediaImages={lesson.mediaAssets.filter((asset) => asset.type === 'image' && asset.url).map((asset) => ({ title: asset.title, url: asset.url }))}
                          onInsertMedia={openMedia}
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
                    )}
                  </div>
                  <LessonLivePreview
                    kicker={`Module ${module.moduleNumber} · Topic ${lesson.lessonNumber}`}
                    context={module.title}
                    title={title}
                    html={html}
                    fourAs={isFourA ? fourAs : null}
                    mediaAssets={editorLesson.mediaAssets}
                    theme={previewTheme ?? theme}
                    isPreviewingTheme={Boolean(previewTheme) && previewTheme !== theme}
                  />
                </div>
                <UploadModal
                  lessonId={lesson._id}
                  isOpen={uploadOpen && isFullscreen}
                  onClose={() => setUploadOpen(false)}
                  onUploaded={refreshDraft}
                  draft={isFourA}
                />
              </>
            )}
          </div>
        )}
        {tab === 'preview' && (
          <LessonPreview
            structure={structure}
            search={search}
            moduleEntry={moduleEntry}
            lesson={lesson}
            missions={missions}
            title={title}
            html={html}
            fourAs={isFourA ? fourAs : null}
            mediaAssets={editorLesson.mediaAssets}
            theme={theme}
            isDirty={isDirty}
            onEditLesson={canEdit ? () => setTab('content') : null}
            onEditMissions={canEdit ? () => setTab('missions') : null}
            canAddMission={canEdit && !scoped}
          />
        )}
        {canEdit && showFigures && tab === 'media' && <MediaManager lesson={editorLesson} onChanged={isFourA ? refreshDraft : onChanged} uploadOpen={uploadOpen} onUploadOpenChange={setUploadOpen} draft={isFourA} />}
        {canEdit && tab === 'missions' && (
          <MissionManager
            lesson={lesson}
            module={module}
            missions={missions}
            templateMission={templateMission}
            moduleLevelCount={moduleEntry.lessons.reduce((sum, item) => sum + item.missions.length, 0)}
            existingOnly={scoped}
            onChanged={onChanged}
            onDirtyChange={setMissionDirty}
          />
        )}
      </div>

      {canEdit && (tab === 'content' || isDirty) && (!isFourA || draftRevision !== null) && (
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
          <Button variant="secondary" size="sm" disabled={!isDirty} onClick={() => {
            if (isFourA) {
              setTitle(savedDraft.title);
              setTheme(savedDraft.theme);
              setFourAs(copyFourAs(savedDraft.fourAs));
              setDraftMediaAssets(savedDraft.mediaAssets);
            } else {
              setTitle(lesson.title);
              setHtml(lesson.contentBody);
              setTheme(savedTheme);
            }
            setTab('content');
            setRevision((r) => r + 1);
          }}>Discard</Button>
          {isFourA && <Button variant="secondary" icon="check-circle" onClick={publish} disabled={isSaving} isLoading={isSaving}>Publish 4 A’s lesson</Button>}
          <Button size="sm" icon="save" onClick={save} disabled={!isDirty} isLoading={isSaving}>{isFourA ? 'Save draft' : 'Save Lesson'}</Button>
        </footer>
      )}

      <ConfirmDialog
        isOpen={Boolean(pendingTab)}
        onClose={() => setPendingTab(null)}
        onConfirm={async () => {
          if (pendingTab === 'media' && isDirty) {
            const saved = await doSave();
            if (!saved) {
              setPendingTab(null);
              return;
            }
          }
          setMissionDirty(false);
          setTab(pendingTab);
          setPendingTab(null);
        }}
        title={pendingTab === 'media' ? 'Save the draft before editing figures?' : 'Leave this mission without saving?'}
        message={pendingTab === 'media' ? 'Figure changes belong to the 4 A’s draft. Save your current stage before editing them.' : 'The mission you are editing has unsaved changes. Switching tabs throws them away.'}
        confirmLabel={pendingTab === 'media' ? 'Save and continue' : 'Discard changes'}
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
            const restoredDraft = restored.fourAsDraft;
            setTitle(restoredDraft?.title ?? restored.title);
            setHtml(restored.contentBody);
            const restoredTheme = normalizeLessonTheme(restoredDraft?.theme ?? restored.theme);
            const restoredFourAs = copyFourAs(restoredDraft?.fourAs ?? restored.fourAs);
            const restoredMedia = restoredDraft?.mediaAssets ?? restored.mediaAssets ?? [];
            setTheme(restoredTheme);
            setIsFourA(restored.contentFormat === 'four-a' || Boolean(restoredDraft));
            setFourAs(restoredFourAs);
            setDraftRevision(restoredDraft?.revision ?? null);
            setDraftMediaAssets(restoredMedia);
            setSavedDraft({ title: restoredDraft?.title ?? restored.title, theme: restoredTheme, fourAs: restoredFourAs, mediaAssets: restoredMedia });
            setRevision((r) => r + 1);
            onChanged();
          }}
        />
      )}

      <ConfirmDialog
        isOpen={confirmUnpublish}
        onClose={() => setConfirmUnpublish(false)}
        onConfirm={() => { setConfirmUnpublish(false); togglePublished(false); }}
        title="Unpublish this lesson?"
        message="Students will no longer see this lesson until you publish it again. Nothing is deleted."
        confirmLabel="Unpublish lesson"
      />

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
function LessonPreview({ structure, moduleEntry, lesson, missions, title, html, fourAs, mediaAssets, theme, isDirty, search, onEditLesson, onEditMissions, canAddMission }) {
  const { module, lessons } = moduleEntry;
  const index = lessons.findIndex((item) => item.lesson._id === lesson._id);
  const neighbour = (item, owner = module) => (item ? { to: `${portalBase()}/course-content/${owner._id}/lessons/${item.lesson._id}${search}`, title: item.lesson.title } : null);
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
        {isDirty ? 'Your unpublished changes. Students continue to see the last published lesson.' : 'This lesson exactly as students see it.'}
        {' '}Students also see the mission panel and their progress beside it.
      </p>
      <LessonDocument
        kicker={`Module ${module.moduleNumber} · Topic ${lesson.lessonNumber}`}
        context={module.title}
        title={title}
        html={html}
        fourAs={fourAs}
        mediaAssets={mediaAssets ?? lesson.mediaAssets}
        theme={theme}
        afterContent={(
          <section className="lesson-missions" aria-labelledby="lesson-missions-title">
            <h2 id="lesson-missions-title" className="lesson-missions__title">Missions for this lesson</h2>
            {missions.length === 0 ? (
              <p className="lesson-missions__empty">
                No mission yet. Students cannot complete a lesson without one.{' '}
                {canAddMission && <button type="button" className="lesson-missions__link" onClick={onEditMissions}>Add a mission</button>}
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
