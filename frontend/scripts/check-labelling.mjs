/**
 * Checks the photo-labelling content in public/images/labelling/<module>/.
 *
 *   npm run check:labelling              every module folder
 *   npm run check:labelling -- module-4  one folder
 *
 * For every round file: valid JSON, the id matches the file name, the photo
 * exists, coordinates are percentages (0–100), label ids are unique, texts
 * are not repeated; warnings for missing credits or facts and oversized or
 * tiny photos. Then, per mission in missions.json: how many rounds are ready
 * and whether it would switch to the labelling game (it needs 3).
 * Exit code 1 if any file has an error.
 */
import fs from 'node:fs';
import path from 'node:path';
import { LABELLING_ROOT, STATES, buildLabellingMission, loadLabellingModule } from '../../backend/utils/labellingContent.js';

const only = process.argv[2];
const slugs = fs.existsSync(LABELLING_ROOT)
  ? fs.readdirSync(LABELLING_ROOT).filter((d) => !d.startsWith('_') && fs.statSync(path.join(LABELLING_ROOT, d)).isDirectory() && (!only || d === only))
  : [];
let errors = 0;
if (!slugs.length) console.log(`No module folders in ${LABELLING_ROOT}.`);
for (const slug of slugs) {
  const mod = loadLabellingModule(slug);
  console.log(`\n${slug}`);
  for (const p of mod.problems) {
    errors += 1;
    console.log(`  ERROR ${p}`);
  }
  for (const r of Object.values(mod.rounds)) {
    const mark = { [STATES.READY]: 'ready   ', [STATES.PENDING]: 'pending ', [STATES.CALIBRATE]: 'calibrate', [STATES.INVALID]: 'ERROR   ' }[r.state];
    const size = r.image ? ` (${r.image.width ?? '?'}×${r.image.height ?? '?'}, ${Math.round(r.image.bytes / 1024)} KB)` : '';
    console.log(`  ${mark} ${r.file}${size}${r.state === STATES.PENDING ? ` — add ${r.data?.photo}` : ''}`);
    for (const p of r.problems) {
      errors += 1;
      console.log(`      error: ${p}`);
    }
    for (const w of r.warnings) console.log(`      warning: ${w}`);
  }
  for (const entry of mod.manifest?.missions ?? []) {
    const built = buildLabellingMission(mod, entry);
    const missing = (entry.rounds ?? []).filter((id) => !mod.rounds[id]);
    for (const id of missing) {
      errors += 1;
      console.log(`  ERROR missions.json level ${entry.level} lists "${id}", which has no ${id}.json`);
    }
    console.log(`  Level ${entry.level} "${entry.title}": ${built.ready.length} ready of ${(entry.rounds ?? []).length} rounds → ${built.scenarioData ? 'WILL SWITCH to the labelling game' : 'waiting for photos (needs 3 ready rounds)'}`);
  }
}
console.log(errors ? `\n${errors} error(s).` : '\nNo errors.');
process.exit(errors ? 1 : 0);
