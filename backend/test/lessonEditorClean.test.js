/**
 * The clean lesson editor: no "What did you change?" panel (UI and API), an
 * automatic summary in the history, and one page with no sticky or floating
 * panel and no nested scroll area (check:responsive measures it in the browser).
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { autoLessonSummary } from '../utils/contentHistory.js';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const stage = (text) => ({ contentBody: `<p>${text}</p>`, questions: [] });
const lesson = (over = {}) => ({
  title: 'Pests', contentBody: '', contentFormat: 'four-a', theme: 'classic', mediaAssets: [],
  fourAs: { activity: stage('a'), analysis: stage('b'), abstraction: stage('c'), application: stage('d') },
  ...over,
});

describe('automatic version summary', () => {
  test('names the changed 4 A\'s sections', () => {
    const before = lesson();
    const after = lesson({ fourAs: { ...before.fourAs, activity: stage('a2'), abstraction: stage('c2') } });
    assert.equal(autoLessonSummary(before, after), 'Edited Activity and Abstraction');
    const three = lesson({ title: 'New', fourAs: { ...before.fourAs, analysis: stage('x'), application: stage('y') } });
    assert.equal(autoLessonSummary(before, three), 'Edited the title, Analysis and Application');
  });

  test('older lessons: the text, the theme and the pictures', () => {
    const before = { title: 'T', contentBody: '<p>1</p>', contentFormat: 'legacy', theme: 'classic', mediaAssets: [], fourAs: null };
    assert.equal(autoLessonSummary(before, { ...before, contentBody: '<p>2</p>', theme: 'meadow' }), 'Edited the lesson text and the theme');
    assert.equal(autoLessonSummary(null, before), 'First version');
  });
});

describe('no "What did you change?" panel', () => {
  test('the editor page and the lesson service ask for no note', () => {
    const page = read('frontend/src/pages/instructor/LessonEditorPage.jsx');
    assert.doesNotMatch(page, /ChangeNoteInput|changeNote|What did you change/);
    assert.doesNotMatch(read('frontend/src/services/lessonService.js'), /changeNote/);
  });

  test('the lesson save and publish routes no longer read a note', () => {
    const controller = read('backend/controllers/lesson.controller.js');
    const update = controller.slice(controller.indexOf('export async function updateLesson'), controller.indexOf('export async function reorderLessons'));
    const publish = controller.slice(controller.indexOf('export async function publishFourADraft'), controller.indexOf('export async function answerFourAInteraction'));
    assert.doesNotMatch(update, /changeNote/);
    assert.doesNotMatch(publish, /changeNote/);
  });

  test('old notes stay readable in the history drawer', () => {
    assert.match(read('frontend/src/components/history/HistoryDrawer.jsx'), /v\.changeNote && <span className="history-list__note">/);
  });
});

describe('one clean page', () => {
  test('no sticky footer, no side preview, no full screen overlay in the editor', () => {
    const page = read('frontend/src/pages/instructor/LessonEditorPage.jsx');
    assert.doesNotMatch(page, /workspace-footer|LessonLivePreview|lesson-split|fullscreenContext/);
    assert.match(page, /allowFullscreen=\{false\}/);
    assert.match(page, /<MoreMenu items=\{menuItems\} \/>/);
    assert.match(page, /label: 'Discard changes'.*onClick: \(\) => setConfirmDiscard\(true\)/);
    assert.match(page, /useLeaveWarning\(isDirty \|\| missionDirty\)/, 'the unsaved changes warning stays');
  });

  test('the page styles have nothing sticky or fixed and no scroll box except the phone button row', () => {
    const css = read('frontend/src/components/instructor/docEditor.css');
    assert.doesNotMatch(css, /position:\s*(sticky|fixed)/);
    assert.doesNotMatch(css, /overflow(-y)?:\s*(auto|scroll)/);
    assert.equal((css.match(/overflow-x:\s*auto/g) ?? []).length, 1, 'only the phone button row scrolls sideways');
    assert.match(css, /\.doc-page \.rte__surface \{[^}]*overflow: visible/);
  });
});
