/**
 * The merged game screens: Points and rules shows the same XP numbers as the server,
 * the old Game settings address still leads somewhere, and every level setting is still
 * offered (the browser test in adminUi.test.js changes each one and checks the saved fields).
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LESSON_STEP_XP, LESSON_XP_CAP } from '../utils/lessonXp.js';
import { GAME_SETTING_KEYS } from '../constants/gameSettings.js';

const FRONTEND = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../frontend/src');
const read = (file) => fs.readFileSync(path.join(FRONTEND, file), 'utf8');

describe('the merged game screens', () => {
  test('Points and rules uses the server XP numbers (5, 10, 5, 10, bonus 10, cap 40)', () => {
    const src = read('components/instructor/CourseContentTabs.jsx');
    const steps = src.match(/LESSON_STEP_XP = Object\.freeze\((\{[^}]+\})\)/)[1];
    const parsed = Object.fromEntries([...steps.matchAll(/(\w+): (\d+)/g)].map((m) => [m[1], Number(m[2])]));
    assert.deepEqual(parsed, { ...LESSON_STEP_XP });
    assert.equal(Number(src.match(/LESSON_XP_CAP = (\d+)/)[1]), LESSON_XP_CAP);
    assert.deepEqual({ ...LESSON_STEP_XP }, { activity: 5, analysis: 10, abstraction: 5, application: 10, bonus: 10 });
    assert.equal(LESSON_XP_CAP, 40);
  });

  test('Game settings left the sidebar; its old address opens Course Content, Missions', () => {
    assert.ok(!read('layouts/AdminLayout.jsx').includes('/admin/game-settings'));
    assert.match(read('routes/AppRouter.jsx'), /path="game-settings" element=\{<Navigate to="\/admin\/course-content\?tab=missions" replace \/>\}/);
    assert.ok(!fs.existsSync(path.join(FRONTEND, 'pages/instructor/GameSettingsPage.jsx')));
  });

  test('every level setting from the audit is still offered, with the same keys and API', () => {
    assert.deepEqual([...GAME_SETTING_KEYS], ['passMark', 'timePerSpecimenSeconds', 'maxTries', 'published']);
    const form = read('components/settings/LevelSettingsForm.jsx');
    assert.match(form, /level\.keys\.map\(\(key\) =>/, 'one control for every key the level offers');
    assert.match(form, /saveLevelSettings\(level\.missionId, sectionId, values\)/);
    assert.match(read('services/gameSettingsService.js'), /api\.put\(`\/game-settings\/\$\{missionId\}`, \{ sectionId, values \}\)/);
    assert.match(read('components/instructor/CourseContentTabs.jsx'), /<LevelSettingsForm level=\{level\} sectionId=\{settings\.sectionId\}/);
  });
});
