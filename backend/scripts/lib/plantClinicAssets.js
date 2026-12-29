/**
 * The Plant Clinic photos on the live levels: puts the shelf, journal and
 * Stem and roots photos (with their credits) of the content file on the same
 * plants, and takes away the use limit of Stem & Roots. Nothing else changes:
 * not the clients, the answers, the points or any student result.
 */
const VIEWS = ['plant', 'thumb', 'stem'];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** `rows` say which mission holds which level (planClinicInstall). One row per level: the new scenario data, what changes, or why it cannot be done. */
export function planAssetUpdate({ missions, levels, rows }) {
  return levels.map((level, i) => {
    const n = i + 1;
    const row = rows.find((r) => r.position === n);
    const mission = row?.missionId && missions.find((m) => String(m._id) === String(row.missionId) && m.gameType === 'plant-clinic');
    if (!mission) return { level: n, problem: 'no Plant Clinic level found' };
    const data = structuredClone(mission.scenarioData ?? {});
    const changes = [];
    const missing = [];
    for (const want of level.plants) {
      const plant = (data.plants ?? []).find((p) => p.id === want.id && p.crop === want.crop);
      if (!plant) { missing.push(want.tag); continue; }
      const photos = { ...(plant.photos ?? {}) };
      for (const view of VIEWS) {
        if (same(photos[view], want.photos[view])) continue;
        photos[view] = structuredClone(want.photos[view]);
        changes.push(`${want.tag}: ${view}`);
      }
      const credits = [...(photos.credits ?? []).filter((c) => !VIEWS.includes(c.view)), ...want.photos.credits.filter((c) => VIEWS.includes(c.view))];
      const key = (list) => list.map((c) => JSON.stringify(Object.entries(c).sort())).sort();
      if (!same(key(photos.credits ?? []), key(credits))) {
        photos.credits = structuredClone(credits);
        changes.push(`${want.tag}: credits`);
      }
      plant.photos = photos;
    }
    if (missing.length) return { level: n, missionId: String(mission._id), problem: `these plants are not on the level: ${missing.join(', ')}` };
    if (data.toolLimits && 'stem' in data.toolLimits) {
      data.toolLimits = { ...data.toolLimits };
      delete data.toolLimits.stem;
      // The database does not keep an empty object: leave it out, so a second run finds nothing to change.
      if (!Object.keys(data.toolLimits).length) delete data.toolLimits;
      changes.push('Stem & Roots has no limit now');
    }
    return { level: n, missionId: String(mission._id), before: mission.scenarioData, data, changes };
  });
}

/** Writes the changed levels. A level that changed since it was read is left alone. */
export async function applyAssetUpdate(Mission, rows) {
  const out = [];
  for (const row of rows) {
    if (!row.changes?.length) continue;
    const r = await Mission.updateOne({ _id: row.missionId, scenarioData: row.before }, { $set: { scenarioData: row.data } });
    out.push({ level: row.level, written: r.modifiedCount === 1 });
  }
  return out;
}
