// Module 2 Plant Clinic photo coverage: every plant in every level, every view
// (shelf picture, leaf, Stem and roots) has its own real photo file with a
// credit; no photo repeats; every Stem and roots photo is flagged one plant;
// the zoom view has nothing to click.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.resolve(ROOT, '../frontend/public');
const CLINIC = path.resolve(ROOT, '../frontend/src/components/missions/clinic');
const read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'content/plant-clinic', f), 'utf8'));
const content = read('module-2.json');
const manifest = read('photos-manifest.json');
const credits = read('plantClinicCredits.json');
const VIEWS = ['plant', 'leaf', 'stem'];
const idOf = (src) => path.basename(src, '.webp');

const rows = [];
content.levels.forEach((level, li) => level.plants.forEach((plant) => VIEWS.forEach((view) => {
  rows.push({ level: li + 1, plant: plant.tag, view, photo: plant.photos?.[view], credits: plant.photos?.credits || [] });
})));

describe('Plant Clinic photo coverage (all plants, all levels)', () => {
  test('5 levels, every plant has all three views', () => {
    assert.equal(content.levels.length, 5);
    const plants = content.levels.reduce((n, l) => n + l.plants.length, 0);
    assert.equal(rows.length, plants * 3);
    for (const r of rows) assert.ok(r.photo?.src, `Level ${r.level} ${r.plant} ${r.view}: no photo`);
  });

  test('each view is a real WebP file with a small copy, a manifest entry and a credit', () => {
    const creditFiles = new Set(credits.photos.map((p) => p.file));
    for (const r of rows) {
      const name = `Level ${r.level} ${r.plant} ${r.view}`;
      const file = path.join(PUBLIC, r.photo.src);
      assert.ok(fs.existsSync(file), `${name}: file missing`);
      assert.equal(fs.readFileSync(file).subarray(8, 12).toString(), 'WEBP', `${name}: not WebP`);
      assert.ok(r.photo.small && fs.existsSync(path.join(PUBLIC, r.photo.small)), `${name}: small copy missing`);
      const entry = manifest.files[idOf(r.photo.src)];
      assert.ok(entry, `${name}: not in the manifest`);
      assert.ok(entry.source?.artist && entry.source?.licence && (entry.source?.page || entry.source?.url), `${name}: manifest source incomplete`);
      const card = r.credits.find((c) => c.view === r.view);
      assert.ok(card?.author && card?.licence && card?.source, `${name}: no card credit`);
      assert.ok(creditFiles.has(r.photo.src), `${name}: not in plantClinicCredits.json`);
    }
  });

  test('no photo is used twice: one path and one file hash per view, game wide', () => {
    const paths = new Map();
    const shas = new Map();
    for (const r of rows) {
      const name = `Level ${r.level} ${r.plant} ${r.view}`;
      assert.ok(!paths.has(r.photo.src), `${name} uses the same file as ${paths.get(r.photo.src)}`);
      paths.set(r.photo.src, name);
      const sha = crypto.createHash('sha256').update(fs.readFileSync(path.join(PUBLIC, r.photo.src))).digest('hex');
      assert.ok(!shas.has(sha), `${name} is the same picture as ${shas.get(sha)}`);
      shas.set(sha, name);
    }
  });

  test('every plant has a journal photo: a small square crop of its own shelf photo, credited', () => {
    for (const [li, level] of content.levels.entries()) {
      for (const plant of level.plants) {
        const name = `Level ${li + 1} ${plant.tag}`;
        const thumb = plant.photos?.thumb;
        assert.ok(thumb?.src && fs.existsSync(path.join(PUBLIC, thumb.src)), `${name}: no journal photo file`);
        assert.ok(thumb.w >= 96 && thumb.w === thumb.h, `${name}: the journal photo is not a square of 96 px or more`);
        const entry = manifest.files[idOf(thumb.src)];
        assert.equal(entry?.kind, 'thumb', `${name}: the journal photo is not a thumb in the manifest`);
        assert.equal(entry.from, idOf(plant.photos.plant.src), `${name}: the journal photo is not cut from this plant's shelf photo`);
        assert.ok(plant.photos.credits.some((c) => c.view === 'thumb' && c.author && c.source), `${name}: no credit for the journal photo`);
      }
    }
  });

  test('every Stem and roots photo is flagged one plant', () => {
    for (const r of rows.filter((x) => x.view === 'stem')) {
      assert.equal(manifest.files[idOf(r.photo.src)].singlePlant, true, `Level ${r.level} ${r.plant}: Stem and roots photo not flagged one plant`);
    }
  });

  test('check:plant-clinic passes, including the near duplicate picture hash', { timeout: 240_000 }, () => {
    const run = spawnSync(process.execPath, ['scripts/check-plant-clinic.js'], { cwd: ROOT, encoding: 'utf8' });
    const out = `${run.stdout}\n${run.stderr}`;
    assert.equal(run.status, 0, out);
    assert.doesNotMatch(out, /nearly the same/);
  });

  test('the zoom view has no hotspot or clickable spot', () => {
    for (const f of fs.readdirSync(CLINIC).filter((x) => /Zoom/.test(x))) {
      const src = fs.readFileSync(path.join(CLINIC, f), 'utf8');
      assert.doesNotMatch(src, /hotspot|InspectorSpot|pid-ring|onReveal|data-spot/i, `${f} has clickable spots`);
    }
  });
});
