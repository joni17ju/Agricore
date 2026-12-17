import { api } from './apiClient.js';
import { downloadCsv } from './historyService.js';

/** Every call here is for the administrator only; the server refuses anyone else. */
export const getOverview = () => api.get('/admin/overview');
export const listActivity = (type) => api.get(`/admin/activity${type ? `?type=${encodeURIComponent(type)}` : ''}`);
export const listInstructorAccounts = () => api.get('/admin/instructors');
export const approveInstructor = (id) => api.post(`/admin/instructors/${id}/approve`, {});
export const rejectInstructor = (id) => api.del(`/admin/instructors/${id}`);
export const setInstructorStatus = (id, status) => api.patch(`/admin/instructors/${id}/status`, { status });
export const resetInstructorAccess = (id) => api.post(`/admin/instructors/${id}/reset-access`, {});
export const changeAccountRole = (id, role) => api.patch(`/admin/users/${id}/role`, { role });
export const getAccessCodeStatus = () => api.get('/admin/instructor-access-code/status');
export const rotateAccessCode = () => api.post('/admin/instructor-access-code', {});
export const listAllSections = () => api.get('/admin/sections');
export const assignSectionInstructor = (sectionId, instructorId) => api.put(`/admin/sections/${sectionId}/instructor`, { instructorId });
export const getSettings = () => api.get('/admin/settings');
export const saveSettings = (changes) => api.put('/admin/settings', changes);
export const getReports = () => api.get('/admin/reports');
export const REPORT_TYPES = Object.freeze(['sections', 'modules', 'leaderboard']);

/** Downloads one report as a CSV file (the request carries the sign-in token). */
export const downloadReport = (type) => downloadCsv(`/admin/reports/export?type=${encodeURIComponent(type)}`, `agricore-${type}`);
