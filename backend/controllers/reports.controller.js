import { actorOf, logActivity } from '../utils/contentHistory.js';
import { httpError } from '../utils/http.js';
import { buildAdminReports } from '../utils/adminReports.js';
import { buildGrades, sectionSummary } from '../utils/gradebook.js';
import { FORMATS, buildReportFile, buildStudentFile, exportFileName, studentModuleRows } from '../utils/reportExport.js';
import { studentForViewer } from '../utils/studentDetail.js';

const TYPE_LABELS = { gradebook: 'gradebook', progress: 'progress summary per section', students: 'student list', student: 'student report' };
const FORMAT_LABELS = { xlsx: 'Excel', csv: 'CSV' };

/** Checks type and format against the allowed lists (400 otherwise). */
export function readExportKind(query, types) {
  const type = String(query.type ?? 'gradebook');
  const format = String(query.format ?? 'xlsx');
  if (!types.includes(type)) throw httpError(400, `Choose a report type: ${types.join(', ')}.`);
  if (!FORMATS.includes(format)) throw httpError(400, 'Choose Excel (xlsx) or CSV.');
  return { type, format };
}

/** Writes the activity log entry for an export: who, what, sections, format and row count. */
export async function logExport(user, { type, format, sections, rowCount, filters }) {
  const names = sections.map((s) => s.section ?? s.sectionName).filter(Boolean);
  await logActivity({
    entityType: 'report',
    entityTitle: `Export: ${TYPE_LABELS[type]}`,
    action: 'export',
    actor: actorOf(user),
    summary: `Downloaded the ${TYPE_LABELS[type]} as ${FORMAT_LABELS[format]} (${rowCount} ${rowCount === 1 ? 'row' : 'rows'}) for ${names.length ? names.join(', ') : 'no sections'}.`,
    details: { type, format, rowCount, sections: names, filters },
  });
}

/** Sends a built file with a server made file name. */
export function sendFile(res, file, name) {
  res.set('Content-Type', file.contentType);
  res.set('Content-Disposition', `attachment; filename="${name}"`);
  res.set('Cache-Control', 'no-store');
  res.send(file.body);
}

/** Builds, logs and sends a gradebook, progress or student list export for the viewer's scope. */
export async function sendGradeExport(req, res, types, query = req.query) {
  const { type, format } = readExportKind(query, types);
  const now = new Date();
  const data = await buildGrades(req.user, query, now);
  data.summary = sectionSummary(data.sections, data.grades);
  const by = actorOf(req.user).name;
  const file = await buildReportFile({ type, format, data, by, now });
  const name = exportFileName({ type, format, section: data.scopeLabel.fileSection, batch: data.scopeLabel.batch, now });
  await logExport(req.user, {
    type,
    format,
    rowCount: file.rowCount,
    sections: data.summary,
    filters: { batch: data.filters.batchId, section: data.filters.sectionId, module: data.filters.moduleId, range: data.filters.range },
  });
  sendFile(res, file, name);
}

/** GET /api/admin/reports?batch=&section=&module=&range= */
export async function adminReports(req, res) {
  res.json(await buildAdminReports(req.user, req.query));
}

/** GET /api/admin/reports/export?type=gradebook|progress|students&format=xlsx|csv (+ the page filters) */
export async function adminReportExport(req, res) {
  await sendGradeExport(req, res, ['gradebook', 'progress', 'students']);
}


/**
 * GET /api/instructor/reports/export?type=gradebook|students|student&format=xlsx|csv&section=<id or all>
 *   &module=&range=&status=&q=&id=<student id, for type=student>
 * An instructor gets only the sections assigned to them ("all" means all of their sections); a
 * section or student outside them is a 403. The administrator may use it too (every section).
 */
export async function instructorReportExport(req, res) {
  const { type, format } = readExportKind(req.query, ['gradebook', 'students', 'student']);
  const query = { ...req.query, section: req.query.section === 'all' ? '' : req.query.section };
  if (type !== 'student') {
    await sendGradeExport(req, res, ['gradebook', 'students'], query);
    return;
  }
  if (!/^[a-f0-9]{24}$/i.test(String(req.query.id ?? ''))) throw httpError(400, 'Choose a student.');
  const student = await studentForViewer(req.user, req.query.id);
  if (!student.sectionId) throw httpError(403, 'You can only export students in your own sections.');
  const now = new Date();
  const data = await buildGrades(req.user, { section: String(student.sectionId) }, now);
  const grade = data.grades.find((g) => g.id === String(student._id));
  const row = data.rows.find((r) => String(r.student._id) === String(student._id));
  if (!grade || !row) throw httpError(404, 'This student has no report yet.');
  const by = actorOf(req.user).name;
  const modules = studentModuleRows(row, grade, data.course);
  const file = await buildStudentFile({ format, grade, modules, by, now });
  const name = exportFileName({ type, format, section: `${grade.lastName} ${grade.firstName}`, batch: grade.batch, now });
  await logExport(req.user, { type, format, rowCount: 1, sections: [{ section: grade.section }], filters: { student: grade.id } });
  sendFile(res, file, name);
}
