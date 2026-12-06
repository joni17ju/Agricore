import { useAsync } from './useAsync.js';
import { listMySections } from '../services/sectionService.js';

/** The signed-in instructor's own sections, and those still closed (no section password). */
export function useClosedSections() {
  const mine = useAsync(listMySections, []);
  return { ...mine, closed: (mine.data ?? []).filter((s) => !s.isOpen) };
}
