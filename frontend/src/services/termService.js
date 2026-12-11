import { api } from './apiClient.js';

/** School years (stored as "terms") and their read-only snapshots. */
export const listTerms = () => api.get('/terms');
export const listTermNames = () => api.get('/terms/names');
export const startTerm = (name, currentTermId) => api.post('/terms/start', { name, currentTermId, confirm: true });
export const renameTerm = (termId, name) => api.patch(`/terms/${termId}`, { name });
export const getSnapshot = (termId) => api.get(`/terms/${termId}/snapshot`);
export const getSnapshotLesson = (termId, lessonId) => api.get(`/terms/${termId}/snapshot/lessons/${lessonId}`);
export const getSnapshotModule = (termId, moduleId) => api.get(`/terms/${termId}/snapshot/modules/${moduleId}`);
export const createBatch = (name) => api.post('/terms', { name });
export const makeBatchCurrent = (termId, currentTermId) => api.post(`/terms/${termId}/current`, { currentTermId, confirm: true });
export const listBatchSections = (termId) => api.get(`/terms/${termId}/sections`);
