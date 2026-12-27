# Admin Overview (audit and design notes)

## What was there
- Page: `frontend/src/pages/admin/AdminOverviewPage.jsx`, route `/admin` (index of `AdminLayout`).
- Data: `GET /api/admin/overview` (`overview` in `backend/controllers/admin.controller.js`): counts and the 8 latest activity rows. Kept as is.
- Menu: `buildAdminNav` in `frontend/src/layouts/AdminLayout.jsx`.
- School years page: `pages/instructor/SchoolYearsPage.jsx`, route `/admin/school-years` (the old `/admin/terms` redirects to it).

## What is reused (not copied)
- Server numbers: `loadPublishedCourse`, `countedStudents` (real students, active, no test accounts) and `analyzeClass` in `backend/utils/classDashboard.js`. The status rule is `studentStatus.js` (pass mark 70, inactive 7 days).
- Client: `ChartCard`, skeleton classes (`cd-skel`), `useTokens`, `useTapTip`, `WrapTick`, `ChartTip`, `Empty` from `components/instructor/dashboard/`; `Avatar`, `StatusPill`, `EmptyState`, `ErrorState` from `Display.jsx`; `Icon` set; `formatWhen`.
- The app has no dark mode, so there is only the light theme.

## New
- `GET /api/admin/dashboard?batch=<id|all>`: read only, admin only. Every number is worked out from the database. No passwords or secrets in the answer.
- `pages/admin/overview/*`: the cards. One CSS file `adminOverview.css`.

## Rules for the numbers
- Students: role student, status active, not a test account. Instructors: role instructor, status active. Pending: role instructor, status pending.
- Progress numbers use published modules only (a module with at least one published lesson).
- Needs attention: needs help (average below 70) or no activity for 7 days.
- Batch filter: a batch is a school year (stored as a term). "All batches" is the default.

## Batches (was School years)
- Menu: Manage group, order Manage instructors, Manage students, Batches, Manage sections (named All sections until 2026-12-27). Route `/admin/batches`; `/admin/school-years` and `/admin/terms` redirect to it.
- Page: `pages/admin/BatchesPage.jsx`. Only labels changed. Database names (`terms`, `termId`) and API paths are the same.
- Format of a batch name stays "A.Y. 2026-2027".
