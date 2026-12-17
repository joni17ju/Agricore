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
