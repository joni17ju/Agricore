import { api } from './apiClient.js';

/**
 * The home page counts: { modules, missionLevels, badges }, counted by the server
 * from the data. No sign in needed. A count that is missing or not a number comes
 * back as null so the page can hide that stat.
 */
export async function getPublicStats() {
  const data = await api.get('/public/stats');
  const count = (v) => (Number.isInteger(v) && v >= 0 ? v : null);
  return { modules: count(data?.modules), missionLevels: count(data?.missionLevels), badges: count(data?.badges) };
}
