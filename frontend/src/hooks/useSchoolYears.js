import { useCallback, useEffect, useState } from 'react';
import { listTermNames } from '../services/termService.js';

/**
 * The school years (stored as "terms"), newest first, the current one's id,
 * and the school year of a section. Sections made before school years (no
 * termId) belong to the first one.
 */
export function useSchoolYears() {
  const [years, setYears] = useState([]);
  useEffect(() => {
    let live = true;
    listTermNames().then((list) => { if (live) setYears(list); }).catch(() => {});
    return () => { live = false; };
  }, []);
  const currentId = years.find((y) => y.isCurrent)?._id ?? null;
  const first = [...years].sort((a, b) => new Date(a.startedAt) - new Date(b.startedAt))[0] ?? null;
  const yearOf = useCallback(
    (section) => (section ? years.find((y) => String(y._id) === String(section.termId ?? first?._id ?? '')) ?? null : null),
    [years, first],
  );
  return { years, currentId, yearOf };
}
