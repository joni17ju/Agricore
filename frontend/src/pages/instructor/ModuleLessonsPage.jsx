import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useBreadcrumb } from '../../context/BreadcrumbContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { moduleGameLabel } from '../../constants/gameTypes.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { createLesson, reorderLessons } from '../../services/lessonService.js';
import { deleteModule, getCourseStructure, getModuleGameLock, updateModuleCover, updateModuleGame, updateModuleDetails } from '../../services/moduleService.js';
import Button from '../../components/common/Button.jsx';
import Card from '../../components/common/Card.jsx';
import { EmptyState, ErrorState, LoadingState, PageHeader, StatusPill } from '../../components/common/Display.jsx';
import { TextArea, TextInput } from '../../components/common/Form.jsx';
import Icon from '../../components/common/Icon.jsx';
import Tabs from '../../components/common/Tabs.jsx';
import MissionTab from '../../components/instructor/missionContent/MissionTab.jsx';
import Modal, { ConfirmDialog } from '../../components/common/Modal.jsx';
import ModuleGamePicker, { NO_LEVELS_WARNING } from '../../components/instructor/ModuleGamePicker.jsx';
import ReorderableLessonList from '../../components/instructor/ReorderableLessonList.jsx';
import ContentManagedNote from '../../components/instructor/ContentManagedNote.jsx';
import HistoryDrawer from '../../components/history/HistoryDrawer.jsx';
import ArchivedList from '../../components/history/ArchivedList.jsx';
import ModuleHistoryDrawer from '../../components/history/ModuleHistoryDrawer.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { can, canManageCourseContent, isAdminUser } from '../../utils/contentPermission.js';
import ModuleSharedInfo from '../../components/instructor/ModuleSharedInfo.jsx';
import { ChangeNoteInput, conflictMessage } from '../../components/history/SaveHelpers.jsx';
import SyllabusContentNotice, { useSyllabusContent } from '../../components/instructor/SyllabusContentNotice.jsx';
import { api } from '../../services/apiClient.js';
import { ModuleCover, gameIcon } from '../../components/student/CourseMap.jsx';
import { portalBase } from '../../utils/portalBase.js';

