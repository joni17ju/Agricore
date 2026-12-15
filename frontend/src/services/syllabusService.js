import { api } from './apiClient.js';

export const formatSyllabusVersion = (versionNumber) => `v${versionNumber}.0`;

export function mappingInSharedOrder(mapping, structure) {
  const modulePositions = new Map(structure.map(({ module }, index) => [String(module._id), index]));
  const lessonPositions = new Map(structure.flatMap(({ lessons }) => lessons.map(({ lesson }, index) => [String(lesson._id), index])));
  const position = (orderById, id) => orderById.get(String(id)) ?? Number.MAX_SAFE_INTEGER;
  return [...mapping]
    .sort((a, b) => position(modulePositions, a.moduleId) - position(modulePositions, b.moduleId))
    .map((row) => ({
      ...row,
      lessonIds: [...row.lessonIds].sort((a, b) => position(lessonPositions, a) - position(lessonPositions, b)),
    }));
}
export const getPublishedSyllabusOverview = () => api.get('/syllabus/overview');
export const listSyllabusVersions = () => api.get('/syllabus-versions');
export const getSyllabusVersion = (versionId) => api.get(`/syllabus-versions/${versionId}`);
export const createSyllabusVersion = (details) => api.post('/syllabus-versions', details);
export const reviewSyllabusVersion = (versionId, changes) => api.post(`/syllabus-versions/${versionId}/review`, changes);
export const updateSyllabusVersion = (versionId, changes) => api.patch(`/syllabus-versions/${versionId}`, changes);
export const publishSyllabusVersion = (versionId, changes) => api.post(`/syllabus-versions/${versionId}/publish`, changes);
export const assignSyllabusToTerm = (termId, assignment) => api.put(`/terms/${termId}/syllabus`, assignment);
export const uploadSyllabusPdf = (versionId, file) => api.uploadPdf(`/syllabus-versions/${versionId}/pdf`, file);
export const downloadSyllabusPdf = (versionId) => api.downloadPdf(`/syllabus-versions/${versionId}/pdf`);
