import { showVersionBar, VERSION_BAR_TEXT } from '../../utils/versionBar.js';
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useBreadcrumb } from '../../context/BreadcrumbContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { createFourADraft, deleteLesson, getLessonForEditing, publishFourADraft, saveFourADraft, saveLessonMedia, setLessonPublished, updateLesson } from '../../services/lessonService.js';
import { invalidateCourse } from '../../services/serviceContext.js';
import { conflictMessage } from '../../components/history/SaveHelpers.jsx';
import { SyllabusUsageLine, useSyllabusContent } from '../../components/instructor/SyllabusContentNotice.jsx';
import { getCourseStructure } from '../../services/moduleService.js';
import Button from '../../components/common/Button.jsx';
import { ErrorState, LoadingState, StatusPill } from '../../components/common/Display.jsx';
import Icon from '../../components/common/Icon.jsx';
import { ConfirmDialog } from '../../components/common/Modal.jsx';
import SafeHtml, { sanitizeHtml } from '../../components/common/SafeHtml.jsx';
import Tabs from '../../components/common/Tabs.jsx';
import MoreMenu from '../../components/common/MoreMenu.jsx';
import StepEditor, { CONTENT_LOCKED_NOTE } from '../../components/instructor/stepEditor/StepEditor.jsx';
import { uploadQuestionPicture } from '../../services/questionPicture.js';
import { UploadModal } from '../../components/instructor/MediaManager.jsx';
import { gameProblems } from '../../constants/fourAGames.js';
import LessonLook from '../../components/instructor/LessonLook.jsx';
import { StepText } from '../../components/instructor/StepInstruction.jsx';
import MediaManager from '../../components/instructor/MediaManager.jsx';
import { MissionManager } from '../../components/instructor/MissionManager.jsx';
import { gameIcon } from '../../components/student/CourseMap.jsx';
import LessonDocument, { LessonFooter } from '../../components/common/lesson/LessonDocument.jsx';
import { SHOW_FIGURE_TOOLS } from '../../constants/editorFeatures.js';
import { GAME_TYPE_INFO } from '../../constants/gameTypes.js';
import { normalizeLessonTheme } from '../../constants/lessonThemes.js';
import ContentManagedNote from '../../components/instructor/ContentManagedNote.jsx';
import HistoryDrawer from '../../components/history/HistoryDrawer.jsx';
import { EditorLineFull } from '../../components/instructor/EditorLine.jsx';
import { can, canManageCourseContent, isAdminUser } from '../../utils/contentPermission.js';
import { missionCode } from '../../utils/format.js';
import { copyFourAs, FOUR_A_STAGES } from '../../constants/fourAs.js';
import { FourAInteractionEditor } from '../../components/common/lesson/FourAInteraction.jsx';
import { portalBase } from '../../utils/portalBase.js';
import { cardsToBlocks } from '../../components/common/lesson/lessonContent.jsx';
import { watchCards } from '../../utils/lessonFigures.js';
import CopyLessonContent from '../../components/instructor/CopyLessonContent.jsx';
import '../../components/instructor/docEditor.css';

/**
 * The editor bundles Tiptap, so it is loaded only when an instructor actually
 * opens a lesson — students never download it.
 */
const RichTextEditor = lazy(() => import('../../components/instructor/RichTextEditor.jsx'));

/** No built in figures outside Abstraction (one shared list, so it never looks changed). */
const NO_BUILT_INS = Object.freeze([]);

/**
 * Older lessons keep their video card in the media list. It opens as a block in
 * the Abstraction, where students see it; the next save stores it that way.
 * (Students still see cards of lessons that were never saved again.)
 */
function openFourACards(fourAs, mediaAssets) {
  const next = cardsToBlocks(fourAs?.abstraction?.contentBody ?? '', mediaAssets);
  if (!next.converted) return { fourAs, mediaAssets };
  return { fourAs: { ...fourAs, abstraction: { ...fourAs.abstraction, contentBody: next.html } }, mediaAssets: next.mediaAssets };
}

