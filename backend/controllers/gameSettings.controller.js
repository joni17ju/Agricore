import { ActivityLog, Lesson, Mission, MissionSetting, Module, Section } from '../models/index.js';
import { formatSectionLabel, withBatchName } from '../utils/sectionLabel.js';
import { accountsById, shownName } from '../utils/editorNames.js';
import { missionGameType } from '../constants/gameTypes.js';
import { GAME_SETTINGS, settingsForGame } from '../constants/gameSettings.js';
import { isAdmin } from '../middleware/auth.js';
import { sectionIdsOf } from '../utils/instructorSections.js';
import { effectiveSettings, levelDefaults, validateSettingValues } from '../utils/gameSettings.js';
import { actorOf, logActivity } from '../utils/contentHistory.js';
import { httpError, toObjectId } from '../utils/http.js';
import { PUBLISHED } from '../utils/missionView.js';

/**
 * Game settings per section (docs/game-settings.md).
 *   GET /api/game-settings/sections            the sections this user may set
 *   GET /api/game-settings?sectionId=          modules, levels and their effective settings
 *   PUT /api/game-settings/:missionId          { sectionId, values }: save one level's settings
 * Instructors set their own sections; the admin any section. Numbers and the
 * published switch only: scenario text, answers and keys are never touched.
 */

async function allowedSectionIds(user) {
  if (isAdmin(user)) return null; // every section
  return new Set(await sectionIdsOf(user));
}

async function sectionFor(user, raw) {
  const sectionId = toObjectId(raw, 'sectionId');
  const found = await Section.findById(sectionId).select('sectionName termId').lean();
  if (!found) throw httpError(404, 'Section not found.');
  const [section] = await withBatchName([found]);
  const allowed = await allowedSectionIds(user);
  if (allowed && !allowed.has(String(sectionId))) throw httpError(403, 'You can change the game settings of your own sections only.');
  return section;
}

export async function listSettingSections(req, res) {
  const allowed = await allowedSectionIds(req.user);
  const sections = await withBatchName(await Section.find(allowed ? { _id: { $in: [...allowed] } } : {}).select('sectionName termId').sort({ sectionName: 1 }).lean());
  res.json(sections.map((s) => ({ _id: s._id, sectionName: s.sectionName, schoolYear: s.schoolYear })));
}

const levelTitle = (m) => String(m.scenarioData?.title ?? '').slice(0, 120) || `Level ${m.levelNumber}`;

export async function getSectionSettings(req, res) {
  const section = await sectionFor(req.user, req.query.sectionId);
  const modules = await Module.find().sort({ moduleNumber: 1 }).select('moduleNumber title gameType').lean();
  const lessons = await Lesson.find({ moduleId: { $in: modules.map((m) => m._id) } }).select('moduleId lessonNumber').sort({ lessonNumber: 1 }).lean();
  const missions = await Mission.find({ lessonId: { $in: lessons.map((l) => l._id) }, ...PUBLISHED }).select('lessonId levelNumber gameType scenarioData').lean();
  const rows = await MissionSetting.find({ sectionId: section._id, missionId: { $in: missions.map((m) => m._id) } }).lean();
  const rowOf = new Map(rows.map((r) => [String(r.missionId), r]));
  const lessonOrder = new Map(lessons.map((l, i) => [String(l._id), i]));
  /*
   * Who last changed each level's saved settings for this section, from the
   * activity log (the name only, shown as the account's current name).
   */
  const logs = await ActivityLog.find({ entityType: 'gameSettings', 'details.sectionId': section._id, entityId: { $in: rows.map((r) => r.missionId) } })
    .select('entityId actorId actorName actorRole at').sort({ at: -1 }).lean();
  const lastLog = new Map();
  for (const l of logs) if (!lastLog.has(String(l.entityId))) lastLog.set(String(l.entityId), l);
  const accounts = await accountsById([...logs.map((l) => l.actorId), ...rows.map((r) => r.updatedBy)]);
  const lastChangeOf = (missionId, row) => {
    const l = lastLog.get(String(missionId));
    if (l) return { name: shownName(l.actorId, l.actorName, accounts) ?? 'System', at: l.at };
    return row ? { name: shownName(row.updatedBy, null, accounts) ?? 'System', at: row.updatedAt } : null;
  };
  const out = modules.map((module) => {
    const ids = new Set(lessons.filter((l) => String(l.moduleId) === String(module._id)).map((l) => String(l._id)));
    const levels = missions
      .filter((m) => ids.has(String(m.lessonId)))
      .sort((a, b) => lessonOrder.get(String(a.lessonId)) - lessonOrder.get(String(b.lessonId)) || a.levelNumber - b.levelNumber)
      .map((m, index) => {
        const gameType = missionGameType(module, m);
        const defaults = levelDefaults(gameType, m.scenarioData);
        const row = rowOf.get(String(m._id));
        const overrides = Object.fromEntries(Object.entries(row?.values ?? {}).filter(([k]) => k in defaults));
        return {
          missionId: m._id,
          position: index + 1,
          title: levelTitle(m),
          gameType,
          keys: settingsForGame(gameType),
          defaults,
          overrides,
          values: { ...defaults, ...overrides },
          updatedAt: row?.updatedAt ?? null,
          lastChange: Object.keys(overrides).length ? lastChangeOf(m._id, row) : null,
        };
      });
    return { _id: module._id, moduleNumber: module.moduleNumber, title: module.title, gameType: module.gameType, levels };
  });
  res.json({ section, modules: out.filter((m) => m.levels.length) });
}

