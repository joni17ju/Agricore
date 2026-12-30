import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Card from '../../components/common/Card.jsx';
import { SelectInput } from '../../components/common/Form.jsx';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../../components/common/Display.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { listActivity } from '../../services/adminService.js';
import { formatWhen } from '../../components/instructor/EditorLine.jsx';

const TYPES = [
  { value: '', label: 'All' },
  { value: 'module', label: 'Modules' },
  { value: 'lesson', label: 'Lessons' },
  { value: 'mission', label: 'Missions' },
  { value: 'missionPublish', label: 'Mission content: published' },
  { value: 'missionRestore', label: 'Mission content: version restored' },
  { value: 'missionReset', label: 'Mission content: reset to default' },
  { value: 'missionXp', label: 'Mission content: XP reward changed' },
  { value: 'gameSettings', label: 'Level settings' },
  { value: 'term', label: 'Batches' },
  { value: 'section', label: 'Sections' },
  { value: 'user', label: 'Accounts and roles' },
  { value: 'settings', label: 'System settings' },
  { value: 'report', label: 'Exports' },
];

/** "all" and the old "everything" both mean no filter; an unknown value also shows All. */
const typeFrom = (raw) => (TYPES.some((t) => t.value && t.value === raw) ? raw : '');

export default function AdminActivityPage() {
  useDocumentTitle('Activity log');
  const [params, setParams] = useSearchParams();
  const [type, setTypeState] = useState(() => typeFrom(params.get('type')));
  const setType = (next) => { setTypeState(next); setParams(next ? { type: next } : {}, { replace: true }); };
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
