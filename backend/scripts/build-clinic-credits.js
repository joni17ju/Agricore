/**
 * Writes content/plant-clinic/plantClinicCredits.json: one entry per Plant
 * Clinic photo file (file, view, plants and symptoms it shows, source URL,
 * author, licence), from the level content and the photo manifest.
 * The file stays on the server: photo titles and symptoms name the answers.
 *
 *   node scripts/build-clinic-credits.js          write the file
 *   node scripts/build-clinic-credits.js --check  exit 1 if the file is out of date
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'content/plant-clinic');
export const CREDITS_FILE = path.join(DIR, 'plantClinicCredits.json');

export function buildClinicCredits() {
  const content = JSON.parse(fs.readFileSync(path.join(DIR, 'module-2.json'), 'utf8'));
  const manifest = JSON.parse(fs.readFileSync(path.join(DIR, 'photos-manifest.json'), 'utf8'));
  const byFile = new Map();
  content.levels.forEach((level, li) => {
    for (const p of level.plants) {
      for (const view of ['leaf', 'plant', 'stem', 'thumb']) {
        const src = p.photos?.[view]?.src;
        if (!src) continue;
        const id = path.basename(src, '.webp');
        const m = manifest.files?.[id] ?? {};
        // The journal thumbnail is a crop of the shelf photo, so it carries the shelf photo's credit.
        const credit = (p.photos.credits ?? []).find((c) => c.view === (view === 'thumb' ? 'plant' : view)) ?? m.credit ?? {};
        if (!byFile.has(src)) {
          byFile.set(src, {
            file: src,
            view,
            source: credit.source ?? m.source?.page ?? '',
            author: credit.author ?? m.source?.artist ?? '',
            license: credit.licence ?? m.source?.licence ?? '',
            licenseUrl: credit.licenceUrl ?? m.source?.licenceUrl ?? '',
            ...(m.needsInstructorCheck ? { needsInstructorCheck: m.needsInstructorCheck } : {}),
            usedBy: [],
          });
        }
        const symptom = p.diagnosis?.status === 'healthy' ? 'healthy' : (p.diagnosis?.disease ?? 'unknown');
        byFile.get(src).usedBy.push({ level: li + 1, plant: p.tag ?? p.id, symptom });
      }
    }
  });
  // The practice plant of the tutorial is in the game code, not in a level: its own photo is marked in the manifest.
  for (const [id, m] of Object.entries(manifest.files ?? {})) {
    if (!m.practice) continue;
    const src = `/images/inspection/module-2/c/${id}.webp`;
    byFile.set(src, { file: src, view: m.kind, source: m.credit.source, author: m.credit.author, license: m.credit.licence, licenseUrl: m.credit.licenceUrl, usedBy: [{ level: 'tutorial', plant: 'Practice tomato', symptom: 'practice' }] });
  }
  const photos = [...byFile.values()].sort((a, b) => a.view.localeCompare(b.view) || a.file.localeCompare(b.file));
  return {
    note: 'Module 2 Plant Clinic photo credits: every photo file, what it shows, its source, author and licence. Server side only (it names the answers).',
    photos,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const text = `${JSON.stringify(buildClinicCredits(), null, 2)}\n`;
  if (process.argv.includes('--check')) {
    const now = fs.existsSync(CREDITS_FILE) ? fs.readFileSync(CREDITS_FILE, 'utf8').replace(/\r\n/g, '\n') : '';
    if (now !== text) {
      console.log('plantClinicCredits.json is out of date: run node scripts/build-clinic-credits.js');
      process.exit(1);
    }
    console.log('plantClinicCredits.json is up to date.');
  } else {
    fs.writeFileSync(CREDITS_FILE, text);
    console.log(`Wrote ${path.relative(ROOT, CREDITS_FILE)}: ${JSON.parse(text).photos.length} photos.`);
  }
}
