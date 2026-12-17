import { useState } from 'react';
import Card from '../../components/common/Card.jsx';
import { SelectInput } from '../../components/common/Form.jsx';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../../components/common/Display.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { listActivity } from '../../services/adminService.js';
import { formatWhen } from '../../components/instructor/EditorLine.jsx';

const TYPES = [
  { value: '', label: 'Everything' },
  { value: 'module', label: 'Modules' },
  { value: 'lesson', label: 'Lessons' },
  { value: 'mission', label: 'Missions' },
  { value: 'gameSettings', label: 'Game settings' },
  { value: 'term', label: 'School years' },
  { value: 'section', label: 'Sections' },
  { value: 'user', label: 'Accounts and roles' },
  { value: 'settings', label: 'System settings' },
  { value: 'instructorAccessCode', label: 'Instructor access code' },
];

export default function AdminActivityPage() {
  useDocumentTitle('Activity log');
  const [type, setType] = useState('');
  const { data, error, isLoading, reload } = useAsync(() => listActivity(type), [type]);
  return (
    <div className="page admin-page">
      <PageHeader title="Activity log" subtitle="Who changed what, and when. Passwords are never written here." />
      <Card title="Changes" icon="clock">
        <SelectInput label="Show" value={type} onChange={(event) => setType(event.target.value)} options={TYPES} />
        {error && !data ? <ErrorState error={error} onRetry={reload} /> : isLoading || !data ? <LoadingState label="Loading the log..." /> : data.length === 0 ? (
          <EmptyState title="Nothing here yet" message="No changes were found for this choice." />
        ) : (
          <ul className="course-access-list">
            {data.map((row) => (
              <li className="course-access-row" key={row._id}>
                <div className="course-access-row__identity">
                  <strong>{row.summary || `${row.action} ${row.entityTitle}`}</strong>
                  <span className="text-muted">{row.actorName} ({row.actorRole}) | {formatWhen(row.at)}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
