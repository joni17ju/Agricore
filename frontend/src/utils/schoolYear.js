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