export async function saveLevelSettings(req, res) {
  const section = await sectionFor(req.user, req.body?.sectionId);
  const mission = await Mission.findOne({ _id: toObjectId(req.params.missionId, 'missionId'), ...PUBLISHED }).lean();
  if (!mission) throw httpError(404, 'Level not found.');
  const lesson = await Lesson.findById(mission.lessonId).select('moduleId').lean();
  const module = lesson ? await Module.findById(lesson.moduleId).lean() : null;
  if (!module) throw httpError(404, 'This level is not part of a module.');
  const gameType = missionGameType(module, mission);
  const before = await effectiveSettings(mission, gameType, section._id);
  const clean = validateSettingValues(gameType, req.body?.values, before.defaults);

  // An instructor cannot hide every level of a module for a section.
  if (clean.published === false) {
    const lessonIds = (await Lesson.find({ moduleId: module._id }).select('_id').lean()).map((l) => l._id);
    const levels = await Mission.find({ lessonId: { $in: lessonIds }, ...PUBLISHED }).select('_id').lean();
    const hidden = await MissionSetting.find({ sectionId: section._id, missionId: { $in: levels.map((l) => l._id) }, 'values.published': false }).select('missionId').lean();
    const hiddenIds = new Set(hidden.map((h) => String(h.missionId)));
    hiddenIds.add(String(mission._id));
    if (levels.every((l) => hiddenIds.has(String(l._id)))) {
      throw httpError(400, 'At least one level of each module must stay shown. Show another level first.');
    }
  }

  const after = { ...before.defaults, ...clean };
  const changes = Object.keys(after)
    .filter((key) => after[key] !== before.values[key])
    .map((key) => ({ key, label: GAME_SETTINGS[key].label, from: before.values[key], to: after[key] }));
  if (Object.keys(clean).length) {
    await MissionSetting.updateOne(
      { missionId: mission._id, sectionId: section._id },
      { $set: { values: clean, updatedBy: req.user._id, updatedAt: new Date() } },
      { upsert: true },
    );
  } else {
    await MissionSetting.deleteOne({ missionId: mission._id, sectionId: section._id });
  }

  if (changes.length) {
    const title = `${module.title}, ${levelTitle(mission)}`;
    const say = (v) => (typeof v === 'boolean' ? (v ? 'on' : 'off') : String(v));
    await logActivity({
      entityType: 'gameSettings',
      entityId: mission._id,
      entityTitle: `${formatSectionLabel(section)}: ${title}`,
      action: 'settings',
      actor: actorOf(req.user),
      summary: `Game settings for ${formatSectionLabel(section, { inline: true })}, ${title}: ${changes.map((c) => `${c.label} ${say(c.from)} to ${say(c.to)}`).join('; ')}.`,
      changedFields: changes.map((c) => c.key),
      details: { sectionId: section._id, sectionName: section.sectionName, schoolYear: section.schoolYear, moduleId: module._id, missionId: mission._id, changes },
    });
  }
  res.json({ changes, values: after, overrides: clean });
}

/** GET /api/game-settings/hidden: { sectionId: [missionId] } for the user's sections (analytics leave these levels out). */
export async function listHiddenLevels(req, res) {
  const allowed = await allowedSectionIds(req.user);
  const rows = await MissionSetting.find({ 'values.published': false, ...(allowed ? { sectionId: { $in: [...allowed] } } : {}) }).select('sectionId missionId').lean();
  const out = {};
  for (const r of rows) (out[String(r.sectionId)] ??= []).push(String(r.missionId));
  res.json(out);
}
