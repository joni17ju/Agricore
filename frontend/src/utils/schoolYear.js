/**
 * The school year for a date, the same rule as the server: from June to
 * December it is this year to the next ("A.Y. 2026-2027"), from January to
 * May the year before to this year.
 */
export function schoolYearName(now = new Date()) {
  const start = now.getMonth() >= 5 ? now.getFullYear() : now.getFullYear() - 1;
  return `A.Y. ${start}-${start + 1}`;
}

export const SCHOOL_YEAR_NAME_MIN = 3;
export const SCHOOL_YEAR_NAME_MAX = 40;

/**
 * A batch name in the one allowed form, the same rule as the server:
 * "A.Y. 2027-2028", the second year right after the first. "2027-2028" and
 * "AY 2027-2028" are written out in full. Returns null for anything else.
 */
export function cleanBatchName(text) {
  const m = /^(?:A\.?\s?Y\.?\s*)?(\d{4})\s*-\s*(\d{4})$/i.exec(String(text ?? '').trim().replace(/\s+/g, ' '));
  return m && Number(m[2]) === Number(m[1]) + 1 ? `A.Y. ${m[1]}-${m[2]}` : null;
}

/** The batch after the latest one ("A.Y. 2026-2027" gives "A.Y. 2027-2028"). */
export function nextBatchName(names = [], now = new Date()) {
  const starts = names.map((n) => Number(/(\d{4})-\d{4}/.exec(n ?? '')?.[1])).filter(Boolean);
  const start = starts.length ? Math.max(...starts) + 1 : Number(schoolYearName(now).slice(5, 9));
  return `A.Y. ${start}-${start + 1}`;
}
