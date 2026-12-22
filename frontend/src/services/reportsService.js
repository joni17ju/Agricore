import { api } from './apiClient.js';

/** The filters the reports and exports share. Empty values are left out of the address. */
const clean = ({ batch = '', section = '', module = '', range = 'all' } = {}) => ({ batch, section, module, range: range === 'all' ? '' : range });

export const getAdminReports = (filters) => api.get(`/admin/reports${toQuery(clean(filters))}`);

function toQuery(params) {
  const search = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined));
  const text = search.toString();
  return text ? `?${text}` : '';
}

/** Saves a file the server built, under the name the server gave it. */
export function saveBlob({ blob, filename }, fallback) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename || fallback;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Admin export: type gradebook, progress or students; format xlsx or csv; the page filters. */
export async function downloadAdminReport({ type, format, filters }) {
  const file = await api.downloadNamed('/admin/reports/export', { type, format, ...clean(filters) });
  saveBlob(file, `AgriCore_${type}.${format}`);
}

/** Instructor export (own sections only, checked on the server). */
export async function downloadInstructorReport({ type, format, filters = {}, studentId }) {
  const { section = '', module = '', range = 'all', status = '', bucket = '', q = '' } = filters;
  const params = { type, format, section: section || 'all', module, range: range === 'all' ? '' : range, status, bucket, q, id: studentId };
  const file = await api.downloadNamed('/instructor/reports/export', params);
  saveBlob(file, `AgriCore_${type}.${format}`);
}
