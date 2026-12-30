/** The mission content editor: levels of a module, drafts, versions and photos (instructors with the permission, and the admin). */
import { api, storedPictures } from './apiClient.js';
import { invalidateCourse } from './serviceContext.js';

export const getModuleMission = (moduleId) => api.get(`/modules/${moduleId}/mission-content`);
// The editor keeps photo addresses in their stored form; the game screen gets the full ones (EditStage.jsx).
const stored = async (request) => storedPictures(await request);
export const getLevelContent = (missionId) => stored(api.get(`/missions/${missionId}/content`));
export const saveLevelDraft = (missionId, body) => stored(api.put(`/missions/${missionId}/content/draft`, body));
export const discardLevelDraft = (missionId, revision) => stored(api.del(`/missions/${missionId}/content/draft`, { revision }));
export const listLevelVersions = (missionId) => api.get(`/missions/${missionId}/content/versions`);
export const addMissionTerm = (body) => api.post('/mission-terms', body);

/** The course kept in memory holds the old words and XP: load it again after a new version. */
const published = async (request) => {
  const level = await stored(request);
  invalidateCourse();
  return level;
};
export const publishLevel = (missionId, body) => published(api.post(`/missions/${missionId}/content/publish`, body));
export const restoreLevelVersion = (missionId, number, revision) => published(api.post(`/missions/${missionId}/content/versions/${number}/restore`, { revision }));
export const resetLevel = (missionId, revision) => published(api.post(`/missions/${missionId}/content/reset`, { revision }));
export const uploadLevelPhoto = (missionId, { image, small }) => stored(api.post(`/missions/${missionId}/content/pictures`, { image, small }));
