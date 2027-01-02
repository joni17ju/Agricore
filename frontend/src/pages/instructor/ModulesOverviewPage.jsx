import { lazy, Suspense, useEffect, useId, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CourseContentTabBar, LessonsTab, RulesTab } from '../../components/instructor/CourseContentTabs.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { getCourseStructure } from '../../services/moduleService.js';
import { ErrorState, LoadingState, PageHeader, StatusPill } from '../../components/common/Display.jsx';
import Button from '../../components/common/Button.jsx';
import Card from '../../components/common/Card.jsx';
import Icon from '../../components/common/Icon.jsx';
import { SelectInput } from '../../components/common/Form.jsx';
import Modal from '../../components/common/Modal.jsx';
import AddModuleTile from '../../components/instructor/AddModuleTile.jsx';
import InstructorModuleCard from '../../components/instructor/InstructorModuleCard.jsx';
import { syllabusSearch } from '../../components/instructor/SyllabusContentNotice.jsx';
import ContentManagedNote from '../../components/instructor/ContentManagedNote.jsx';
import ArchivedList from '../../components/history/ArchivedList.jsx';
import ModuleHistoryDrawer from '../../components/history/ModuleHistoryDrawer.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { can, canManageCourseContent, isAdminUser } from '../../utils/contentPermission.js';
import { formatSyllabusVersion, getPublishedSyllabusOverview, mappingInSharedOrder } from '../../services/syllabusService.js';
import '../../components/common/syllabus.css';

const COURSE_NAME = 'Principles of Crop Protection I';
const SyllabusManager = lazy(() => import('./SyllabusManagerPage.jsx'));
const SyllabusPdfViewer = lazy(() => import('../../components/instructor/SyllabusPdfViewer.jsx'));

const statusLabel = { current: 'Published', draft: 'Draft', archived: 'Archived' };
const dialogTitle = { assignments: 'Batch Assignments', history: 'Version History', edit: 'Edit Curriculum', new: 'New Version', pdf: 'View Syllabus' };

