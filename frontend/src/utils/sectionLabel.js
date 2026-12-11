/**
 * The one way a section is named on screen, in exports and in messages:
 * its name and its batch (school year), for example "BSA 1-A | A.Y. 2026-2027".
 * The course runs once a year, so the batch is all that is named.
 * The batch comes from the section (`schoolYear` as a name or { name }), or
 * the batch given; a section with no known batch shows its name only.
 * Use BatchBadge (components/common/BatchBadge.jsx) to show it in a page.
 */
export function sectionBatch(section, batch = null) {
  const year = section?.schoolYear ?? section?.batch ?? batch;
  return (typeof year === 'string' ? year : year?.name) || null;
}

/** "BSA 1-A | A.Y. 2026-2027" (or "BSA 1-A (A.Y. 2026-2027)" inside a sentence). */
export function formatSectionLabel(section, { batch = null, inline = false, fallback = 'No section' } = {}) {
  const name = typeof section === 'string' ? section : section?.sectionName;
  if (!name) return fallback;
  const year = sectionBatch(typeof section === 'string' ? null : section, batch);
  if (!year) return name;
  return inline ? `${name} (${year})` : `${name} | ${year}`;
}
