# Section passwords and account requests by section

A section password (join password) works like a class join code. The instructor
gives it to their class; a student types it when they sign up, and their request
then waits for that section's instructor only.

## 1. Instructor accounts

Only the school makes instructors. There are two ways, and both give the instructor
their **first section** at the same time.

**A. The instructor asks on the register page.** They choose the account type
"Instructor" and fill in "Your first section" (section name, section password twice).
This only makes a *pending* instructor account: it cannot sign in ("Your instructor
account is waiting for approval by the school."), other instructors cannot see it, and
no page or route in the app can approve it. At most 3 requests an hour come from one
address. The school checks who it is, then:

```
cd backend
node scripts/approve-instructor.js                                   # list waiting requests
node scripts/approve-instructor.js --email maria.santos@dorsu.edu.ph # dry run
node scripts/approve-instructor.js --email maria.santos@dorsu.edu.ph --apply           # approve
node scripts/approve-instructor.js --email maria.santos@dorsu.edu.ph --reject --apply  # remove
```

Approving makes the first section (open, with the section password they chose, kept
only as a hash) and turns the account on, together or not at all.

**B. The school makes the account directly**, as before:

```
cd backend
INSTRUCTOR_PASSWORD='...' SECTION_PASSWORD='...' \
  node scripts/create-instructor.js --first Maria --last Santos \
  --email maria.santos@dorsu.edu.ph --section "BSA 1-D"          # dry run: checks only
# the same with --apply                                          # creates both
```

* Both passwords come from environment variables, so they never end up in the shell
  history, and they are never printed.
* The instructor's password follows the normal password rules; the section password
  follows the rules in section 3.
* The two are made together (`backend/utils/sectionSetup.js`): in one database
  transaction on MongoDB Atlas, or, where transactions are not available, the
  instructor is removed again if the section cannot be made. So there is never an
  instructor without a section, or a section without a password.
* The section is linked the same way as every other section: `sections.instructorId`
  and the instructor's `assignedSectionIds`.

## 2. Creating more sections

Instructors: **Sections > My sections > Create section** (name, section password, and the
password again). The server refuses a new section without a valid section password
(`POST /api/sections`), and so does the database model, so no other path (a script, an
old page) can create an open-for-anyone section by mistake. A new section belongs to the
instructor who created it, unless they pick another active instructor.

## 3. The section password rules

* 6 to 64 characters, and not only spaces.
* Case sensitive: `Rice-Field` and `rice-field` are different.
* Not the same as the section name.
* No other rules (no "must have a number"): it only needs to be shared with one class.

Hint shown to the instructor: "Students will type this to join your section. Share it
only with your class."

## 4. My sections

**Sections > My sections** lists only the signed-in instructor's own sections, each with:

* the student count (and how many are waiting),
* **Open** (green dot) or **Closed: set a password**,
* **Change password** (or **Set password**): asks for the instructor's own account
  password, then the new section password twice,
* **Copy join instructions**: copies
  "Join BSA 1-D on AgriCore: go to https://agricore-web.vercel.app/register, choose BSA 1-D,
  then type the section password I gave you."

A section password is never shown again after it is saved; only a hash is stored.

Instructors with a closed section see a banner on the dashboard, Roster, Account Requests
and Sections pages ("Set a section password so students can join: BSA 1-A"), and once per
sign-in a small dialog with **Set now** and **Later**. Nothing else is blocked.

## 5. Student registration

The register form grows step by step. At first it shows only First name, Last name,
Email address and **Account type** ("Select account type", then Student or
Instructor); Create account stays disabled with "Choose an account type to continue."
Choosing Student shows, in order: School ID number, Section, Section password (once a
section is chosen), Password, Confirm password and the terms. Choosing Instructor shows
"Your first section" (see 1A), then Password, Confirm password and the terms. Changing
the type keeps the name, email and passwords and clears every section field. The server
refuses a missing or unknown account type with "Choose an account type." (400).

The Section list shows **open sections only** (sections with a password), with the
section name and the instructor's name (never an email). If no section is open it says
"No sections are open yet. Please ask your instructor." and Create account is disabled.

The student types the section password in one of two ways. Both use the same server
check and show the same error text:

1. **The box under the section.** After a section is chosen, a "Section password *" box
   appears under it, with the hint "Ask your instructor for this password." and a show or
   hide eye button.
2. **The dialog.** If the student presses Create account with that box empty, or the
   server says the password is not correct, a dialog asks "Enter the password for
   BSA 1-D" with the same box, **Join** and **Cancel**. A correct password there finishes
   the sign-up.

With the right password the account is created as **pending, in that section only** (the
student cannot choose another one later), and the student sees "Request sent. Your
instructor for BSA 1-D will approve your account." With a wrong or missing password
nothing is created and nobody is notified.

A pending student who tries to sign in sees "Waiting for approval from your instructor
in BSA 1-D."

The school ID format, the password rules and the terms checkbox are unchanged.

## 6. Account requests by section

**Account Requests** shows one button per section of the instructor, each with the
number waiting, plus **All my sections** (every request shows its section). It opens on
the first section that has requests (or the section named in a notification link).

* **Approve** and **Reject** on each request; **Approve all** for the section shown, after
  a confirmation.
* The server only lets an instructor see or act on requests for their own sections. A
  request for another instructor's section answers 404, on every route
  (`/api/account-requests`, `/api/users`).
* Approving never changes the section the student chose, and a request cannot be moved
  to another section (reject it instead; the student can sign up again).
* The "new request" notification goes only to that section's instructor(s):
  "Rosa Lim asked to join BSA 1-D."
* **Unassigned**: if a section has no instructor, its requests show to every instructor
  under "Unassigned" (there is no admin role any more), so nothing is lost. Every
  instructor is notified. Approve all is not offered there: each one is looked at.

## 7. Changing or resetting a section password

**My sections > Change password**. The old password stops working at once. Students
who are already in the section, or already waiting for approval, are not changed in any
way.

## 8. The migration

```
cd backend
node scripts/install-section-passwords.js                    # dry run: what would change
node scripts/install-section-passwords.js --apply            # backup, then add the fields
node scripts/install-section-passwords.js                    # again: "already installed"
node scripts/install-section-passwords.js --restore backups/section-passwords-before-<time>.json --apply
```

* Every existing section gets the new fields with **no password**: it is "closed to new
  students" until its instructor sets one. Existing students and instructors keep exactly
  the access they had; no progress, attempt or XP is touched.
* `--apply` first backs up all sections, users (only role, sectionId,
  assignedSectionIds, status) and the account-request notifications to
  `backend/backups/` (never committed).
* `--restore` puts the sections back. Users are put back only with `--include-users`
  (that would also undo approvals made since the backup). Missing account-request
  notifications are added back; none is deleted.

## 9. Security choices

* **Hashed.** Only a bcrypt hash is stored (the same cost as user passwords). The hash
  field is never read unless asked for by name (`select: false`) and is removed from
  every JSON answer as well, so no list, populate or export can send it. A test checks
  every route that returns a section or a user.
* **Checked on the server only**, with bcrypt's compare. A section that does not exist,
  a closed section and a wrong password all get the same answer, "That section password
  is not correct.", and take about the same time (a dummy hash is compared), so nobody
  learns which sections exist or are open.
* **Rate limited.** Only wrong tries count: at most 5 per section from one address and
  10 from one address in 15 minutes; then "Too many tries. Please wait and try again."
  (HTTP 429). Changing a section password asks for the instructor's own password and is
  limited too.
* **Never sent back.** The section password is only in the register request body: it is
  never returned, logged, stored in the browser, put in the address bar or written in a
  notification.

## 10. Demo data

`scripts/seed.js` (demo data only, never run on the live database) makes every demo
section open with the **demo section password `demo-join-2026`**, or the value of
`SEED_SECTION_PASSWORD` if it is set. Use it only for demo sections. The tests use their
own test password.

## Files

| Part | Where |
|---|---|
| Rules, hashing, the check and the wrong-try limit | `backend/utils/sectionPassword.js` |
| Creating sections and instructors with their first section | `backend/utils/sectionSetup.js`, `backend/scripts/create-instructor.js` |
| Which sections an instructor looks after | `backend/utils/instructorSections.js` |
| Section routes (`/sections/options`, `/sections/mine`, `/sections/:id/password`) | `backend/controllers/section.controller.js` |
| Account requests by section | `backend/controllers/accountRequest.controller.js` |
| Registration | `backend/controllers/auth.controller.js`, `frontend/src/components/auth/RegisterForm.jsx` |
| My sections, reminders | `frontend/src/pages/instructor/SectionsPage.jsx`, `frontend/src/components/instructor/SectionPasswordNotice.jsx` |
| Requests page | `frontend/src/pages/instructor/AccountRequestsPage.jsx` |
| Migration | `backend/scripts/install-section-passwords.js` |
| Tests | `backend/test/sectionPasswords.test.js`, `backend/test/sectionPasswordsUi.test.js` |