/** How long after the last change a 4 A's draft saves by itself. */
const AUTOSAVE_MS = 4000;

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
  const canEdit = canManageCourseContent(user) && (can(user, 'content.edit') || can(user, 'content.games'));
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
        usage={adminRole ? <SyllabusUsageLine versions={syllabus.data ?? []} lessonId={lessonId} version={syllabus.version} /> : null}
      />
    </div>
  );
}

/** Lesson Content Editor (Proposal Fig 25) — unchanged behaviour, now full page. */
function LessonWorkspace({ structure, moduleEntry, lessonEntry, scoped, search, onChanged, onDeleted, toast, usage = null }) {
  const { user } = useAuth();
  const { module } = moduleEntry;
  const { lesson, missions } = lessonEntry;
  // Without course content editing the lesson opens on Preview only.
  // Two separate keys: lesson content (text, items, pictures) and the 4 A's practice types and settings.
  const canContent = canManageCourseContent(user) && can(user, 'content.edit');
  const canGames = canManageCourseContent(user) && can(user, 'content.games');
  // Only the game part of a 4 A's lesson can be edited with the games key alone.
  const canEdit = canContent || (canGames && (lesson.contentFormat === 'four-a' || Boolean(lesson.fourAsDraft)));
  const showFigures = SHOW_FIGURE_TOOLS || scoped;
  const [tab, setTab] = useState(canEdit ? (new URLSearchParams(window.location.search).get('tab') === 'missions' ? 'missions' : 'content') : 'preview');
  const [title, setTitle] = useState(lesson.fourAsDraft?.title ?? lesson.title);
  // Cards open as blocks only for people who may change the lesson text.
  const withCards = (value, media) => (canContent ? openFourACards(value, media) : { fourAs: value, mediaAssets: media });
  const openText = (body, media) => (canContent ? cardsToBlocks(body, media) : { html: body ?? '', mediaAssets: media ?? [], converted: 0 });
  // An older one-text lesson as it opened: its text with the cards in place, and the media that stay.
  const [textBase, setTextBase] = useState(() => openText(lesson.contentBody, lesson.mediaAssets));
  const [html, setHtml] = useState(textBase.html);
  const [opened] = useState(() => withCards(copyFourAs(lesson.fourAsDraft?.fourAs ?? lesson.fourAs), lesson.fourAsDraft?.mediaAssets ?? lesson.mediaAssets ?? []));
  // The lesson's theme, and a theme being tried from the gallery (hover or focus), not yet picked.
  const savedTheme = normalizeLessonTheme(lesson.theme);
  const [theme, setTheme] = useState(normalizeLessonTheme(lesson.fourAsDraft?.theme ?? lesson.theme));
  const [isFourA, setIsFourA] = useState(lesson.contentFormat === 'four-a' || Boolean(lesson.fourAsDraft));
  const [fourAs, setFourAs] = useState(opened.fourAs);
  const [draftMediaAssets, setDraftMediaAssets] = useState(opened.mediaAssets);
  const [draftRevision, setDraftRevision] = useState(lesson.fourAsDraft?.revision ?? null);
  const [savedDraft, setSavedDraft] = useState(() => ({
    title: lesson.fourAsDraft?.title ?? lesson.title,
    theme: normalizeLessonTheme(lesson.fourAsDraft?.theme ?? lesson.theme),
    fourAs: opened.fourAs,
    mediaAssets: opened.mediaAssets,
  }));
  const [activeStage, setActiveStage] = useState('activity');
  const [isSaving, setIsSaving] = useState(false);
  // The draft's save state for the StepEditor ("Saved just now", or an error with Retry).
  const [savedAt, setSavedAt] = useState(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmUnpublish, setConfirmUnpublish] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [copyOpen, setCopyOpen] = useState(false);
  const editorHandle = useRef(null);
  const [pendingTab, setPendingTab] = useState(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [revision, setRevision] = useState(0);
  const draftValue = { title, theme, fourAs, mediaAssets: draftMediaAssets };
  const isDirty = isFourA
    ? draftRevision !== null && JSON.stringify(draftValue) !== JSON.stringify(savedDraft)
    : html !== textBase.html || title !== lesson.title || theme !== savedTheme;
  useLeaveWarning(isDirty);
  const changeTab = (next) => {
    if (isFourA && draftRevision !== null && isDirty && next === 'media') setPendingTab(next);
    else setTab(next);
  };
  const editorLesson = isFourA && draftRevision !== null
    ? { ...lesson, mediaAssets: draftMediaAssets }
    : isFourA ? lesson : { ...lesson, mediaAssets: textBase.mediaAssets };
  // The media list as it is stored (an older one-text lesson keeps its cards there until the next save).
  const storedMedia = isFourA ? draftMediaAssets : lesson.mediaAssets ?? [];
  // Older cards that are a video file: part of the draft in the 4 A's editor, saved at once otherwise.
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
  /*
   * The lesson text editor: pictures upload through the lesson picture route
   * (made smaller for phones). Older cards that are a video file show inside the
   * text where students see them and can be moved or removed from there.
   */
  const textEditorTools = useMemo(() => ({
    uploadPicture: canContent ? (file) => uploadQuestionPicture(lesson._id, file) : null,
    onBuiltInMove: canContent ? (assetId, anchor) => changeWatchCards(storedMedia.map((asset) => (asset.assetId === assetId ? { ...asset, anchor } : asset))) : null,
    onBuiltInRemove: canContent ? (assetId) => changeWatchCards(storedMedia.filter((asset) => asset.assetId !== assetId)) : null,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [canContent, lesson._id, storedMedia]);
  // Copy lesson content from another lesson: add it at the cursor or at the end of this section.
  const insertCopied = (copied, where, source) => {
    const instance = editorHandle.current;
    if (!instance || instance.isDestroyed) return false;
    if (where === 'end') instance.chain().focus('end').insertContentAt(instance.state.doc.content.size, copied).run();
    else instance.chain().focus().insertContent(copied).run();
    toast.success(`Copied ${source.section ? `the ${source.section} section of ` : ''}“${source.title}”. Save to keep it.`);
    return true;
  };
  const builtIns = useMemo(() => watchCards(editorLesson.mediaAssets), [editorLesson.mediaAssets]);
  // Picture tools of the StepEditor: upload a question picture, or pick one of this lesson's figures.
  const pictureTools = useMemo(() => ({
    upload: (file, options) => uploadQuestionPicture(lesson._id, file, options),
    figures: editorLesson.mediaAssets ?? [],
    assets: Object.fromEntries((editorLesson.mediaAssets ?? []).filter((asset) => asset.url).map((asset) => [asset.assetId, asset])),
  }), [lesson._id, editorLesson.mediaAssets]);
  const templateMission = moduleEntry.lessons.flatMap((l) => l.missions)[0] ?? null;

  const [conflict, setConflict] = useState(null);
  // The version this editor works on top of (edit conflict guard). Loaded fresh
  // from the server: when the cached course is older, the latest text is loaded.
  const [baseVersion, setBaseVersion] = useState(null);
  // Students who opened this lesson (staff only, from the server): drives the new version bar.
  const [studentCount, setStudentCount] = useState(0);
  const barKey = `agricore.versionBar.${lesson._id}`;
  const [barHidden, setBarHidden] = useState(() => { try { return sessionStorage.getItem(barKey) === '1'; } catch { return false; } });
  const hideBar = () => {
    setBarHidden(true);
    try { sessionStorage.setItem(barKey, '1'); } catch { /* storage off */ }
  };
  useEffect(() => {
    if (!canEdit) return undefined;
    let live = true;
    getLessonForEditing(lesson._id).then((fresh) => {
      if (!live) return;
      setBaseVersion(fresh.currentVersion ?? 0);
      setStudentCount(Number(fresh.studentCount) || 0);
      // Always start from the server's editor copy (it carries each game card's answer).
      const changedSince = fresh.updatedAt && lesson.updatedAt && fresh.updatedAt !== lesson.updatedAt;
      {
        const freshDraft = fresh.fourAsDraft;
        const { fourAs: freshFourAs, mediaAssets: freshMedia } = withCards(copyFourAs(freshDraft?.fourAs ?? fresh.fourAs), freshDraft?.mediaAssets ?? fresh.mediaAssets ?? []);
        const freshText = openText(fresh.contentBody, fresh.mediaAssets);
        const freshTitle = freshDraft?.title ?? fresh.title;
        const freshTheme = normalizeLessonTheme(freshDraft?.theme ?? fresh.theme);
        setTitle(freshTitle);
        setTextBase(freshText);
        setHtml(freshText.html);
        setTheme(freshTheme);
        setIsFourA(fresh.contentFormat === 'four-a' || Boolean(freshDraft));
        setFourAs(freshFourAs);
        setDraftMediaAssets(freshMedia);
        setDraftRevision(freshDraft?.revision ?? null);
        setSavedDraft({ title: freshTitle, theme: freshTheme, fourAs: freshFourAs, mediaAssets: freshMedia });
        setRevision((r) => r + 1);
        if (changedSince) {
          invalidateCourse();
          onChanged();
        }
      }
    }).catch(() => {});
    return () => { live = false; };
    // Only when the editor opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson._id]);

  const save = () => doSave();
  /*
   * quiet: the automatic save of a 4 A's draft. It keeps what the teacher is
   * typing (nothing is replaced from the answer) and shows no message.
   */
  const doSave = async ({ quiet = false } = {}) => {
    setIsSaving(true);
    try {
      if (isFourA && quiet) {
        const sent = { title, theme, fourAs: copyFourAs(fourAs), mediaAssets: draftMediaAssets };
        const saved = await saveFourADraft(lesson._id, { ...sent, baseDraftRevision: draftRevision });
        setDraftRevision(saved.fourAsDraft.revision);
        setSavedDraft(sent);
        setConflict(null);
        setSavedAt(new Date());
        setSaveFailed(false);
        return true;
      }
      if (isFourA) {
        const saved = await saveFourADraft(lesson._id, {
          title,
          theme,
          mediaAssets: draftMediaAssets,
          fourAs,
          baseDraftRevision: draftRevision,
        });
        const updated = saved.fourAsDraft;
        const { fourAs: nextFourAs, mediaAssets: nextMedia } = withCards(copyFourAs(updated.fourAs), updated.mediaAssets ?? []);
        setFourAs(nextFourAs);
        setDraftMediaAssets(nextMedia);
        setDraftRevision(updated.revision);
        setTitle(updated.title);
        setTheme(normalizeLessonTheme(updated.theme));
        setSavedDraft({ title: updated.title, theme: normalizeLessonTheme(updated.theme), fourAs: nextFourAs, mediaAssets: nextMedia });
        setConflict(null);
        setSavedAt(new Date());
        setSaveFailed(false);
        toast.success('4 A’s draft saved. Students still see the published lesson until you publish.');
        onChanged();
        return true;
      }
      const clean = sanitizeHtml(html);
      const saved = await updateLesson(lesson._id, { title, contentBody: clean, theme, baseVersion: baseVersion ?? undefined, ...(textBase.converted ? { mediaAssets: textBase.mediaAssets } : {}) });
      if (saved?.currentVersion !== undefined) setBaseVersion(saved.currentVersion);
      setHtml(clean);
      setTextBase({ html: clean, mediaAssets: textBase.mediaAssets, converted: 0 });
      setConflict(null);
      toast.success('Lesson saved.');
      onChanged();
      return true;
    } catch (err) {
      const message = conflictMessage(err);
      if (message) setConflict(message);
      else if (quiet) setSaveFailed(true);
      else toast.error(err.message);
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  // 4 A's drafts save by themselves a few seconds after the last change (drafts are private).
  const draftKey = JSON.stringify(draftValue);
  useEffect(() => {
    if (!canEdit || !isFourA || draftRevision === null || !isDirty || isSaving || conflict) return undefined;
    const timer = window.setTimeout(() => { doSave({ quiet: true }); }, AUTOSAVE_MS);
    return () => window.clearTimeout(timer);
    // doSave reads the latest state; the draft text is what restarts the timer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey, isSaving, conflict]);

  const startFourADraft = async () => {
    try {
      const saved = await createFourADraft(lesson._id);
      const draft = saved.fourAsDraft;
      const { fourAs: nextFourAs, mediaAssets: nextMedia } = withCards(copyFourAs(draft.fourAs), draft.mediaAssets ?? []);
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
    // A game with problems cannot be published: show the first one on its section.
    const broken = ['activity', 'analysis', 'application'].map((key) => [key, gameProblems(key, fourAs[key])]).find(([, list]) => list.length);
    if (broken) {
      setTab('content');
      setActiveStage(broken[0]);
      toast.error(`${FOUR_A_STAGES.find((stage) => stage.key === broken[0])?.label}: ${broken[1][0]} Fix it, then publish.`);
      return;
    }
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
        const { fourAs: nextFourAs, mediaAssets: nextMedia } = withCards(copyFourAs(draft.fourAs), draft.mediaAssets ?? []);
        const nextTheme = normalizeLessonTheme(draft.theme);
        setFourAs(nextFourAs);
        setTitle(draft.title);
        setTheme(nextTheme);
        setDraftMediaAssets(nextMedia);
        setDraftRevision(draft.revision);
        setSavedDraft({ title: draft.title, theme: nextTheme, fourAs: nextFourAs, mediaAssets: nextMedia });
      }
      const result = await publishFourADraft(lesson._id);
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
      setConflict(null);
      setSavedAt(new Date());
      setSaveFailed(false);
      toast.success('Saved as a new lesson version. Students see it now.');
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
      const { fourAs: nextFourAs, mediaAssets: nextMedia } = withCards(copyFourAs(draft.fourAs), draft.mediaAssets ?? []);
      const nextTheme = normalizeLessonTheme(draft.theme);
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
    setTab('media');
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

  const draftOpen = !isFourA || draftRevision !== null;
  // Lessons in the card format get the game editor for Activity, Analysis and Application.
  const isCardFormat = isFourA && ['activity', 'analysis', 'application'].some((key) => Array.isArray(fourAs[key]?.questions));
  const stageInfo = FOUR_A_STAGES.find((stage) => stage.key === activeStage);
  const statusText = isSaving ? 'Saving…' : isDirty ? (isFourA ? 'Unsaved changes, saving soon' : 'Unsaved changes') : 'All changes saved';
  const discard = () => {
    if (isFourA) {
      setTitle(savedDraft.title);
      setTheme(savedDraft.theme);
      setFourAs(copyFourAs(savedDraft.fourAs));
      setDraftMediaAssets(savedDraft.mediaAssets);
    } else {
      setTitle(lesson.title);
      setHtml(textBase.html);
      setTheme(savedTheme);
    }
    setTab('content');
    setRevision((r) => r + 1);
    toast.success('Your changes were discarded.');
  };
  const menuItems = canEdit ? [
    { label: 'Version history', icon: 'clock', onClick: () => setHistoryOpen(true), disabled: isDirty, title: isDirty ? 'Save or discard your changes first' : undefined },
    { label: 'Copy lesson content from another lesson', icon: 'copy', onClick: () => setCopyOpen(true), hidden: !(canContent && draftOpen && tab === 'content' && (!isFourA || activeStage === 'abstraction')) },
    { label: 'Figures and photos', icon: 'image', onClick: () => changeTab('media'), hidden: !(canContent && showFigures && draftOpen) },
    { label: 'Start 4 A’s conversion', icon: 'layers', onClick: startFourADraft, hidden: !(!isFourA && lesson.isPublished !== false) },
    { label: 'Unpublish lesson', icon: 'eye-off', onClick: () => setConfirmUnpublish(true), hidden: !can(user, 'content.publish') || !(draftRevision === null && !scoped && lesson.isPublished !== false), disabled: isDirty },
    { label: 'Discard changes', icon: 'refresh', onClick: () => setConfirmDiscard(true), hidden: !draftOpen, disabled: !isDirty },
    { label: 'Archive lesson', icon: 'trash', danger: true, onClick: () => (isDirty ? toast.error('Save your changes before archiving.') : setConfirmDelete(true)), hidden: scoped || !can(user, 'content.organize') },
  ] : [];

  return (
    /* One clean writing page: a slim bar, then the page. Only the page scrolls. */
    <div className="doc-editor anim-fade-up">
      <header className="doc-editor__bar">
        <div className="doc-editor__lead">
          <Button variant="ghost" size="sm" icon="arrow-left" className="doc-editor__back" to={`${portalBase()}/course-content/${module._id}${search}`} aria-label="Back to lessons">
            <span className="doc-editor__back-text">Lessons</span>
          </Button>
          <div className="doc-editor__titles">
            <span className="doc-editor__meta">
              <Icon name={gameIcon(module.gameType)} size={14} /> Module {module.moduleNumber} · Lesson {module.moduleNumber}.{lesson.lessonNumber}
              {isFourA && draftRevision !== null && <StatusPill tone="amber">Draft</StatusPill>}
              {!isFourA && lesson.isPublished === false && <StatusPill tone="amber">Draft</StatusPill>}
            </span>
            {canEdit && draftOpen
              ? <input className="doc-editor__title" aria-label="Lesson title" disabled={!canContent} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
              : <h1 className="doc-editor__title doc-editor__title--read">{title}</h1>}
            {usage}
          </div>
        </div>
        {canEdit && (
          <div className="doc-editor__actions">
            <span className={`doc-editor__status${isDirty ? ' is-dirty' : ''}`} role="status" aria-live="polite">
              <Icon name={isDirty ? 'edit' : 'check-circle'} size={16} /> {statusText}
            </span>
            <div className="doc-editor__buttons">
              <div className="doc-editor__switch" role="group" aria-label="Lesson view">
                <button type="button" className={tab === 'content' ? 'is-on' : ''} aria-pressed={tab === 'content'} onClick={() => changeTab('content')}><Icon name="edit" size={16} /> Edit</button>
                <button type="button" className={tab === 'preview' ? 'is-on' : ''} aria-pressed={tab === 'preview'} onClick={() => changeTab('preview')}><Icon name="eye" size={16} /> Preview</button>
                <button type="button" className={tab === 'missions' ? 'is-on' : ''} aria-pressed={tab === 'missions'} onClick={() => changeTab('missions')}><Icon name="target" size={16} /> Missions{missions.length ? ` (${missions.length})` : ''}</button>
              </div>
              {canContent && draftOpen && tab === 'content' && <LessonLook value={theme} onChange={setTheme} />}
              {draftOpen && (
                <Button size="sm" variant="secondary" icon="save" onClick={save} disabled={!isDirty} isLoading={isSaving && !isFourA}>{isFourA ? 'Save draft' : 'Save'}</Button>
              )}
              {isFourA && draftRevision !== null && can(user, 'content.publish') && <Button size="sm" icon="check-circle" onClick={publish} disabled={isSaving}>Publish</Button>}
              {isFourA && draftRevision === null && <Button size="sm" icon="edit" onClick={startFourADraft}>Edit lesson</Button>}
              {!isFourA && !scoped && lesson.isPublished === false && can(user, 'content.publish') && <Button size="sm" icon="check-circle" onClick={() => togglePublished(true)} disabled={isDirty}>Publish</Button>}
            </div>
            <MoreMenu items={menuItems} />
          </div>
        )}
      </header>

      <div className="doc-editor__line"><EditorLineFull item={lesson} /></div>
      {showVersionBar({ canEdit, draftOpen, tab, isPublished: lesson.isPublished, studentCount, hidden: barHidden }) && (
        <div className="doc-editor__version-bar" role="status">
          <Icon name="info" size={16} />
          <span>{VERSION_BAR_TEXT}</span>
          <button type="button" className="doc-editor__version-bar-close" aria-label="Hide this note" title="Hide this note" onClick={hideBar}><Icon name="x" size={16} /></button>
        </div>
      )}
      {draftOpen && lesson.fourAsDraft?.reviewNote && (
        <div className="doc-editor__review-note" role="note">
          <Icon name="sparkles" size={16} />
          <span><strong>{lesson.fourAsDraft.reviewNote}</strong> Open the Activity step to see it. Each card shows the lesson text it comes from. Students see it only after you publish.</span>
        </div>
      )}
      {conflict && (
        <div className="form-error doc-editor__conflict" role="alert">
          <Icon name="alert" size={16} /> {conflict}
          <Button variant="secondary" size="sm" onClick={() => window.location.reload()}>Reload</Button>
        </div>
      )}
      {!canEdit && <div className="workspace-note"><ContentManagedNote /></div>}

      {canEdit && tab === 'content' && (
        <div className="doc-editor__body">
          {isFourA && draftRevision === null ? (
            <article className="doc-page doc-page--empty">
              <Icon name="check-circle" size={28} />
              <h2>This lesson is published</h2>
              <p className="doc-page__note" role="status">To change it, click Edit lesson. You get a private draft; students keep the published lesson until you publish again.</p>
              <div className="row">
                <Button icon="edit" onClick={startFourADraft}>Edit lesson</Button>
                <Button variant="secondary" icon="eye" onClick={() => setTab('preview')}>Preview</Button>
              </div>
            </article>
          ) : (
            <>
              {isFourA && (
                <nav className="doc-editor__stages" aria-label="4 A’s sections">
                  <Tabs value={activeStage} onChange={setActiveStage} label="4 A’s sections" tabs={FOUR_A_STAGES.map((stage) => ({ value: stage.key, label: stage.label }))} />
                </nav>
              )}
              <article className="doc-page">
                {isFourA && <p className="doc-page__purpose">{stageInfo?.purpose}{activeStage === 'abstraction' ? ' The whole lesson text goes here.' : isCardFormat ? ' Build the practice below.' : ''}</p>}
                {!canContent && (
                  <>
                    <p className="se-lock" role="note"><Icon name="lock" size={16} /> {CONTENT_LOCKED_NOTE}</p>
                    <SafeHtml html={isFourA ? (fourAs[activeStage]?.contentBody ?? '') : html} />
                  </>
                )}
                {canContent && <Suspense fallback={<div className="rte rte--loading">Loading editor…</div>}>
                  {isFourA ? (() => {
                    const value = fourAs[activeStage]?.contentBody ?? '';
                    const change = (contentBody) => updateStage(activeStage, { contentBody });
                    const richText = (
                      <RichTextEditor
                        key={activeStage}
                        documentKey={`${lesson._id}-${revision}-${activeStage}`}
                        initialHtml={value}
                        onChange={change}
                        mediaImages={editorLesson.mediaAssets.filter((asset) => asset.type === 'image' && asset.url).map((asset) => ({ title: asset.title, url: asset.url }))}
                        onInsertMedia={openMedia}
                        allowFullscreen={false}
                        {...textEditorTools}
                        editorHandle={editorHandle}
                        builtIns={activeStage === 'abstraction' ? builtIns : NO_BUILT_INS}
                        allowVideoCards={activeStage === 'abstraction'}
                        theme={theme}
                      />
                    );
                    // The lesson text lives in the Abstraction; the other steps take a short plain instruction.
                    return activeStage === 'abstraction' ? richText : <StepText key={`${revision}-${activeStage}`} value={value} onChange={change}>{richText}</StepText>;
                  })() : (
                    <RichTextEditor
                      documentKey={`${lesson._id}-${revision}`}
                      initialHtml={html}
                      onChange={setHtml}
                      mediaImages={lesson.mediaAssets.filter((asset) => asset.type === 'image' && asset.url).map((asset) => ({ title: asset.title, url: asset.url }))}
                      onInsertMedia={openMedia}
                      allowFullscreen={false}
                      {...textEditorTools}
                      editorHandle={editorHandle}
                      builtIns={builtIns}
                      allowVideoCards
                      theme={theme}
                    />
                  )}
                </Suspense>}
                {isFourA && activeStage !== 'abstraction' && !isCardFormat && (
                    <fieldset disabled={!canContent} className="se-fieldset"><FourAInteractionEditor
                      stageKey={activeStage}
                      value={fourAs[activeStage]?.interaction}
                      onChange={(interaction) => updateStage(activeStage, { interaction })}
                    /></fieldset>
                )}
              </article>
              {isFourA && isCardFormat && activeStage !== 'abstraction' && (
                <div className="step-editor-wrap">
                  <StepEditor
                    key={activeStage}
                    stageKey={activeStage}
                    stage={fourAs[activeStage]}
                    onChange={(patch) => updateStage(activeStage, patch)}
                    lessonTitle={title}
                    mediaAssets={editorLesson.mediaAssets}
                    missionLevels={missions.map((mission) => ({ levelNumber: mission.levelNumber, label: `Level ${mission.levelNumber}${mission.title ? `: ${mission.title}` : ''}` }))}
                    canGames={canGames}
                    canContent={canContent}
                    pictures={pictureTools}
                    onAutosave={() => doSave({ quiet: true })}
                    onDone={publish}
                    onRetrySave={() => doSave({ quiet: true })}
                    save={{ status: isSaving ? 'saving' : saveFailed ? 'error' : isDirty ? 'dirty' : 'saved', at: savedAt }}
                  />
                </div>
              )}
              <UploadModal lessonId={lesson._id} isOpen={uploadOpen && tab === 'content'} onClose={() => setUploadOpen(false)} onUploaded={refreshDraft} draft={isFourA} />
            </>
          )}
        </div>
      )}
      {tab === 'preview' && (
        <div className="doc-editor__preview">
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
        </div>
      )}
      {canEdit && showFigures && tab === 'media' && <div className="doc-editor__wide"><MediaManager lesson={editorLesson} onChanged={isFourA ? refreshDraft : onChanged} uploadOpen={uploadOpen} onUploadOpenChange={setUploadOpen} draft={isFourA} /></div>}
      {canEdit && tab === 'missions' && (
        <div className="doc-editor__wide">
          <MissionManager
            lesson={lesson}
            module={module}
            missions={missions}
            templateMission={templateMission}
            canManage={user?.role === 'admin' && !scoped}
            onChanged={onChanged}
          />
        </div>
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
          setTab(pendingTab);
          setPendingTab(null);
        }}
        title="Save the draft before editing figures?"
        message="Figure changes belong to the 4 A’s draft. Save your current section before editing them."
        confirmLabel="Save and continue"
      />
      <ConfirmDialog
        isOpen={confirmDiscard}
        onClose={() => setConfirmDiscard(false)}
        onConfirm={() => { setConfirmDiscard(false); discard(); }}
        title="Discard your changes?"
        message="Everything you changed since the last save is thrown away. This cannot be undone."
        confirmLabel="Discard changes"
      />
      {copyOpen && (
        <CopyLessonContent isOpen onClose={() => setCopyOpen(false)} structure={structure} currentLessonId={lesson._id} onCopy={insertCopied} />
      )}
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
            const restoredText = openText(restored.contentBody, restored.mediaAssets);
            setTextBase(restoredText);
            setHtml(restoredText.html);
            const restoredTheme = normalizeLessonTheme(restoredDraft?.theme ?? restored.theme);
            const { fourAs: restoredFourAs, mediaAssets: restoredMedia } = withCards(copyFourAs(restoredDraft?.fourAs ?? restored.fourAs), restoredDraft?.mediaAssets ?? restored.mediaAssets ?? []);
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
    </div>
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
