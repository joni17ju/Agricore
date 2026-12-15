import { lazy, Suspense, useState } from 'react';
import { useAsync } from '../../hooks/useAsync.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { getCourseStructure } from '../../services/moduleService.js';
import { ErrorState, LoadingState, PageHeader, StatusPill } from '../../components/common/Display.jsx';
import Button from '../../components/common/Button.jsx';
import Card from '../../components/common/Card.jsx';
import { SelectInput } from '../../components/common/Form.jsx';
import Modal from '../../components/common/Modal.jsx';
import AddModuleTile from '../../components/instructor/AddModuleTile.jsx';
import InstructorModuleCard from '../../components/instructor/InstructorModuleCard.jsx';
import ContentManagedNote from '../../components/instructor/ContentManagedNote.jsx';
import ArchivedList from '../../components/history/ArchivedList.jsx';
import ModuleHistoryDrawer from '../../components/history/ModuleHistoryDrawer.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { canEditCourseContent } from '../../utils/contentPermission.js';
import { formatSyllabusVersion, getPublishedSyllabusOverview, mappingInSharedOrder } from '../../services/syllabusService.js';
import '../../components/common/syllabus.css';

const COURSE_NAME = 'Principles of Crop Protection I';
const SyllabusManager = lazy(() => import('./SyllabusManagerPage.jsx'));
const SyllabusPdfViewer = lazy(() => import('../../components/instructor/SyllabusPdfViewer.jsx'));

const statusLabel = { current: 'Published', draft: 'Draft', archived: 'Archived' };
const dialogTitle = { assignments: 'Batch Assignments', history: 'Version History', edit: 'Edit Syllabus', new: 'New Version', pdf: 'View Syllabus' };

function CourseSyllabusOverview({ structure, canEdit, catalog, version, onSelect, onVersionChange }) {
  const { data, error, reload } = catalog;
  const [dialog, setDialog] = useState(null);
  const closeDialog = () => setDialog(null);
  const versions = data?.versions ?? [];
  const syllabus = data?.syllabus;

  return (
    <>
      <Card className="course-syllabus" title="Course Syllabus" icon="book">
        <div className="course-syllabus__body">
          <div>
            <p className="course-syllabus__name">{COURSE_NAME}</p>
            {syllabus ? (
              <div className="course-syllabus__details">
                <span><strong>{formatSyllabusVersion(syllabus.versionNumber)}</strong> {syllabus.title}</span>
                <StatusPill tone={syllabus.status === 'current' ? 'green' : 'neutral'}>
                  {syllabus.status === 'current' ? 'Published' : syllabus.status}
                </StatusPill>
                <span className="text-muted">{syllabus.moduleCount} {syllabus.moduleCount === 1 ? 'module' : 'modules'} · {syllabus.lessonCount} {syllabus.lessonCount === 1 ? 'lesson' : 'lessons'}</span>
              </div>
            ) : (
              <p className="text-muted text-sm" role="status">
                {error ? 'Syllabus overview unavailable.' : data ? 'No syllabus has been published yet.' : 'Loading syllabus overview…'}
              </p>
            )}
          </div>
          <div className="course-syllabus__actions">
            <SelectInput label="Curriculum version" value={version?._id ?? ''} onChange={(event) => onSelect(event.target.value)}
              options={[
                { value: '', label: 'Shared course' },
                ...versions.map((item) => ({ value: item._id, label: `${formatSyllabusVersion(item.versionNumber)} · ${item.title} · ${statusLabel[item.status]}` })),
              ]} />
            {error && <Button size="sm" variant="ghost" onClick={reload}>Retry syllabus overview</Button>}
            {canEdit && <>
              {version && (version.status === 'draft'
                ? <Button size="sm" icon="edit" onClick={() => setDialog({ type: 'edit', version })}>Edit Syllabus</Button>
                : <Button size="sm" icon="file" onClick={() => setDialog({ type: 'pdf', version })}>View Syllabus</Button>)}
              <Button size="sm" variant="secondary" icon="clock" onClick={() => setDialog({ type: 'history' })}>Version History</Button>
              <Button size="sm" variant="secondary" icon="layers" onClick={() => setDialog({ type: 'assignments' })}>Batch Assignments</Button>
              <Button size="sm" variant="secondary" icon="plus" onClick={() => setDialog({ type: 'new' })}>New Version</Button>
            </>}
          </div>
        </div>
      </Card>
      {canEdit && (
        <Modal isOpen={dialog !== null} onClose={closeDialog} title={dialogTitle[dialog?.type]}
          description={dialog?.version ? `${formatSyllabusVersion(dialog.version.versionNumber)} · ${dialog.version.title}` : COURSE_NAME} size="lg">
          {dialog && (
            <Suspense fallback={<LoadingState label="Loading syllabus…" />}>
              {dialog.type === 'pdf'
                ? <SyllabusPdfViewer key={dialog.version._id} version={dialog.version} />
                : <SyllabusManager key={dialog.type} mode={dialog.type} versionId={dialog.version?._id} structure={structure}
                  onVersionChange={onVersionChange}
                  onViewCurriculum={(id) => { onSelect(id); closeDialog(); }}
                  onViewPdf={(item) => setDialog({ type: 'pdf', version: item })}
                  onDone={closeDialog} />}
            </Suspense>
          )}
        </Modal>
      )}
    </>
  );
}

