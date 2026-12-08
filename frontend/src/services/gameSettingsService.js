import { api } from './apiClient.js';

/** Game settings per section (instructors for their sections, the admin for any). */
export const listSettingSections = () => api.get('/game-settings/sections');
export const getSectionSettings = (sectionId) => api.get(`/game-settings?sectionId=${encodeURIComponent(sectionId)}`);
export const saveLevelSettings = (missionId, sectionId, values) => api.put(`/game-settings/${missionId}`, { sectionId, values });
