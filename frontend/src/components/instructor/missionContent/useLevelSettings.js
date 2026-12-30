import { useCallback, useEffect, useMemo, useState } from 'react';
import { getSectionSettings, listSettingSections } from '../../../services/gameSettingsService.js';

/** The administrator's level settings for one section: the section list and the settings of every level. */
export function useLevelSettings(enabled) {
  const [sections, setSections] = useState(null);
  const [sectionId, setSectionId] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    if (!enabled) return;
    listSettingSections()
      .then((list) => { setSections(list); if (list[0]) setSectionId(String(list[0]._id)); })
      .catch(setError);
  }, [enabled]);
  const load = useCallback(async () => {
    if (!enabled || !sectionId) return;
    setError(null);
    try {
      setData(await getSectionSettings(sectionId));
    } catch (err) {
      setError(err);
    }
  }, [enabled, sectionId]);
  useEffect(() => { setData(null); load(); }, [load]);
  // Every level by its mission id.
  const levels = useMemo(() => new Map((data?.modules ?? []).flatMap((m) => m.levels.map((l) => [String(l.missionId), l]))), [data]);
  return { sections, sectionId, setSectionId, data, levels, error, reload: load };
}
