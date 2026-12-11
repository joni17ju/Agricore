import { Term } from '../models/index.js';

/**
 * The one way a section is named in notifications, emails and exports, the
 * same as the frontend's formatSectionLabel: "BSA 1-A | A.Y. 2026-2027", or
 * "BSA 1-A (A.Y. 2026-2027)" inside a sentence. The batch is all that is named.
 */
export function formatSectionLabel(section, { batch = null, inline = false, fallback = 'a section' } = {}) {
  const name = typeof section === 'string' ? section : section?.sectionName;
  if (!name) return fallback;
  const raw = (typeof section === 'object' ? section?.schoolYear : null) ?? batch;
  const year = typeof raw === 'string' ? raw : raw?.name;
  if (!year) return name;
  return inline ? `${name} (${year})` : `${name} | ${year}`;
}

/** The batch name of each section (sections made before batches count as the first one). */
export async function batchNamesOf(sections) {
  const terms = await Term.find().select('name startedAt').sort({ startedAt: 1, _id: 1 }).lean();
  const first = terms[0];
  const nameOf = new Map(terms.map((t) => [String(t._id), t.name]));
  return (sections ?? []).map((s) => nameOf.get(String(s?.termId ?? first?._id ?? '')) ?? null);
}

/** The sections with `schoolYear` (the batch name) added. */
export async function withBatchName(sections) {
  const names = await batchNamesOf(sections);
  return (sections ?? []).map((s, i) => ({ ...s, schoolYear: names[i] }));
}

/** The label of one section by id ("BSA 1-A (A.Y. 2026-2027)" with inline), or the fallback. */
export async function sectionLabelById(id, options = {}) {
  if (!id) return formatSectionLabel(null, options);
  const { Section } = await import('../models/index.js');
  const section = await Section.findById(id).select('sectionName termId').lean();
  if (!section) return formatSectionLabel(null, options);
  return formatSectionLabel({ sectionName: section.sectionName, schoolYear: (await batchNamesOf([section]))[0] }, options);
}
