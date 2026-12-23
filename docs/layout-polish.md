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

## check:layout

`npm run check:layout` (backend) opens every page of check:responsive (game screens left out)
as a guest, student, instructor, read only instructor and administrator at 360x740, 412x915,
768x1024, 1024x768 and 1366x768, and reports:

| Check | What it looks for |
| --- | --- |
| row | A field and a control in the same row: centers more than 3 px apart, or heights more than 4 px apart. |
| center | A button's icon and label more than 2 px off the middle; a label on two lines next to one line labels. |
| group | Buttons side by side with unequal heights or gaps (and widths for icon only buttons). |
| overflow | Text cut off or spilling out of a button or chip; controls on top of each other. |
| distance | A form's one button more than 300 px from its field. |
| size | Primary buttons and icon buttons under 44 px. |

It only measures what is drawn: items cut away by a scroll box, inside a closed `<details>`,
or on another layer (menus, sticky bars, fixed headers) are not compared. With a dialog open,
only the dialog counts. test/checkLayout.test.js shows one known problem per check.

First full run: 2257 findings. Most came from the checker itself (clipped or hidden items,
items on different layers, controls compared across a whole toolbar) and were fixed there.
What was left was fixed in the pages:

- Lesson editor bar: Back and the action buttons line up with the title; the syllabus info
  button no longer overlaps the title field; the phone Back button is a centered 44 px square;
  Save draft, Publish and More keep their size and the row wraps instead of squeezing them.
- Course Content syllabus buttons: equal columns that move to the next row before a label wraps.
- Step editor: two fields side by side line up on their inputs when one label wraps.
- Reports tabs on a phone: Overview, Grades and Exports in one row, "Progress per section" under
  them, so no label wraps.
- Toast Dismiss button: 44 px (it was 24 px).

### Allow list (ALLOW in scripts/check-layout.js)

| Selector | Problem | Why it is fine |
| --- | --- | --- |
| `.four-a-dot`, `.four-a-stepbar__step` | covers the next dot | The 4 A's step dots share 3 px of tap area on purpose (four-a-steps.css); Back and Next are the main way to move. |
| `.rte__toolbar` | gaps differ | The text editor toolbar puts its buttons in groups, with a wider gap between groups. |
