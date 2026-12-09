import { useEffect, useState } from 'react';
import './batchLine.css';
import { getMyBatch } from '../../services/userService.js';
import { formatDate } from '../../utils/format.js';

/**
 * One quiet line with the student's batch:
 * "A.Y. 2026-2027 · BSA 1-A · Instructor: Ana Reyes · Enrolled Dec 9, 2026".
 * Only the student's own data. Shows nothing until it has loaded (or if it fails).
 */
export default function BatchLine({ className = '' }) {
  const [batch, setBatch] = useState(null);
  useEffect(() => {
    let live = true;
    getMyBatch().then((data) => { if (live) setBatch(data); }).catch(() => {});
    return () => { live = false; };
  }, []);
  if (!batch) return null;
  const parts = [
    batch.schoolYear,
    batch.sectionName,
    batch.instructorName ? `Instructor: ${batch.instructorName}` : null,
    batch.enrolledAt ? `Enrolled ${formatDate(batch.enrolledAt)}` : null,
  ].filter(Boolean);
  if (!parts.length) return null;
  return (
    <p className={`batch-line ${className}`}>
      <span className="sr-only">Your batch: </span>
      {parts.map((part, i) => (
        <span key={part} className="batch-line__part">
          {part}
          {i < parts.length - 1 && <><span className="batch-line__dot" aria-hidden="true">·</span><span className="sr-only">, </span></>}
        </span>
      ))}
    </p>
  );
}
