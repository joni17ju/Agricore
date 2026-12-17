import { api, getToken } from './apiClient.js';
import { ServiceError } from './serviceError.js';
import { invalidateCourse } from './serviceContext.js';

/**
 * Version history, archive and the activity log (course content editors and
 * the administrator. kind is "lesson" or "module".
 */
const base = (kind) => (kind === 'module' ? '/modules' : '/lessons');

export const listVersions = (kind, id) => api.get(`${base(kind)}/${id}/versions`);
export const getVersion = (kind, id, number) => api.get(`${base(kind)}/${id}/versions/${number}`);

export async function restoreVersion(kind, id, number, changeNote = '') {
  const result = await api.post(`${base(kind)}/${id}/versions/${number}/restore`, changeNote.trim() ? { changeNote: changeNote.trim().slice(0, 140) } : {});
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

/**
 * The history of one module: the module, its lessons and its levels' game
 * settings, newest first. filters: kind (all, module, lessons, settings),
 * lessonId, actorId, cursor (for "Load more").
 */
export const moduleActivity = (moduleId, filters) => api.get(`/modules/${moduleId}/activity${query(filters)}`);

/** Downloads the filtered history of one module as a CSV file. */
export const downloadModuleActivityCsv = (moduleId, filters, title = 'module') => downloadCsv(`/modules/${moduleId}/activity/export${query(filters)}`, `agricore-history-${slugOf(title)}`);

/** For the administrator: every version of the module and its lessons as CSV. */
export const downloadModuleVersionsCsv = (moduleId, title = 'module') => downloadCsv(`/modules/${moduleId}/versions/export`, `agricore-versions-${slugOf(title)}`);

const slugOf = (title) => String(title).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'module';

export async function downloadCsv(path, name) {
  const root = (import.meta.env.VITE_API_URL ?? 'http://localhost:5000/api').replace(/\/$/, '');
  const response = await fetch(`${root}${path}`, { headers: { Authorization: `Bearer ${getToken()}` } });
  if (!response.ok) throw new ServiceError('We could not make the CSV file. Please try again.', response.status);
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${name}-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Admin only: remove an archived module or lesson and its versions for good. */
export async function deletePermanently(kind, id) {
  const result = await api.del(`${base(kind)}/${id}/permanent`);
  invalidateCourse();
  return result;
}
