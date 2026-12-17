# Instructor dashboard: how the numbers work

Where it lives: `frontend/src/pages/instructor/InstructorDashboard.jsx`. The numbers are built in the
browser by `frontend/src/services/analyticsService.js` (`getInstructorDashboard`) from the instructor's
students, the course, and all attempts and progress. The rules are in `frontend/src/utils/analytics.js`
and `frontend/src/constants/rules.js`. The Roster and Student Performance pages use the same functions.

## Before this change (what was wrong)

| Item | How it was worked out | Problem |
|---|---|---|
| Students | Active accounts with role student in the instructor's sections (`GET /users`). | Correct. Pending, rejected (deleted), inactive and admin accounts are not counted. |
| Avg. Progress | Lessons completed divided by lessons in the course, averaged over students. | Counted lessons of every module, also unpublished ones. |
| At Risk | A student was flagged if ANY of: no attempt yet, no attempt for 7 days, average best score under 60, or progress under half of the section average. | A student at 100% could be flagged for being quiet for a week. Too broad: 8 of 9. A pass mark of 70 was not used. |
| "N haven't attempted" | Students with 7 or more days since the last attempt. | Students who never attempted had no date, so they were not in this number but were in the list. The numbers did not match. |
| Module completion | Every module from `GET /modules`. | A module with no published lesson (the "testing" module, M6) was listed and pulled the average down. |
| Temporary password banners | `useClosedSections` and `SectionPasswordNotice`, from `GET /sections/mine`. | One yellow banner per section. They did not show the password, but they were loud. |

## The rule now (one function, `studentStatusOf` in `analytics.js`)

* **Finished**: 100% of the lessons are done. Never flagged.
* **Not started**: no attempt yet and the account is less than 7 days old. Counted on its own.
* **Needs help**: not finished, and one of: no attempt and the account is 7 days old or more, no activity for 7 days or more, or the average score is below the pass mark (70).
* **On track**: everything else.

The tile, the attention card, the list, the roster and the performance page all read this one result,
so their counts are equal. Which students count: role student, status active, in the instructor's
own sections. Admins, pending and inactive accounts are never counted.

## Modules and lessons

Only modules that are not archived and have at least one published lesson are counted and listed.
A module whose title starts with "test", "testing", "sample" or "placeholder" is also left out.

## Section passwords

The dashboard never shows a section password. It only says how many sections still use a temporary
password, and which sections have the password requirement turned off.
