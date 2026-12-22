# Reports and grades export

Audit and plan for the admin Reports page, the Grades export (Excel and CSV) and the
instructor export on Student Performance. Written 2026-12-22.

## What is there now

| Part | Where | Notes |
| --- | --- | --- |
| Admin Reports page | frontend/src/pages/admin/AdminReportsPage.jsx | Three plain lists (sections, modules, leaderboard), each with "Download CSV". Says "1 students". |
| Admin Reports API | backend/controllers/admin.controller.js `reports`, `exportReport` | GET /api/admin/reports and /api/admin/reports/export?type=sections, modules or leaderboard (CSV only). Counts every active student, also test accounts, and every lesson (not only published modules). |
| CSV safety | admin.controller.js `csvCell` | Quotes a cell that starts with = + - @. Moved to the shared export builder. |
| Student Performance | frontend/src/pages/instructor/StudentPerformancePage.jsx, backend/utils/studentPerformance.js | Same page for admin (/admin/performance) and instructor. GET /api/performance and /api/performance/export.csv (permission students.export). |
| Student panel | frontend/src/components/instructor/studentDetail/StudentDetailDrawer.jsx, backend/utils/studentDetail.js | GET /api/students/:id/detail. Module and lesson scores per student. `studentForViewer` checks the student is in the viewer's sections. |
| Shared analytics | backend/utils/classDashboard.js | `loadPublishedCourse` (published modules only), `countedStudents` (role student, active, no test accounts), `analyzeClass` (per student: status, progress, best scores, XP, last active), `scopeSectionIds` (admin: all sections; instructor: own sections). |
| One status rule | backend/utils/studentStatus.js (same file in frontend) | `PASS_MARK = 70`, `INACTIVE_DAYS = 7`, `studentStatusOf`, `SCORE_BUCKETS`, `plural`. |
| Module score | backend/utils/studentPerformance.js `moduleScore` | Average of the student's best score on each mission level of the module. |
| UI parts | components/instructor/dashboard/DashboardChrome.jsx | `DashboardHeader`, `FilterBar`, `KpiTiles`, `ChartCard`, `StatusChip`, `DashboardSkeleton`; charts in DashboardCharts.jsx (`useTokens`, `useTapTip`, `ChartTip`, `ScoreChart`). |
| Activity log | backend/utils/contentHistory.js `logActivity`, model ActivityLog | `entityType` is a fixed list; a new `report` type is needed for exports. Admin reads it at /admin/activity. |
| Permissions | backend/utils/permissions.js | Groups, `PRESETS` (standard, editor, readonly), `presetOf`, `permissionsOf`; stored on User.permissions. Middleware `requirePermission`. |
| Excel library | none | exceljs is added to the backend. |

## Data per student

There are no separate lesson scores: every score is a mission level attempt (MissionAttempt.score,
0 to 100). Lesson reading is in Progress (status, 4 A's steps). XP on Student Performance is the
sum of mission XP (`row.xp`), so the export uses the same number.

## Plan

- One shared module, backend/utils/gradebook.js, builds a grade row per student from
  `analyzeClass`: module scores (`moduleScore`), overall average (same as Student Performance),
  missions average, total XP, completion %, Remarks and last active. Reports, both exports and the
  KPI tiles all read these rows, so the numbers always match.
- backend/utils/reportExport.js builds the Excel file (exceljs) and the CSV (UTF-8 with BOM,
  formula safe) for three types: gradebook, progress per section, student list, plus a one student
  report.
- Admin: GET /api/admin/reports (filters batch, section, module, range) and
  GET /api/admin/reports/export?type=gradebook|progress|students&format=xlsx|csv.
- Instructor: GET /api/instructor/reports/export (type gradebook, students or student), new
  permission `students.exportGrades` ("Export grades"), own sections only, checked on the server.
- Every export writes an activity log entry: who, what, sections, format, row count.

## Rules for the numbers

- Students: role student, active, not a test account. Published modules only.
- Module score: average of the best score on each mission level of the module. Blank when the
  module is not started (never 0).
- Overall average: average of the best score on every mission level (the Student Performance
  "Average score").
- Missions average: average of every mission try, not only the best one.
- Completion %: lessons done out of all published lessons.
- Remarks: "Passed" (overall average at or above the pass mark and every published module
  finished), "Not started" (no try and no lesson read), "Needs help" (the dashboard rule: below the
  pass mark or no activity for 7 days; also finished but below the pass mark), else "In progress".
- The pass mark comes from `PASS_MARK` in utils/studentStatus.js. There is no grade equivalent or
  transmutation table. A grading scale can be added later if the instructor provides one.

## Result

- Admin Reports (`/admin/reports`): filters, five tiles, tabs Overview, Grades, Progress per section
  and Exports (Gradebook, Progress summary per section, Student list; Excel and CSV).
- Instructor: Student Performance has an Export split button (follows the filters); the student
  panel has "Download student report". Without "Export grades" a locked hint shows instead.
- Activity log: every export is listed under the new "Exports" filter.
- Activity log export card: left out, because the admin has no activity log download yet.

### Giving "Export grades" to existing instructors (live)

Run from a clean copy of origin/main with backend/.env pointing at agricore_db:

```
git worktree add ../agricore-live origin/main
cd ../agricore-live/backend
npm ci
cp <your backend/.env> .env
node scripts/add-export-grades-permission.js            # dry run: lists who would get it
node scripts/add-export-grades-permission.js --apply    # backup in backend/backups/, then writes
node scripts/add-export-grades-permission.js            # should say "Nothing to change."
rm .env
```

To undo: `node scripts/add-export-grades-permission.js --restore backups/<file> --apply`.
