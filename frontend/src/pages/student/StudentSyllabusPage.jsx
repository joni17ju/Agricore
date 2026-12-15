import { useState } from 'react';
import { Link } from 'react-router-dom';
import Button from '../../components/common/Button.jsx';
import Card from '../../components/common/Card.jsx';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../../components/common/Display.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { useAsync } from '../../hooks/useAsync.js';
import { downloadSyllabusPdf, getAssignedSyllabus } from '../../services/syllabusService.js';
import '../../components/common/syllabus.css';

function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export default function StudentSyllabusPage() {
  useDocumentTitle('My syllabus');
  const toast = useToast();
  const { data, error, isLoading, reload } = useAsync(getAssignedSyllabus, []);
  const [downloading, setDownloading] = useState(false);

  const download = async (version) => {
    if (downloading) return;
    setDownloading(true);
    try {
      saveBlob(await downloadSyllabusPdf(version._id), `AgriCore-Syllabus-v${version.versionNumber}.pdf`);
    } catch (downloadError) {
      toast.error(downloadError.message);
    } finally {
      setDownloading(false);
    }
  };

  if (isLoading) return <LoadingState label="Loading your syllabus…" />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const assignment = data?.assignment;
  if (!assignment) {
    return (
      <div className="page">
        <PageHeader title="My syllabus" subtitle="The official syllabus assigned to your batch." />
        <EmptyState icon="book" title="No syllabus assigned yet" message={data?.message ?? 'Ask your instructor for your batch’s syllabus.'} />
      </div>
    );
  }

  const { version, term } = assignment;
  return (
    <div className="page">
      <PageHeader title="My syllabus" subtitle={`${term.name} · Version ${version.versionNumber}: ${version.title}`} />
      <Card title="Official syllabus" icon="file">
        <p className="text-muted">This version is assigned to your batch. Your lessons and Mission levels follow the mapped course content below.</p>
        <Button icon="download" isLoading={downloading} onClick={() => download(version)}>Download official PDF</Button>
      </Card>
      <Card title="Mapped course content" icon="book">
        {!version.mapping.length ? <p className="text-muted">No mapped modules are available.</p> : (
          <ol className="syllabus-student-map">
            {version.mapping.map((row) => (
              <li key={row.moduleId}>
                <h2><Link to={`/student/modules/${row.moduleId}`}>{row.module ? `Module ${row.module.moduleNumber}: ${row.module.title}` : 'Archived module'}</Link></h2>
                <ul>
                  {row.lessons.map((lesson) => (
                    <li key={lesson._id}>
                      {lesson.title === 'Archived lesson'
                        ? <span className="text-muted">{lesson.title}</span>
                        : <Link to={`/student/lessons/${lesson._id}`}>Topic {lesson.lessonNumber ? `${lesson.lessonNumber}: ` : ''}{lesson.title}</Link>}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        )}
      </Card>
    </div>
  );
}
