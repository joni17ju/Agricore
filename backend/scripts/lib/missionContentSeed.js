import { missionGameType } from '../../constants/gameTypes.js';
import { Lesson, Mission, MissionContent, MissionContentVersion, Module } from '../../models/index.js';
import { isEditableGame } from '../../utils/missionContent.js';
import { PLAYABLE } from '../../utils/playableMissions.js';

/**
 * Version 1 ("Default content") for every level students can play: a full
 * copy of the built-in level for the record. It changes nothing for students:
 * a level on version 1 still shows and scores its built-in content.
 */
export async function planMissionContentSeed() {
  const [modules, lessons, missions, states, versions] = await Promise.all([
    Module.find().select('moduleNumber gameType').lean(),
    Lesson.find().select('moduleId lessonNumber').lean(),
    Mission.find(PLAYABLE).lean(),
    MissionContent.find().select('_id lastVersion current.versionId').lean(),
    MissionContentVersion.find({ kind: 'seed' }).select('missionId').lean(),
  ]);
  const lessonOf = new Map(lessons.map((l) => [String(l._id), l]));
  const moduleOf = new Map(modules.map((m) => [String(m._id), m]));
  const stateOf = new Map(states.map((s) => [String(s._id), s]));
  const seeded = new Set(versions.map((v) => String(v.missionId)));
  const rows = [];
  for (const mission of missions) {
    const lesson = lessonOf.get(String(mission.lessonId));
    const module = moduleOf.get(String(lesson?.moduleId));
    if (!module) continue;
    const gameType = missionGameType(module, mission);
    if (!isEditableGame(gameType)) continue;
    const state = stateOf.get(String(mission._id));
    // Already seeded, or already edited in the editor (then its history has started without version 1).
    if (seeded.has(String(mission._id)) || state?.current || state?.lastVersion) continue;
    rows.push({ mission, module, gameType, levelNumber: mission.levelNumber, title: String(mission.scenarioData?.title ?? '') });
  }
  rows.sort((a, b) => a.module.moduleNumber - b.module.moduleNumber || a.levelNumber - b.levelNumber);
  return { rows, total: missions.length };
}

export async function applyMissionContentSeed({ rows }) {
  const now = new Date();
  const editor = { id: null, name: 'System', role: 'system' };
  for (const { mission, module } of rows) {
    const versionId = `${mission._id}:v1`;
    await MissionContentVersion.create({
      _id: versionId, missionId: mission._id, moduleId: module._id, versionNumber: 1, kind: 'seed', isDefault: true, changes: [], maxXP: null,
      snapshot: { scenarioData: mission.scenarioData, maxXP: mission.maxXP, gameType: mission.gameType ?? null }, editor, publishedAt: now,
    });
    await MissionContent.updateOne(
      { _id: mission._id },
      { $set: { current: { versionId, versionNumber: 1, isDefault: true, changes: [], maxXP: null, editor, publishedAt: now }, lastVersion: 1 }, $setOnInsert: { draft: null, revision: 0 } },
      { upsert: true, setDefaultsOnInsert: false },
    );
  }
  return rows.map(({ mission }) => `${mission._id}:v1`);
}

/** Takes the seeded versions out again. A level that was edited since keeps everything. */
export async function planMissionContentUnseed(backup) {
  const ids = (backup?.created ?? []).filter((id) => /^[a-f0-9]{24}:v1$/.test(id));
  const remove = [];
  const keep = [];
  for (const id of ids) {
    const version = await MissionContentVersion.findById(id).select('kind missionId').lean();
    if (!version || version.kind !== 'seed') continue;
    const state = await MissionContent.findById(version.missionId).lean();
    if (state && (state.lastVersion > 1 || state.draft)) keep.push(id);
    else remove.push(id);
  }
  return { remove, keep };
}

export async function applyMissionContentUnseed({ remove }) {
  for (const id of remove) {
    await MissionContent.deleteOne({ _id: id.split(':')[0], lastVersion: { $lte: 1 }, draft: null });
    await MissionContentVersion.deleteOne({ _id: id, kind: 'seed' });
  }
}
