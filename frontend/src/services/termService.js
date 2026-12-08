import { api } from './apiClient.js';

/** Semester terms and their read-only snapshots. */
export const listTerms = () => api.get('/terms');
export const listTermNames = () => api.get('/terms/names');
export const startTerm = (name, currentTermId) => api.post('/terms/start', { name, currentTermId, confirm: true });
export const getSnapshot = (termId) => api.get(`/terms/${termId}/snapshot`);
export const getSnapshotLesson = (termId, lessonId) => api.get(`/terms/${termId}/snapshot/lessons/${lessonId}`);
export const getSnapshotModule = (termId, moduleId) => api.get(`/terms/${termId}/snapshot/modules/${moduleId}`);
