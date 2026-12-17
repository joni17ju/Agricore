/**
 * Student Performance: one server request returns every number for the chosen filters
 * (backend/utils/studentPerformance.js). The server checks the role and the sections.
 */
import { api } from './apiClient.js';
import { dashboardQuery } from './classDashboardService.js';

export function performanceQuery(filters = {}) {
  return { ...dashboardQuery(filters), ...(filters.level ? { level: filters.level } : {}) };
}

export const getStudentPerformancePage = (filters) => api.get('/performance', performanceQuery(filters));

/** Downloads the table for the current filters as a CSV file (no emails). */
export async function downloadPerformanceCsv(filters) {
  const { page, ...rest } = filters ?? {};
  const blob = await api.downloadFile('/performance/export.csv', performanceQuery(rest));
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `student-performance-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
