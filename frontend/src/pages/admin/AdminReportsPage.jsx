import { useState } from 'react';
import Button from '../../components/common/Button.jsx';
import Card from '../../components/common/Card.jsx';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../../components/common/Display.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { useToast } from '../../context/ToastContext.jsx';
import { downloadReport, getReports } from '../../services/adminService.js';
import { formatSectionLabel } from '../../utils/sectionLabel.js';

function ExportButton({ type }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      await downloadReport(type);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  return <Button size="sm" variant="secondary" icon="save" isLoading={busy} onClick={run}>Download CSV</Button>;
}

export default function AdminReportsPage() {
  useDocumentTitle('Reports');
  const { data, error, isLoading, reload } = useAsync(getReports, []);
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  if (isLoading || !data) return <LoadingState label="Loading reports..." />;
  return (
    <div className="page admin-page">
      <PageHeader
        title="Reports"
        subtitle="Progress across all sections. Download any list as a CSV file for Excel."
        actions={<Button to="/admin/performance" variant="secondary" className="btn-touch" icon="trend-up">Open Student Performance</Button>}
      />
      <Card title="Progress per section" icon="layers" actions={<ExportButton type="sections" />}>
        {data.sections.length === 0 ? <EmptyState title="No sections yet" message="Sections will show here once they are made." /> : (
          <ul className="course-access-list">
            {data.sections.map((row) => (
              <li className="course-access-row" key={row._id}>
                <div className="course-access-row__identity">
                  <strong>{formatSectionLabel(row)}</strong>
                  <span className="text-muted">{row.students} students | {row.totalXP.toLocaleString()} XP</span>
                </div>
                <strong>{row.averageCompletionPercent}% of lessons done</strong>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title="Progress per module" icon="folder" actions={<ExportButton type="modules" />}>
        {data.modules.length === 0 ? <EmptyState title="No modules yet" message="Modules will show here once they are made." /> : (
          <ul className="course-access-list">
            {data.modules.map((row) => (
              <li className="course-access-row" key={row._id}>
                <div className="course-access-row__identity">
                  <strong>{row.title}</strong>
                  <span className="text-muted">{row.lessons} lessons | {row.completions} lessons finished by students</span>
                </div>
                <strong>{row.completionPercent}% done</strong>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title="Leaderboard across all sections" icon="trophy" actions={<ExportButton type="leaderboard" />}>
        {data.leaderboard.length === 0 ? <EmptyState title="No scores yet" message="Scores will show here after students play missions." /> : (
          <ol className="course-access-list">
            {data.leaderboard.map((row) => (
              <li className="course-access-row" key={`${row.rank}-${row.name}`}>
                <div className="course-access-row__identity">
                  <strong>{row.rank}. {row.name}</strong>
                  <span className="text-muted">{formatSectionLabel(row)}</span>
                </div>
                <strong>{row.totalXP.toLocaleString()} XP</strong>
              </li>
            ))}
          </ol>
        )}
      </Card>
    </div>
  );
}
