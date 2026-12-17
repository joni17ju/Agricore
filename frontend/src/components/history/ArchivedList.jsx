import { useCallback, useEffect, useState } from 'react';
import './history.css';
import Button from '../common/Button.jsx';
import Card from '../common/Card.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { deletePermanently, listArchived, unarchive } from '../../services/historyService.js';
import { listArchivedMissions, unarchiveMission } from '../../services/missionService.js';
import { formatWhen } from '../instructor/EditorLine.jsx';
import HistoryDrawer from './HistoryDrawer.jsx';
import { ConfirmDialog } from '../common/Modal.jsx';
import { sessionClaims } from '../../utils/sessionClaims.js';

/**
 * Archived lessons of a module (kind "lesson" with moduleId), archived
 * modules (kind "module") or archived mission levels of a lesson (kind
 * "mission" with lessonId), behind an "Archived" filter button (staff only).
 * Lessons and modules can open their history; each can be restored.
 * Shows nothing when there are none.
 */
const LABELS = { module: 'Archived modules', lesson: 'Archived lessons', mission: 'Archived mission levels' };
const titleOf = (item) => item.title ?? item.scenarioData?.title ?? 'Mission level';

export default function ArchivedList({ kind, moduleId, lessonId, onChanged, bare = false, refreshKey = 0 }) {
  const toast = useToast();
  const user = sessionClaims();
  const adminRole = user?.role === 'admin';
  const [purge, setPurge] = useState(null);
  const [items, setItems] = useState([]);
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(null);
  const [history, setHistory] = useState(null);

  const load = useCallback(async () => {
    try {
      setItems(kind === 'mission' ? await listArchivedMissions(lessonId) : await listArchived(kind, moduleId));
    } catch {
      setItems([]);
    }
  }, [kind, moduleId, lessonId]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  const bringBack = async (item) => {
    setBusy(item._id);
    try {
      if (kind === 'mission') await unarchiveMission(item._id);
      else await unarchive(kind, item._id);
      toast.success(`"${titleOf(item)}" is restored. Students can see it again.`);
      await load();
      onChanged?.();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(null);
    }
  };

  const removeForGood = async () => {
    const item = purge;
    setPurge(null);
    try {
      await deletePermanently(kind, item._id);
      toast.success(`"${titleOf(item)}" was deleted for good.`);
      await load();
      onChanged?.();
    } catch (err) {
      toast.error(err.message);
    }
  };

  if (items.length === 0) return null;
  const label = LABELS[kind];

  const body = (
    <>
      <div className="row archived-list__filter">
        <Button className="touch-44" variant={shown ? 'primary' : 'secondary'} size="sm" icon="folder" onClick={() => setShown((v) => !v)} aria-pressed={shown} aria-expanded={shown}>
          Archived ({items.length})
        </Button>
        <span className="text-sm text-muted">Hidden from students. Nothing in them was deleted.</span>
      </div>
      {shown && <ul className="archived-list" aria-label={label}>
        {items.map((item) => (
          <li key={item._id}>
            <span>
              <strong>{titleOf(item)}</strong>
              <span className="text-sm text-muted"> · archived {formatWhen(item.archivedAt)}</span>
            </span>
            <span className="row">
              {kind !== 'mission' && <Button className="touch-44" variant="ghost" size="sm" icon="clock" onClick={() => setHistory(item)}>History</Button>}
              <Button className="touch-44" variant="secondary" size="sm" icon="undo" onClick={() => bringBack(item)} isLoading={busy === item._id}>Restore</Button>
              {adminRole && kind !== 'mission' && <Button className="touch-44" variant="ghost" size="sm" icon="trash" onClick={() => setPurge(item)}>Delete for good</Button>}
            </span>
          </li>
        ))}
      </ul>}
      <ConfirmDialog
        isOpen={Boolean(purge)}
        onClose={() => setPurge(null)}
        onConfirm={removeForGood}
        title="Delete for good?"
        message="This removes the archived item and all its saved versions. It cannot be undone."
        confirmLabel="Delete for good"
      />
      {history && (
        <HistoryDrawer isOpen onClose={() => setHistory(null)} kind={kind} id={history._id} title={history.title} onRestored={load} />
      )}
    </>
  );
  return bare ? <div className="archived-list__bare">{body}</div> : <Card title={label} icon="folder">{body}</Card>;
}
