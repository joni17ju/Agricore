import { api } from './apiClient.js';

export const formatSyllabusVersion = (versionNumber) => `v${versionNumber}.0`;
export const getPublishedSyllabusOverview = () => api.get('/syllabus/overview');
export const listSyllabusVersions = () => api.get('/syllabus-versions');
export const getSyllabusVersion = (versionId) => api.get(`/syllabus-versions/${versionId}`);
export const createSyllabusVersion = (title) => api.post('/syllabus-versions', { title });
export const updateSyllabusVersion = (versionId, changes) => api.patch(`/syllabus-versions/${versionId}`, changes);
export const publishSyllabusVersion = (versionId, changes) => api.post(`/syllabus-versions/${versionId}/publish`, changes);
export const assignSyllabusToTerm = (termId, assignment) => api.put(`/terms/${termId}/syllabus`, assignment);
export const uploadSyllabusPdf = (versionId, file) => api.uploadPdf(`/syllabus-versions/${versionId}/pdf`, file);
export const downloadSyllabusPdf = (versionId) => api.downloadPdf(`/syllabus-versions/${versionId}/pdf`);
