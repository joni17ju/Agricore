/**
 * Real plant photos in the Module 2 Plant Clinic:
 * - the mapping: whole-plant cut-outs are public; a leaf, stem or roots photo
 *   comes only with the clue of the tool that reveals it; credits only after
 *   the level (the review rows);
 * - no leaks: opaque file names, nothing in the public data names the answer;
 * - the anchor placement of a cut-out in the drawn pot;
 * - the fallback: without a photo (or before it loads) the drawing is used;
 * - a play started before an update restarts safely.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CLINIC_PHOTO_PATH, clinicPagesStale, publicClinic, reviewClinic, toolClue, validateClinicScenario } from '../utils/plantClinic.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND = fs.realpathSync.native(path.resolve(HERE, '../../frontend'));
const CONTENT = JSON.parse(fs.readFileSync(path.resolve(HERE, '../content/plant-clinic/module-2.json'), 'utf8'));
const MANIFEST = JSON.parse(fs.readFileSync(path.resolve(HERE, '../content/plant-clinic/photos-manifest.json'), 'utf8'));
const L2 = CONTENT.levels[1];
const plantOf = (level, id) => level.plants.find((p) => p.id === id);

describe('Plant Clinic photos: mapping and leaks', () => {
  test('every photo path is opaque (8 random hex digits) and listed in the manifest, which is not served', () => {
    for (const level of CONTENT.levels) {
      for (const p of level.plants) {
        for (const v of ['plant', 'leaf', 'stem']) {
          const ph = p.photos?.[v];
          if (!ph) continue;
          assert.match(ph.src, CLINIC_PHOTO_PATH);
          assert.match(ph.small, CLINIC_PHOTO_PATH);
          assert.ok(MANIFEST.files[path.basename(ph.src, '.webp')], `${p.id} ${v} is in the manifest`);
        }
      }
    }
    assert.ok(!fs.existsSync(path.resolve(FRONTEND, 'public/images/inspection/module-2/c/photos-manifest.json')));
  });

  test('the public level has the whole-plant cut-out (with anchor and scale) but no close-up, credit or answer', () => {
    for (const level of CONTENT.levels) {
      const pub = publicClinic(level);
      const text = JSON.stringify(pub);
      for (const p of level.plants) {
        const shown = pub.plants.find((x) => x.id === p.id);
        if (p.photos?.plant) {
          assert.equal(shown.plantPhoto.src, p.photos.plant.src);
          assert.equal(shown.plantPhoto.anchor.length, 2);
          assert.ok(shown.plantPhoto.scale > 0);
        } else assert.equal(shown.plantPhoto, undefined);
        for (const v of ['leaf', 'stem']) if (p.photos?.[v]) assert.ok(!text.includes(path.basename(p.photos[v].src, '.webp')), `${p.id} ${v} photo is not public`);
        if (p.diagnosis.status === 'sick') {
          assert.ok(!text.includes(`"${p.diagnosis.disease}"`) || pub.diseaseOptions.some((o) => o.id === p.diagnosis.disease), 'a disease id appears only in the option list');
          assert.ok(!text.includes(p.diagnosis.pathogen));
        }
      }
      assert.doesNotMatch(text, /credit|licen[cs]e|wikimedia|inaturalist|findings|"diagnosis"/i);
    }
  });

  test('a tool clue carries the photo it reveals: the hand lens the leaf, Stem & Roots the stem or roots', () => {
    const tomatoD = plantOf(L2, 'p4');
    assert.equal(toolClue(L2, 'p4', 'scope').photo.src, tomatoD.photos.leaf.src);
    assert.equal(toolClue(L2, 'p4', 'stem').photo.src, tomatoD.photos.stem.src);
    assert.equal(toolClue(L2, 'p4', 'underside'), null, 'the Underside tool is gone');
    assert.equal(toolClue(L2, 'p4', 'notes').photo, undefined);
    // Every plant has a real stem photo now, healthy ones included.
    assert.equal(toolClue(L2, 'p2', 'stem').photo.src, plantOf(L2, 'p2').photos.stem.src);
  });

  test('the review (after submitting) has the leaf photo and the credits', () => {
    const rows = reviewClinic(L2, { pages: { p4: { status: 'sick', request: 'q2' } } });
    const row = rows.find((r) => r.plantId === 'p4');
    assert.equal(row.photos.leaf.src, plantOf(L2, 'p4').photos.leaf.src);
    assert.ok(row.credits.length >= 2);
    for (const c of row.credits) {
      assert.ok(c.author && c.source && c.licence);
      assert.match(c.licence, /^(CC0|Public domain|CC BY)/);
      assert.doesNotMatch(c.licence, /NC|ND/);
    }
  });

  test('the editor refuses photo paths that are not opaque', () => {
    const level = structuredClone(L2);
    level.plants[0].photos = { leaf: { src: '/images/inspection/module-2/c/late-blight.webp', w: 10, h: 10 } };
    const { errors } = validateClinicScenario(level);
    assert.ok(errors.some((e) => e.path === 'plants.0.photos.leaf'));
    for (const l of CONTENT.levels) assert.deepEqual(validateClinicScenario(l).errors, []);
  });

  test('saved pages that name a replaced disease or plant are stale (the play restarts)', () => {
    const L3 = CONTENT.levels[2];
    assert.equal(clinicPagesStale(L3, { p4: { status: 'sick', disease: 'sheath-blight', request: 'q2' } }), true);
    assert.equal(clinicPagesStale(L3, { p99: { status: 'healthy' } }), true);
    assert.equal(clinicPagesStale(L3, { p4: { status: 'sick', disease: 'rice-brown-spot', symptoms: ['leaf-spots'], request: 'q2' } }), false);
  });
});

let vite;
let mods;
before(async () => {
  const require = createRequire(path.join(FRONTEND, 'package.json'));
  const { createServer } = await import(pathToFileURL(require.resolve('vite')).href);
  vite = await createServer({ root: FRONTEND, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false } });
  mods = {
    art: await vite.ssrLoadModule('/src/components/missions/clinic/clinicArt.jsx'),
    react: await import(pathToFileURL(require.resolve('react')).href),
    server: await import(pathToFileURL(require.resolve('react-dom/server')).href),
  };
});
after(async () => {
  await vite?.close();
});
const html = (el) => mods.server.renderToStaticMarkup(el);

describe('Plant Clinic photos: placement and fallback', () => {
  test('the cut-out stands on its stem base, at the soil line behind the pot rim, inside the box', () => {
    const { photoPlacement, PHOTO_BOX } = mods.art;
    const tall = photoPlacement({ w: 800, h: 1600, anchor: [0.4, 1], scale: 1 });
    assert.equal(tall.h, PHOTO_BOX.maxH);
    assert.equal(tall.x + 0.4 * tall.w, PHOTO_BOX.cx);
    assert.equal(tall.y + tall.h, PHOTO_BOX.base);
    const wide = photoPlacement({ w: 1600, h: 800, anchor: [0.5, 1], scale: 1 });
    assert.equal(wide.w, PHOTO_BOX.maxW);
    assert.equal(wide.y + wide.h, PHOTO_BOX.base);
    const small = photoPlacement({ w: 800, h: 1600, anchor: [0.5, 1], scale: 0.74 });
    assert.ok(small.h < tall.h && small.y + small.h === PHOTO_BOX.base);
    // The pot (drawn after the plant) hides the cut: its rim starts above the soil line.
    assert.ok(PHOTO_BOX.base > 98 && PHOTO_BOX.base < 110);
  });

  test('a plant with a photo renders the photo (hidden until loaded); without one, a gray "Photo not available" box, never a drawing', () => {
    const { PottedPlant } = mods.art;
    const h = mods.react.createElement;
    const photo = { src: '/images/inspection/module-2/c/0c7a39be.webp', small: '/images/inspection/module-2/c/0c7a39be-s.webp', w: 1542, h: 1600, anchor: [0.33, 1], scale: 1 };
    const shelf = html(h(PottedPlant, { crop: 'tomato', photo }));
    assert.match(shelf, /is-photo/);
    assert.match(shelf, /0c7a39be-s\.webp/);
    assert.match(shelf, /opacity="0"/);
    assert.match(html(h(PottedPlant, { crop: 'tomato', photo, big: true })), /0c7a39be\.webp/);
    const missing = html(h(PottedPlant, { crop: 'tomato' }));
    assert.doesNotMatch(missing, /<image/);
    assert.match(missing, /is-missing/);
    assert.match(missing, /Photo not available/);
    assert.doesNotMatch(missing, /pc-plant__body|pc-leaf/);
  });

  test('a close-up view without a photo shows "Photo not available"; with one, an image with its size and neutral alt text', () => {
    const { ViewPhoto } = mods.art;
    const h = mods.react.createElement;
    assert.match(html(h(ViewPhoto, { photo: null, alt: 'x' })), /class="pc-photo-missing[^"]*" role="img" aria-label="Photo not available"/);
    const out = html(h(ViewPhoto, { photo: { src: '/images/inspection/module-2/c/f6281ef4.webp', w: 1600, h: 1600 }, alt: "Stem and roots of the client's plant" }));
    assert.match(out, /width="1600"/);
    assert.match(out, /height="1600"/);
    assert.match(out, /alt="Stem and roots of the client&#x27;s plant"/);
  });
});
