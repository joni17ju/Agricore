/**
 * The ONE place that turns the class analysis into grade numbers: module scores, overall
 * average, missions average, completion and Remarks. The admin Reports page, the admin export
 * and the instructor export all read these rows, and they are built on the same analysis as
 * Student Performance (analyzeClass, moduleScore), so the numbers always match.
 *
 * Scope: an instructor gets only the sections assigned to them (a section outside that is a 403,
 * from instructorSections); the administrator gets every section. Never a password, hash, token
 * or section code.
 */
import { Section, Term } from '../models/index.js';
import { httpError } from './http.js';
import { formatSectionLabel, withBatchName } from './sectionLabel.js';
import { INACTIVE_DAYS, PASS_MARK, STATUS, plural } from './studentStatus.js';
import { analyzeClass, average, countedStudents, filterRows, instructorSections, loadPublishedCourse, normalizeQuery, searchRows } from './classDashboard.js';
import { moduleScore } from './studentPerformance.js';

export const REMARKS = Object.freeze({
  PASSED: 'Passed',
  IN_PROGRESS: 'In progress',
  NEEDS_HELP: 'Needs help',
  NOT_STARTED: 'Not started',
});

export const REMARKS_HELP = Object.freeze({
  [REMARKS.PASSED]: `Overall average is ${PASS_MARK} or higher and every published module is finished.`,
  [REMARKS.IN_PROGRESS]: 'Still working through the modules and doing well.',
  [REMARKS.NEEDS_HELP]: `Average below ${PASS_MARK}, or no activity for ${INACTIVE_DAYS} days or more.`,
  [REMARKS.NOT_STARTED]: 'No lesson finished and no mission played yet.',
});

export const studentsText = (n) => `${n} ${plural(n, 'student', 'students')}`;

/** One tidy display name for a section: "BSA 1-A" (extra spaces removed). The stored name never changes. */
export function sectionDisplayName(name) {
  return String(name ?? '').trim().replace(/\s*-\s*/g, '-').replace(/\s+/g, ' ');
}

const oneDecimal = (value) => (value === null || value === undefined ? null : Math.round(value * 10) / 10);
const isFinished = (row) => row.course.totalLessons > 0 && row.course.progressPercent >= 100;

/**
 * Remarks for a student, from the whole course:
 *   Passed       finished every published module and the overall average is at or above the pass mark
 *   Not started  no mission try and no lesson finished
 *   Needs help   the dashboard rule (below the pass mark or no activity for 7 days), or finished below the pass mark
 *   In progress  everything else
 */
export function remarksOf(row) {
  const avg = row.course.averageBestScore;
  if (isFinished(row) && avg !== null && avg >= PASS_MARK) return REMARKS.PASSED;
  if (row.course.attemptsCount === 0 && row.chain.completedLessons.size === 0) return REMARKS.NOT_STARTED;
  if (row.status === STATUS.NEEDS_HELP || (isFinished(row) && avg !== null && avg < PASS_MARK)) return REMARKS.NEEDS_HELP;
  return REMARKS.IN_PROGRESS;
}

/** One gradebook row: the numbers for one student. */
export function gradeRowOf(row, course, modules) {
  const scores = Object.fromEntries(modules.map((m) => [String(m._id), oneDecimal(moduleScore(row, course, m._id))]));
  const name = row.section ? sectionDisplayName(row.section.sectionName) : 'No section';
  return {
    id: String(row.student._id),
    lastName: String(row.student.lastName ?? '').trim(),
    firstName: String(row.student.firstName ?? '').trim(),
    email: row.student.email ?? '',
    sectionId: row.section ? String(row.section._id) : null,
    section: name,
    batch: row.section?.schoolYear ?? '',
    scores,
    missionsAverage: oneDecimal(average(row.scopedAttempts.map((a) => a.score))),
    overall: row.averageScore,
    xp: row.xp,
    completion: row.progressPercent,
    remarks: remarksOf(row),
    status: row.status,
    lastActiveAt: row.lastActiveAt ?? null,
  };
}

/** Sort by section, then last name, then first name; number the rows. */
export function sortGrades(rows) {
  const by = (a, b) => a.section.localeCompare(b.section, 'en', { numeric: true })
    || a.lastName.localeCompare(b.lastName, 'en', { sensitivity: 'base' })
    || a.firstName.localeCompare(b.firstName, 'en', { sensitivity: 'base' });
  return [...rows].sort(by).map((r, i) => ({ ...r, no: i + 1 }));
}

/** The batch (term) id of each section; sections made before batches belong to the first one. */
async function termIdsOf(sections) {
  const terms = await Term.find().select('name startedAt isCurrent').sort({ startedAt: 1, _id: 1 }).lean();
  const first = terms[0];
  return { terms, termOf: (s) => String(s.termId ?? first?._id ?? '') };
}

