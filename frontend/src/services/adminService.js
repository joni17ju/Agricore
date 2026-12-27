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
/** Makes an instructor account. The role is always instructor on the server. May return a temporaryPassword, shown once. */
export const createInstructorAccount = ({ fullName, email, preset, sendInvite }) => api.post('/admin/instructors', { fullName, email, preset, sendInvite });
export const resendInstructorInvite = (id) => api.post(`/admin/instructors/${id}/resend-invite`, {});
export const getPermissionCatalog = () => api.get('/admin/permissions');
export const saveInstructorPermissions = (id, permissions) => api.put(`/admin/instructors/${id}/permissions`, { permissions });
export const changeAccountRole = (id, role) => api.patch(`/admin/users/${id}/role`, { role });

/* Manage students */
export const listStudents = (params = {}) => {
  const query = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null)).toString();
  return api.get(`/admin/students${query ? `?${query}` : ''}`);
};
export const approveStudent = (id) => api.post(`/admin/students/${id}/approve`, {});
export const rejectStudent = (id) => api.post(`/admin/students/${id}/reject`, {});
export const setStudentStatus = (id, status) => api.patch(`/admin/students/${id}/status`, { status });
export const moveStudent = (id, sectionId) => api.post(`/admin/students/${id}/move`, { sectionId });
export const resetStudentAccess = (id) => api.post(`/admin/students/${id}/reset-access`, {});
export const removeStudent = (id, confirm) => api.post(`/admin/students/${id}/remove`, { confirm });
export const bulkStudents = (action, ids, sectionId) => api.post('/admin/students/bulk', { action, ids, ...(sectionId ? { sectionId } : {}) });

export const listAllSections = () => api.get('/admin/sections');
/** Edit section: the name and Open or Closed (the instructor has its own call). */
export const saveSectionDetails = (sectionId, { sectionName, status }) => api.patch(`/sections/${sectionId}`, { sectionName, status });
export const assignSectionInstructor = (sectionId, instructorId) => api.put(`/admin/sections/${sectionId}/instructor`, { instructorId });
export const getSettings = () => api.get('/admin/settings');
export const saveSettings = (changes) => api.put('/admin/settings', changes);
export const getReports = () => api.get('/admin/reports');
export const REPORT_TYPES = Object.freeze(['sections', 'modules', 'leaderboard']);

/** Downloads one report as a CSV file (the request carries the sign-in token). */
export const downloadReport = (type) => downloadCsv(`/admin/reports/export?type=${encodeURIComponent(type)}`, `agricore-${type}`);
export const getDashboard = (batch = 'all') => api.get(`/admin/dashboard${batch && batch !== 'all' ? `?batch=${encodeURIComponent(batch)}` : ''}`);
