import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import './history.css';
import Button from '../common/Button.jsx';
import Modal, { ConfirmDialog } from '../common/Modal.jsx';
import { LoadingState, StatusPill } from '../common/Display.jsx';
import LessonDocument from '../common/lesson/LessonDocument.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { getVersion, listVersions, restoreVersion } from '../../services/historyService.js';
import { RoleBadge, formatWhen } from '../instructor/EditorLine.jsx';
import { FOUR_A_STAGES } from '../../constants/fourAs.js';

// Only loaded when "Compare" is pressed.
const CompareView = lazy(() => import('./CompareView.jsx'));

const TYPE_LABEL = { created: 'Created', edited: 'Edited', restored: 'Restored', baseline: 'System copy' };
const TYPE_TONE = { created: 'green', edited: 'blue', restored: 'amber', baseline: 'neutral' };
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);

function versionContent(version) {
  if (version.contentFormat !== 'four-a' || !version.fourAs) return version.contentBody ?? '';
  return FOUR_A_STAGES.map(({ key, label }) => {
    const stage = version.fourAs[key] ?? {};
    const interaction = stage.interaction ?? {};
    const choices = (interaction.options ?? []).map((option) => {
      const correct = option.id === interaction.correctOptionId || (interaction.correctOptionIds ?? []).includes(option.id);
      return `<li>${escapeHtml(option.text)}${correct ? ' (correct)' : ''}</li>`;
    }).join('');
    return `<h2>${escapeHtml(label)}</h2>${stage.contentBody ?? ''}<p><strong>${escapeHtml(interaction.prompt)}</strong></p><ul>${choices}</ul><p>${escapeHtml(interaction.feedbackCorrect ?? interaction.reflectionGuidance)}</p>`;
  }).join('');
}

/**
 * The version history of a lesson or module, in a drawer at the right edge
 * (close button, Esc and a focus trap come from Modal).
 *
 * @param {{ isOpen: boolean, onClose: () => void, kind: 'lesson' | 'module', id: string,
 *   title: string, canRestore?: boolean, onRestored?: (result) => void }} props
 */
export default function HistoryDrawer({ isOpen, onClose, kind, id, title, canRestore = true, onRestored }) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} placement="drawer" size="lg" title={`History: ${title}`} description="Every saved version, newest first, in Philippine time. Nothing is ever deleted.">
      <VersionsPanel active={isOpen} kind={kind} id={id} canRestore={canRestore} onRestored={onRestored} />
    </Modal>
  );
}

/**
 * The versions of one lesson or module. Pick a version to see it read only,
 * rendered exactly as students see a lesson; compare it with the current
 * version; or restore it (saved as a NEW version, nothing is deleted).
 * Restore is shown only when `canRestore`. Also used inside a module's
 * History drawer ("View versions").
 */