const OBJECT_ID = /^[a-f0-9]{24}$/i;

/** Reads and checks the filters: batch, section, module, range ('7d', '30d', 'all'). */
export function readGradeFilters(raw = {}) {
  const query = normalizeQuery(raw);
  if (raw.section !== undefined && raw.section !== '' && raw.section !== 'all' && !OBJECT_ID.test(String(raw.section))) throw httpError(400, 'Choose a section from the list.');
  if (raw.batch !== undefined && raw.batch !== '' && raw.batch !== 'all' && !OBJECT_ID.test(String(raw.batch))) throw httpError(400, 'Choose a batch from the list.');
  if (raw.module !== undefined && raw.module !== '' && raw.module !== 'all' && !OBJECT_ID.test(String(raw.module))) throw httpError(400, 'Choose a module from the list.');
  if (raw.range !== undefined && raw.range !== '' && !['7d', '30d', 'all'].includes(String(raw.range))) throw httpError(400, 'Choose last 7 days, last 30 days or all time.');
  return { ...query, batchId: OBJECT_ID.test(String(raw.batch ?? '')) ? String(raw.batch) : null };
}

/**
 * Everything a report or export needs for the viewer and filters: the sections in scope, the
 * published course, the analysis rows and the sorted grade rows.
 */
export async function buildGrades(viewer, raw = {}, now = new Date()) {
  const filters = readGradeFilters(raw);
  const [{ sections: own, scoped }, course] = await Promise.all([instructorSections(viewer, filters.sectionId), loadPublishedCourse()]);
  const { terms, termOf } = await termIdsOf(own);
  const sections = filters.batchId ? scoped.filter((s) => termOf(s) === filters.batchId) : scoped;
  if (filters.moduleId && !course.modulesById.has(filters.moduleId)) filters.moduleId = null;
  const modules = filters.moduleId ? course.modules.filter((m) => String(m._id) === filters.moduleId) : course.modules;
  const students = await countedStudents(sections.map((s) => s._id));
  const { rows: all } = await analyzeClass({ students, sections, course, moduleId: filters.moduleId, range: filters.range, now });
  // The Student Performance filters (status, score group, search) narrow the rows the same way.
  const rows = searchRows(filterRows(all, filters), filters.q);
  const grades = sortGrades(rows.map((r) => gradeRowOf(r, course, modules)));
  const batch = filters.batchId ? terms.find((t) => String(t._id) === filters.batchId) : null;
  const chosen = filters.sectionId ? sections[0] : null;
  return {
    filters,
    course,
    modules,
    terms,
    termOf,
    ownSections: own,
    sections,
    rows,
    grades,
    scopeLabel: {
      batch: batch?.name ?? (sections.length && sections.every((s) => s.schoolYear === sections[0].schoolYear) ? sections[0].schoolYear : 'All batches'),
      section: chosen ? sectionDisplayName(chosen.sectionName) : viewer.role === 'admin' ? 'All sections' : 'My sections',
      fileSection: chosen ? sectionDisplayName(chosen.sectionName) : viewer.role === 'admin' ? 'All' : 'MySections',
    },
  };
}

/** The per section summary (students, average, completion, passed, needs help, XP). */
export function sectionSummary(sections, grades) {
  return sections.map((s) => {
    const mine = grades.filter((g) => g.sectionId === String(s._id));
    const scored = mine.filter((g) => g.overall !== null);
    return {
      id: String(s._id),
      section: sectionDisplayName(s.sectionName),
      batch: s.schoolYear ?? '',
      students: mine.length,
      averageScore: scored.length ? Math.round(average(scored.map((g) => g.overall))) : null,
      completion: mine.length ? Math.round(average(mine.map((g) => g.completion))) : null,
      passed: mine.filter((g) => g.remarks === REMARKS.PASSED).length,
      needsHelp: mine.filter((g) => g.remarks === REMARKS.NEEDS_HELP).length,
      totalXP: mine.reduce((sum, g) => sum + (g.xp ?? 0), 0),
    };
  }).sort((a, b) => a.section.localeCompare(b.section, 'en', { numeric: true }));
}

/** The plain label a file title uses for one section ("BSA 1-A | A.Y. 2026-2027"). */
export const sectionTitle = (s) => formatSectionLabel({ sectionName: sectionDisplayName(s.sectionName), schoolYear: s.schoolYear });

/** Sections with the batch name, for a list of ids (used by the single student report). */
export async function sectionsWithBatch(ids) {
  return withBatchName(await Section.find({ _id: { $in: ids } }).select('sectionName termId').lean());
}
