# Administrator role (program head)

Three roles: student, instructor, admin.

## What was found (audit)

- Roles before: `student` and `instructor` only. An older admin role was removed earlier.
- "Course access" (`canEditCourseContent` on an instructor) decided who could edit modules, lessons,
  missions, school years, the activity log and the instructor access code.
- The instructor access code (`InstructorAccessCode`) is used on the instructor register form.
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
| View modules and lessons (read only) | `GET /modules`, `GET /lessons`, `/instructor/modules` | instructor | instructor read only, admin edits |
| Create, edit, publish modules, lessons, missions | `POST/PATCH/DELETE /modules`, `/lessons`, `/missions` | Course access | admin |
| Version history, restore, archive | `/modules/:id/versions`, `/lessons/:id/versions`, `*/archived`, `*/unarchive` | Course access | admin |
| 4 A's drafts and publish | `/lessons/:id/four-a-*` | Course access | admin |
| Game settings | `/game-settings*` | instructor | admin |
| Syllabus versions | `/syllabus-versions*`, `PUT /terms/:id/syllabus` | Course access | admin |
| School years and batches | `/terms*`, `/instructor/school-years` | Course access | admin |
| Activity log | `/modules/:id/activity*`, `/admin/activity` | Course access | admin |
| Instructor access code (view, rotate) | `/users/instructor-access-code*` | Course access | admin |
| Course access list and switch | `/users/instructors/course-access`, `PATCH /users/:id/course-access` | Course access | removed (replaced by Manage instructors) |
| Instructor accounts (list, activate, deactivate) | `PATCH /users/:id`, `/admin/instructors*` | Course access | admin |
| Promote or demote | `PATCH /admin/users/:id/role` | none | admin |
| Create, rename, remove sections | `POST/PATCH/DELETE /sections` | instructor | admin |
| Assign the instructor of a section | `PUT /admin/sections/:id/instructor` | locked | admin |
| Overview, reports, CSV | `/admin/overview`, `/admin/reports/*` | none | admin |
| System settings | `/admin/settings` | none | admin |

Unclear ones went to admin: game settings, syllabus, section create and rename.

## Old instructor links

Instructor URLs for moved features (`/instructor/school-years`, `/instructor/course-access`,
`/instructor/game-settings`, `/instructor/modules/:id/lessons/...` editing) send the instructor to the
instructor dashboard. `/instructor/modules` stays as a read only view.
