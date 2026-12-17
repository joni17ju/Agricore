/**
 * Student detail panel (backend/utils/studentDetail.js). The server checks who may open a student.
 */
import { api } from './apiClient.js';

const CONTEXT_KEYS = ['list', 'section', 'module', 'range', 'status', 'bucket', 'q', 'sort', 'dir', 'level'];

/** The list the panel was opened from, so the arrows follow its order. */
export function detailContext(list, filters = {}) {
  const out = { list };
  for (const key of CONTEXT_KEYS.slice(1)) {
    const value = filters[key];
    if (value !== undefined && value !== null && value !== '' && !(key === 'range' && value === 'all')) out[key] = value;
  }
  return out;
}

export const getStudentDetail = (studentId, context) => api.get(`/students/${studentId}/detail`, context);
export const sendStudentReminder = (studentId) => api.post(`/students/${studentId}/reminder`);

// Pictures already loaded in this visit, by address (the address changes when the picture does).
const pictures = new Map();

/** A profile picture as a local address for <img>, fetched with the sign-in token, or null. */
export function loadStudentPicture(path) {
  if (!path) return Promise.resolve(null);
  if (!pictures.has(path)) {
    const [route, search] = path.split('?');
    const params = Object.fromEntries(new URLSearchParams(search ?? ''));
    pictures.set(path, api.downloadFile(route, params).then((blob) => URL.createObjectURL(blob)).catch(() => {
      pictures.delete(path);
      return null;
    }));
  }
  return pictures.get(path);
}
