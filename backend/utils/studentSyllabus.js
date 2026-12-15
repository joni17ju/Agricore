import { Lesson, Module, Section, SyllabusVersion, Term } from '../models/index.js';
import { httpError } from './http.js';

async function termForStudent(student) {
  if (!student.sectionId) return null;
  const section = await Section.findById(student.sectionId).select('termId').lean();
  if (!section) return null;
  if (section.termId) return Term.findById(section.termId).lean();
  return Term.findOne().sort({ startedAt: 1, _id: 1 }).lean();
}

export async function assignedSyllabusForStudent(student) {
  const term = await termForStudent(student);
  if (!term?.syllabusVersionId) return { term, version: null };
  const version = await SyllabusVersion.findById(term.syllabusVersionId).lean();
  if (!version || version.status === 'draft') {
    throw httpError(503, 'The assigned syllabus is unavailable. Contact an instructor.');
  }
  return { term, version };
}

export async function studentSyllabusScope(student) {
  const { term, version } = await assignedSyllabusForStudent(student);
  if (!version) return null;
  return {
    termId: term._id,
    versionId: version._id,
    versionNumber: version.versionNumber,
    moduleIds: new Set(version.mapping.map((entry) => String(entry.moduleId))),
    lessonIds: new Set(version.mapping.flatMap((entry) => entry.lessonIds.map(String))),
    mapping: version.mapping,
  };
}

export async function studentSyllabusView(student) {
  const { term, version } = await assignedSyllabusForStudent(student);
  if (!version) {
    return {
      assignment: null,
      message: 'No syllabus version has been assigned to your batch yet.',
    };
  }
  const moduleIds = version.mapping.map((entry) => entry.moduleId);
  const lessonIds = version.mapping.flatMap((entry) => entry.lessonIds);
  const [modules, lessons] = await Promise.all([
    Module.find({ _id: { $in: moduleIds } }).select('moduleNumber title').lean(),
    Lesson.find({ _id: { $in: lessonIds } }).select('moduleId lessonNumber title').lean(),
  ]);
  return {
    assignment: {
      term: { _id: term._id, name: term.name },
      version: {
        _id: version._id,
        versionNumber: version.versionNumber,
        title: version.title,
        publishedAt: version.publishedAt,
        pdfUrl: `/api/syllabus-versions/${version._id}/pdf`,
        mapping: version.mapping.map((entry) => ({
          moduleId: entry.moduleId,
          module: modules.find((module) => String(module._id) === String(entry.moduleId)) ?? null,
          lessons: entry.lessonIds.map((lessonId) => lessons.find((lesson) => String(lesson._id) === String(lessonId)) ?? { _id: lessonId, title: 'Archived lesson' }),
        })),
      },
    },
  };
}