/** Step 1 of module management: pick a module to edit. */
export default function ModulesOverviewPage() {
  useDocumentTitle('Manage Modules');
  const { user } = useAuth();
  const canEdit = canEditCourseContent(user);
  const { data: structure, error, isLoading, reload } = useAsync(getCourseStructure, []);
  const catalog = useAsync(getPublishedSyllabusOverview, [canEdit]);
  const [selectedId, setSelectedId] = useState(null);
  const [historyOf, setHistoryOf] = useState(null);

  if (isLoading && !structure) return <LoadingState label="Loading modules…" />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const versions = (catalog.data?.versions ?? []).filter(({ status }) => canEdit || status !== 'draft');
  const version = selectedId === null ? versions.find(({ status }) => status === 'current') : versions.find(({ _id }) => _id === selectedId);
  const byModule = new Map(structure.map((entry) => [entry.module._id, entry]));
  // Legacy mappings captured selection order without recording that it was intentional.
  const mapping = version?.mappingOrder ? version.mapping : mappingInSharedOrder(version?.mapping ?? [], structure);
  const curriculum = version ? mapping.map(({ moduleId, lessonIds }) => {
    const entry = byModule.get(moduleId);
    const byLesson = new Map((entry?.lessons ?? []).filter(({ lesson }) => lesson.isPublished !== false).map((row) => [row.lesson._id, row]));
    return {
      module: entry?.module ?? { _id: moduleId, title: 'Unavailable module' },
      lessons: lessonIds.map((id) => byLesson.get(id) ?? { lesson: { _id: id, title: 'Unavailable lesson', mediaAssets: [] }, missions: [] }),
    };
  }) : structure;
  const updateVersion = (updated) => {
    catalog.setData((previous) => ({
      ...previous,
      versions: [updated, ...(previous?.versions ?? []).filter(({ _id }) => _id !== updated._id)
        .map((item) => updated.status === 'current' && item.status === 'current' ? { ...item, status: 'archived' } : item)]
        .sort((a, b) => b.versionNumber - a.versionNumber),
    }));
    setSelectedId(updated._id);
    catalog.reload();
  };
  // Counted rather than assumed: the course starts with five and can grow.
  const nextNumber = structure.reduce((highest, entry) => Math.max(highest, entry.module.moduleNumber), 0) + 1;

  return (
    <div className="page">
      <PageHeader
        eyebrow={COURSE_NAME}
        title="Manage Modules"
        subtitle="Browse the shared course or the curriculum mapped to a syllabus version."
      />
      <CourseSyllabusOverview structure={structure} canEdit={canEdit} catalog={catalog}
        version={version} onSelect={setSelectedId} onVersionChange={updateVersion} />
      {!canEdit && <ContentManagedNote />}
      {version && (
        <div className="syllabus-selection" role="status">
          <strong>{formatSyllabusVersion(version.versionNumber)} · {version.title}</strong>{' '}
          <StatusPill tone={version.status === 'draft' ? 'blue' : version.status === 'current' ? 'green' : 'neutral'}>{statusLabel[version.status]}</StatusPill>
          <p className="text-sm text-muted">This version stores the curriculum mapping and order. Card details reflect the shared course. Historical lesson content is unavailable here.</p>
        </div>
      )}
      {version && curriculum.length === 0 && <p className="text-muted">No modules are mapped to this version yet.</p>}
      <div className="module-grid">
        {curriculum.map((entry, index) => (
          <InstructorModuleCard
            key={entry.module._id}
            module={entry.module}
            index={index}
            lessonCount={entry.lessons.length}
            missionCount={entry.lessons.reduce((sum, item) => sum + item.missions.length, 0)}
            mediaCount={entry.lessons.reduce((sum, item) => sum + item.lesson.mediaAssets.length, 0)}
            onHistory={canEdit && !version ? (module) => setHistoryOf(module) : undefined}
            syllabusLessons={version ? entry.lessons.map(({ lesson }) => lesson) : undefined}
          />
        ))}
        {/* Last grid slot, so it wraps to the next row with the cards. */}
        {canEdit && !version && <AddModuleTile nextNumber={nextNumber} onCreated={reload} />}
      </div>
      {canEdit && <div style={{ marginTop: 'var(--space-6)' }}><ArchivedList kind="module" onChanged={reload} /></div>}
      {canEdit && historyOf && <ModuleHistoryDrawer canDownloadHistory={canEdit} isOpen={Boolean(historyOf)} onClose={() => setHistoryOf(null)} module={historyOf} onRestored={reload} />}
    </div>
  );
}
