# Student dashboard

Student accounts only. Instructor and admin dashboards are not part of this page.

## What is there today (audit)

| Part | Where | Data |
|---|---|---|
| Page | `frontend/src/pages/student/StudentDashboard.jsx` | one request, `GET /api/dashboard` |
| Hero (greeting, level bar, Total XP, Streak) | `WelcomeBanner` in `components/student/DashboardWidgets.jsx` | built in the browser by `buildDashboard` (`services/progressService.js`) |
| Info line (A.Y., section, instructor, enrolled) | `components/student/BatchLine.jsx` | the account and section |
| Current Module card | `CurrentModuleCard` | levels passed of total for the first module not cleared |
| Achievements | `AchievementsCard` | badges from the account |
| Leaderboard | `LeaderboardPreview` | top 5 of the own section, plus the own row |
| Active Objectives | `ActiveObjectives` | built in the browser |
| Weekly Activity | `WeeklyActivityChart` | XP per day for 7 days, with day labels |

Server: `backend/controllers/dashboard.controller.js`. It already refuses non students (403) and reads only the signed in student's own rows.

### Progress data that exists

- `Progress` (one row per student and lesson): `status` (in-progress or completed), `fourAStages` (finished 4 A's steps), `fourACorrect`, `fourAXp`, `updatedAt`.
- `MissionAttempt`: score, XP, passed, time of the attempt.
- XP, level and badges on the account.
- Module covers: `Module.coverImage`, a path or URL (photos in `frontend/public/images/modules`). It can be empty.

### What was missing

- No saved reading position inside a lesson.
- No per module summary for the student (lessons read of total, levels passed of total, state, next lesson) in one place.
- No "next mission" pick with the lock reason.

## Module states

A lesson counts as read by the real mission gate rule (`backend/utils/missionGate.js`, `isLessonRead`):
its Abstraction is marked read, or the old format lesson was finished. Only published lessons count.

| State | Rule |
|---|---|
| Not started | no lesson read and no progress row and no mission attempt in the module |
| In progress | some activity, but not every lesson read or not every mission level passed |
| Completed | every lesson read and every mission level passed (or the module has no levels) |
| Locked (mission) | the module's mission stays locked until every lesson of the module is read. Message: "Read the whole module to unlock" |

## What "Continue" opens

1. The module the student touched most recently that is not completed (then the first not started module).
2. Inside it, the next unread lesson. If every lesson is read, the mission (or the first lesson for review).
3. If a reading position is saved for that lesson, the lesson opens at that 4 A's step (`?step=analysis`).
   The position is a new optional field on `Progress` (`lastStage`, `lastStageAt`), saved at most once every 15 seconds.
   Question position inside a step is not stored: the question pager already starts at the first question not answered right.
4. Without a saved position, the lesson opens at its start.
5. A student who finished everything gets "Review lessons" (Module 1, lesson 1).
