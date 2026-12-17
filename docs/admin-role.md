# Administrator role (program head)

Three roles: student, instructor, admin.

## What was found (audit)

- Roles before: `student` and `instructor` only. An older admin role was removed earlier.
- "Course access" (`canEditCourseContent` on an instructor) decided who could edit modules, lessons,
  missions, school years and the activity log.
- Instructors signed up with a shared code. That code is gone now (see Approving new instructors).
- No admin routes, no admin login.

## Decision

- The Course access permission is **mapped to admin**. Only an admin edits shared content.
  The old flag stays in the database, unused (nothing is deleted).
- Admin accounts are made only by `scripts/create-admin.js` (or by an admin promoting an instructor).
- Admin has its own login page at `/admin/login` (not linked anywhere) and its own API route `POST /api/auth/admin-login`.

## Who owns what

| Feature | Route(s) | Before | Now |
|---|---|---|---|
| Instructor dashboard (own sections) | `/instructor`, `GET /dashboard` | instructor | instructor |
| Roster, class list | `/instructor/roster`, `GET /users` | instructor | instructor |
| Approve or reject student requests | `/instructor/requests`, `/account-requests*` | instructor | instructor only (admin does not approve students) |
| Section password (own sections) | `PUT /sections/:id/password`, `/require-password`, `/auto-approve` | instructor | instructor |
| Claim a free section | `POST /sections/:id/claim` | instructor | instructor |
| Student progress, results | `/instructor/performance`, `GET /progress`, `/missionAttempts` | instructor | instructor (admin reads too) |
| Leaderboard | `/instructor/leaderboard`, `GET /leaderboard` | instructor | instructor (own sections), admin (all) |
| Notifications to students | `/notifications` | instructor | instructor |
| Course Content: view, create, edit, publish, unpublish, reorder, archive | `/modules`, `/lessons`, `/missions`, `/instructor/course-content`, `/admin/course-content` | instructor read only, admin edits | instructor and admin (`requireContentManager`) |
| Course Content: version history, restore own versions, 4 A's drafts | `/modules/:id/versions`, `/lessons/:id/versions`, `/lessons/:id/four-a-*` | admin | instructor and admin (an instructor restores only versions they saved) |
| Course Content: permanent delete, restore any version | `DELETE /modules/:id/permanent`, `DELETE /lessons/:id/permanent` | none | admin only |
| Game settings | `/game-settings*` | instructor | admin |
| Syllabus versions | `/syllabus-versions*`, `PUT /terms/:id/syllabus` | Course access | admin |
| School years and batches | `/terms*`, `/instructor/school-years` | Course access | admin |
| Activity log | `/modules/:id/activity*`, `/admin/activity` | Course access | admin |
| Approve instructor accounts (switch) | `/admin/settings` | none | admin |
| Course access list and switch | `/users/instructors/course-access`, `PATCH /users/:id/course-access` | Course access | removed (replaced by Manage instructors) |
| Instructor accounts (list, activate, deactivate) | `PATCH /users/:id`, `/admin/instructors*` | Course access | admin |
| Promote or demote | `PATCH /admin/users/:id/role` | none | admin |
| Create, rename, remove sections | `POST/PATCH/DELETE /sections` | instructor | admin |
| Assign the instructor of a section | `PUT /admin/sections/:id/instructor` | locked | admin |
| Overview, reports, CSV | `/admin/overview`, `/admin/reports/*` | none | admin |
| System settings | `/admin/settings` | none | admin |

Unclear ones went to admin: game settings, syllabus, section create and rename.

## Old instructor links

Instructor addresses for moved features (`/instructor/school-years`, `/instructor/course-access`,
`/instructor/game-settings`, `/instructor/terms`) send the instructor to their dashboard.
`/instructor/modules` and `/admin/modules` redirect to `/instructor/course-content` and `/admin/course-content`. See `docs/course-content-access.md`.

## Two login pages

| Page | Address | Accepts | Notes |
|---|---|---|---|
| Main login | `/login` | student, instructor | Has the Student and Instructor toggle and the Register link. An admin account gets "Invalid email or password." (401). |
| Administrator login | `/admin/login` | admin only | Same card, logo and colors (same components). No toggle, no Register link. Title "Administrator Login". A student or instructor gets "Invalid email or password." (401). |

* API: `POST /api/auth/login` and `POST /api/auth/admin-login`. Wrong page, wrong password and unknown email give the same answer, the same timing (the password is always checked) and count toward the same lockout (10 tries in 15 minutes per account, 100 per address). The admin route also has its own limit of 120 tries in 15 minutes per address.
* Nothing links to `/admin/login`. It has a noindex meta tag, an `X-Robots-Tag: noindex` header (vercel.json) and is not in a sitemap (there is none).
* Forgot password on the admin page sends `portal: 'admin'`. An admin can reset only from there. The normal pages answer as if the account did not exist.
* A signed in admin who opens `/admin/login` goes to `/admin`. A student or instructor who opens it goes to their own home. A signed out visitor on any `/admin` page goes to `/admin/login`. Sign out from the admin side returns to `/admin/login`.
* An account made with a temporary password (`mustChangePassword`) can only open the change password screen until it is changed. The server refuses every other route (403 `password_change_required`).

## Making and changing administrators

* The first admin: `node scripts/create-admin.js --first <first> --last <last> --email <email> [--password <temp>] --apply` (dry run without --apply; a second run prints "Nothing to change.").
* Or promote an existing active instructor: `node scripts/migrate-roles.js --admin-email <email> --apply` (backup in backend/backups/ first, `--restore <file> --apply` undoes it).
* After that an admin promotes or demotes on **Manage instructors**. Every change is logged with who and when (never a password). The last active admin cannot be demoted, deactivated or removed.
* No public register page can make an admin.

## System settings

`/admin/settings`: registration open or closed, and the default for new sections of auto approve and the section password. Each section can still change its own.

## Notes and choices

* Course access (`canEditCourseContent`) was mapped to the admin role. The old field stays in the database, unused.
* Admin sees all sections read only and may switch the section password setting of any section, but does not approve students.
* Sections have no archive flag: the admin removes an empty section.
* Usability test results do not exist in the app, so Reports has none.

## Approving new instructors

* An instructor registers with the normal fields (name, email, password) and the first section, then types the code sent to their email. There is no shared sign up code any more.
* System settings has the switch **Approve instructor accounts** (`requireInstructorApproval`, default ON).
  * ON: after the email check the account stays pending. It cannot log in ("Your account is waiting for approval by the program head."). The admin approves or rejects it on **Manage instructors**. Approving makes the first section and turns the account on. The menu shows how many are waiting.
  * OFF: the account is active right after the email check. The page warns that anyone who signs up gets instructor access.
* Only the admin reads or changes the switch. Every change is in the activity log. An instructor can never approve another instructor.
* The old stored code is removed with `node scripts/remove-access-code.js` (dry run, `--apply`, `--restore`). It also sets the switch to ON when it is missing.
