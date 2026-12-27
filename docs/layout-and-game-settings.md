# Layout fixes, export buttons and game settings (audit, 2026-12-27)

## Where things are

| Part | Where | Now |
| --- | --- | --- |
| Admin sidebar | frontend/src/layouts/AdminLayout.jsx (`buildAdminNav`) | Course: Course Content, Game settings. Manage: Manage instructors, Manage students, Batches, All sections (`/admin/sections`). |
| "All sections" page | pages/instructor/SectionsPage.jsx (`adminView`), OverviewCards.jsx quick action and empty link, EditSectionDialog comment, backend/utils/permissions.js `ADMIN_ONLY` | The page name. "All sections" in filter dropdowns (Reports, Manage students, Class Dashboard) means "every section" and stays. |
| Student Performance header | pages/instructor/StudentPerformancePage.jsx with `DashboardHeader` (components/instructor/dashboard/DashboardChrome.jsx) | "Data refreshed at", Refresh, `ExportMenu` (split button: Download Excel plus an arrow with Excel, CSV, Sheets help, privacy), "Export N students" text, More menu with "Export CSV" (the performance CSV) only. Locked hint (`ExportLocked`) when `students.exportGrades` is off. Instructor only page (the admin has Reports). |
| Export menu | components/reports/ExportMenu.jsx, exportParts.jsx | Used only by Student Performance. Admin Reports, Exports tab uses `DownloadButtons` (Excel and CSV). |
| Curriculum card | pages/instructor/ModulesOverviewPage.jsx (`CourseSyllabusOverview`), components/common/syllabus.css | Picker select, then a 4 column action grid: View Syllabus, Version History, Batch Assignments, New Version. |
| Course Content tabs | components/instructor/CourseContentTabs.jsx | Modules, Lessons, Missions (list of every level with Open, which goes to the lesson's Missions tab), Game rules (admin only; a card with a link to Game settings). |
| Game settings page | pages/instructor/GameSettingsPage.jsx, services/gameSettingsService.js, API /api/game-settings (requireAdmin) | Section picker, module list, levels, a form per level. |
| check:layout | backend/scripts/check-layout.js, `npm run check:layout` | Exists (row, center, group, overflow, distance, size). Unit 5 adds header centering, status text, popovers outside the screen and lone buttons. |

## Game screens, every control side by side

The four level settings are stored per section and per level (constants/gameSettings.js,
saved through PUT /api/game-settings/:missionId with `{ sectionId, values }`). The XP numbers,
the 40 XP cap and the speed bonus are fixed in code (utils/lessonXp.js, constants/rules.js,
utils/speedBonus.js); no screen changes them.

| Control or rule | Game settings (sidebar) | Game rules tab | Missions tab | Kind | Goes to |
| --- | --- | --- | --- | --- | --- |
| Section picker | yes | no | no | unique | Missions tab (level settings) |
| Module list, level list with Hidden, Changed or Default chips, "Last changed by" | yes | no | list of levels only | overlap (the level list) | Missions tab: one list, each level with Edit (content) and Settings (per section) |
| `passMark` per level (50 to 90, step 5, default 70), Reset to default | yes | no | no | unique | Missions tab, level settings |
| `timePerSpecimenSeconds` (Bug Lab, 45 to 180, step 15, default 90), Reset to default | yes | no | no | unique | Missions tab, level settings |
| `maxTries` (photo labelling and drag and drop, 1 to 5, default 3), Reset to default | yes | no | no | unique | Missions tab, level settings |
| `published` (Show this level) | yes | no | no | unique | Missions tab, level settings |
| Save settings, Undo changes, "Changes apply to new games only" note | yes | no | no | unique | Missions tab, level settings |
| Level content (photos, questions, answers) | no | no | Open, in the lesson's Missions tab | unique | Missions tab, Edit (unchanged) |
| Text "XP values, the pass mark and the bonus caps..." and "Open game rules" link | no | yes | no | duplicate (only a link to Game settings) | replaced by the Points and rules tab |
| Lesson XP 5, 10, 5, 10 and the 10 bonus, 40 XP cap per lesson | no (code) | named only | no | rule | Points and rules, read only explanation |
| Pass mark 70 (course default) | default shown per level | named only | no | rule | Points and rules explains it; per level changes stay in Missions |
| Mission XP (best run counts, only the extra XP over the best earlier pass) | no (code) | no | no | rule | Points and rules, read only |
| Bug Lab speed bonus (80% to 100% of the XP, never fails a student) | help text only | no | no | rule | Points and rules, read only |
| Levels: 500 XP per student level | no (code) | no | no | rule | Points and rules, read only |

No control changes the same stored value twice, so nothing is dropped: the four settings move as
they are, with the same API and field names.

## Plan

1. Sidebar: "Manage sections" (same route `/admin/sections`).
2. Student Performance: one Download Excel button with the count in its tooltip and loading
   toast, an info button with the Sheets help and privacy line, no CSV on this page, no More
   menu when it would be empty; header title and actions centered; phone layout.
3. Curriculum card: a grid with the info row, then the select with New Version, then three equal
   outline buttons.
4. check:layout: page headers, status text beside buttons, popovers outside the screen, lone
   buttons; fix shared styles, then pages.
5. Course Content tabs: Modules, Lessons, Missions, Points and rules. Game settings leaves the
   sidebar and its old address opens Course Content, Missions.

## check:layout, new checks (Unit 5)

Added to scripts/check-layout.js (see docs/layout-polish.md for the first six):

| Check | What it looks for |
| --- | --- |
| header | A page or card header whose title block and actions sit on one line but are more than 6 px off center. Headers whose only action is a close (icon) button are skipped: dialogs and drawers keep the X in the top corner on purpose. |
| status | One line of short text beside labelled buttons ("Data refreshed at", counts) more than 3 px off their center. Avatars, titles and close buttons are not status text. |
| alone | An action button alone on a row while its group sits two or more to a row (and it is not full width). Filter chips and toggles (aria-pressed, tabs, chips) wrap like words and are left out. |
| overflow (more) | A button, popover, menu, tooltip or note that sticks out of the window (not inside a sideways scroll box). |

First run: 108 findings (admin 62, instructor 42, read only instructor 4). 95 were the checker
reaching too far (dialog close buttons, avatars, filter chips) and were narrowed in the checker
as described above. 13 were real (admin 6, instructor 7) and were fixed:

- Shared `.page-header`: title and actions centered (was bottom aligned): module pages.
- Shared `.cd-card__head`: card title and its button centered: Class Dashboard cards.
- Batches on a phone: an odd last row button takes the whole row ("Make current").
- Class Dashboard quick actions on a phone: two equal buttons to a row, an odd last one full width.

Second full run (80 pages, 5 sizes, all roles, the new Course Content tabs included): 0 problems.
The allow list did not change.
