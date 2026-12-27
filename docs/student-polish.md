# Student side polish (audit, 2026-12-27)

## Where things are

| Part | Where | Now |
| --- | --- | --- |
| Modules page | pages/student/ModulesPage.jsx, components/student/CourseMap.jsx (module cards) | A "Photo credits: Module 1: author, licence · ..." line under the grid (`CoverCredits`). |
| Module page | pages/student/ModuleDetailPage.jsx | Banner with the cover photo, white `ProgressBar`, "(5 of 5 topics cleared)"; a "Cover photo: ..." line (`CoverCredit`); topic cards (`TopicCard` in CourseMap.jsx) with a 0/4 ring; the mission card. |
| Cover credits | frontend/public/images/modules/credits.json (5 covers: author, source, licence, licenceUrl) | Read by components/student/CoverCredits.jsx. |
| Other credits | public/images/entomology/module-3/credits.json (40 Bug Lab photos), public/images/labelling/module-4/credits.json (20 weed photos, keyed by file), public/images/lessons/credits.json (2 lesson figures), public/audio/module-1/credits.json (empty), backend/content/plant-clinic/plantClinicCredits.json (160 Plant Clinic photos, server only) | Bug Lab credits show in the Pest Dex; Plant Clinic credits show with the results after a level, because a photo's title can give away the answer. |
| Practice panel | components/common/lesson/QuestionPager.jsx (used by FourASteps.jsx and the editor preview) | Check is inside each question card; Back and Next sit in a separate row under the dots. |
| On this page | components/common/lesson/LessonToc.jsx, lessonContent.jsx, LessonDocument.jsx | Numbered entries; the body headings carry numbers from the stored content. |
| Missions page | pages/student/MissionsPage.jsx | One card per module with a row of identical level circles. |
| Leaderboard | pages/student/LeaderboardPage.jsx, components/leaderboard/Leaderboard.jsx (`Podium`, `LeaderboardTable`) | Plain podium; no frontend/src/assets/leaderboard folder. |

## Why a topic shows "Topic finished" with 0/4

`TopicCard` shows "Topic finished" when the topic's state is COMPLETED. That state comes from
frontend/src/utils/curriculum.js: the progress row's `status` is `completed` (set by
PUT /api/progress when the student finishes reading a topic) or every level of the topic is
passed. The ring counts `Progress.fourAStages` (activity, analysis, abstraction, application),
which only the 4 A's step checks fill in (backend/utils/lessonXp.js).

So a topic finished through the reading path, or before 4 A's step tracking existed (older
progress rows, seeded and test students), has `status: completed` with an empty
`fourAStages`: finished, but 0/4. Nothing is wrong with scoring; the two numbers come from
different fields. Stored data is not changed here.

Display rule (Unit 3): a finished topic shows 4/4 and a full bar; otherwise the real count; a
card never shows "finished" with 0/4. If the program head wants the stored rows to agree, a
one off data script could fill `fourAStages` for completed rows (without paying XP); that is
for the user to decide later.

## Plan

1. Credits: an info button on each cover (card and banner) with a popover; a Photo credits page
   at /student/credits listing every credit file above (Plant Clinic photos without titles or
   the plant they show, so no answer is given away), linked from Profile and the sidebar.
2. Green banner bar and segmented topic cards, with the display rule above.
3. Back beside Check inside each question card.
4. On this page: numbers only for the 4 A's, plain dots under Abstraction, References with a
   book icon; body headings without leading numbers (renderer only).
5. Missions: summary, Next up, level paths, collapsed cleared missions, locked reasons.
6. Leaderboard: hero panel, designed podium (original SVG unless free assets are found),
   card rows, sticky "Your position".
