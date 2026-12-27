import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';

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

export default router;
