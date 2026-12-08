import { useCallback, useEffect, useState } from 'react';
import './history.css';
import Button from '../common/Button.jsx';
import Card from '../common/Card.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { listArchived, unarchive } from '../../services/historyService.js';
import { formatDateTime } from '../../utils/format.js';
import HistoryDrawer from './HistoryDrawer.jsx';

/**
 * Archived lessons of a module (kind "lesson" with moduleId) or archived
 * modules (kind "module"). Each can open its history or be brought back.
 * Shows nothing when there are none.
 */
export default function ArchivedList({ kind, moduleId, onChanged }) {
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(null);
  const [history, setHistory] = useState(null);

  const load = useCallback(async () => {
    try {
      setItems(await listArchived(kind, moduleId));
    } catch {
      setItems([]);
    }
  }, [kind, moduleId]);

  useEffect(() => {
    load();
  }, [load]);

  const bringBack = async (item) => {
    setBusy(item._id);
    try {
      await unarchive(kind, item._id);
      toast.success(`"${item.title}" is back. Students can see it again.`);
      await load();
      onChanged?.();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(null);
    }
  };

  if (items.length === 0) return null;
  const label = kind === 'module' ? 'Archived modules' : 'Archived lessons';

  return (
    <Card title={label} icon="folder">
      <p className="text-sm text-muted">Hidden from students. Nothing in them was deleted.</p>
      <ul className="archived-list" aria-label={label}>
        {items.map((item) => (
          <li key={item._id}>
            <span>
              <strong>{item.title}</strong>
              <span className="text-sm text-muted"> · archived {formatDateTime(item.archivedAt)}</span>
            </span>
            <span className="row">
              <Button className="touch-44" variant="ghost" size="sm" icon="clock" onClick={() => setHistory(item)}>History</Button>
              <Button className="touch-44" variant="secondary" size="sm" icon="undo" onClick={() => bringBack(item)} isLoading={busy === item._id}>Bring back</Button>
            </span>
          </li>
        ))}
      </ul>
      {history && (
        <HistoryDrawer isOpen onClose={() => setHistory(null)} kind={kind} id={history._id} title={history.title} onRestored={load} />
      )}
    </Card>
  );
}
