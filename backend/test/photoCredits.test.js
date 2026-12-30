/**
 * Photo credits (2026-12-28): students see no credit lines on the normal
 * screens. Module covers are all CC0 now, so they have no credit at all.
 * Photos whose license still asks for a credit (CC BY, CC BY-SA) keep it
 * behind a small (i) button on the photo, and on the Photo credits page that
 * only a small link at the bottom of Profile opens. The sidebar has no
 * Photo credits item. The Plant Clinic list gives no game answer away.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { plantClinicCreditList } from '../routes/credits.routes.js';
import { needsCredit, licenceIn, licenceUrlOf } from '../../frontend/src/utils/photoCredit.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const json = (file) => JSON.parse(read(file));
const SRC = 'frontend/src/';

/** "Attribution required" of each group in the audit table of docs/credits.md. */
function auditCounts() {
  const rows = read('docs/credits.md').split(/\r?\n/).filter((l) => /^\| [A-Z].* \| \d+ \| \d+ \| \d+ \|$/.test(l));
  return Object.fromEntries(rows.map((l) => { const c = l.split('|').map((x) => x.trim()); return [c[1], Number(c[3])]; }));
}

describe('which licenses need a credit', () => {
  test('CC0 and public domain need none; CC BY and CC BY-SA do', () => {
    for (const free of ['CC0', 'CC0 1.0', 'Public domain', 'PD', 'public domain']) assert.equal(needsCredit(free), false, free);
    for (const by of ['CC BY 4.0', 'CC BY-SA 3.0', 'CC BY 2.0', 'CC BY-NC 4.0']) assert.equal(needsCredit(by), true, by);
    assert.equal(needsCredit(''), false);
    assert.equal(licenceIn('Photo: Ayman Esh, CC BY-SA 4.0, via Wikimedia Commons'), 'CC BY-SA 4.0');
    assert.equal(licenceUrlOf('CC BY-SA 3.0'), 'https://creativecommons.org/licenses/by-sa/3.0/');
  });
});

