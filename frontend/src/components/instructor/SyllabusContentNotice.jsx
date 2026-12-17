import { Link, useSearchParams } from 'react-router-dom';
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
