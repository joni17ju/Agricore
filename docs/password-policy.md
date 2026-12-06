# Password policy

Simple, friendly rules, the same everywhere a password is set. They live in
one shared module, `utils/passwordPolicy.js`, with the weak-password list in
`utils/weakPasswords.js`. Identical copies are in `backend/utils/` and
`frontend/src/utils/`, and a test compares them, so a form never says OK for a
password the server refuses.

## The rules

- 8 to 64 characters. Spaces are fine, so passphrases work. A password is
  never longer than 72 bytes, the most bcrypt uses, so nothing is cut off
  silently.
- At least one letter and at least one number.
- Not obviously weak:
  - one character repeated ("jjjjjjjj");
  - a simple run ("12345678", "abcdefgh", "qwertyui", "abcd1234");
  - a password from the short common list ("password1", "qwerty123",
    "admin123", "agricore123", and similar), compared without case or spaces;
  - "agricore" or "dorsu" on their own.
- Not the person's own name, email name, username or school ID. Words of 4 or
  more characters count anywhere inside the password; a 3-letter name only as
  a whole word, so "banana2026" is fine for Ana.

There is no uppercase or symbol requirement and no forced password changes.

## Where passwords are set

| Place | Server route | Checked |
|---|---|---|
| Registration | `POST /api/auth/register` | all rules |
| Password reset (email code) | `POST /api/auth/reset-password` | all rules, with the account's name and school ID |
| Change password (student and instructor settings) | `PATCH /api/auth/change-password` | all rules |
| New instructor (school script) | `scripts/create-instructor.js` | all rules, plus the section password rules for their first section |
| Instructor Add Student | `POST /api/users` | removed: answers 410 (students join with a section password, see `section-passwords.md`) |
| Instructor roster (Deactivate, Reactivate) | `PATCH /api/users/:id` | cannot set a password; the roster Edit was removed, so an instructor changing a student's name, email or section gets 403 (`student_edit_removed`) |
| `scripts/set-passwords.js` (demo accounts) | — | warns when a password breaks the rules |
| `scripts/seed.js` | — | unchanged (never run on the live data) |

A refused password is a `400` with `code: "weak_password"`, a plain-language
`message`, and every problem listed in `problems`:

- "Use at least 8 characters."
- "Use at most 64 characters."
- "Add at least one letter."
- "Add at least one number."
- "Do not repeat the same character over and over."
- "Avoid simple runs like 1234 or abcd."
- "That password is too common. Try another one."
- "Do not use your name, email or school ID in your password."

Passwords are never logged or echoed. They are still hashed with bcryptjs.

## Existing accounts

Nothing changes for them: a weak old password still signs in. At a successful
sign-in, the only moment the password is known, the server stores one boolean,
`passwordIsWeak`. The settings page then shows a dismissible "Make your
password stronger" tip. Changing or resetting the password clears it.

## On screen

Under each new-password field (registration, reset, change password, Add
Student) the forms show:

- the hint "Use at least 8 characters with letters and numbers.";
- a three-step strength bar labelled Weak, Okay or Strong;
- a checklist that ticks: 8 or more characters, a letter, a number, not too
  common or easy to guess, not your name or school ID;
- a show/hide eye button;
- "Passwords match" under the confirm field.

The submit button stays disabled until the rules pass. A server refusal
appears under the field. Screen readers hear a short summary after a pause in
typing. Pasting is allowed, and the autocomplete attributes are
`new-password` and `current-password`.

## Too many failed sign-ins

In memory (`utils/loginGuard.js`), counting only failed sign-ins:

- 10 for one account (the email or school ID typed) within 15 minutes pause
  that account's sign-in for 5 minutes;
- 50 from one network address within 15 minutes pause that address, a higher
  number because a whole computer lab can share one address.

While paused, the answer is `429` "Too many attempts. Try again in a few
minutes.", whatever the password. A successful sign-in clears the account's
count, and other accounts are not affected. The usual "Incorrect email/school
ID or password." never says which part was wrong.