describe('no credit lines on the normal student screens', () => {
  test('the Modules page, the module page and the cover cards have no credit text', () => {
    for (const file of ['pages/student/ModulesPage.jsx', 'pages/student/ModuleDetailPage.jsx', 'components/student/CourseMap.jsx']) {
      assert.doesNotMatch(read(SRC + file), /Photo credits?|Cover photo/i, file);
    }
    // No cover needs a credit, so the (i) button on the covers shows nothing.
    const button = read(SRC + 'components/student/CoverCredits.jsx');
    assert.match(button, /credit\.attributionRequired === false\) return null/);
    for (const c of json('frontend/public/images/modules/credits.json').covers) assert.equal(c.attributionRequired, false, c.file);
  });

  test('the sidebar and the mobile menu have no Photo credits item; instructor and admin menus are untouched', () => {
    const student = read(SRC + 'layouts/StudentLayout.jsx');
    assert.doesNotMatch(student, /Photo credits|\/student\/credits/);
    for (const label of ['Profile', 'Leaderboard']) assert.match(student, new RegExp(`label: '${label}'`));
    for (const file of ['layouts/InstructorLayout.jsx', 'layouts/AdminLayout.jsx']) assert.doesNotMatch(read(SRC + file), /credits/i, file);
  });

  test('the games have no Photo credits tab, overlay, menu item or dialog', () => {
    const clinic = read(SRC + 'components/missions/clinic/PlantClinicGame.jsx');
    assert.doesNotMatch(clinic, /Photo credits|CreditsDialog|onCredits/);
    assert.doesNotMatch(read(SRC + 'components/missions/pest/PestDex.jsx'), /Photo credits|role="tab"/);
    assert.doesNotMatch(read(SRC + 'components/missions/pest/PestIdGame.jsx'), /Photo credits|'credits'/);
    assert.doesNotMatch(read(SRC + 'components/missions/pest/SpecimenPhoto.jsx'), /All credits|Photo: /);
    assert.doesNotMatch(read(SRC + 'components/missions/labelling/PhotoLabellingGame.jsx'), /`Photo: /);
    assert.doesNotMatch(read(SRC + 'components/missions/labelling/LabellingReview.jsx'), /Photo: \{/);
  });
});

describe('every photo that needs a credit still has one', () => {
  test('the counts match the audit in docs/credits.md', () => {
    const audit = auditCounts();
    const figures = json('frontend/public/images/lessons/credits.json').filter((f) => needsCredit(f.licence));
    const bugs = json('frontend/public/images/entomology/module-3/credits.json').photos.filter((p) => needsCredit(p.licence));
    const weeds = Object.values(json('frontend/public/images/labelling/module-4/credits.json')).filter((w) => needsCredit(w.license));
    const clinic = json('backend/content/plant-clinic/plantClinicCredits.json').photos.filter((p) => needsCredit(p.license));
    assert.equal(figures.length, audit['Lesson figures']);
    assert.equal(bugs.length, audit['Bug Lab (Module 3)']);
    assert.equal(weeds.length, audit['Weed labelling (Module 4)']);
    assert.equal(clinic.length, audit['Plant Clinic (Module 2)']);
    for (const p of [...figures, ...bugs]) assert.ok(p.author && (p.source || p.page) && p.licence, p.file);
  });

  test('a small (i) button sits on each kind of photo that needs a credit', () => {
    const uses = {
      'components/common/lesson/FigureGallery.jsx': /<PhotoInfo text=\{item\.credit\} source=\{item\.creditUrl\}/,
      'components/common/lesson/LessonFigures.jsx': /<FigureCredit item=\{item\} \/>/,
      'components/common/lesson/lessonContent.jsx': /<PhotoInfo text=\{credit/,
      'components/common/lesson/QuestionImage.jsx': /<PhotoInfo text=\{image\.credit\}/,
      'components/common/lesson/QuestionKinds.jsx': /<PhotoInfo text=\{asset\.credit\}/,
      'components/missions/clinic/ClinicResultPanel.jsx': /<PhotoCredits credits=\{r\.credits\} \/>/,
      'components/missions/clinic/ClinicReview.jsx': /<PhotoCredits credits=\{r\.credits\} \/>/,
      'components/missions/clinic/clinicArt.jsx': /<PhotoInfo author=\{c\.author/,
      'components/missions/pest/SpecimenPhoto.jsx': /<PhotoInfo author=\{credit\.author/,
      'components/missions/pest/PestDex.jsx': /<SpecimenPhoto specimen=\{card\} thumb credit/,
      'components/missions/pest/PestReview.jsx': /<SpecimenPhoto specimen=\{r\} thumb credit/,
      'components/missions/pest/LensStage.jsx': /<SpecimenCredit credit=\{photo\.credit\}/,
      'components/missions/labelling/LabelBoard.jsx': /<PhotoInfo author=\{credit\.author\} licence=\{credit\.licence\}/,
      'components/missions/labelling/LabellingReview.jsx': /<PhotoInfo author=\{r\.credit\} licence=\{r\.license\}/,
    };
    for (const [file, pattern] of Object.entries(uses)) assert.match(read(SRC + file), pattern, file);
    const info = read(SRC + 'components/common/PhotoInfo.jsx');
    assert.match(info, /if \(lic \? !needsCredit\(lic\) : !\(text \|\| author\)\) return null;/, 'no button for CC0 or public domain');
    assert.match(info, /rel="noopener noreferrer license"/, 'the license is linked');
    assert.match(info, /event\.key === 'Escape'/, 'Esc closes it');
    assert.match(read(SRC + 'components/common/photoInfo.css'), /\.photo-info__btn \{[^}]*width: 44px; height: 44px;/, '44 px tap area');
  });

  test('the Photo credits page lists only photos that need a credit, and only Profile links to it', () => {
    const page = read(SRC + 'pages/student/CreditsPage.jsx');
    for (const file of ['/images/lessons/credits.json', '/images/entomology/module-3/credits.json', '/images/labelling/module-4/credits.json', '/credits/plant-clinic', '/credits/mission-photos', 'loadCoverCredits()', 'LEADERBOARD_ART']) {
      assert.ok(page.includes(file), `the page reads ${file}`);
    }
    assert.match(page, /filter\(\(item\) => needsCredit\(item\.licence\)\)/);
    // Every credit file in the public folder is read by the page (a new one would be missed otherwise).
    const files = [];
    const walk = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const full = path.join(dir, e.name); if (e.isDirectory()) walk(full); else if (e.name === 'credits.json') files.push(full); } };
    walk(path.join(ROOT, 'frontend/public'));
    for (const file of files) {
      const url = `/${path.relative(path.join(ROOT, 'frontend/public'), file).replace(/\\/g, '/')}`;
      const data = JSON.parse(fs.readFileSync(file, 'utf8'));
      const empty = Array.isArray(data.credits) && data.credits.length === 0;
      assert.ok(empty || page.includes(url) || url === '/images/modules/credits.json' || url.startsWith('/audio/'), `${url} is read by the Photo credits page`);
    }
    const profile = read(SRC + 'pages/student/ProfilePage.jsx');
    assert.match(profile, /<Link to="\/student\/credits" className="profile-credits__link">Photo credits<\/Link>/);
    assert.ok(profile.lastIndexOf('profile-credits') > profile.lastIndexOf('</Card>'), 'the link is at the very bottom');
    assert.match(read(SRC + 'routes/AppRouter.jsx'), /<Route path="credits" element=\{<CreditsPage \/>\} \/>/);
    const css = read(SRC + 'components/student/student.css');
    assert.match(css, /\.profile-credits__link \{[^}]*min-height: 44px;[^}]*color: var\(--text-muted\);[^}]*font-size: var\(--text-sm\)/);
  });

  test('the credit data keeps every record, and the Plant Clinic list gives no answer away', () => {
    assert.equal(json('frontend/public/images/modules/credits.json').covers.length, 5);
    assert.equal(json('frontend/public/images/entomology/module-3/credits.json').photos.length, 40);
    assert.equal(Object.keys(json('frontend/public/images/labelling/module-4/credits.json')).length, 20);
    const clinic = json('backend/content/plant-clinic/plantClinicCredits.json').photos;
    const sources = new Set(clinic.map((p) => p.source).filter(Boolean));
    const list = plantClinicCreditList();
    assert.equal(list.length, sources.size, 'every Plant Clinic source is listed once');
    for (const item of list) assert.deepEqual(Object.keys(item).sort(), ['author', 'license', 'licenseUrl', 'source']);
    // The old cover credits are kept as history, in the data and in docs/credits.md.
    const doc = read('docs/credits.md');
    for (const name of ['Øyvind Holmstad', 'Josef Schlaghecken', 'Hedwig Storch']) assert.ok(doc.split('## Credit history')[1]?.includes(name), `${name} in the credit history`);
  });
});

describe('text rules', () => {
  test('no long dashes and no setup-helper word in the files this change touched', () => {
    const files = [
      'docs/credits.md', 'frontend/public/images/modules/credits.json', 'frontend/public/images/modules/README.md',
      SRC + 'components/common/PhotoInfo.jsx', SRC + 'components/common/photoInfo.css', SRC + 'utils/photoCredit.js',
      SRC + 'components/student/CourseMap.jsx', SRC + 'components/student/CoverCredits.jsx', SRC + 'pages/student/CreditsPage.jsx',
      SRC + 'pages/student/ProfilePage.jsx', SRC + 'layouts/StudentLayout.jsx', SRC + 'components/missions/clinic/clinicArt.jsx',
      SRC + 'components/missions/pest/SpecimenPhoto.jsx', SRC + 'components/missions/pest/PestDex.jsx',
    ];
    for (const file of files) {
      const text = read(file);
      assert.doesNotMatch(text, /[\u2013\u2014]/, `${file} has a long dash`);
      assert.doesNotMatch(text, new RegExp(['wiz', 'ard'].join(''), 'i'), file);
    }
  });
});
