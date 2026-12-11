import { formatSectionLabel, sectionBatch } from '../../utils/sectionLabel.js';
import './batchBadge.css';

/**
 * A section's name with its batch as a quiet chip: "BSA 1-A [A.Y. 2026-2027]".
 * Screen readers and copied text get the full label from formatSectionLabel.
 * The chip wraps under the name on a narrow screen instead of overflowing.
 */
export default function BatchBadge({ section, batch = null, fallback = 'No section', className = '' }) {
  const name = typeof section === 'string' ? section : section?.sectionName;
  if (!name) return <span className={className}>{fallback}</span>;
  const year = sectionBatch(typeof section === 'string' ? null : section, batch);
  return (
    <span className={`section-label ${className}`} title={formatSectionLabel(section, { batch })}>
      <span className="section-label__name">{name}</span>{year && " "}
      {year && <span className="batch-badge"><span className="sr-only">, batch </span>{year}</span>}
    </span>
  );
}
