# Layout polish

Audit and plan for the section panel, the Overview header, the Batches page and a system wide
button layout check. Written 2026-12-23. Layout and looks only: no behavior, permission,
scoring or data changes.

## What is there now

| Part | Where | Notes |
| --- | --- | --- |
| Section side panel | frontend/src/pages/admin/reports/SectionTable.jsx (`SectionPanel`) | A plain list: name, "x% done, XP", score chip, remarks chip. No pictures, search or filters. |
| Profile circle | components/common/Display.jsx `Avatar`; components/common/StudentAvatar.jsx | `Avatar` (initials with a tone, or a photo) is used by both rosters (RosterPage, ManageStudentsPage). `StudentAvatar` wraps it for the protected student photo (loaded when seen) and is used by Student Performance and the student panel. The section panel reuses `StudentAvatar`; nothing new to extract. |
| Avatar data | backend/utils/classDashboard.js `initialsOf`, `avatarColorOf`, `withAvatars` | Stable color from the id, photo path only when the student has one. Added to the gradebook rows of the admin Reports page. |
| Student drawer | components/instructor/studentDetail/StudentDetailDrawer.jsx | Opens from Student Performance; admin and instructor (students.view). Reused from the section panel. |
| Section CSV | GET /api/admin/reports/export?type=gradebook&format=csv&section=<id> | Same export, permission (admin) and activity log entry as the Exports tab. |
| Overview header | pages/admin/AdminOverviewPage.jsx, pages/admin/overview/OverviewCards.jsx (`WelcomeBanner`, `KpiRow`) | "Updated x ago" next to Refresh; the Pending approvals tile is a link with a badge in place of the note. |
| Batches page | pages/admin/BatchesPage.jsx | Long intro; Create batch form puts the button under the input on the right; batch rows mix the snapshot note with the buttons. |
| Shared styles | components/common/Button.jsx, common.css (`.btn`, `.touch-44`), Form.jsx (`TextInput`, `.field`) | Button sizes sm, md, lg; `.touch-44` for 44 px. |
| Page checks | backend/scripts/check-responsive.js | Page list, fixtures (in-memory database and seed), puppeteer-core. The new check:layout reuses its list. |

## Plan

1. Section panel: header with batch chip, avatar stack, three stat tiles and Download CSV;
   search, sort, status chips; roster like rows that open the student drawer.
2. Overview: remove "Updated" text; one 44 px row; Pending approvals tile lines up with the others.
3. Batches: short intro with a "How batches work" toggle; Create batch on one grid row; batch rows
   with details left, equal buttons right, the snapshot note under the details.
4. scripts/check-layout.js (npm run check:layout): button alignment, centering, groups, overflow,
   far away buttons and small primary buttons, on every page and role at five sizes. Fix shared
   styles first, then pages.
