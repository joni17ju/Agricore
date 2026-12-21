import { useEffect, useId, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Icon from '../common/Icon.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { formatSyllabusVersion, getPublishedSyllabusOverview, listSyllabusVersions, mappingInSharedOrder } from '../../services/syllabusService.js';
import { portalBase } from '../../utils/portalBase.js';
import '../common/syllabus.css';

export function syllabusSearch(selection) {
  return selection == null ? '' : `?${new URLSearchParams({ syllabus: selection || 'shared' })}`;
}

export function useSyllabusContent(canEdit, structure) {
  const [params] = useSearchParams();
  const id = params.get('syllabus');
  const scoped = Boolean(id && id !== 'shared');
  const request = useAsync(() => canEdit ? listSyllabusVersions()
    : scoped ? getPublishedSyllabusOverview().then(({ versions }) => versions) : Promise.resolve([]), [canEdit, scoped]);
  const version = scoped ? request.data?.find((item) => item._id === id && item.status !== 'draft') : null;
  const mapping = version?.mappingOrder ? version.mapping : mappingInSharedOrder(version?.mapping ?? [], structure ?? []);
  return { ...request, scoped, version, mapping, search: syllabusSearch(id) };
}

export default function SyllabusContentNotice({ versions, moduleId, lessonId, version }) {
  const affected = versions.filter((item) => item.mapping?.some((row) => lessonId ? row.lessonIds.includes(lessonId) : row.moduleId === moduleId));
  return (
    <section className="syllabus-content-notice" aria-label="Learning content and syllabus versions">
      <p>{version && <><strong>{formatSyllabusVersion(version.versionNumber)}</strong> · </>}Learning content updates keep the syllabus version, curriculum and student records intact.</p>
      {affected.length > 0 && <details open>
        <summary>Syllabus versions and batches that use this content</summary>
        <ul className="syllabus-card-lessons">
          {affected.map((item) => <li key={item._id}>
            <strong>{formatSyllabusVersion(item.versionNumber)} {item.title}</strong> · {item.assignedBatches?.length
              ? item.assignedBatches.map(({ name }) => name).join(', ') : 'No assigned batches'}
          </li>)}
        </ul>
      </details>}
      {version && <p>Use <Link to={`${portalBase()}/course-content${syllabusSearch(version._id)}`}>Course Content</Link> to create a draft for curriculum revisions.</p>}
    </section>
  );
}

/** "v1.0 Official Syllabus 2027 (A.Y. 2026-2027)": the version and the batches that use it. */
export function usageLabel(item) {
  const batches = item.assignedBatches?.map(({ name }) => name).filter(Boolean) ?? [];
  return `${formatSyllabusVersion(item.versionNumber)} ${item.title}${batches.length ? ` (${batches.join(', ')})` : ''}`;
}

/**
 * Admin only: one small line under the lesson title naming the syllabus
 * versions that use the lesson, with an info button. The button opens a
 * popover (Esc or a tap outside closes it) with the full explanation, every
 * version and batch, and the way to start a curriculum revision draft.
 */
export function SyllabusUsageLine({ versions = [], lessonId, version }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const buttonRef = useRef(null);
  const popoverId = useId();
  const affected = versions.filter((item) => item.status !== 'draft' && item.mapping?.some((row) => row.lessonIds?.includes(lessonId)));
  const main = (version && affected.find((item) => item._id === version._id)) ?? affected[0] ?? null;
  const draftTarget = version ?? main;

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => { if (!wrapRef.current?.contains(event.target)) setOpen(false); };
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const text = main
    ? `Used in ${usageLabel(main)}${affected.length > 1 ? ` and ${affected.length - 1} more` : ''}`
    : 'Not used in a syllabus version yet';
  return (
    <div className="syllabus-usage" ref={wrapRef}>
      <span className="syllabus-usage__text">{text}</span>
      <button
        ref={buttonRef}
        type="button"
        className="syllabus-usage__info"
        aria-label="About syllabus versions"
        title="About syllabus versions"
        aria-expanded={open}
        aria-controls={popoverId}
        onClick={() => setOpen((value) => !value)}
      >
        <Icon name="info" size={16} />
      </button>
      {open && (
        <div id={popoverId} className="syllabus-usage__popover" role="dialog" aria-label="Syllabus versions that use this lesson">
          <p>Learning content updates keep the syllabus version, curriculum and student records intact.</p>
          {affected.length > 0 ? (
            <>
              <p className="syllabus-usage__heading">Syllabus versions and batches that use this lesson</p>
              <ul>
                {affected.map((item) => (
                  <li key={item._id}>
                    <strong>{formatSyllabusVersion(item.versionNumber)} {item.title}</strong>
                    <span>{item.assignedBatches?.length ? item.assignedBatches.map(({ name }) => name).join(', ') : 'No assigned batches'}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : <p>No syllabus version uses this lesson yet.</p>}
          {draftTarget && (
            <Link className="syllabus-usage__action" to={`${portalBase()}/course-content${syllabusSearch(draftTarget._id)}`}>
              <Icon name="edit" size={16} /> Create a draft for curriculum revisions
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
