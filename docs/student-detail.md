# Student detail panel

The panel that opens when an instructor clicks a student. Part 1 is the audit before the rebuild
(December 2026). Part 2 describes the new panel.

## Part 1: before the rebuild

### Where a student could be opened

| Place | What opened | Data source |
|---|---|---|
| Class Dashboard, Student details table | `StudentDrawer` in `components/instructor/dashboard/DashboardDrawers.jsx` (a side drawer) | `GET /api/instructor/dashboard/students/:id` |
| Student Performance page (`pages/instructor/StudentPerformancePage.jsx`) | `StudentHistoryModal` (a centered modal) | built in the browser by `getStudentPerformanceDetail` in `services/analyticsService.js` from `/users`, `/missionAttempts`, `/progress`, the course and the hidden levels |
| Roster (`pages/instructor/RosterPage.jsx`) | nothing: rows only had Deactivate, Reactivate, Remove and Delete | `GET /api/users?role=student&sectionId=` |

### What the dashboard drawer had

Name, status chip and section, "Why this status", progress, average score, "Missions passed N of M",
last active, per module "N of M lessons" and "N of M levels" with a Cleared tag, and the last 8 attempts.

Missing: a profile picture or initials circle, the batch, the joined date, XP and badges, the module
average score and status, per lesson rows, a "Needs practice" list, lesson reading in the activity list,
previous and next arrows, a reminder button, a link that opens a student directly, and the email.

### Where the counts come from

* Lessons of a module: published lessons of that module (`loadPublishedCourse` in `backend/utils/classDashboard.js`).
* Levels of a module: published levels (missions) of those lessons, minus levels the student's section hides.
* "1 of 25": 25 is the total of levels across the published modules. Checked on the live data (read only):
  5 published modules with 5, 5, 6, 5 and 4 levels = 25 (28 published lessons; 38 missions in all, the rest are
  unpublished or in the empty "testing" module).
* A lesson is "read" by the same rule the mission gate uses (`utils/missionGate.js`): its progress row is
  completed, or for a 4 A's lesson the Abstraction step is marked read. A module's mission levels stay locked
  until every lesson of the module is read.

### Profile pictures

* Stored in the account itself: `users.avatarUrl` holds a data URL (PNG, JPG or WebP up to 1.5 MB, set from the
  profile page with `uploadAvatar` in `services/userService.js` through `PATCH /api/users/:id`). There is no
  separate upload folder or image route.
* On the live site 1 of 14 students has a picture (about 90 KB). Because pictures can be large, the student
  dashboard already leaves them out of its answer.
* The common `Avatar` component (`components/common/Display.jsx`) shows the picture or a colored initials circle.

### XP and badges

* XP: the sum of `xpEarned` of the student's attempts (the same total as the leaderboard).
* Badges: `users.earnedBadges` (code and date); names and icons in `frontend/src/constants/badges.js`.
  10 of 14 live students have at least one.

### What the instructor may already see

The roster (`GET /api/users`) shows instructors the name, **email**, school id, section and status of their own
students. So the panel may show the email to an instructor of that student and to the administrator, and never
to a student. It never shows a password, a hash, a reset code, a token or an answer key.

## What was built (Units 2 to 6)

- **Server:** `GET /api/students/:id/detail` (an instructor opens only students of their own sections, the administrator any student, a student never), `POST /api/students/:id/reminder` (a notification, at most one per student every 24 hours, written to the activity log) and `GET /api/students/:id/avatar` (the profile picture as an image, so lists never carry the stored picture). Code: `backend/utils/studentDetail.js`.
- **Student Performance:** `GET /api/performance` and `/api/performance/export.csv` (no emails), built on the same rows as the Class Dashboard, so the shared numbers always match. Code: `backend/utils/studentPerformance.js`. The administrator opens it from Reports (`/admin/performance`).
- **One panel everywhere:** `StudentDetailDrawer` opens from the dashboard table, the Student Performance table and lists, and the roster. `?student=<id>` in the address opens it; the arrows and the left and right keys follow the list it came from.
- **Checks:** `backend/test/studentDetail.test.js`, `backend/test/studentPerformance.test.js`, the screen tests in `backend/test/instructorDashboard.test.js`, and `check:responsive` pages `student-panel`, `student-performance` and `admin-performance`.
