import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { Lesson, Mission, MissionContent, Module } from '../models/index.js';

const router = Router();
const FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../content/plant-clinic/plantClinicCredits.json');

let cached = null;
/**
 * The Plant Clinic photo credits for the Photo credits page: photographer, licence and
 * source only. The photo file, the plant and the symptom it shows are left out (a photo's
 * title or use could give away a game answer); the game itself shows each photo's credit
 * with the results of a level. The data file is not changed.
 */
export function plantClinicCreditList() {
  if (!cached) {
    const { photos = [] } = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    const seen = new Set();
    cached = photos
      .map((p) => ({ author: p.author, license: p.license, licenseUrl: p.licenseUrl, source: p.source }))
      .filter((p) => p.source && !seen.has(p.source) && seen.add(p.source))
      .sort((a, b) => String(a.author).localeCompare(String(b.author), 'en', { sensitivity: 'base' }) || a.source.localeCompare(b.source));
  }
  return cached;
}

router.get('/credits/plant-clinic', requireAuth, (req, res) => res.json({ photos: plantClinicCreditList() }));

/**
 * The credits of photos that staff uploaded in the mission content editor and that students
 * see now. Drafts and older versions are left out, and only the module is named: what a photo
 * shows could give away a game answer.
 */
export async function missionPhotoCreditList() {
  const levels = await MissionContent.find({ 'current.changes.value.credit.author': { $exists: true } }).select('current.changes').lean();
  if (!levels.length) return [];
  const missions = await Mission.find({ _id: { $in: levels.map((l) => l._id) } }).select('lessonId').lean();
  const lessons = await Lesson.find({ _id: { $in: missions.map((m) => m.lessonId) } }).select('moduleId').lean();
  const modules = await Module.find({ _id: { $in: lessons.map((l) => l.moduleId) } }).select('moduleNumber').lean();
  const numberOf = (missionId) => {
    const lessonId = missions.find((m) => String(m._id) === String(missionId))?.lessonId;
    const moduleId = lessons.find((l) => String(l._id) === String(lessonId))?.moduleId;
    return modules.find((m) => String(m._id) === String(moduleId))?.moduleNumber ?? null;
  };
  const seen = new Map();
  for (const level of levels) {
    const module = numberOf(level._id);
    for (const { value } of level.current?.changes ?? []) {
      const c = value?.credit;
      if (!c?.author || !module || !String(value.src).startsWith('/api/mission-pictures/')) continue;
      const row = { module, author: c.author, licence: c.licence || null, licenceUrl: c.licenceUrl || null, source: c.source || null };
      seen.set(JSON.stringify(row), row);
    }
  }
  return [...seen.values()].sort((a, b) => a.module - b.module || a.author.localeCompare(b.author));
}

router.get('/credits/mission-photos', requireAuth, async (req, res) => res.json({ photos: await missionPhotoCreditList() }));

export default router;
