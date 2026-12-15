import { lazy, Suspense, useState } from 'react';
import { useAsync } from '../../hooks/useAsync.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { getCourseStructure } from '../../services/moduleService.js';
import { ErrorState, LoadingState, PageHeader, StatusPill } from '../../components/common/Display.jsx';
import Button from '../../components/common/Button.jsx';
import Card from '../../components/common/Card.jsx';
import Modal from '../../components/common/Modal.jsx';
import AddModuleTile from '../../components/instructor/AddModuleTile.jsx';
import InstructorModuleCard from '../../components/instructor/InstructorModuleCard.jsx';
import ContentManagedNote from '../../components/instructor/ContentManagedNote.jsx';
import ArchivedList from '../../components/history/ArchivedList.jsx';
import ModuleHistoryDrawer from '../../components/history/ModuleHistoryDrawer.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { canEditCourseContent } from '../../utils/contentPermission.js';
import { formatSyllabusVersion, getPublishedSyllabusOverview } from '../../services/syllabusService.js';
import '../../components/common/syllabus.css';

const COURSE_NAME = 'Principles of Crop Protection I';
const SyllabusManager = lazy(() => import('./SyllabusManagerPage.jsx'));

function CourseSyllabusOverview({ structure, canEdit }) {
  const { data, error, reload } = useAsync(getPublishedSyllabusOverview, []);
  const [section, setSection] = useState(null);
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
            {error && <Button size="sm" variant="ghost" onClick={reload}>Retry syllabus overview</Button>}
            {canEdit && <>
              <Button size="sm" variant="secondary" icon="clock" onClick={() => setSection('history')}>Version History</Button>
              <Button size="sm" icon="file" onClick={() => setSection('overview')}>Manage Syllabus</Button>
            </>}
          </div>
        </div>
      </Card>
      {canEdit && (
        <Modal isOpen={section !== null} onClose={() => setSection(null)} title="Manage Syllabus" description={COURSE_NAME} size="lg">
          {section && (
            <Suspense fallback={<LoadingState label="Loading syllabus management…" />}>
              <SyllabusManager initialSection={section} structure={structure} onPublished={reload} />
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
  const [historyOf, setHistoryOf] = useState(null);

  if (isLoading && !structure) return <LoadingState label="Loading modules…" />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const totalLessons = structure.reduce((sum, entry) => sum + entry.lessons.length, 0);
  // Counted rather than assumed: the course starts with five and can grow.
  const nextNumber = structure.reduce((highest, entry) => Math.max(highest, entry.module.moduleNumber), 0) + 1;

  return (
    <div className="page">
      <PageHeader
        eyebrow={COURSE_NAME}
        title="Manage Modules"
        subtitle={`${structure.length} modules · ${totalLessons} lessons in total. Select a module to manage its lessons.`}
      />
      <CourseSyllabusOverview structure={structure} canEdit={canEdit} />
      {!canEdit && <ContentManagedNote />}
      <div className="module-grid">
        {structure.map((entry, index) => (
          <InstructorModuleCard
            key={entry.module._id}
            module={entry.module}
            index={index}
            lessonCount={entry.lessons.length}
            missionCount={entry.lessons.reduce((sum, item) => sum + item.missions.length, 0)}
            mediaCount={entry.lessons.reduce((sum, item) => sum + item.lesson.mediaAssets.length, 0)}
            onHistory={canEdit ? (module) => setHistoryOf(module) : undefined}
          />
        ))}
        {/* Last grid slot, so it wraps to the next row with the cards. */}
        {canEdit && <AddModuleTile nextNumber={nextNumber} onCreated={reload} />}
      </div>
      {canEdit && <div style={{ marginTop: 'var(--space-6)' }}><ArchivedList kind="module" onChanged={reload} /></div>}
      {canEdit && historyOf && <ModuleHistoryDrawer canDownloadHistory={canEdit} isOpen={Boolean(historyOf)} onClose={() => setHistoryOf(null)} module={historyOf} onRestored={reload} />}
    </div>
  );
}
