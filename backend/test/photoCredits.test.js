/**
 * Photo credits: the visible credit lines are gone from the student Modules and module pages,
 * each cover has a small Photo credit button, and the Photo credits page lists every credit
 * file (none missing). The Plant Clinic list leaves out what could give away a game answer.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { plantClinicCreditList } from '../routes/credits.routes.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const json = (file) => JSON.parse(read(file));

describe('photo credits', () => {
  test('no credit line under the Modules grid or the module banner; a Photo credit button on each cover', () => {
    const modules = read('frontend/src/pages/student/ModulesPage.jsx');
    const detail = read('frontend/src/pages/student/ModuleDetailPage.jsx');
    assert.ok(!/CoverCredits|Photo credits:/.test(modules), 'no "Photo credits:" line on Modules');
    assert.ok(!/<CoverCredit |Cover photo:/.test(detail), 'no "Cover photo:" line on the module page');
    assert.match(detail, /<CoverCreditButton module=\{module\}/);
    assert.match(read('frontend/src/components/student/CourseMap.jsx'), /<CoverCreditButton module=\{module\} \/>/);
    const button = read('frontend/src/components/student/CoverCredits.jsx');
    assert.match(button, /aria-label="Photo credit"/);
    assert.match(button, /event\.key === 'Escape'/, 'Esc closes the popover');
    assert.match(button, /rel="noopener noreferrer license"/, 'the licence is linked');
    assert.match(button, /via Wikimedia Commons, cropped/);
  });

  test('the Photo credits page reads every credit file, and is linked from Profile and the sidebar', () => {
    const page = read('frontend/src/pages/student/CreditsPage.jsx');
    for (const file of ['/images/lessons/credits.json', '/images/entomology/module-3/credits.json', '/images/labelling/module-4/credits.json', '/credits/plant-clinic', 'loadCoverCredits()', 'LEADERBOARD_ART']) {
      assert.ok(page.includes(file), `the page reads ${file}`);
    }
    // Every credit file in the public folder is on the page (a new one would be missed otherwise).
    const files = [];
    const walk = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const full = path.join(dir, e.name); if (e.isDirectory()) walk(full); else if (e.name === 'credits.json') files.push(full); } };
    walk(path.join(ROOT, 'frontend/public'));
    for (const file of files) {
      const url = `/${path.relative(path.join(ROOT, 'frontend/public'), file).replace(/\\/g, '/')}`;
      const data = JSON.parse(fs.readFileSync(file, 'utf8'));
      const empty = Array.isArray(data.credits) && data.credits.length === 0;
      assert.ok(empty || page.includes(url) || url === '/images/modules/credits.json', `${url} is listed on the Photo credits page`);
    }
    assert.match(read('frontend/src/pages/student/ProfilePage.jsx'), /to="\/student\/credits"/);
    assert.match(read('frontend/src/layouts/StudentLayout.jsx'), /to: '\/student\/credits', label: 'Photo credits'/);
    assert.match(read('frontend/src/routes/AppRouter.jsx'), /<Route path="credits" element=\{<CreditsPage \/>\} \/>/);
  });

  test('the counts match the credit data, and the data itself is unchanged', () => {
    assert.equal(json('frontend/public/images/modules/credits.json').covers.length, 5);
    assert.equal(json('frontend/public/images/entomology/module-3/credits.json').photos.length, 40);
    assert.equal(Object.keys(json('frontend/public/images/labelling/module-4/credits.json')).length, 20);
    const clinic = json('backend/content/plant-clinic/plantClinicCredits.json').photos;
    const sources = new Set(clinic.map((p) => p.source).filter(Boolean));
    const list = plantClinicCreditList();
    assert.equal(list.length, sources.size, 'every Plant Clinic source is listed once');
    assert.deepEqual(new Set(list.map((p) => p.source)), sources);
  });

  test('the Plant Clinic list gives no answer away: author, licence and source only', () => {
    for (const item of plantClinicCreditList()) {
      assert.deepEqual(Object.keys(item).sort(), ['author', 'license', 'licenseUrl', 'source']);
    }
  });
});
