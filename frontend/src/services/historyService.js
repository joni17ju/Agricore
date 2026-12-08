import { api, getToken } from './apiClient.js';
import { ServiceError } from './serviceError.js';
import { invalidateCourse } from './serviceContext.js';

/**
 * Version history, archive and the activity log (course content editors and
 * the admin). kind is "lesson" or "module".
 */
const base = (kind) => (kind === 'module' ? '/modules' : '/lessons');

export const listVersions = (kind, id) => api.get(`${base(kind)}/${id}/versions`);
export const getVersion = (kind, id, number) => api.get(`${base(kind)}/${id}/versions/${number}`);

export async function restoreVersion(kind, id, number) {
  const result = await api.post(`${base(kind)}/${id}/versions/${number}/restore`, {});
  invalidateCourse();
  return result;
}

export async function unarchive(kind, id) {
  const result = await api.post(`${base(kind)}/${id}/unarchive`, {});
  invalidateCourse();
  return result;
}

export const listArchived = (kind, moduleId) => api.get(`${base(kind)}/archived${moduleId ? `?moduleId=${moduleId}` : ''}`);

const query = (filters = {}) => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) if (value !== undefined && value !== null && value !== '') params.set(key, value);
  const text = params.toString();
  return text ? `?${text}` : '';
};

export const listActivity = (filters) => api.get(`/activity-log${query(filters)}`);
export const activityOptions = () => api.get('/activity-log/options');

/** Downloads the filtered log as a CSV file. */
export async function downloadActivityCsv(filters) {
  const root = (import.meta.env.VITE_API_URL ?? 'http://localhost:5000/api').replace(/\/$/, '');
  const response = await fetch(`${root}/activity-log/export${query(filters)}`, { headers: { Authorization: `Bearer ${getToken()}` } });
  if (!response.ok) throw new ServiceError('We could not make the CSV file. Please try again.', response.status);
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `agricore-activity-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