/** Step 2: one module, with its lessons (Lessons tab) and its mission (Mission tab, ?tab=mission). */
export default function ModuleLessonsPage() {
  const { moduleId } = useParams();
  const { user } = useAuth();
  const canEdit = canManageCourseContent(user) && can(user, 'content.edit');
  const adminRole = isAdminUser(user);
  const toast = useToast();
  const navigate = useNavigate();
  const { data: structure, error, isLoading, reload } = useAsync(getCourseStructure, []);
  const syllabus = useSyllabusContent(adminRole, structure);
  const modulesPath = `${portalBase()}/course-content${syllabus.search}`;
  const [addOpen, setAddOpen] = useState(false);
  const [isReordering, setIsReordering] = useState(false);
  const [moduleHistoryOpen, setModuleHistoryOpen] = useState(false);
  const entry = structure?.find((item) => item.module._id === moduleId);
  const mapped = syllabus.mapping.find((row) => row.moduleId === moduleId);
  const canChangeStructure = canEdit && !syllabus.scoped;
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'mission' ? 'mission' : 'lessons';
  const setTab = (next) => setParams((old) => {
    const search = new URLSearchParams(old);
    if (next === 'mission') search.set('tab', 'mission'); else search.delete('tab');
    return search;
  }, { replace: true });

  /** Persist a new lesson order, then refresh so numbering comes from the server. */
  const saveOrder = async (lessonIds) => {
    setIsReordering(true);
    try {
      await reorderLessons(moduleId, lessonIds);
      await reload();
      toast.success('Lesson order updated.');
    } catch (err) {
      toast.error(err.message);
      await reload();
    } finally {
      setIsReordering(false);
    }
  };

  useDocumentTitle(entry ? `Module ${entry.module.moduleNumber}` : 'Module');
  useBreadcrumb(
    entry ? [{ label: 'Course Content', to: modulesPath }, { label: `Module ${entry.module.moduleNumber}: ${entry.module.title}` }] : null,
  );

  if ((isLoading && !structure) || syllabus.isLoading) return <LoadingState label="Loading lessons…" />;
  if (error || syllabus.error) return <ErrorState error={error || syllabus.error} onRetry={error ? reload : syllabus.reload} backTo={modulesPath} />;
  if (!entry || (syllabus.scoped && !mapped)) return <ErrorState error={{ status: 404, message: 'Module not found in this curriculum.' }} backTo={modulesPath} />;

  const { module } = entry;
  const byLesson = new Map(entry.lessons.filter(({ lesson }) => lesson.isPublished !== false).map((row) => [row.lesson._id, row]));
  const lessons = mapped ? mapped.lessonIds.map((id) => byLesson.get(id)).filter(Boolean) : entry.lessons;
  const gameLabel = moduleGameLabel(module.gameType);

  return (
    <div className="page">
      <PageHeader
        eyebrow={`${gameLabel} game`}
        title={`Module ${module.moduleNumber}: ${module.title}`}
        subtitle={syllabus.scoped ? 'Edit Learning Content · select a mapped lesson to edit its content and media.' : `${lessons.length} lesson${lessons.length === 1 ? '' : 's'} · the mission of this module is in the Mission tab`}
        backTo={modulesPath}
        backLabel="Back to Course Content"
        actions={canEdit ? (
          <>
            <Button variant="secondary" icon="clock" onClick={() => setModuleHistoryOpen(true)}>History</Button>
            {canChangeStructure && tab === 'lessons' && can(user, 'content.create') && <Button icon="plus" onClick={() => setAddOpen(true)}>Add Lesson</Button>}
          </>
        ) : null}
      />

      <ModuleSharedInfo module={module} />
      {adminRole && <SyllabusContentNotice versions={syllabus.data} moduleId={moduleId} version={syllabus.version} />}
      {!canEdit && <ContentManagedNote />}

      <div className="module-tabs">
        <Tabs label="Parts of this module" value={tab} onChange={setTab} tabs={[{ value: 'lessons', label: 'Lessons', icon: 'file', count: lessons.length }, { value: 'mission', label: 'Mission', icon: 'target' }]} />
      </div>
      {tab === 'mission' && <MissionTab moduleId={moduleId} isAdmin={adminRole} />}
      {tab === 'lessons' && <>
      <Card title="Lessons" icon="file" actions={<StatusPill tone="green" icon={gameIcon(module.gameType)}>{gameLabel}</StatusPill>}>
        {lessons.length === 0 ? (
          <EmptyState
            icon="file"
            title="No lessons yet"
            message={canChangeStructure ? 'Add the first lesson for this module.' : 'There are no available lessons in this curriculum.'}
            action={canChangeStructure ? <Button icon="plus" onClick={() => setAddOpen(true)}>Add Lesson</Button> : null}
          />
        ) : (
          <ReorderableLessonList
            module={module}
            lessons={lessons}
            isSaving={isReordering}
            onReorder={saveOrder}
            readOnly={!canEdit}
            canReorder={canChangeStructure}
            search={syllabus.search}
          />

        )}
        {canChangeStructure && lessons.length > 1 && (
          <p className="text-muted text-xs lesson-rows__hint">
            <Icon name="menu" size={12} /> Press and hold a lesson to drag it into a new position, or focus the
            handle and use the arrow keys.
          </p>
        )}
      </Card>

      {canEdit && <ModuleSettingsCard
        module={module}
        lessonCount={lessons.length}
        canChangeStructure={canChangeStructure}
        onSaved={reload}
        onDeleted={() => navigate(modulesPath)}
        toast={toast}
      />}

      {canChangeStructure && <ArchivedList kind="lesson" moduleId={module._id} onChanged={reload} />}
      </>}
      {canEdit && <ModuleHistoryDrawer canDownloadHistory={canEdit} isOpen={moduleHistoryOpen} onClose={() => setModuleHistoryOpen(false)} module={module} onRestored={reload} />}

      {canChangeStructure && <AddLessonModal
        isOpen={addOpen}
        moduleTitle={`Module ${module.moduleNumber}: ${module.title}`}
        onClose={() => setAddOpen(false)}
        onCreate={async ({ title, description }) => {
          const lesson = await createLesson({
            moduleId,
            title,
            // Author-entered text starts the Activity stage of the private 4 A’s draft.
            contentBody: description.trim() ? `<p>${description.trim()}</p>` : '',
          });
          toast.success('Lesson created. Now add its content.');
          navigate(`${portalBase()}/course-content/${moduleId}/lessons/${lesson._id}${syllabus.search}`);
        }}
      />}
    </div>
  );
}