function CourseSyllabusOverview({ structure, canEdit, catalog, version, curriculum, onSelect, onVersionChange }) {
  const { data, error, reload } = catalog;
  const [dialog, setDialog] = useState(null);
  const headingId = useId();
  const detailsId = useId();
  const unavailableId = useId();
  const closeDialog = () => setDialog(null);
  const versions = data?.versions ?? [];
  const modules = curriculum.length;
  const lessons = curriculum.reduce((count, entry) => count + entry.lessons.length, 0);
  const selectedTitle = version ? `${formatSyllabusVersion(version.versionNumber)} · ${version.title}` : 'Shared Course';
  const modeLabel = version ? statusLabel[version.status] : 'Unversioned';
  const isDraft = version?.status === 'draft';

  return (
    <>
      <Card className="course-syllabus" aria-labelledby={headingId}>
        <header className="course-syllabus__header">
          <div className="course-syllabus__identity">
            <span className="course-syllabus__icon"><Icon name="book" size={20} /></span>
            <div>
              <h2 id={headingId}>Course Syllabus</h2>
              <p className="course-syllabus__name">{COURSE_NAME}</p>
            </div>
          </div>
          <div className="course-syllabus__selection">
            <span className="course-syllabus__caption">Selected curriculum</span>
            <strong className="course-syllabus__title" title={selectedTitle} aria-live="polite">{selectedTitle}</strong>
            <div className="course-syllabus__meta">
              <span>{modules} {modules === 1 ? 'module' : 'modules'} · {lessons} {lessons === 1 ? 'lesson' : 'lessons'}</span>
              <button type="button" className="course-syllabus__info" aria-label="About this curriculum" aria-describedby={detailsId}>
                <Icon name="info" size={15} />
              </button>
              <span className="course-syllabus__tooltip" role="tooltip" id={detailsId}>
                {version ? 'Learning content stays current across versions. Historical lesson content is unavailable here.' : 'Shared Course shows the live curriculum independently of syllabus versions.'}
              </span>
            </div>
          </div>
          <span className="course-syllabus__status">
            <StatusPill tone={isDraft ? 'blue' : version?.status === 'current' ? 'green' : 'neutral'}>{modeLabel}</StatusPill>
          </span>
        </header>
        <div className="course-syllabus__toolbar">
          {/* The version select and New Version share one row, same top and bottom edges. */}
          <div className="course-syllabus__pick-row">
            <div className="course-syllabus__picker">
              <SelectInput label="Curriculum version" value={version?._id ?? ''} onChange={(event) => onSelect(event.target.value)}
                options={[
                  { value: '', label: 'Shared Course' },
                  ...versions.map((item) => ({ value: item._id, label: `${formatSyllabusVersion(item.versionNumber)} · ${item.title} · ${statusLabel[item.status]}` })),
                ]} />
            </div>
            {canEdit && <Button className="course-syllabus__new" icon="plus" onClick={() => setDialog({ type: 'new' })}>New Version</Button>}
          </div>
          {canEdit && (
            <div className="course-syllabus__actions" role="group" aria-label="Syllabus actions">
              <div className="course-syllabus__view" role={version ? undefined : 'group'} tabIndex={version ? undefined : 0}
                aria-label={version ? undefined : 'View Syllabus unavailable'} aria-describedby={version ? undefined : unavailableId}>
                <Button size="sm" variant="secondary" icon={isDraft ? 'edit' : 'file'} disabled={!version}
                  onClick={() => setDialog({ type: isDraft ? 'edit' : 'pdf', version })}>
                  {isDraft ? 'Edit Curriculum' : 'View Syllabus'}
                </Button>
                {!version && <span className="course-syllabus__tooltip" role="tooltip" id={unavailableId}>Select a syllabus version to view its PDF or edit a draft.</span>}
              </div>
              <Button size="sm" variant="secondary" icon="clock" onClick={() => setDialog({ type: 'history' })}>Version History</Button>
              <Button size="sm" variant="secondary" icon="layers" onClick={() => setDialog({ type: 'assignments' })}>Batch Assignments</Button>
            </div>
          )}
        </div>
        {error && <p className="course-syllabus__notice" role="status">
          Syllabus versions are temporarily unavailable. <Button size="sm" variant="ghost" onClick={reload}>Retry</Button>
        </p>}
        {data && !data.syllabus && !error && <p className="course-syllabus__notice" role="status">No syllabus has been published yet.</p>}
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
  useDocumentTitle('Course Content');
  const { user } = useAuth();
  const canEdit = isAdminUser(user); // syllabus tools: admin only
  const canManage = canManageCourseContent(user);
  const { data: structure, error, isLoading, reload } = useAsync(getCourseStructure, []);
  const catalog = useAsync(getPublishedSyllabusOverview, [canEdit]);
  const [params, setParams] = useSearchParams();
  const selectedId = params.get('syllabus');
  const setSelectedId = (id) => setParams(syllabusSearch(id), { replace: true });
  const requestedTab = params.get('tab');
  // The old Missions tab (?tab=missions) is now the Mission tab of each module: the module list shows instead.
  // Points and rules is for the administrator. An instructor's old link goes to Modules.
  const tabs = canEdit ? ['lessons', 'rules'] : ['lessons'];
  const tab = tabs.includes(requestedTab) ? requestedTab : 'modules';
  const setTab = (next) => setParams(next === 'modules' ? {} : { tab: next }, { replace: true });
  const isOldLink = Boolean(requestedTab) && requestedTab !== 'modules' && !tabs.includes(requestedTab);
  useEffect(() => {
    if (isOldLink) setParams((current) => { const next = new URLSearchParams(current); next.delete('tab'); return next; }, { replace: true });
  }, [isOldLink, setParams]);
  const [historyOf, setHistoryOf] = useState(null);

  if (isLoading && !structure) return <LoadingState label="Loading Course Content…" />;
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
        title="Course Content"
        subtitle="Open a module to see its lessons and its mission. Browse the shared course or the curriculum mapped to a syllabus version."
      />
      <CourseContentTabBar value={tab} onChange={setTab} showRules={canEdit}
        counts={{ modules: structure.length, lessons: structure.reduce((n, e) => n + e.lessons.length, 0) }} />
      {tab === 'lessons' && <LessonsTab structure={structure} />}
      {tab === 'rules' && <RulesTab />}
      {tab === 'modules' && <>
      <CourseSyllabusOverview structure={structure} canEdit={canEdit} catalog={catalog}
        version={version} curriculum={curriculum} onSelect={setSelectedId} onVersionChange={updateVersion} />
      {!canManage && <ContentManagedNote />}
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
            onHistory={canManage && version?.status !== 'draft' && byModule.has(entry.module._id) ? setHistoryOf : undefined}
            editSearch={canEdit && version && version.status !== 'draft' && byModule.has(entry.module._id) ? syllabusSearch(version._id) : undefined}
            sharedSearch={syllabusSearch('')}
            syllabusLessons={version ? entry.lessons.map(({ lesson }) => lesson) : undefined}
          />
        ))}
        {/* Last grid slot, so it wraps to the next row with the cards. */}
        {canManage && can(user, 'content.create') && !version && <AddModuleTile nextNumber={nextNumber} onCreated={reload} />}
      </div>
      {canManage && can(user, 'content.organize') && !version && <div style={{ marginTop: 'var(--space-6)' }}><ArchivedList kind="module" onChanged={reload} /></div>}
      {canManage && historyOf && <ModuleHistoryDrawer isOpen={Boolean(historyOf)} onClose={() => setHistoryOf(null)} module={historyOf} onRestored={reload} />}
      </>}
    </div>
  );
}
