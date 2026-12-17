/**
 * Class Dashboard: one server request returns every number for the chosen filters
 * (backend/utils/classDashboard.js). The server checks the role and the sections.
 */
import { api } from './apiClient.js';

/** Only the filters the server knows, without empty values. */
export function dashboardQuery(filters = {}) {
  const out = {};
  for (const key of ['section', 'module', 'range', 'status', 'bucket', 'q', 'sort', 'dir', 'page']) {
    const value = filters[key];
    if (value !== undefined && value !== null && value !== '' && !(key === 'range' && value === 'all') && !(key === 'page' && Number(value) === 1) && !(key === 'sort' && value === 'status') && !(key === 'dir' && value === 'asc')) out[key] = value;
  }
  return out;
}

export const getClassDashboard = (filters) => api.get('/instructor/dashboard', dashboardQuery(filters));
export const getDashboardStudent = (studentId) => api.get(`/instructor/dashboard/students/${studentId}`);
export const getDashboardLesson = (lessonId, filters) => api.get(`/instructor/dashboard/lessons/${lessonId}`, dashboardQuery({ section: filters?.section, range: filters?.range }));

/** Downloads the student table for the current filters as a CSV file. */
export async function downloadDashboardCsv(filters) {
  const { page, ...rest } = filters ?? {};
  const blob = await api.downloadFile('/instructor/dashboard/export.csv', dashboardQuery(rest));
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `class-dashboard-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
