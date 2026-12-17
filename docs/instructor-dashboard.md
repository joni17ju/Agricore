# Instructor Class Dashboard

This page explains how the instructor dashboard works out its numbers. Part 1 is the audit of the
dashboard as it was before the Class Dashboard rebuild (December 2026). Part 2 describes the new one.

## Part 1: the dashboard before the rebuild

### Where it lived

* Page: `frontend/src/pages/instructor/InstructorDashboard.jsx` ("Dashboard Overview").
* Pieces: `components/instructor/DashboardPanels.jsx` (attention card, tiles, quick actions, help box) and
  `components/instructor/InstructorWidgets.jsx` (students list, analytics, lessons to reteach).
* Numbers: built in the browser by `services/analyticsService.js` (`getInstructorDashboard`). It downloads
  every attempt (`GET /missionAttempts`), every progress row (`GET /progress`), the course, the sections
  and the students of each section (`GET /users?sectionId=`), then works everything out with
  `utils/analytics.js`, `utils/curriculum.js` and `constants/rules.js`.
* Charts: there was no chart library. Bars were plain CSS.

### How each number was worked out

| Number | How |
|---|---|
| Students | Accounts with role student and status active in the instructor's sections. |
| Average progress | Lessons done (in unlock order) divided by lessons in the course, averaged over students. |
| Average score | Each student's best score per level, weighted by the level's XP, averaged over students. |
| Need help (At Risk) | See the rule below. |
| "N haven't attempted" | Students whose last attempt was 7 or more days ago. |
| Module completion | Share of students who cleared each module's mission. |
| Lessons to reteach | Average best score per lesson; below 70 or 10 points under the class average. |

### The at risk rule (before the December fixes)

A student was flagged if ANY of these was true: no attempt yet, no attempt for 7 days, average best score
under 60, or progress under half of the section average. The first fixes (commit 4760fc9) changed it to the
one rule used now (Part 2), but it still ran only in the browser.

### Which students were counted

Role student, status active, in the instructor's own sections. Pending and inactive accounts and admins
were not counted. There are no test accounts on the live site today.

### Why "testing" (M6) appeared

The live database has a sixth module named "testing" with no lessons at all. The old code listed every
module from `GET /modules`, so M6 showed up in module completion with 0% and pulled the average down.

### Where the temporary password banners came from

`useClosedSections` reads `GET /sections/mine` and `SectionPasswordNotice.jsx` showed one yellow banner per
section that still used the temporary password (3 of the 6 live sections). The banner text on My sections
said "uses the temporary password 1234", so the password was shown in plain text.

### Known bugs and their causes

| Bug | Cause |
|---|---|
| A student at 100% was flagged At Risk | Being quiet for 7 days flagged everyone, also students who had finished. |
| 8 of 9 flagged | Four OR conditions, one of them "no attempt yet", so nearly everyone matched. |
| "4 haven't attempted" did not match the list | The number counted only students with an old attempt date; students with no attempt at all had no date and were left out of the number but shown in the list. |
| Unpublished or test module in module completion | Every module was listed, also M6 "testing" with no published lesson. |
| Section password shown in plain text | The My sections banner text included the starting password. |

## Part 2: the Class Dashboard (now)

### One endpoint

`GET /api/instructor/dashboard` (instructor only) returns every number for the chosen filters:
`section`, `module`, `range` (`7d`, `30d` or all time), `status`, `bucket`, `q`, `sort`, `dir`, `page`.
The code is `backend/utils/classDashboard.js`. Also instructor only:

* `GET /api/instructor/dashboard/export.csv`: the student table for the current filters (names and numbers only, no emails or school ids; a cell cannot start a spreadsheet formula).
* `GET /api/instructor/dashboard/students/:id`: the student drawer (module progress, recent attempts, why this status). Only a student in one of the instructor's own sections.
* `GET /api/instructor/dashboard/lessons/:id`: the lesson drawer. Numbers only: each level's students, average and first try pass rate. No questions and no answer keys.

A section that is not the instructor's gives 403. With the live data it answers in about 1 second.

### Who and what counts

* Students: role student, status active, in the instructor's own sections. Admins, pending and rejected (inactive) accounts and test accounts (an example or `.test` email address, or the name "Test") are left out.
* Content: only published lessons and levels of modules that have a published lesson. A placeholder module ("test", "testing", "sample") is left out, so M6 "testing" is gone.
* Progress: lessons done in unlock order (the same chain the student side uses, `curriculumChain` in `utils/studentCurriculum.js`), out of all published lessons. Levels a section hides do not count for its students.

### The one status rule

`studentStatus.js` is one file, kept the same in `backend/utils/` and `frontend/src/utils/` (a test checks every byte). The Class Dashboard, the roster and Student Performance all use it.

| Status | Rule |
|---|---|
| Finished | 100% of the lessons done. Never flagged. |
| Not started | No attempt yet and the account is less than 7 days old. Counted on its own. |
| Needs help | Not finished, and: average score below 70, or no activity for 7 days or more, or no attempt yet with an account 7 days old or more. |
| On track | Everything else. |

The status always uses the whole course, so a student has the same status on every tile, chart, table row and export.

### Filters

Section and module narrow everything. The date range narrows scores, pass rates and lessons (progress is all time). The status filter and the score bucket narrow only the student table; the charts keep the whole class and mark the choice. All filters are in the address, so a reload or a shared link shows the same view.

### The page, top to bottom

1. **Header**: "Class Dashboard", the course, "Data refreshed at", Refresh, and a More menu (Export CSV, How to read this dashboard).
2. **Needs your attention**: pending requests, students who need help, students with no activity for 7 days or more, and one neutral line when sections still use a temporary password. Rows with zero are hidden; "All caught up." when there is nothing. No password is ever shown.
3. **Quick actions**: Approve requests (with a count), View roster, Open Course Content.
4. **How to read this dashboard**: four short lines. Open on the first visit (remembered per user), then from the More menu.
5. **Filters**: Section, Module, Date range, Status. On phones one Filters button opens a bottom sheet.
6. **Six tiles**: Students, Average progress, Average score (with a thin pass mark line), Mission pass rate, Need help, Active this week. A tap applies the matching filter or sort.
7. **Charts**: Students by status, Score distribution (pass mark line at 70), Module completion ("N of M students"), Lessons to reteach (below 70 or 10 points under the class average; otherwise "No blind spots" and a watch list of 3; "Few students" under 5), Score and completion by module (radar with a table view), Activity in the last 30 days. Each has a one line subtitle, an info icon and a text summary.
8. **Student details**: sortable columns, search, status chips, 10 per page ("1 to 10 of N"), Needs help first. A row opens a drawer with "Why this status". On phones the table is a card list.

### Look

Theme tokens only: greens for normal data, amber only for the pass mark and watch items, red only for Needs help. A status always has an icon and words. Chart text is 14 px; tooltips work on hover, and on touch screens a tap on a bar shows it. Recharts is loaded lazily with the charts only.

### Layout

1366 px and wider: filters in one row, 6 tiles in one row, charts in 3 columns (the radar and the activity chart span wider). 1024 px and 768 px: 2 columns. 360 to 412 px: one column, in page order, with the filters in a sheet and the students as cards.

### Checking

* `backend/test/classDashboard.test.js`: the rule, who counts, published modules, equal counts, buckets, filters, sort, search, paging, CSV, drawers.
* `backend/test/instructorDashboard.test.js`: the page in Chrome with a stubbed API.
* `npm run check:responsive -- --pages instructor-dashboard`: 360x740 to 1366x768, with tile and chart taps.
