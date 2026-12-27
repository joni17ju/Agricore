/**
 * The Manage screens (source checks; check:responsive measures them in the
 * browser): the menu is called Manage, no password is ever shown, the access
 * panel has its presets, groups and locked admin items, saving asks first and
 * the unsaved warning stays, and instructors only see what they may use.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

describe('Manage menu', () => {
  test('the admin menu group is "Manage" with instructors, students and all sections', () => {
    const layout = read('frontend/src/layouts/AdminLayout.jsx');
    assert.match(layout, /label: 'Manage',/);
    assert.doesNotMatch(layout, /label: 'People'/);
    assert.match(layout, /'\/admin\/students', label: 'Manage students'/);
    assert.match(read('frontend/src/routes/AppRouter.jsx'), /path="students" element=\{<ManageStudentsPage \/>\}/);
  });
});

describe('Manage instructors', () => {
  const page = read('frontend/src/pages/admin/ManageInstructorsPage.jsx');
  test('search, role and status filters, and pages', () => {
    assert.match(page, /<SearchInput/);
    assert.match(page, /label="Role"/);
    assert.match(page, /label="Status"/);
    assert.match(page, /<Pager /);
  });
  test('reset access sends an email; no temporary password is shown (only a new Add instructor account shows one, once)', () => {
    // The one use of a temporary password on this page is the answer of Add instructor.
    const withoutAdd = page.replace(/if \(result\.temporaryPassword\) setSecretResult\(result\);/, '');
    assert.doesNotMatch(withoutAdd, /temporaryPassword|Temporary password|Copy this now/);
    assert.match(page, /Send reset email/);
  });
  test('row actions: Manage access, Approve or Reject, Deactivate or Activate', () => {
    for (const text of ['Manage access', 'Approve', 'Reject', 'Deactivate', 'Activate', 'Reset access (email)']) assert.ok(page.includes(text), text);
  });
});

describe('Manage access panel', () => {
  const drawer = read('frontend/src/components/admin/ManageAccessDrawer.jsx');
  test('presets, Custom, the permission groups and the locked admin items', () => {
    assert.match(drawer, /key: 'custom', label: 'Custom'/);
    assert.match(drawer, /catalog\.groups\.map/);
    assert.match(drawer, /Admin only \(locked\)/);
    const perms = read('backend/utils/permissions.js');
    assert.ok(!perms.includes('Send reminders') && !perms.includes('students.remind'));
    for (const label of ['Standard instructor', 'Course editor', 'Read only', 'View lessons and modules', 'Edit lesson content', 'Create modules and lessons', 'Publish and unpublish', 'Reorder and archive', 'Edit mission content', 'View roster and progress', 'Approve or reject student requests', 'Export CSV', 'Manage section password', 'View dashboard analytics', 'View leaderboard']) {
      assert.ok(perms.includes(label), label);
    }
  });
  test('saving asks first and shows a toast; leaving with changes asks too', () => {
    assert.match(drawer, /Save access for \$\{name\}\?/);
    assert.match(drawer, /toast\.success\(`Access saved/);
    assert.match(drawer, /Leave without saving\?/);
    assert.match(drawer, /beforeunload/);
  });
});

describe('Manage students', () => {
  const page = read('frontend/src/pages/admin/ManageStudentsPage.jsx');
  test('filters: section, status, school year; progress bar and average score', () => {
    for (const text of ['label="Section"', 'label="Status"', 'label="Batch"', '<ProgressBar', 'Average score']) assert.ok(page.includes(text), text);
  });
  test('actions with confirmations; remove needs the email typed; bulk approve, reject and move', () => {
    for (const text of ['Move to section', 'Send password reset email', 'Remove student', 'to confirm', "bulkStudents('move'", "setConfirm({ kind: 'bulk-approve' })", "setConfirm({ kind: 'bulk-reject' })", 'stay with them']) {
      assert.ok(page.includes(text), text);
    }
  });
});

describe('instructors see only what they may use', () => {
  test('the menu and the editor buttons follow the permissions', () => {
    const layout = read('frontend/src/layouts/InstructorLayout.jsx');
    for (const key of ['content.view', 'students.view', 'students.approve', 'reports.leaderboard']) assert.ok(layout.includes(`can(user, '${key}')`), key);
    const editor = read('frontend/src/pages/instructor/LessonEditorPage.jsx');
    assert.match(editor, /can\(user, 'content\.edit'\)/);
    assert.match(editor, /can\(user, 'content\.publish'\)/);
  });
});
