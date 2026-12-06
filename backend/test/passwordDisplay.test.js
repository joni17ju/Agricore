/**
 * How a new password is shown under its field (frontend
 * utils/passwordDisplay.js and components/common/PasswordFeedback.jsx):
 * one hint, one strength word, at most one message in a fixed priority, a
 * server refusal in the same line, and no checklist any more. The rules
 * themselves are tested in passwordPolicy.test.js and are unchanged.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, test } from 'node:test';
import { PASSWORD_MESSAGES, validatePassword } from '../utils/passwordPolicy.js';
import { assertGoodPassword } from '../utils/passwordCheck.js';
import { PASSWORD_HINT_TEXT, firstProblemText, passwordStatus, serverPasswordText } from '../../frontend/src/utils/passwordDisplay.js';

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const FRONT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../frontend');
const hasFrontendModules = fs.existsSync(path.join(FRONT, 'node_modules/vite')) && fs.existsSync(path.join(FRONT, 'node_modules/react-dom'));

/**
 * The real PasswordFeedback component, rendered to HTML with react-dom/server
 * (its JSX compiled with Vite's own transform). The compiled copy is written
 * next to the original for its imports, and removed by done().
 */
async function loadPasswordFeedback() {
  const { transformWithOxc } = await import(pathToFileURL(path.join(FRONT, 'node_modules/vite/dist/node/index.js')).href);
  const dir = path.join(FRONT, 'src/components/common');
  const src = fs.readFileSync(path.join(dir, 'PasswordFeedback.jsx'), 'utf8').replace(/^import '\.\/passwordFeedback\.css';\r?$/m, '');
  const { code } = await transformWithOxc(src, 'PasswordFeedback.jsx', { lang: 'jsx', jsx: { runtime: 'automatic' } });
  const tmp = path.join(dir, `.render-check-${process.pid}.mjs`);
  fs.writeFileSync(tmp, code);
  try {
    const mod = await import(pathToFileURL(tmp).href);
    const { createElement } = await import(pathToFileURL(path.join(FRONT, 'node_modules/react/index.js')).href);
    const { renderToStaticMarkup } = await import(pathToFileURL(path.join(FRONT, 'node_modules/react-dom/server.node.js')).href);
    return { render: (props, name = 'default') => renderToStaticMarkup(createElement(mod[name], props)), done: () => fs.rmSync(tmp, { force: true }) };
  } catch (err) {
    fs.rmSync(tmp, { force: true });
    throw err;
  }
}
const PERSON = { firstName: 'Juan', lastName: 'Dela Cruz', email: 'juan.delacruz@dorsu.edu.ph', schoolId: '2023-0795' };
const message = (p, ctx = PERSON) => passwordStatus(p, ctx).message;

