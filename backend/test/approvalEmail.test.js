/**
 * The "your account is approved" email. The provider is replaced by a fake,
 * so nothing is ever sent. Runs on an in-memory MongoDB only (helpers.js).
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import { seedFixture, startTestServer } from './helpers.js';
import { approvalEmailSettings, approvalEmailsIdle, isDeliverableAddress } from '../utils/approvalEmail.js';
import { APPROVAL_PREHEADER, APPROVAL_SUBJECT, approvalEmail, loginUrlFor } from '../mail/approvalEmail.js';
import { DEFAULT_SITE_URL, siteUrlFrom } from '../mail/layout.js';

let ctx;
let fx;
let sent;
let logs;
let teachToken;
const original = { ...approvalEmailSettings };

before(async () => {
  ctx = await startTestServer();
});
after(async () => {
  Object.assign(approvalEmailSettings, original);
  await ctx?.stop();
});
beforeEach(async () => {
  await approvalEmailsIdle();
  await Promise.all(Object.values(ctx.models).filter((m) => m?.deleteMany).map((m) => m.deleteMany({})));
  fx = await seedFixture(ctx);
  teachToken = ctx.issueToken(fx.teachA);
  sent = [];
  logs = [];
  Object.assign(approvalEmailSettings, {
    transport: async (mail) => {
      sent.push({ ...mail, at: Date.now() });
      return { messageId: 'fake' };
    },
    isConfigured: () => true,
    retryDelayMs: 5,
    gapMs: 5,
    log: (line) => logs.push(line),
  });
});

let counter = 0;
const pending = (extra = {}) => {
  counter += 1;
  return ctx.models.User.create({
    role: 'student',
    firstName: 'Rosa',
    lastName: `Lim${counter}`,
    email: `rosa.lim${counter}@dorsu.edu.ph`,
    passwordHash: 'x',
    schoolId: `2025-${String(2000 + counter)}`,
    sectionId: fx.sectionA._id,
    status: 'pending',
    ...extra,
  });
};
const approve = (id) => ctx.call('POST', `/account-requests/${id}/approve`, { token: teachToken });
const saved = (id) => ctx.models.User.findById(id).lean();

describe('when the approval email is sent', () => {
  test('once, when a pending student is approved; the content names them, the section and the instructor', async () => {
    const student = await pending();
    const r = await approve(student._id);
    assert.equal(r.status, 200);
    await approvalEmailsIdle();
    assert.equal(sent.length, 1);
    const [mail] = sent;
    assert.equal(mail.to, student.email);
    assert.equal(mail.fromName, 'AgriCore');
    assert.equal(mail.subject, APPROVAL_SUBJECT);
    assert.ok(mail.html.includes('Welcome to AgriCore, Rosa!'));
    assert.ok(mail.html.includes('Test A'));
    assert.ok(mail.html.includes('Prof. TeachA Tester'));
    assert.ok(mail.text.includes('Prof. TeachA Tester approved your request to join Test A for Principles of Crop Protection I.'));
    const user = await saved(student._id);
    assert.equal(user.status, 'active');
    assert.equal(user.approvalEmailStatus, 'sent');
    assert.ok(user.approvalEmailSentAt instanceof Date);
    // The in-app notification is still there.
    assert.equal(await ctx.models.Notification.countDocuments({ userId: student._id, type: 'account-approved' }), 1);
  });

  test('not again on later saves, a second approve, or deactivating and reactivating', async () => {
    const student = await pending();
    await approve(student._id);
    await approvalEmailsIdle();
    assert.equal(sent.length, 1);
    assert.equal((await approve(student._id)).status, 404, 'no longer a request');
    await ctx.call('PATCH', `/users/${student._id}`, { token: teachToken, body: { firstName: 'Rosie' } });
    await ctx.call('PATCH', `/users/${student._id}`, { token: teachToken, body: { status: 'active' } });
    await ctx.call('PATCH', `/users/${student._id}`, { token: teachToken, body: { status: 'inactive' } });
    await ctx.call('PATCH', `/users/${student._id}`, { token: teachToken, body: { status: 'active' } });
    await ctx.call('POST', '/auth/login', { body: { identifier: student.email, password: 'whatever1' } });
    await approvalEmailsIdle();
    assert.equal(sent.length, 1);
  });

  test('reactivating an old inactive student sends nothing', async () => {
    const student = await pending({ status: 'inactive' });
    await ctx.call('PATCH', `/users/${student._id}`, { token: teachToken, body: { status: 'active' } });
    await approvalEmailsIdle();
    assert.equal(sent.length, 0);
  });

  test('approving through the user edit route (pending to active) sends it once', async () => {
    const student = await pending();
    const r = await ctx.call('PATCH', `/users/${student._id}`, { token: teachToken, body: { status: 'active' } });
    assert.equal(r.status, 200);
    await approvalEmailsIdle();
    assert.equal(sent.length, 1);
    assert.equal((await saved(student._id)).approvalEmailStatus, 'sent');
  });

  test('not for seed or demo accounts, or addresses that cannot be real', async () => {
    const seedStudent = await pending({ isSeedData: true });
    const fake = await pending({ email: 'someone@example.com' });
    const testDomain = await pending({ email: 'someone@school.test' });
    for (const s of [seedStudent, fake, testDomain]) assert.equal((await approve(s._id)).status, 200);
    await approvalEmailsIdle();
    assert.equal(sent.length, 0);
    for (const s of [seedStudent, fake, testDomain]) assert.equal((await saved(s._id)).approvalEmailStatus, null);
    assert.equal(isDeliverableAddress('maria@dorsu.edu.ph'), true);
    for (const bad of ['a@example.org', 'a@mail.example.net', 'a@x.invalid', 'a@localhost', 'not-an-email', '']) assert.equal(isDeliverableAddress(bad), false, bad);
  });

  test('a provider failure never blocks the approval: one retry, then "failed", and the log has no address', async () => {
    let tries = 0;
    approvalEmailSettings.transport = async () => {
      tries += 1;
      throw Object.assign(new Error('The email could not be sent. Please try again shortly.'), { status: 502 });
    };
    const student = await pending();
    const r = await approve(student._id);
    assert.equal(r.status, 200);
    assert.equal(r.body.approved, true);
    await approvalEmailsIdle();
    assert.equal(tries, 2, 'tried, then retried once');
    const user = await saved(student._id);
    assert.equal(user.status, 'active', 'still approved');
    assert.equal(user.approvalEmailStatus, 'failed');
    assert.equal(user.approvalEmailSentAt, null);
    assert.equal(logs.length, 2);
    assert.ok(logs.every((line) => !line.includes(student.email) && !line.includes('@')), logs.join('\n'));
    // A failed one is not tried again later.
    await ctx.call('PATCH', `/users/${student._id}`, { token: teachToken, body: { firstName: 'Rosie' } });
    await approvalEmailsIdle();
    assert.equal(tries, 2);
  });

  test('the approval answers at once, before the email goes out', async () => {
    let release;
    approvalEmailSettings.transport = () => new Promise((resolve) => { release = resolve; });
    const student = await pending();
    const r = await approve(student._id);
    assert.equal(r.status, 200);
    assert.equal((await saved(student._id)).status, 'active');
    // The provider is still "sending" here: the answer did not wait for it.
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.equal((await saved(student._id)).approvalEmailStatus, 'sending');
    release({ messageId: 'late' });
    await approvalEmailsIdle();
    assert.equal((await saved(student._id)).approvalEmailStatus, 'sent');
  });

  test('"Approve all" sends one email per student, one at a time', async () => {
    let busy = 0;
    let overlap = false;
    approvalEmailSettings.transport = async (mail) => {
      busy += 1;
      if (busy > 1) overlap = true;
      await new Promise((resolve) => setTimeout(resolve, 15));
      sent.push(mail);
      busy -= 1;
    };
    const students = [await pending(), await pending(), await pending()];
    const other = await pending({ sectionId: fx.sectionB._id });
    const r = await ctx.call('POST', '/account-requests/approve-all', { token: teachToken, body: { sectionId: String(fx.sectionA._id) } });
    assert.equal(r.body.approved, 3);
    await approvalEmailsIdle();
    assert.equal(sent.length, 3);
    assert.deepEqual(sent.map((m) => m.to).sort(), students.map((s) => s.email).sort());
    assert.equal(overlap, false, 'never two at once');
    assert.equal((await saved(other._id)).approvalEmailStatus, null, 'other sections untouched');
  });

  test('nothing is sent and nothing breaks when email is not set up', async () => {
    approvalEmailSettings.isConfigured = () => false;
    const student = await pending();
    assert.equal((await approve(student._id)).status, 200);
    await approvalEmailsIdle();
    assert.equal(sent.length, 0);
    assert.equal((await saved(student._id)).status, 'active');
  });
});

describe('the approval email itself', () => {
  const SITE = 'https://agricore.example.org';
  const mail = approvalEmail({ firstName: 'Rosa', instructorName: 'Prof. Ana Reyes', sectionName: 'BSA 1-A', siteUrl: SITE });

  test('subject, preheader, heading, steps, button and footer', () => {
    assert.equal(mail.subject, "You're in! Your AgriCore account is approved");
    assert.ok(mail.html.includes(APPROVAL_PREHEADER));
    for (const text of [
      'Welcome to AgriCore, Rosa!',
      'Prof. Ana Reyes</strong> approved your request to join <strong>BSA 1-A</strong> for Principles of Crop Protection I.',
      'What to do next',
      'Log in with your school email and the password you created.',
      'Open Module 1 and start your first mission.',
      'Earn XP, badges and climb your section leaderboard.',
      'Log in to AgriCore',
      'Davao Oriental State University · BS Agriculture · Principles of Crop Protection I',
      'You received this email because you asked to join a section on AgriCore. If this was not you, you can ignore this email.',
    ]) assert.ok(mail.html.includes(text), text);
  });

  test('the link uses the frontend address setting, with the live site as the fallback', () => {
    assert.ok(mail.html.includes(`href="${SITE}/login"`));
    assert.ok(mail.text.includes(`${SITE}/login`));
    assert.equal(siteUrlFrom({ PUBLIC_APP_URL: 'https://app.example.org/some/path' }), 'https://app.example.org');
    assert.equal(siteUrlFrom({ CORS_ORIGINS: 'http://localhost:5173,https://agricore-web.vercel.app' }), 'https://agricore-web.vercel.app');
    assert.equal(siteUrlFrom({ PUBLIC_APP_URL: 'http://localhost:5173' }), DEFAULT_SITE_URL, 'never a local http address');
    assert.equal(siteUrlFrom({}), 'https://agricore-web.vercel.app');
    assert.equal(loginUrlFor(siteUrlFrom({})), 'https://agricore-web.vercel.app/login');
  });

  test('names and the section name are escaped', () => {
    const evil = approvalEmail({
      firstName: '<img src=x onerror=alert(1)>',
      instructorName: 'Prof. <script>alert(1)</script>',
      sectionName: '"><a href="https://bad.example">BSA</a>',
      siteUrl: SITE,
    });
    assert.ok(!evil.html.includes('<img src=x'));
    assert.ok(!evil.html.includes('<script>'));
    assert.ok(!evil.html.includes('<a href="https://bad.example">'));
    assert.ok(evil.html.includes('&lt;img src=x onerror=alert(1)&gt;'));
    assert.ok(evil.html.includes('&quot;&gt;&lt;a href=&quot;https://bad.example&quot;&gt;BSA&lt;/a&gt;'));
  });

  test('email-safe HTML: lang, viewport, tables and inline styles, PNG logos with alt, width and height; under 100 KB', () => {
    const { html } = mail;
    assert.match(html, /<html lang="en"/);
    assert.match(html, /<meta name="viewport" content="width=device-width, initial-scale=1"/);
    assert.ok(!/<style|<script|<link|display:\s*(flex|grid)|@import|url\(/i.test(html), 'no style blocks, scripts, external CSS, flex or grid');
    const images = [...html.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]);
    assert.equal(images.length, 3, 'the AgriCore logo and the two school logos');
    for (const tag of images) {
      assert.match(tag, /alt="[^"]+"/);
      assert.match(tag, /width="\d+"/);
      assert.match(tag, /height="\d+"/);
      assert.match(tag, new RegExp(`src="${SITE}/images/email/[a-z-]+\\.png"`));
    }
    assert.ok(Buffer.byteLength(html, 'utf8') < 100 * 1024);
    // A real button: a table cell with a background colour and a link inside.
    assert.match(html, /<td align="center" bgcolor="#0f7a3a"[^>]*>\s*<a href="https:\/\/agricore\.example\.org\/login"/);
  });

  test('a plain text version; no secrets, codes, tracking or long dashes', () => {
    assert.ok(mail.text.length > 200);
    assert.ok(!/<[a-z]/i.test(mail.text), 'no HTML in the text version');
    for (const part of [mail.html, mail.text, mail.subject]) {
      assert.ok(!/[–—]/.test(part), 'no long dashes');
      assert.ok(!/password(hash)?\s*[:=]|\$2[aby]\$|api[-_]?key|BREVO/i.test(part), 'no secrets');
      assert.ok(!/\b\d{6}\b/.test(part), 'no codes');
    }
    assert.ok(!/width="1" height="1"|pixel|open\.gif|track/i.test(mail.html), 'no tracking images');
  });
});