/** Module title, cover and (until it has levels or results) its mission game are editable. */
function ModuleSettingsCard({ module, lessonCount, canChangeStructure, onSaved, onDeleted, toast }) {
  const [title, setTitle] = useState(module.title);
  const [description, setDescription] = useState(module.description ?? '');
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [coverError, setCoverError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const coverInputRef = useRef(null);
  const [game, setGame] = useState(module.gameType);
  const [isSavingGame, setIsSavingGame] = useState(false);
  const { data: gameLock, reload: reloadLock } = useAsync(() => canChangeStructure ? getModuleGameLock(module._id) : Promise.resolve(null), [module._id, canChangeStructure]);
  // Until the server answers, treat the game as locked so nothing can be changed by mistake.
  const gameLocked = gameLock ? gameLock.locked : true;

  // The optional note and edit conflict guard for every module save.
  const [changeNote, setChangeNote] = useState('');
  const [conflict, setConflict] = useState('');
  const [baseVersion, setBaseVersion] = useState(null);
  useEffect(() => {
    let live = true;
    api.get(`/modules/${module._id}`).then((fresh) => { if (live) setBaseVersion(fresh.currentVersion ?? 0); }).catch(() => {});
    return () => { live = false; };
  }, [module._id]);
  const extras = () => ({ changeNote, baseVersion: baseVersion ?? undefined });
  const afterSave = (saved) => {
    if (saved?.currentVersion !== undefined) setBaseVersion(saved.currentVersion);
    setChangeNote('');
    setConflict('');
  };
  /** Shows a conflict in the card, anything else through `fallback`. */
  const failed = (err, fallback) => {
    const message = conflictMessage(err);
    if (message) setConflict(message);
    else fallback(err.message);
  };

  useEffect(() => setTitle(module.title), [module.title]);
  useEffect(() => setDescription(module.description ?? ''), [module.description]);
  useEffect(() => setGame(module.gameType), [module.gameType]);

  const saveGame = async () => {
    setIsSavingGame(true);
    try {
      afterSave(await updateModuleGame(module._id, game, extras()));
      toast.success('Mission game saved.');
      onSaved();
    } catch (err) {
      failed(err, toast.error);
      setGame(module.gameType);
      reloadLock();
    } finally {
      setIsSavingGame(false);
    }
  };

  const remove = async () => {
    setConfirmDelete(false);
    setIsDeleting(true);
    try {
      await deleteModule(module._id);
      toast.success(`Module ${module.moduleNumber} archived. You can restore it from Course Content.`);
      onDeleted();
    } catch (err) {
      // The server refuses a module that still has lessons; show its reason.
      toast.error(err.message);
      setIsDeleting(false);
    }
  };

  const save = async () => {
    setIsSaving(true);
    try {
      afterSave(await updateModuleDetails(module._id, { title, description }, extras()));
      toast.success('Module details saved.');
      onSaved();
    } catch (err) {
      failed(err, toast.error);
    } finally {
      setIsSaving(false);
    }
  };

  const pickCover = (event) => {
    const file = event.target.files?.[0];
    // Allow the same file to be chosen again after an error.
    event.target.value = '';
    if (!file) return;
    uploadCover(file);
  };
  const uploadCover = async (file) => {
    setCoverError('');
    setIsUploading(true);
    try {
      afterSave(await updateModuleCover(module._id, file, extras()));
      toast.success('Module cover updated.');
      onSaved();
    } catch (err) {
      failed(err, setCoverError);
    } finally {
      setIsUploading(false);
    }
  };

  const clearCover = async () => {
    setCoverError('');
    setIsUploading(true);
    try {
      afterSave(await updateModuleCover(module._id, null, extras()));
      toast.success('Module cover removed.');
      onSaved();
    } catch (err) {
      failed(err, setCoverError);
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <Card title="Module settings" icon="settings" actions={<Button variant="secondary" size="sm" icon="layers" onClick={() => setHistoryOpen(true)}>Versions</Button>}>
      {conflict && (
        <div className="form-error module-settings__note" role="alert">
          <Icon name="alert" size={16} /> {conflict}{' '}
          <Button variant="secondary" size="sm" onClick={() => window.location.reload()}>Reload</Button>
        </div>
      )}
      <div className="module-settings__note"><ChangeNoteInput value={changeNote} onChange={setChangeNote} /></div>
      <div className="stack">
        <TextInput label="Module title" value={title} onChange={(event) => setTitle(event.target.value)} />
        <TextArea label="Module description" value={description} onChange={(event) => setDescription(event.target.value)} rows={3} maxLength={600} />
        <div><Button icon="save" onClick={save} disabled={title === module.title && description === (module.description ?? '')} isLoading={isSaving}>Save details</Button></div>
      </div>

      {canChangeStructure && <><h3 className="section-heading">Mission game</h3>
      <ModuleGamePicker
        hideLegend
        value={game}
        onChange={setGame}
        locked={gameLocked}
        warning={gameLock && gameLock.missionCount === 0 ? NO_LEVELS_WARNING : ''}
      />
      {!gameLocked && (
        <div className="row game-picker__actions">
          <Button icon="save" onClick={saveGame} disabled={game === module.gameType} isLoading={isSavingGame}>Save game</Button>
        </div>
      )}</>}

      <h3 className="section-heading">Cover image</h3>
      <div className="module-cover-edit">
        <div className="module-cover-edit__preview">
          <ModuleCover module={module} />
        </div>
        <div className="module-cover-edit__actions">
          <p className="text-sm text-muted">
            Shown on the module card for you and for students. PNG, JPG or WebP up to 1.5 MB.
          </p>
          <div className="row">
            <Button variant="secondary" icon="image" onClick={() => coverInputRef.current?.click()} isLoading={isUploading}>
              {module.coverImage ? 'Change cover' : 'Upload cover'}
            </Button>
            {module.coverImage && (
              <Button variant="ghost" icon="trash" onClick={clearCover} disabled={isUploading}>Remove</Button>
            )}
          </div>
          {coverError && (
            <p className="form-error" role="alert"><Icon name="alert" size={16} /> {coverError}</p>
          )}
          <input ref={coverInputRef} type="file" accept="image/*" className="visually-hidden" onChange={pickCover} />
        </div>
      </div>
      <p className="text-sm text-muted" style={{ marginTop: 'var(--space-3)' }}>
        <Icon name="info" size={14} style={{ display: 'inline', verticalAlign: '-2px' }} /> A module&rsquo;s number comes from its
        place in the course, so it cannot be changed here.
      </p>

      {canChangeStructure && <><h3 className="section-heading">Archive module</h3>
      <div className="row">
        <p className="text-sm text-muted" style={{ flex: 1, minWidth: 220 }}>
          {lessonCount === 0
            ? 'This module has no lessons, so it can be archived. Students no longer see it, nothing is deleted, and you can restore it from Course Content. Later modules are renumbered.'
            : `This module has ${lessonCount} lesson${lessonCount === 1 ? '' : 's'}. Archive them first.`}
        </p>
        <Button
          variant="danger"
          icon="trash"
          disabled={lessonCount > 0 || isDeleting}
          isLoading={isDeleting}
          onClick={() => setConfirmDelete(true)}
        >
          Archive module
        </Button>
      </div>

      <ConfirmDialog
        isOpen={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={remove}
        title="Archive this module?"
        message={`Module ${module.moduleNumber}: ${module.title} will be hidden from students and the modules after it renumbered. Nothing is deleted, and its history is kept.`}
        confirmLabel="Archive module"
      /></>}
      <HistoryDrawer isOpen={historyOpen} onClose={() => setHistoryOpen(false)} kind="module" id={module._id} title={module.title} onRestored={onSaved} />
    </Card>
  );
}

/** Title + description first, then straight into the full-page content editor. */
function AddLessonModal({ isOpen, moduleTitle, onClose, onCreate }) {
  const [form, setForm] = useState({ title: '', description: '' });
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setForm({ title: '', description: '' });
      setError('');
    }
  }, [isOpen]);

  const submit = async () => {
    if (!form.title.trim()) {
      setError('Lesson title is required.');
      return;
    }
    setIsSaving(true);
    setError('');
    try {
      await onCreate(form);
    } catch (err) {
      setError(err.message);
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Add Lesson"
      description={moduleTitle}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button icon="arrow-right" onClick={submit} isLoading={isSaving}>Create & write content</Button>
        </>
      }
    >
      <div className="stack">
        {error && <div className="form-error"><Icon name="alert" size={16} /> {error}</div>}
        <TextInput
          label="Lesson title"
          value={form.title}
          onChange={(event) => setForm({ ...form, title: event.target.value })}
          placeholder="e.g. Seed-borne Diseases"
          required
          autoFocus
        />
        <TextArea
          label="Short description"
          value={form.description}
          onChange={(event) => setForm({ ...form, description: event.target.value })}
          placeholder="One or two sentences on what this lesson covers."
          rows={3}
          hint="Starts the Activity stage. Add all four stages and their interactions before publishing."
        />
        <p className="text-sm text-muted">The new lesson is a private draft and stays hidden from students until all four stages are complete and published.</p>
      </div>
    </Modal>
  );
}
