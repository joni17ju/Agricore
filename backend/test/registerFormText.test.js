// The register form helper texts: one line under the email for everyone, and the
// review line under Account type only for instructors. The old line is gone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const src = fs.readFileSync(path.join(ROOT, 'frontend/src/components/auth/RegisterForm.jsx'), 'utf8').replace(/\r\n/g, '\n');

test('the email field has the same verification hint in both modes', () => {
  assert.match(src, /hint="We'll send a verification code to this email\."/);
  assert.ok(!src.includes('We will send you a code'));
});

test('the review line shows only for instructors, right under Account type', () => {
  const line = 'After you verify your email, the program head will review your account.';
  assert.equal(src.split(line).length - 1, 1);
  const before = src.slice(src.indexOf('label="Account type"'), src.indexOf(line));
  assert.match(before, /\{isInstructor && \(\s*<p className="register-hint register-hint--type">/);
  assert.ok(!before.includes('TYPE_AREA_ID} className'), 'the line sits in the Account type field, before the type fields');
});

test('the old code line under Confirm password is gone', () => {
  assert.ok(!src.includes('We will send a 6 digit code to your email'));
  assert.ok(!src.includes('program head approves your account'));
});
