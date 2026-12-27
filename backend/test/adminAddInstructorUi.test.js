/** Add instructor, the screens: the header button, the dialog texts, the one-time password dialog, Resend invite and the set password page. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';

const read = (path) => readFileSync(new URL(`../../frontend/src/${path}`, import.meta.url), 'utf8');
const page = read('pages/admin/ManageInstructorsPage.jsx');
const dialog = read('components/admin/AddInstructorDialog.jsx');
const setPage = read('pages/auth/SetPasswordPage.jsx');
const WORD = ['wiz', 'ard'].join('');

describe('Add instructor screens', () => {
  test('the header has an Add instructor button that opens the dialog', () => {
    assert.match(page, /actions=\{<Button icon="user-plus" className="touch-44" onClick=\{\(\) => setAdding\(true\)\}>Add instructor<\/Button>\}/);
  });
  test('the dialog has the four fields, a switch that starts ON, Cancel and Create account', () => {
    for (const text of ['Full name', 'label="Email"', 'Permission preset', 'Send an invite email so they set their own password', 'Cancel', 'Create account']) assert.ok(dialog.includes(text), text);
    assert.match(dialog, /sendInvite: true/);
    assert.match(dialog, /standard: 'Can do everything/);
    assert.match(dialog, /readonly: 'Can only look/);
  });
  test('the password is shown once, with Copy and the safety line, and cleared when Done is pressed', () => {
    assert.ok(dialog.includes('Share this privately. It will not be shown again. The instructor must change it at first login.'));
    assert.match(dialog, /navigator\.clipboard\.writeText/);
    assert.match(page, /onDone=\{\(\) => setSecretResult\(null\)\}/);
    assert.match(dialog, /dismissible=\{false\}/);
  });
  test('an invite shows the toast, and Resend invite is only for accounts that have not set a password', () => {
    assert.match(page, /Invite sent to \$\{result\.account\.email\}/);
    assert.match(page, /label: 'Resend invite'.*hidden: isAdmin \|\| !p\.awaitingPassword/);
  });
  test('the set password page is public and posts the token and the new password', () => {
    assert.match(read('routes/AppRouter.jsx'), /path="\/set-password" element=\{<SetPasswordPage \/>\}/);
    assert.match(setPage, /acceptInvite\(token, form\.newPassword\)/);
  });
  test('no banned word and no long dashes in the new screens', () => {
    for (const text of [page, dialog, setPage]) {
      assert.ok(!text.toLowerCase().includes(WORD));
      assert.ok(!/[\u2013\u2014]/.test(text));
    }
  });
});
