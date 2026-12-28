/**
 * Updating the Module 2 Plant Clinic levels in the database from the content
 * file (backend/content/plant-clinic/module-2.json). Used by
 * scripts/update-plant-clinic-content.js and its test.
 *
 * - Each level keeps its mission (_id, lesson, level number, max XP), so
 *   attempts, progress and XP stay linked. Attempts are never read for writing.
 * - A play that is open while a level changes restarts with the friendly
 *   "Restart level" message (clinicPagesStale); it is never scored on the new key.
 * - Planning reads only; applying writes a backup first; restoring puts the
 *   backed up scenario data back. A second run finds nothing to change.
 */
import fs from 'node:fs';
import path from 'node:path';
import { validateScenario } from '../../utils/missionValidation.js';
import { applyClinicInstall, planClinicInstall } from './plantClinicInstall.js';

/** The only database this script may write to. */
export const LIVE_DB = Object.freeze({ host: 'cluster0.yr9hbuy.mongodb.net', name: 'agricore_db' });

/** The host of a MongoDB connection string (never the user name or password). */
export function hostOf(uri) {
  const m = /^mongodb(?:\+srv)?:\/\/(?:[^@/]*@)?([^/?,:]+)/i.exec(String(uri ?? ''));
  return m ? m[1].toLowerCase() : '';
}

/** True only for the live AgriCore database. */
export const isLiveTarget = (host, dbName) => host === LIVE_DB.host && dbName === LIVE_DB.name;

/** Errors of the content file (the mission editor's rules); [] when it can be installed. */
export function contentErrors(content) {
  const out = [];
  (content?.levels ?? []).forEach((level, i) => {
    for (const e of validateScenario('plant-clinic', level).errors) out.push(`level ${i + 1} ${e.path}: ${e.message}`);
  });
  if (!(content?.levels ?? []).length) out.push('the content file has no levels');
  return out;
}

const count = (x) => (Array.isArray(x) ? x.length : 0);

/** What would change, level by level, in words; nothing is written. */
export async function planContentUpdate({ Module, Lesson, Mission }, content, moduleNumber = 2) {
  const module = await Module.findOne({ moduleNumber }).lean();
  if (!module) throw new Error(`Module ${moduleNumber} not found.`);
  const lessons = await Lesson.find({ moduleId: module._id }).lean();
  const missions = await Mission.find({ lessonId: { $in: lessons.map((l) => l._id) } }).lean();
  const plan = planClinicInstall({ module, lessons, missions, levels: content.levels, lessonNumbers: content.lessonNumbers });
  const lines = [];
  for (const row of plan.rows) {
    const before = missions.find((m) => String(m._id) === String(row.missionId))?.scenarioData ?? {};
    const c = row.content;
    if (row.action === 'already') lines.push(`Level ${row.position}: "${c.title}" is up to date.`);
    else {
      const causeAsked = (before.plants ?? []).length > 0 && !('lookFor' in ((before.plants ?? []).find((p) => p?.diagnosis?.status === 'sick') ?? {}));
      lines.push(`Level ${row.position}: ${row.action === 'add' ? 'add' : 'update'} "${c.title}": plants ${count(before.plants)} to ${count(c.plants)}, requests ${count(before.requests)} to ${count(c.requests)}, symptom choices ${count(before.symptomOptions)} to ${count(c.symptomOptions)}, diseases ${count(before.diseaseOptions)} to ${count(c.diseaseOptions)}${causeAsked ? ', cause feedback lines added' : ''}.`);
    }
  }
  for (const x of plan.extra) if (x.action === 'unpublish') lines.push(`Will hide (data kept): stored level ${x.levelNumber} "${x.title}".`);
  const changes = plan.rows.some((r) => r.action !== 'already') || plan.extra.some((x) => x.action === 'unpublish');
  return { module, lessons, missions, plan, lines, changes };
}

/** Backs up every Module 2 mission, then writes the plan. Returns { file, done }. */
export async function applyContentUpdate({ Mission }, planned, { backupDir }) {
  if (!planned.changes) return { file: null, done: [] };
  fs.mkdirSync(backupDir, { recursive: true });
  const file = path.join(backupDir, `module2-before-clinic-content-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  fs.writeFileSync(file, JSON.stringify({ module: planned.module, lessons: planned.lessons.map((l) => ({ _id: l._id, title: l.title, lessonNumber: l.lessonNumber })), missions: planned.missions }, null, 2));
  const done = await applyClinicInstall(Mission, planned.plan);
  return { file, done };
}

/** Puts back gameType, scenario data, published and max XP from a backup (only missions still in the module). */
export async function restoreContentBackup({ Mission }, backup, { apply }) {
  const lessonIds = (backup.lessons ?? []).map((l) => l._id);
  const current = new Set((await Mission.find({ lessonId: { $in: lessonIds } }, { _id: 1 }).lean()).map((m) => String(m._id)));
  const lines = [];
  let changed = 0;
  for (const m of backup.missions ?? []) {
    if (!current.has(String(m._id))) {
      lines.push(`skip ${m._id}: not in the module any more`);
      continue;
    }
    const now = await Mission.findById(m._id).lean();
    const same = now.gameType === (m.gameType ?? null) && JSON.stringify(now.scenarioData) === JSON.stringify(m.scenarioData) && (now.isPublished !== false) === (m.isPublished !== false);
    if (same) continue;
    changed += 1;
    if (!apply) {
      lines.push(`would restore ${m._id} (level ${m.levelNumber}) to "${m.scenarioData?.title}"`);
      continue;
    }
    await Mission.updateOne({ _id: m._id }, { $set: { gameType: m.gameType ?? null, scenarioData: m.scenarioData, isPublished: m.isPublished !== false, maxXP: m.maxXP } });
    lines.push(`restored ${m._id} (level ${m.levelNumber})`);
  }
  if (!changed) lines.push('Nothing to change: the missions already match the backup.');
  return { lines, changed };
}
