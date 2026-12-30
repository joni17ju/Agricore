import { useState } from 'react';
import { useAsync } from '../../../hooks/useAsync.js';
import { listLevelVersions } from '../../../services/missionContentService.js';
import Button from '../../common/Button.jsx';
import { ErrorState, LoadingState, StatusPill } from '../../common/Display.jsx';
import Icon from '../../common/Icon.jsx';
import Modal, { ConfirmDialog } from '../../common/Modal.jsx';
import { formatWhen } from '../EditorLine.jsx';

const changesText = (v) => {
  if (v.isDefault || !v.changed.length) return v.isDefault ? 'The built-in content.' : 'Only the XP reward changed.';
  const [a, b, c] = v.changed;
  const more = v.changed.length - 3;
  return `Different from the default: ${[a, b, c].filter(Boolean).join(', ')}${more > 0 ? ` and ${more} more` : ''}.`;
};

/** Every published version of a level: who, when, and Restore. Nothing is ever deleted. */
export default function VersionsDrawer({ missionId, onClose, onRestore, onReset, isDefault, busy }) {
  const { data, error, isLoading, reload } = useAsync(() => listLevelVersions(missionId), [missionId]);
  const [ask, setAsk] = useState(null); // a version number, or 'reset'
  return (
    <Modal isOpen onClose={onClose} placement="drawer" size="md" title="History" description="Published versions, newest first, in Philippine time. Nothing is ever deleted.">
      {isLoading && !data && <LoadingState compact label="Loading the versions…" />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data?.length === 0 && <p className="text-muted">Nothing has been published yet. Students play the built-in content.</p>}
      <ol className="mce-versions">
        {data?.map((v) => (
          <li key={v.versionNumber} className={v.isCurrent ? 'is-current' : ''}>
            <p className="mce-versions__head"><strong>Version {v.versionNumber}</strong> {v.isCurrent && <StatusPill tone="green">Students play this</StatusPill>}</p>
            <p>{v.label}{v.fromVersion ? ` (from version ${v.fromVersion})` : ''} by {v.editor} on <time dateTime={v.publishedAt}>{formatWhen(v.publishedAt)}</time></p>
            <p className="text-muted">{changesText(v)} {v.maxXP} XP.</p>
            {!v.isCurrent && <Button size="sm" variant="secondary" icon="refresh" onClick={() => setAsk(v.versionNumber)} disabled={busy}>Restore</Button>}
          </li>
        ))}
      </ol>
      <div className="mce-reset">
        <h3 className="section-heading">Reset to default</h3>
        <p className="text-muted">Go back to the content that came with AgriCore, with its first XP reward.</p>
        <Button variant="secondary" icon="undo" onClick={() => setAsk('reset')} disabled={busy || isDefault}>Reset to default</Button>
        {isDefault && <p className="text-muted text-sm"><Icon name="check" size={14} /> Students already play the default content.</p>}
      </div>
      <ConfirmDialog
        isOpen={ask !== null} onClose={() => setAsk(null)} variant="primary"
        title={ask === 'reset' ? 'Reset to default?' : `Restore version ${ask}?`}
        message={`${ask === 'reset' ? 'The built-in content' : `Version ${ask}`} is published as a new version. Your draft is removed. Students who are playing now keep the version they started with. Past results and XP stay the same.`}
        confirmLabel={ask === 'reset' ? 'Reset to default' : 'Restore'}
        onConfirm={() => { const v = ask; setAsk(null); if (v === 'reset') onReset(); else onRestore(v); }}
      />
    </Modal>
  );
}
