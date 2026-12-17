import Card from '../../components/common/Card.jsx';
import { EmptyState, ErrorState, LoadingState, PageHeader, StatTile } from '../../components/common/Display.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { getOverview } from '../../services/adminService.js';
import { formatWhen } from '../../components/instructor/EditorLine.jsx';

const TILES = [
  ['students', 'Students', 'users'],
  ['instructors', 'Instructors', 'user-check'],
  ['sections', 'Sections', 'layers'],
  ['modules', 'Modules', 'folder'],
  ['lessons', 'Lessons', 'book'],
  ['activeThisWeek', 'Active this week', 'chart'],
];

export default function AdminOverviewPage() {
  useDocumentTitle('Overview');
  const { data, error, isLoading, reload } = useAsync(getOverview, []);
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  if (isLoading || !data) return <LoadingState label="Loading the overview..." />;
  return (
    <div className="page admin-page">
      <PageHeader title="Overview" subtitle="The whole school at a glance." />
      <div className="stat-grid">
        {TILES.map(([key, label, icon], index) => (
          <StatTile key={key} label={label} value={data.counts[key] ?? 0} icon={icon} index={index} />
        ))}
      </div>
      <Card title="Recent activity" icon="clock">
        {data.recent.length === 0 ? (
          <EmptyState title="Nothing yet" message="Changes to the course and to accounts will show here." />
        ) : (
          <ul className="course-access-list">
            {data.recent.map((row) => (
              <li className="course-access-row" key={row._id}>
                <div className="course-access-row__identity">
                  <strong>{row.summary || `${row.action} ${row.entityTitle}`}</strong>
                  <span className="text-muted">{row.actorName} | {formatWhen(row.at)}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
