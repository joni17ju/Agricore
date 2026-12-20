/**
 * The StepEditor in the browser: steps and navigation (Back, Next, clicking
 * a finished step), a draft kept after each step, the keyboard gallery,
 * changing the practice type with a confirmation, friendly checks before
 * Done, the live preview built from the student component, the locks for
 * each permission, and pictures (description required, upload, remove).
 * Skipped without Chrome.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { CHROME, FRONTEND, openPage } from './browserPage.js';

const SRC = FRONTEND.replace(/\\/g, '/') + '/src';
const SOURCE = `import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import StepEditor from '${SRC}/components/instructor/stepEditor/StepEditor.jsx';
import { newCard, newGame } from '${SRC}/constants/fourAGames.js';
window.calls = { autosave: 0, done: 0, uploads: 0 };
function filledChoice() {
  const c = newCard('choice');
  return { ...c, id: 'q1', prompt: 'Which insect eats aphids?', options: [{ id: 'o1', text: 'Ladybird' }, { id: 'o2', text: 'Stem borer' }], correctOptionId: 'o1', explanation: 'Ladybirds eat aphids.' };
}
function Harness({ setup }) {
  const [stage, setStage] = useState(() => (setup.type ? { contentBody: '<p>x</p>', game: newGame('activity', setup.type), questions: setup.empty ? [newCard(setup.type)] : [filledChoice()] } : { contentBody: '<p>x</p>', questions: [] }));
  window.stage = stage;
  return (
    <div className="step-editor-wrap">
      <StepEditor stageKey="activity" stage={stage} onChange={(p) => setStage((s) => ({ ...s, ...p }))} lessonTitle="World Population and Food Supply"
        canGames={setup.canGames !== false} canContent={setup.canContent !== false}
        save={{ status: 'dirty', at: null }} onAutosave={() => { window.calls.autosave += 1; }} onDone={async () => { window.calls.done += 1; }}
        pictures={{ upload: async () => { window.calls.uploads += 1; return { pictureId: 'd'.repeat(24), width: 400, height: 300 }; }, figures: [], assets: {} }} />
    </div>
  );
}
const root = createRoot(document.getElementById('root'));
window.show = (setup) => root.render(<Harness key={JSON.stringify(setup)} setup={setup} />);
`;
const SHEETS = ['styles/tokens.css', 'styles/base.css', 'components/common/common.css', 'components/common/lesson/four-a-steps.css', 'components/common/lesson/question-kinds.css', 'components/common/lesson/game-parts.css', 'components/common/lesson/question-image.css', 'components/instructor/stepEditor/stepEditor.css'];
const pause = (ms = 150) => new Promise((r) => setTimeout(r, ms));
const text = (tab, selector) => tab.$eval(selector, (n) => n.textContent);
const clickText = (tab, selector, words) => tab.evaluate((s, w) => [...document.querySelectorAll(s)].find((n) => n.textContent.includes(w))?.click(), selector, words);

describe('StepEditor', { skip: !CHROME && 'Chrome not found' }, () => {
  let page;
  let png;
  before(async () => {
    page = await openPage('step-editor', SOURCE, SHEETS);
    png = path.join(os.tmpdir(), `agricore-pic-${process.pid}.png`);
    // A 1 by 1 PNG (test data, deleted after).
    fs.writeFileSync(png, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
  });
  after(async () => { await page?.browser.close(); fs.rmSync(png, { force: true }); });

  test('a new section starts at step 1; the gallery works with the keyboard; Next keeps a draft', async () => {
    const tab = await page.tab({ width: 1366 });
    await tab.evaluate(() => window.show({}));
    await pause();
    assert.match(await text(tab, '.se-eyebrow'), /^Activity, World Population and Food Supply$/);
    assert.equal(await tab.$eval('.se-step.is-current .se-step__label', (n) => n.textContent), 'Choose a practice type');
    assert.equal(await tab.$eval('.se-actions .btn--primary', (n) => n.disabled), true, 'Next waits for a practice type');
    assert.equal(await tab.$$eval('.se-type', (n) => n.length), 7);
    await tab.focus('.se-type');
    await tab.keyboard.press('ArrowRight');
    await pause();
    assert.equal(await tab.$eval('.se-type[aria-checked="true"]', (n) => n.dataset.type), 'choice');
    assert.equal(await tab.evaluate(() => document.activeElement.dataset.type), 'choice');
    await tab.type('.se-search input', 'steps');
    assert.deepEqual(await tab.$$eval('.se-type', (n) => n.map((x) => x.dataset.type)), ['order']);
    await tab.evaluate(() => { const i = document.querySelector('.se-search input'); i.value = ''; });
    await clickText(tab, '.se-actions button', 'Next');
    await pause();
    assert.equal(await tab.$eval('.se-step.is-current .se-step__label', (n) => n.textContent), 'Add your questions');
    assert.equal(await tab.evaluate(() => window.calls.autosave), 1, 'a draft is kept after the step');
    assert.ok(await tab.$('.se-step.is-done .se-step__dot svg'), 'the finished step shows a check');
    await tab.click('.se-step.is-done .se-step__button');
    await pause();
    assert.equal(await tab.$eval('.se-step.is-current .se-step__label', (n) => n.textContent), 'Choose a practice type', 'a finished step can be clicked to go back');
    await tab.close();
  });

  test('a section with a type opens at step 2; the live preview is the student card', async () => {
    const tab = await page.tab({ width: 1366 });
    await tab.evaluate(() => window.show({ type: 'choice' }));
    await pause();
    assert.equal(await tab.$eval('.se-step.is-current .se-step__label', (n) => n.textContent), 'Add your questions');
    assert.match(await text(tab, '.se-current'), /Practice type: Multiple choice/);
    assert.match(await text(tab, '.se-count'), /1 question/);
    assert.match(await text(tab, '.se-preview .four-a-card'), /Which insect eats aphids\?/);
    await tab.click('.se-item textarea');
    await tab.keyboard.type(' Look closely.');
    await pause();
    assert.match(await text(tab, '.se-preview .four-a-card'), /Look closely\./, 'the preview follows the typing');
    await clickText(tab, '.se-add', 'Add question');
    await pause();
    assert.match(await text(tab, '.se-count'), /2 questions/);
    await tab.click('.se-item:nth-of-type(2) .se-tool[aria-label^="Move question 2 up"]');
    await pause();
    assert.equal(await tab.evaluate(() => window.stage.questions[1].id), 'q1', 'arrow buttons reorder');
    await tab.close();
  });

  test('friendly checks show under the fields; an unfinished section cannot be finished', async () => {
    const tab = await page.tab({ width: 360 });
    await tab.evaluate(() => window.show({ type: 'match', empty: true }));
    await pause();
    await clickText(tab, '.se-actions button', 'Next');
    await pause();
    assert.match(await text(tab, '.se-problems'), /Before you press Done, fix these/);
    assert.match(await text(tab, '.se-problems'), /Fill in both sides of every pair/);
    assert.equal(await tab.$eval('.se-actions .btn--primary', (n) => n.disabled), true, 'Done waits');
    await clickText(tab, '.se-problems button', 'Go to Add your questions');
    await pause();
    assert.ok((await tab.$$eval('.se-item .se-error, .se-item .field__error', (n) => n.map((x) => x.textContent))).some((t) => /Write the hint or reason/.test(t)), 'messages sit under their field');
    assert.match(await text(tab, '.se-stepper__compact'), /Step 2 of 3/, 'phones show Step 2 of 3');
    assert.equal(await tab.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0);
    await tab.close();
  });

  test('changing the practice type asks first, keeps what fits and removes nothing without a yes', async () => {
    const tab = await page.tab({ width: 1366 });
    await tab.evaluate(() => window.show({ type: 'choice' }));
    await pause();
    await clickText(tab, '.se-current button', 'Change practice type');
    await pause();
    await tab.click('.se-type[data-type="match"]');
    await pause();
    assert.match(await text(tab, '.modal, [role="dialog"]'), /does not fit and will be removed/);
    await clickText(tab, '[role="dialog"] button', 'Cancel');
    await pause();
    assert.equal(await tab.evaluate(() => window.stage.game.gameType), 'choice', 'nothing changes without a yes');
    await tab.click('.se-type[data-type="blank"]');
    await pause();
    assert.match(await text(tab, '[role="dialog"]'), /Nothing is removed/);
    await clickText(tab, '[role="dialog"] button', 'Change the practice type');
    await pause();
    const stage = await tab.evaluate(() => window.stage);
    assert.equal(stage.game.gameType, 'blank');
    assert.equal(stage.questions[0].prompt, 'Which insect eats aphids?', 'the question was kept');
    await tab.close();
  });

  test('step 3: settings, read only XP, Try it preview, and Done', async () => {
    const tab = await page.tab({ width: 1366 });
    await tab.evaluate(() => window.show({ type: 'choice' }));
    await pause();
    await clickText(tab, '.se-actions button', 'Next');
    await pause();
    assert.match(await text(tab, '.se-xp'), /Worth 5 XP, set by the system\./);
    assert.equal(await tab.$$eval('.se-xp input', (n) => n.length), 0, 'XP cannot be changed');
    await clickText(tab, '.se-settings [role="radio"]', '3');
    assert.equal(await tab.evaluate(() => window.stage.game.settings.attempts), 3);
    await tab.click('.se-preview--full .four-a-option');
    await tab.click('.se-preview--full .four-a-check');
    await pause();
    assert.match(await text(tab, '.se-preview--full .four-a-feedback'), /Correct/, 'Try it checks on the page');
    await clickText(tab, '.se-actions button', 'Done');
    await pause();
    assert.equal(await tab.evaluate(() => window.calls.done), 1);
    await tab.close();
  });

  test('locks: lesson content only, practice types only', async () => {
    const tab = await page.tab({ width: 768 });
    await tab.evaluate(() => window.show({ type: 'choice', canGames: false }));
    await pause();
    assert.equal(await tab.$('.se-current button'), null, 'no Change practice type link without the permission');
    await tab.click('.se-step:first-child .se-step__button');
    await pause();
    assert.match(await text(tab, '.se-lock'), /Ask the program head for the permission to edit 4 A's practice types and settings\./);
    assert.equal(await tab.$eval('.se-type', (n) => n.getAttribute('aria-disabled')), 'true');
    await tab.click('.se-type[data-type="match"]');
    assert.equal(await tab.evaluate(() => window.stage.game.gameType), 'choice', 'a locked gallery picks nothing');
    await tab.evaluate(() => window.show({ type: 'choice', canContent: false }));
    await pause();
    assert.equal(await tab.$eval('.se-split__edit .se-fieldset', (n) => n.disabled), true);
    assert.match(await text(tab, '.se-lock'), /Ask the program head for the permission to edit lesson content\./);
    await tab.close();
  });

  test('pictures: a description is required, answer words are refused, then upload, then remove', async () => {
    const tab = await page.tab({ width: 1366 });
    await tab.evaluate(() => window.show({ type: 'choice' }));
    await pause();
    const input = await tab.$('.se-item .se-pic input[type=file]');
    await input.uploadFile(png);
    await pause();
    assert.match(await text(tab, '.se-pic--panel'), /Use your own photos or photos that are free to reuse, and add the credit\./);
    await clickText(tab, '.se-pic--panel button', 'Use picture');
    await pause();
    assert.match(await text(tab, '.se-pic--panel'), /Describe the picture in a few words/);
    assert.equal(await tab.evaluate(() => window.calls.uploads), 0, 'nothing is saved without a description');
    await tab.type('.se-pic--panel input[maxlength="200"]', 'This is the correct insect');
    await clickText(tab, '.se-pic--panel button', 'Use picture');
    await pause();
    assert.match(await text(tab, '.se-pic--panel'), /without giving the answer/);
    await tab.$eval('.se-pic--panel input[maxlength="200"]', (n) => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(n, ''); n.dispatchEvent(new Event('input', { bubbles: true })); });
    await tab.type('.se-pic--panel input[maxlength="200"]', 'A ladybird on a rice leaf');
    await clickText(tab, '.se-pic--panel button', 'Use picture');
    await pause(300);
    assert.equal(await tab.evaluate(() => window.calls.uploads), 1);
    const image = await tab.evaluate(() => window.stage.questions[0].image);
    assert.deepEqual(image, { pictureId: 'd'.repeat(24), width: 400, height: 300, alt: 'A ladybird on a rice leaf' });
    assert.ok(await tab.$('.se-pic--set .se-pic__thumb'), 'the drop area becomes a thumbnail');
    await tab.click('.se-pic--set .se-tool--danger');
    await pause();
    assert.equal(await tab.evaluate(() => window.stage.questions[0].image), undefined);
    await tab.close();
  });
});
