# Admin and instructor changes: audit (2026-12-18)

Read only notes taken before the changes in this round. Paths are from the repository root.

## 1. "Batch assignment" controls

What "batch" means in the code: a batch is a school year (`Term`, for example "A.Y. 2026-2027"). Sections carry `termId`; students belong to a section, so their batch comes from their section.

Controls that assign something to a batch:

| Where | What it does | Decision |
| --- | --- | --- |
| Course Content, syllabus card, button "Batch Assignments" (`frontend/src/pages/instructor/ModulesOverviewPage.jsx`, opens `SyllabusManagerPage.jsx` in `mode="assignments"`) | Gives a published syllabus version to a school year (`PUT /api/terms/:id/syllabus`, `assignSyllabusToTerm`) | This is the only control called "batch assignment". It assigns a syllabus, not sections or students. Students read their syllabus from their batch (`GET /api/syllabus/assigned`), and a school year that started before a new syllabus was published can only get it here. Kept, see notes. |

Controls that move sections or students between batches: none found.

- A new section always joins the current school year: `Section` pre validate hook `setSchoolYear` in `backend/models/Section.js`. `POST /api/sections` takes no `termId`.
- `PATCH /api/sections/:id` renames only; it never reads `termId`.
- No route sets a student's batch; the student follows their section.
- `SectionFormModal` (`frontend/src/components/instructor/ManagementModals.jsx`) shows the batch as read only text ("Batch: A.Y. ...").

Where the batch label is only displayed (kept):

- `BatchBadge` (`frontend/src/components/common/BatchBadge.jsx`): section cards on Manage sections and My sections, roster rows, account requests, Batches section lists.
- `BatchLine` on the student dashboard and profile; `GET /api/users/me/batch`.
- `SchoolYearFilter` (roster filter) in `InstructorWidgets.jsx`.
- Registration form section list shows the batch of each section.
- Batches page (`SchoolYearsPage.jsx`): create, rename, make current, sections of a batch (read only list), snapshots. Kept as is.
- `check:batch-labels` checks the labels.

## 2. Lesson editor layout (`frontend/src/pages/instructor/LessonEditorPage.jsx`)