export function VersionsPanel({ active = true, kind, id, canRestore = true, onRestored }) {
  const toast = useToast();
  const [versions, setVersions] = useState(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);
  const [current, setCurrent] = useState(null);
  const [mode, setMode] = useState('preview');
  const [confirm, setConfirm] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      const { versions: list } = await listVersions(kind, id);
      setVersions(list);
      if (list[0]) setCurrent(await getVersion(kind, id, list[0].versionNumber));
    } catch (err) {
      setError(err.message);
    }
  }, [kind, id]);

  useEffect(() => {
    if (!active) return;
    setSelected(null);
    setMode('preview');
    load();
  }, [active, load]);

  const open = async (number) => {
    setMode('preview');
    try {
      setSelected(await getVersion(kind, id, number));
    } catch (err) {
      toast.error(err.message);
    }
  };

  const restore = async () => {
    setIsRestoring(true);
    try {
      const result = await restoreVersion(kind, id, selected.versionNumber);
      toast.success(`Version ${selected.versionNumber} restored. It is saved as a new version.`);
      setConfirm(false);
      setSelected(null);
      await load();
      onRestored?.(result);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setIsRestoring(false);
    }
  };

  const latest = versions?.[0]?.versionNumber;
  const isCurrent = selected && selected.versionNumber === latest;

  return (
    <>
      {error && <p className="form-error" role="alert">{error}</p>}
      {!versions && !error && <LoadingState compact label="Loading history…" />}

      {versions && !selected && (
        versions.length === 0
          ? <p className="text-muted">No versions yet. The first save starts the history.</p>
          : (
            <ol className="history-list" aria-label="Versions, newest first">
              {versions.map((v) => (
                <li key={v.versionNumber}>
                  <button type="button" className="history-list__item" onClick={() => open(v.versionNumber)}>
                    <span className="history-list__number">Version {v.versionNumber}</span>
                    <span className="history-list__badges">
                      <StatusPill tone={TYPE_TONE[v.changeType] ?? 'neutral'}>{TYPE_LABEL[v.changeType] ?? v.changeType}</StatusPill>
                      {v.isOriginal && <StatusPill tone="green">Original</StatusPill>}
                      {v.versionNumber === latest && <StatusPill tone="blue">Current</StatusPill>}
                    </span>
                    <span className="history-list__meta">{v.editorName} <RoleBadge role={v.role} name={v.editorName} /> · <time dateTime={v.editedAt}>{formatWhen(v.editedAt)}</time></span>
                    {v.changeNote && <span className="history-list__note">{v.changeNote}</span>}
                  </button>
                </li>
              ))}
            </ol>
          )
      )}

      {selected && (
        <div className="history-view">
          <div className="history-view__bar">
            <Button variant="ghost" size="sm" icon="arrow-left" onClick={() => setSelected(null)}>All versions</Button>
            <strong>Version {selected.versionNumber}</strong>
            {selected.isOriginal && <StatusPill tone="green">Original</StatusPill>}
            {isCurrent && <StatusPill tone="blue">Current</StatusPill>}
          </div>
          <p className="text-muted text-sm">{selected.editorName} <RoleBadge role={selected.role ?? versions?.find((x) => x.versionNumber === selected.versionNumber)?.role} name={selected.editorName} /> · {formatWhen(selected.editedAt)}{selected.changeNote ? ` · ${selected.changeNote}` : ''}</p>
          <div className="history-view__actions" role="group" aria-label="Version actions">
            <Button variant={mode === 'preview' ? 'primary' : 'secondary'} size="sm" icon="eye" onClick={() => setMode('preview')} aria-pressed={mode === 'preview'}>View (read only)</Button>
            {!isCurrent && (
              <Button variant={mode === 'compare' ? 'primary' : 'secondary'} size="sm" icon="layers" onClick={() => setMode('compare')} aria-pressed={mode === 'compare'}>Compare</Button>
            )}
            {canRestore && !isCurrent && (
              <Button variant="secondary" size="sm" icon="refresh" onClick={() => setConfirm(true)}>Restore</Button>
            )}
          </div>

          {mode === 'preview' && (
            <div className="history-view__preview" aria-label={`Version ${selected.versionNumber}, read only`}>
              {kind === 'lesson' ? (
                <LessonDocument kicker={`Version ${selected.versionNumber} · read only`} title={selected.title} titleAs="h3" html={selected.contentBody} fourAs={selected.contentFormat === 'four-a' ? selected.fourAs : null} mediaAssets={selected.mediaAssets ?? []} theme={selected.theme} />
              ) : (
                <div className="history-module">
                  <h3>{selected.title}</h3>
                  {selected.coverImage ? <img src={selected.coverImage} alt={`Cover of version ${selected.versionNumber}`} /> : <p className="text-muted">No cover picture (the module shows its standard picture).</p>}
                </div>
              )}
            </div>
          )}
          {mode === 'compare' && current && (
            <Suspense fallback={<LoadingState compact label="Loading the comparison…" />}>
              <CompareView
                versionNumber={selected.versionNumber}
                oldTitle={selected.title}
                newTitle={current.title}
                oldHtml={kind === 'lesson' ? versionContent(selected) : `<p>Cover: ${selected.coverImage ? 'a picture' : 'standard picture'}</p>`}
                oldMedia={kind === 'lesson' ? selected.mediaAssets : null}
                newMedia={kind === 'lesson' ? current.mediaAssets : null}
                newHtml={kind === 'lesson' ? versionContent(current) : `<p>Cover: ${current.coverImage ? (current.coverImage === selected.coverImage ? 'a picture' : 'a different picture') : 'standard picture'}</p>`}
              />
            </Suspense>
          )}
        </div>
      )}

      <ConfirmDialog
        isOpen={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={restore}
        isLoading={isRestoring}
        variant="primary"
        title={`Restore version ${selected?.versionNumber ?? ''}?`}
        message="Its content becomes the current version. It is saved as a new version, so nothing is lost and you can go back again."
        confirmLabel="Restore"
      />
    </>
  );
}
