import { portalBase } from './portalBase.js';
/**
 * Pure helpers for the per-section Account Requests page and the closed
 * section reminders (kept apart from the components so they can be tested).
 */

export const ALL = 'all';
export const UNASSIGNED = 'unassigned';

/**
 * Which view to show first: the section asked for in the address (from a
 * notification), else the first of the instructor's sections with requests
 * waiting, else unassigned requests, else "All my sections".
 */
export function defaultView(data, asked) {
  if (!data) return ALL;
  if (asked && (asked === ALL || asked === UNASSIGNED || data.sections.some((s) => s._id === asked))) return asked;
  const firstWaiting = data.sections.find((s) => s.pendingCount > 0);
  if (firstWaiting) return firstWaiting._id;
  if (data.unassigned.pendingCount > 0) return UNASSIGNED;
  return ALL;
}

/** The requests shown in a view. */
export function requestsFor(data, view) {
  const all = data?.requests ?? [];
  if (view === ALL) return all;
  if (view === UNASSIGNED) return all.filter((r) => r.unassigned);
  return all.filter((r) => !r.unassigned && String(r.sectionId) === String(view));
}

/** Where "Set now" goes: the Sections page, with that section's password dialog open. */
export const setPasswordPath = (sectionId) => `${portalBase()}/sections?set=${encodeURIComponent(sectionId)}`;