- One `Card` with `workspace--editor` that pins the card to the viewport on the content tab, so the text scrolls inside the card (a nested scroll area).
- Header: back link, module pill, title, editor line, a row of buttons (Edit Title, Start 4 A's conversion, History, Unpublish or Publish, Archive).
- Tabs: Lesson Content Editor, Preview, Figures and photos (hidden by `SHOW_FIGURE_TOOLS`), Missions.
- (Changed in January 2027: the video cards are blocks in the Abstraction text and the look is a button in the header. See `docs/improve-2027-01.md`. The next line describes the page before that.)
- Content tab: draft note, `WatchCardEditor` (video cards), `LessonThemeGallery` (theme picker with hover preview), then `lesson-split`: the editor column (4 A's stage tabs, `RichTextEditor`, then `FourAQuestionsEditor` or `FourAInteractionEditor`) and `LessonLivePreview` squeezed beside it with its own scrollbar.
- Sticky bottom `workspace-footer`: conflict message, "What did you change?" (`ChangeNoteInput` from `components/history/SaveHelpers.jsx`), dirty status, Discard, Publish 4 A's lesson, Save draft.
- `RichTextEditor` has its own full screen mode (`fullscreenContext`) with an upload modal.
- API: `PATCH /api/lessons/:id` and `POST /api/lessons/:id/four-a-publish` accept `changeNote`; stored on `LessonVersion.changeNote` and shown in `HistoryDrawer`.
- The module settings form (`ModuleLessonsPage.jsx`) also has a `ChangeNoteInput` (module, not lesson; outside this round).

## 3. Question kinds and how the 4 A's store questions

- Lesson: `contentFormat: 'four-a'`, `fourAs.{activity, analysis, abstraction, application}`, each stage `{ contentBody, interaction, questions?, missionLevelNumber? }` (`backend/models/fourAsSchemas.js`). Drafts live in `fourAsDraft` and publish as a new `LessonVersion`.
- Older lessons: one `interaction` per stage (types `choice`, `multi-select`, `reflection`, `scenario`).
- Card format: `questions[]` (max 6 per stage), each `{ id, heading, type: choice | multi-select | scenario, prompt, options, correctOptionId(s), feedbackCorrect, explanation, kind? }`.
- Game kinds (`backend/utils/questionKinds.js`): `picture-choice`, `match` (2 to 4 pairs, `matchKey`), `sort` (2 to 3 groups, 3 to 6 cards, `sortKey`), `order` (3 to 6 steps, `orderKey`), `spot` (tap a region on a photo).
- Keys stay on the server: `publicFourAs` and `publicKindFields` strip them; grading in `evaluateFourAQuestion`. XP in `backend/utils/lessonXp.js` (5/10/5/10 plus 10 bonus, cap 40).
- Application links a mission level with `missionLevelNumber`.

## 4. Instructor permissions today

- `backend/middleware/auth.js`: `requireAuth` reloads the user from the database on every request; `requireRole`, `requireAdmin`, `requireContentEditor` (admin only, syllabus and school years), `requireContentManager` (instructor or admin: modules, lessons, missions, history, archive).
- Admin only: permanent delete, game settings, school years, syllabus, all `/api/admin/*` routes, section create, rename and delete.
- Instructor routes: account requests, class dashboard and CSV export, roster (`/api/users`), section password, auto approve, require password, claim section, student detail and reminders, performance and CSV, leaderboard.
- No per instructor permission field yet. `User.canEditCourseContent` is an old flag no longer read.
- Frontend: `frontend/src/utils/contentPermission.js` (`canManageCourseContent`, `isAdminUser`).

## 5. People menu and Manage instructors

- `frontend/src/layouts/AdminLayout.jsx`: group "People" with Manage instructors (pending badge) and Manage sections.
- `ManageInstructorsPage.jsx`: one table of instructors and admins; Approve, Reject, Make administrator or instructor, Deactivate or Activate, Reset access (shows a temporary password once).
- No Manage students page for the admin.

## 6. Manage sections cards

- `SectionsPage.jsx` in admin view: a card per section with `BatchBadge`, counts, the instructor name or "No instructor assigned", an instructor `<select>` that saves on change (`PUT /api/admin/sections/:id/instructor`), and an "Assigned" or "Unassigned" pill. Add section through `SectionFormModal`.
- Section has no Open or Closed field. "Open" in the API means a section password is set (`joinPasswordSetAt`).

## Results

- Part 1 (batch assignment): nothing assigned or moved sections or students to a batch, so no control was removed. The syllabus "Batch Assignments" button stays because students read their syllabus from their school year. `backend/test/noBatchAssignment.test.js` keeps it that way: no school year picker, no move to batch action, a `termId` sent by hand is ignored, and the Batches page keeps create, rename and make current.
- Part 3 (step bar): the Lesson XP line shrinks to "0/40 XP" when the bar is narrow; check:responsive measures the bar at 360, 412, 768, 1024 and 1366.
- Part 4 (lesson editor): one writing page with a slim bar (Back, title, save status, Edit, Preview, Missions, Save draft, Publish, three dots menu). No "What did you change?" panel: each version gets an automatic summary such as "Edited Activity and Abstraction".
- Part 5 (games): Activity, Analysis and Application each pick a game (see `backend/utils/fourAGames.js`). Content and Settings tabs on the left, a live preview on the right. Stored as an optional `game` field on the section; keys stay on the server, and staff see them as `answer`.
- Part 6 (Manage): the menu group is "Manage". Instructor permissions live in `backend/utils/permissions.js` (13 keys in Course content, Students and Reports; presets Standard instructor, Course editor, Read only). Every instructor route checks one with `requirePermission(key)`; GET /api/sections (names only) stays open because the Profile page needs it. Existing instructors got the standard set (everything they could do before) through `scripts/set-instructor-permissions.js`. Reset access sends the Forgot password code email; no password is shown. Manage students is admin only; remove is a soft delete (`removedAt`).
- Part 7 (Manage sections): read only cards; the pencil opens Edit section (name, Open or Closed, instructor, then a confirmation). Closed is a new optional field `Section.closedAt`: the section takes no new students.
