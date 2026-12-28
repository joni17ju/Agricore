/**
 * The numbers on the administrator's Overview page (docs/admin-overview.md).
 *
 * Read only. Every number is worked out from the database, using the same rules as the
 * instructor Class Dashboard (utils/classDashboard.js): real students only (role student,
 * active, not a test account), published modules only. Nothing secret is ever returned
 * (no passwords, no section codes).
 */
import { ActivityLog, Section, Term, User } from '../models/index.js';
import { analyzeClass, average, avatarColorOf, countedStudents, initialsOf, loadPublishedCourse, percent, round } from './classDashboard.js';
import { INACTIVE_DAYS, PASS_MARK, STATUS } from './studentStatus.js';
import { formatSectionLabel } from './sectionLabel.js';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const fullName = (u) => `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim();
const MAX_SECTION_SLICES = 8;

/** The batches (school years), newest first, and which one the sections without a batch belong to. */
async function loadBatches() {
  const terms = await Term.find().select('name startedAt isCurrent').sort({ startedAt: -1, _id: -1 }).lean();
  const first = [...terms].sort((a, b) => new Date(a.startedAt) - new Date(b.startedAt))[0] ?? null;
  return { terms, first };
}

export async function buildAdminDashboard({ batch = 'all', now = new Date() } = {}) {
  const { terms, first } = await loadBatches();
  const known = terms.some((t) => String(t._id) === String(batch));
  const batchId = known ? String(batch) : 'all';
  const nameOf = new Map(terms.map((t) => [String(t._id), t.name]));
  const termOf = (s) => String(s.termId ?? first?._id ?? '');

  const allSections = await Section.find().select('sectionName termId instructorId').lean();
  const sections = (batchId === 'all' ? allSections : allSections.filter((s) => termOf(s) === batchId))
    .map((s) => ({ ...s, schoolYear: nameOf.get(termOf(s)) ?? null }));
  const sectionIds = sections.map((s) => s._id);

  const [course, students, people, pendingCount, recent] = await Promise.all([
    loadPublishedCourse(),
    countedStudents(sectionIds),
    User.find({ role: 'instructor', status: { $in: ['active', 'pending'] }, $nor: [{ status: 'pending', emailVerified: false }] }).select('firstName lastName status avatarUrl').sort({ lastName: 1, firstName: 1 }).lean(),
    User.countDocuments({ role: 'instructor', status: 'pending', emailVerified: { $ne: false } }),
    ActivityLog.find().sort({ at: -1 }).limit(12).lean(),
  ]);
  const { rows } = await analyzeClass({ students, sections, course, now });

  const count = (status) => rows.filter((r) => r.status === status).length;
  const scored = rows.filter((r) => r.averageScore !== null);
  const newThisWeek = students.filter((s) => s.createdAt && now - new Date(s.createdAt) < WEEK_MS).length;
  const needHelp = count(STATUS.NEEDS_HELP);

  // Instructors: those who look after the chosen sections (or every instructor for all batches).
  const sectionsBy = new Map();
  for (const s of sections) if (s.instructorId) sectionsBy.set(String(s.instructorId), (sectionsBy.get(String(s.instructorId)) ?? 0) + 1);
  const studentsBySection = new Map();
  for (const r of rows) studentsBySection.set(String(r.student.sectionId), (studentsBySection.get(String(r.student.sectionId)) ?? 0) + 1);
  const studentsBy = new Map();
  for (const s of sections) if (s.instructorId) studentsBy.set(String(s.instructorId), (studentsBy.get(String(s.instructorId)) ?? 0) + (studentsBySection.get(String(s._id)) ?? 0));
  const instructorRows = people
    .filter((p) => batchId === 'all' || sectionsBy.has(String(p._id)))
    .map((p) => ({
      id: String(p._id),
      name: fullName(p),
      initials: initialsOf(p),
      tone: avatarColorOf(String(p._id)),
      status: p.status,
      sections: sectionsBy.get(String(p._id)) ?? 0,
      students: studentsBy.get(String(p._id)) ?? 0,
    }));
  const activeInstructors = instructorRows.filter((p) => p.status === 'active').length;

  // Students by section (a few big slices, the rest together).
  const slices = sections
    .map((s) => ({ id: String(s._id), label: formatSectionLabel(s, { fallback: 'Section' }), count: studentsBySection.get(String(s._id)) ?? 0 }))
    .filter((s) => s.count > 0)
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  const shown = slices.slice(0, MAX_SECTION_SLICES);
  const rest = slices.slice(MAX_SECTION_SLICES);
  if (rest.length) shown.push({ id: 'other', label: `${rest.length} more sections`, count: rest.reduce((n, s) => n + s.count, 0) });

  // Needs attention: needs help, or quiet for 7 days.
  const attentionRows = rows
    .filter((r) => r.status === STATUS.NEEDS_HELP || r.inactive)
    .sort((a, b) => (b.course.daysInactive ?? 0) - (a.course.daysInactive ?? 0) || (a.course.averageBestScore ?? 101) - (b.course.averageBestScore ?? 101));

  return {
    updatedAt: now.toISOString(),
    batch: batchId,
    batches: terms.map((t) => ({ id: String(t._id), label: t.name, isCurrent: Boolean(t.isCurrent) })),
    currentBatch: terms.find((t) => t.isCurrent)?.name ?? null,
    rule: { passMark: PASS_MARK, inactiveDays: INACTIVE_DAYS },
    kpis: {
      activeStudents: rows.length,
      newStudentsThisWeek: newThisWeek,
      instructors: activeInstructors,
      sections: sections.length,
      averageScore: round(average(scored.map((r) => r.averageScore))),
      scoredStudents: scored.length,
      completionRate: rows.length ? Math.round(average(rows.map((r) => r.progressPercent))) : null,
      pendingApprovals: pendingCount,
    },
    overview: {
      activeStudents: rows.length,
      finishedAll: count(STATUS.FINISHED),
      averageXp: rows.length ? Math.round(average(rows.map((r) => r.xp))) : null,
      needHelp,
    },
    modules: course.modules.map((m) => {
      const cleared = rows.filter((r) => r.chain.modules.find((x) => x.moduleId === String(m._id))?.isCleared).length;
      return { moduleId: String(m._id), moduleNumber: m.moduleNumber, title: m.title, cleared, students: rows.length, completionRate: percent(cleared, rows.length) ?? 0 };
    }),
    bySection: { total: rows.length, slices: shown },
    attention: {
      total: attentionRows.length,
      top: attentionRows.slice(0, 5).map((r) => ({
        id: String(r.student._id),
        name: fullName(r.student),
        section: r.section ? formatSectionLabel({ ...r.section, schoolYear: nameOf.get(termOf(r.section)) ?? null }, { fallback: '' }) : '',
        reason: r.reason,
        daysInactive: r.course.daysInactive ?? null,
        averageScore: r.course.averageBestScore ?? null,
      })),
    },
    instructors: instructorRows,
    recent: recent.map((a) => ({ _id: a._id, at: a.at, actorName: a.actorName, entityType: a.entityType, entityTitle: a.entityTitle, action: a.action, summary: a.summary })),
  };
}