describe('the password area under a new-password field', () => {
  test('one hint in easy words', () => {
    assert.equal(PASSWORD_HINT_TEXT, 'Use 8 or more characters with letters and numbers.');
  });

  test('nothing while the field is empty: no strength word, no message', () => {
    const s = passwordStatus('', PERSON);
    assert.equal(s.typed, false);
    assert.equal(s.message, 'Use at least 8 characters.', 'the rule fails, but the component shows it only once something is typed');
    assert.equal(passwordStatus(undefined).typed, false);
  });

  test('only the first problem is shown, in this priority: length, letter, number, name or school ID, too easy', () => {
    assert.equal(message('ab1'), 'Use at least 8 characters.', 'short wins over everything');
    assert.equal(message('1'), 'Use at least 8 characters.', 'short and no letter: still only the length');
    assert.equal(message('12345678'), 'Add a letter.', 'no letter before "too easy"');
    assert.equal(message('sunflowers'), 'Add a number.');
    assert.equal(message('juandelacruz7'), "Don't use your name or school ID.");
    assert.equal(message('20230795ab'), "Don't use your name or school ID.", 'the school ID');
    for (const p of ['password1', 'abcd1234', 'qwerty123']) assert.equal(message(p), 'Choose a harder password to guess.', p);
    assert.equal(message('farmer2026'), '', 'nothing when the password is fine');
    // Never a list: one sentence, even when several rules fail.
    for (const p of ['a', '!!!!!!!!', 'juan', '11111111', 'Juan2023-0795']) assert.doesNotMatch(message(p), /\.\s+\S/, p);
    assert.equal(firstProblemText(['common', 'personal', 'number', 'letter', 'short']), 'Use at least 8 characters.');
    assert.equal(firstProblemText(['common', 'personal']), "Don't use your name or school ID.");
    assert.equal(firstProblemText([]), '');
  });

  test('the strength word: Weak when a rule fails, then the policy\'s own Okay or Strong', () => {
    const word = (p) => passwordStatus(p, PERSON).word;
    assert.equal(word('jjjjjj'), 'Weak');
    assert.equal(word('password1'), 'Weak');
    assert.equal(word('farmer2026'), 'Okay');
    assert.equal(word('sunflower88'), 'Okay');
    assert.equal(word('Green-Field7x'), 'Strong', 'a 13 character mix');
    assert.equal(word('Tanim-Palay-26'), 'Strong', 'a 14 character mix');
    for (const p of ['farmer2026', 'Green-Field7x']) assert.equal(passwordStatus(p, PERSON).ok, validatePassword(p, PERSON).ok, 'same rules as the server');
  });

  test('a server refusal shows in the same line, as one message in the same words', () => {
    const refusal = (p) => {
      try {
        assertGoodPassword(p, PERSON);
      } catch (err) {
        return err;
      }
      return null;
    };
    for (const p of ['11111111', 'password1', 'juandelacruz7', 'short1']) {
      const err = refusal(p);
      assert.equal(err.code, 'weak_password', p);
      // The forms pass either the message or the problems joined; both read as the same single line.
      assert.equal(serverPasswordText(err.message), message(p), p);
      assert.equal(serverPasswordText(err.problems.join(' ')), message(p), p);
    }
    assert.equal(serverPasswordText(`${PASSWORD_MESSAGES.number} ${PASSWORD_MESSAGES.repeated}`), 'Add a number.');
    assert.equal(serverPasswordText('Something else went wrong.'), 'Something else went wrong.', 'any other message as it is');
    assert.equal(serverPasswordText(''), '');
  });

  test('the strength area takes no space when the field is empty: collapsed, hidden from screen readers and the tab order; open after typing', { skip: !hasFrontendModules && 'no frontend node_modules' }, async () => {
    const { render, done } = await loadPasswordFeedback();
    try {
      const empty = render({ id: 'pw', password: '' });
      const collapses = [...empty.matchAll(/<div class="pw-collapse ?((?:is-open)?)"([^>]*)>/g)];
      assert.equal(collapses.length, 2, 'the bar area and, inside it, the message line');
      for (const [, cls, attrs] of collapses) {
        assert.ok(!cls.includes('is-open'), 'closed: grid row 0fr, no height');
        assert.match(attrs, /aria-hidden="true"/, 'hidden from screen readers');
        assert.match(attrs, /inert=""/, 'out of the tab order');
      }
      assert.match(empty, /Use 8 or more characters with letters and numbers\./, 'the hint is always there');
      assert.match(empty, /<span class="visually-hidden" aria-live="polite"><\/span>/, 'the live region is there before anything is typed');
      const typed = render({ id: 'pw', password: 'jjjjjj' });
      const [outer] = [...typed.matchAll(/<div class="pw-collapse ?((?:is-open)?)"([^>]*)>/g)];
      assert.equal(outer[1], 'is-open', 'open after typing');
      assert.doesNotMatch(outer[2], /aria-hidden|inert/);
      assert.match(typed, /aria-label="Password strength: Weak"/);
      assert.match(typed, /aria-live="polite">Password strength: Weak\.<\/span>/, 'announced');
      // A server refusal opens the message line too.
      const refused = render({ id: 'pw', password: 'Green-Field7x', serverError: PASSWORD_MESSAGES.number });
      assert.equal([...refused.matchAll(/class="pw-collapse is-open"/g)].length, 2);
      assert.match(refused, /<p class="pw-feedback__problem">Add a number\.<\/p>/);
      // The confirm message collapses the same way.
      assert.match(render({ id: 'c', password: 'a', confirm: 'b' }, 'PasswordMatch'), /class="pw-collapse " aria-hidden="true" inert=""/, 'nothing shown before the field is left');
    } finally {
      done();
    }
    const css = read('../../frontend/src/components/common/passwordFeedback.css');
    assert.match(css, /\.pw-collapse \{[^}]*grid-template-rows: 0fr;[^}]*transition: grid-template-rows 180ms/);
    assert.match(css, /\.pw-collapse\.is-open \{ grid-template-rows: 1fr; \}/);
    assert.match(css, /\.pw-collapse__inner \{[^}]*min-height: 0;[^}]*overflow: hidden;/);
    assert.match(css, /prefers-reduced-motion[\s\S]*\.pw-collapse \{ transition: none; \}|\.pw-meter__fill, \.pw-collapse \{ transition: none; \}/, 'no animation under reduced motion');
    // No reserved empty line: the parts outside the collapse, and the message lines, hold no fixed height or gap.
    for (const rule of css.match(/\.pw-feedback__problem[^{]*\{[^}]*\}|\.pw-match[^{]*\{[^}]*\}|\.pw-feedback \{[^}]*\}/g)) assert.doesNotMatch(rule, /min-height|gap:/, `no reserved empty line: ${rule}`);
  });

  test('the old checklist and the separate "Strength" label no longer render', () => {
    const jsx = read('../../frontend/src/components/common/PasswordFeedback.jsx');
    const css = read('../../frontend/src/components/common/passwordFeedback.css');
    for (const old of ['pw-checks', '8 or more characters\'', 'A letter', 'A number', 'Not too common or easy to guess', 'Not your name or school ID', 'Strength: ', 'pw-meter__bars', 'Passwords do not match yet']) {
      assert.ok(!jsx.includes(old), `no "${old}" in PasswordFeedback.jsx`);
    }
    assert.ok(!css.includes('.pw-checks'), 'no checklist styles');
    assert.match(jsx, /PASSWORD_HINT_TEXT/);
    assert.match(jsx, /aria-live="polite"/, 'the strength word is read out politely');
    assert.match(jsx, /role="img" aria-label=\{/, 'the bar has a text alternative');
    assert.match(jsx, /Passwords don't match\./);
  });
});
