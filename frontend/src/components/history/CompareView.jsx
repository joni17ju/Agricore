import { useMemo } from 'react';
import { compareParagraphs } from '../../utils/compareText.js';

/**
 * Version N against the current one, paragraph by paragraph. Loaded only
 * when "Compare" is pressed (React.lazy), so the main bundle
 * stays small. Added and removed text are marked with colour AND a word, so
 * colour is never the only signal.
 */
/** "image added" / "image removed" lines for the figures that differ (compared by picture or video). */
export function mediaChanges(oldMedia, newMedia) {
  if (!oldMedia || !newMedia) return [];
  const keyOf = (m) => m?.url || m?.videoUrl || m?.src || '';
  const label = (m) => `${m?.type === 'video' || m?.videoUrl ? 'video' : 'image'}${m?.title ? ` "${m.title}"` : ''}`;
  const before = oldMedia.filter(keyOf);
  const after = newMedia.filter(keyOf);
  const had = new Set(before.map(keyOf));
  const has = new Set(after.map(keyOf));
  return [
    ...after.filter((m) => !had.has(keyOf(m))).map((m) => ({ type: 'added', text: `Media: ${label(m)} added` })),
    ...before.filter((m) => !has.has(keyOf(m))).map((m) => ({ type: 'removed', text: `Media: ${label(m)} removed` })),
  ];
}

export default function CompareView({ oldTitle, newTitle, oldHtml, newHtml, oldMedia = null, newMedia = null, versionNumber }) {
  const parts = useMemo(() => {
    const titleParts = oldTitle === newTitle ? [] : [{ type: 'removed', text: `Title: ${oldTitle}` }, { type: 'added', text: `Title: ${newTitle}` }];
    return [...titleParts, ...mediaChanges(oldMedia, newMedia), ...compareParagraphs(oldHtml, newHtml)];
  }, [oldTitle, newTitle, oldHtml, newHtml, oldMedia, newMedia]);
  const added = parts.filter((p) => p.type === 'added').length;
  const removed = parts.filter((p) => p.type === 'removed').length;

  return (
    <section className="compare-view" aria-label={`Version ${versionNumber} compared with the current version`}>
      <p className="compare-view__summary" role="status">
        {added === 0 && removed === 0
          ? 'This version has the same text as the current version.'
          : `Compared with version ${versionNumber}, the current version has ${added} added and ${removed} removed paragraph${added + removed === 1 ? '' : 's'}.`}
      </p>
      <ol className="compare-view__list">
        {parts.map((part, index) => (
          // The list is rebuilt as a whole for each comparison, so the position is a stable key.
          <li key={index} className={`compare-view__item compare-view__item--${part.type}`}>
            {part.type !== 'same' && <span className="compare-view__tag">{part.type === 'added' ? 'Added' : 'Removed'}</span>}
            {part.type === 'added' ? <ins>{part.text}</ins> : part.type === 'removed' ? <del>{part.text}</del> : <span>{part.text}</span>}
          </li>
        ))}
      </ol>
    </section>
  );
}
