# Instructor sign up with an email code

Teachers no longer wait for the head's approval. They confirm their email with a
6-digit code and their account opens right away.

## The flow

1. On the register page the teacher picks "Instructor" and fills in their name, email,
   Instructor access code, password and "Your first section" (section name, section password twice).
2. The server makes an unconfirmed account (`status: pending`, `emailVerified: false`)
   and sends a 6-digit code to the email. No token is given; the account cannot use
   any protected route yet. No section is made yet.
3. The "Check your email" screen says "We sent a 6-digit code to j***@school.edu".
   It has six code boxes, a Verify button, a "Resend code" button with a countdown and
   a "Use a different email" link.
4. The right code turns the account on (`emailVerified: true`, `status: active`), makes
   the first section (open, with the section password they chose) and signs the teacher
   in. They land on the instructor dashboard with a short welcome message.

A teacher who signs in before typing the code sees the same screen with a
"Send a new code" button, but only after the right password. A wrong password shows
the usual "incorrect" message.

Registering again with the email of an account that never typed its code replaces
that account and sends a new code. Unconfirmed accounts (and any section of theirs
that never opened) are removed automatically 24 hours after they registered.

## Instructor access code

Instructor sign-up also requires the program's current 8-character access code.
Missing and incorrect values receive the same response. The code is compared
against a bcrypt hash in the singleton `instructorAccessCode` record. Only
instructors with Course access can create or rotate it at
`POST /api/users/instructor-access-code`; each successful response shows the new
plaintext once. The previous value stops working after rotation. Student
registration does not request or send this code.

Incorrect attempts are guarded by email and client IP using the login guard
limits. `DEMO_SKIP_LOGIN_LIMIT=true` skips this guard only for marked seed
instructor accounts. Access-code activity records include the actor and action,
never the plaintext or hash.

The setup script is idempotent and defaults to a dry run:

```bash
cd backend
npm run set-instructor-code
npm run set-instructor-code -- --apply
```

The setup script does not replace an existing code. Rotate an existing code
through the Course access protected API.

## Code rules (backend/utils/emailCode.js, shared with the password reset)

* 6 digits from a secure random generator, stored only as a SHA-256 hash, checked in
  constant time, never logged or sent back in an answer.
* Expires in 15 minutes. An expired code sends a new one when allowed:
  "That code has expired. We sent you a new one."
* 5 wrong tries and the code stops working ("That code is not correct.").
* A new code at most every 60 seconds and at most 3 codes in 15 minutes.
* Unknown emails get the same answers as real ones.
* With `NODE_ENV=development` and no email set up, the code is printed in the server
  log for local testing. Never set this on the live server.

## A section is open only when

it has a section password AND its instructor is active with a confirmed email.
A section with no instructor keeps the old rule (open when it has a password).

## Course content editing

Every instructor can manage their own sections, see their students and reports, and
preview lessons. Editing the shared course content (modules, lessons, missions,
themes) needs `canEditCourseContent` on the account:

* only `true` grants Course access; missing and `false` both mean no access;
* new teachers get `INSTRUCTOR_DEFAULT_CONTENT_EDIT` (default `false`);
* change it for one person: `npm run set-content-edit -- <email> true|false`.

Without it the server answers 403 "You can view this module. Ask an instructor with Course access for edit access."
and the app hides the editing controls and shows that note instead.

## Settings (backend/.env)

* `INSTRUCTOR_DEFAULT_CONTENT_EDIT`: `true` lets new teachers edit course content.
* `INSTRUCTOR_EMAIL_DOMAINS`: comma list of allowed email domains for teachers
  (empty means any). Students are not affected.
* `BREVO_API_KEY` and `MAIL_FROM_EMAIL`: needed to send codes. Without them teacher
  sign up answers 503 (except in development, where the code is logged).

## Moving existing accounts

```
cd backend
node scripts/install-instructor-verification.js                      # dry run
node scripts/install-instructor-verification.js --apply              # backup, then write
node scripts/install-instructor-verification.js                      # "Nothing to change."
node scripts/install-instructor-verification.js --restore backups/<file> --apply
```

Active instructors get `emailVerified: true`. The verification install does not
grant Course access. Pending
instructors get `emailVerified: false` and keep their password and first section
request; at their next login they see the code screen. Students are never touched.

`scripts/approve-instructor.js` still works for the school as a fallback.
