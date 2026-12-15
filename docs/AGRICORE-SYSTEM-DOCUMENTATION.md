# AgriCore – Complete System Layout and Feature Documentation

This document describes the implementation present in this workspace. The
frontend and backend source are the authority; product copy and older
documentation are treated as supporting context where they agree with the code.
It does not describe live production data or independently verify the current
Vercel, Render, or Brevo account configuration. The README read was blocked for
this documentation pass, so this report has not been reconciled against its
descriptions.

## 1. System Overview

AgriCore is a web learning system for **Principles of Crop Protection I**. It
combines course modules and lessons with interactive, scored practice games.
Students work through lessons and missions, track their progress and rewards,
and compare XP within their section. Instructors manage section enrollment and
monitor student progress. Instructors with the additional **Course access**
permission can edit the shared course content and manage school-year cycles.

The public landing page describes the intended audience as students and
instructors, and presents the course as five syllabus-based modules. The code
does not hard-cap the course at five modules: the instructor module list
calculates the next module number from the current structure. The game mapping
and some badge rules do explicitly refer to modules 1–5.

The principal workflow is:

1. A student registers into an open section with its join password. The account
   waits for approval by an instructor responsible for that section.
2. An instructor registers with the instructor access code, verifies their
   email, and creates or claims a first section.
3. An approved student reads unlocked lessons and marks each topic finished.
4. Finishing all topics in a module unlocks its mission sequence. Passing levels
   records results and may award XP, progress, and badges.
5. Instructors view section dashboards, rosters, requests, performance, and
   leaderboards. Course content remains shared across school years; ended
   school years retain read-only snapshots of module and lesson versions.

## 2. Technology Stack and Architecture

| Layer | Implementation |
|---|---|
| Frontend | React 19, Vite, React Router 7; code-split route pages and lazy-loaded mission engines. |
| Rich lesson editing | Tiptap extensions, loaded when the instructor opens a lesson editor. |
| Interactive graphics | Three.js with React Three Fiber/Drei for selected 3D games; simpler game versions are available where WebGL is unavailable or the 3D renderer fails. |
| API | Node.js 24 project, Express 5, JSON REST endpoints under `/api`. |
| Database | MongoDB through Mongoose. |
| Authentication | JWT bearer sessions; bcryptjs password hashing; role and account status are checked against the database. |
| Email | Shared Brevo transactional HTTP API utility for transactional mail (verification, password reset, and related messages). The actual production provider account and delivery state are outside this workspace. |
| Hosting context | Frontend is deployed on Vercel and backend on Render per project context. Deployment health and live configuration are not established by this document. |

### Request flow

The frontend is organized into pages, reusable components, contexts/hooks, and
service modules. Pages call `frontend/src/services/*`; those services use the
single HTTP client in `frontend/src/services/apiClient.js`. The API base URL is
the `VITE_API_URL` build setting, falling back to
`http://localhost:5000/api`. The client attaches the bearer token, translates
HTTP failures into service errors, retries eligible reads while the server is
starting, and sends write operations once after a health check rather than
replaying potentially non-idempotent operations.

`backend/app.js` configures CORS, compression, JSON parsing, proxy trust, private
no-store API responses, route mounting, and centralized error handling.
`backend/routes/index.js` composes feature routers; controllers implement
requests and use shared middleware/utilities. MongoDB records and references
are described in section 10.

The API uses `requireAuth` plus role/content/ownership checks in
`backend/middleware/auth.js`. Frontend route protection and hidden controls
improve navigation but do not replace backend authorization.

## 3. Complete Interface Layout

### Public and shared interface

| Page / route | Purpose and visible layout | Actions and navigation | Access |
|---|---|---|---|
| `/` – Landing | Public marketing page with fixed responsive navigation, Home/About/Features anchors, hero, device previews, feature explanations, and registration/sign-in calls to action. A signed-in user is offered their dashboard. | Open login or registration in an auth dialog; navigate to legal pages or page sections. | Public; remains viewable while signed in. |
| `/login`, `/register` | Standalone versions of the same split authentication panel used on the landing page. | Toggle between sign-in and registration; complete verification, approval, or password-reset subflows. | Public; signed-in users are redirected by `RedirectIfSignedIn`. |
| `/terms`, `/privacy` | Legal documents used by the registration agreement. | Read the terms or privacy notice; the registration form opens these in a new tab. | Public. |
| `/<role>/notifications` | Shared notification history, grouped by date, with All/Unread filters and cursor-based loading of older entries. | Open linked items, mark one or all as read. | Authenticated student or instructor; backend returns records for the signed-in user. |
| Shared app shell | `AppShell` provides a collapsible desktop sidebar, responsive mobile drawer, course/page breadcrumbs, notification bell, role-specific top-bar content, user profile link, and logout. The sidebar collapsed preference is stored in browser local storage. | Navigate between role pages, open/close the drawer, collapse/expand, view notifications/profile, log out. | Authenticated student or instructor. |
| Not found / error states | Route-level not-found handling, error boundary, page loaders, and page-specific retry/empty states. | Retry a page request or return to an allowed route. | Public or authenticated depending on route. |

The authentication panel is shared by the landing dialog and the standalone
routes. User-facing registration requires acceptance of the Terms and
Conditions and Privacy Notice. The top-level route implementation is in
`frontend/src/routes/AppRouter.jsx`; shared layout is
`frontend/src/components/layout/AppShell.jsx`.

### Student interface and navigation hierarchy

**Sidebar groups:** Main → Dashboard, Modules, Mission; Community →
Leaderboard; Account → Profile. Achievements, Pest Dex, notifications, lesson
and module detail pages, and mission level pages are reachable from their
parent pages or profile/dashboard rather than appearing as top-level sidebar
links. Modules and lessons are scoped to the syllabus assigned to the student's batch.

| Page | Purpose, layout, and actions | Relevant UI | Access |
|---|---|---|---|
| `/student` – Dashboard | Welcome banner with total XP, streak, level, and current module; batch/section/instructor line; current module/next step, achievements, section leaderboard preview, active objectives, and weekly activity chart. | `StudentDashboard`, `DashboardWidgets`, `BatchLine`. | Student only. |
| `/student/modules` – Course Modules | Course-map cards show module order and locked/available/completed state, progress, and cover credits. Modules unlock sequentially as the previous module clears. | `ModulesPage`, `CourseMap`. | Student only. |
| `/student/modules/:moduleId` – Module | Module cover/description, topic completion progress, lesson/topic cards, and the module mission summary. Empty modules explain that content is still being prepared. | `ModuleDetailPage`, `TopicCard`, `ModuleMissionCard`. | Student only; locked modules are refused in the UI and by student-scoped curriculum logic. |
| `/student/lessons/:lessonId` – Lesson | Shared lesson document renderer for sanitized rich HTML, media assets, and theme; mission/progress side panel; previous/next topic navigation. | `LessonViewerPage`, `LessonDocument`, `LessonMissionPanel`. | Student only; lessons follow curriculum unlock state. |
| `/student/missions` – Missions | One mission summary per module with level dots, score/progress, lock reason, and links to topics or the level map. | `MissionsPage`. | Student only. |
| `/student/modules/:moduleId/mission` – Mission map | Shows main-game levels and any review-scenario levels in sequence, with locked/passed/attempted states and best scores. The mission unlocks after all module topics are finished; each next level depends on the preceding pass. | `ModuleMissionPage`, level map. | Student only. |
| `/student/missions/:missionId/play` – Mission play | Full-screen intro, game scene, sound controls, pause/exit guard, result view, and restart/continue actions. It deliberately omits the normal sidebar while playing. | `MissionPlayPage`, game-specific components, `MissionResult`. | Student only; attempt/session ownership is enforced by the API. |
| `/student/pest-dex` – Pest Dex | Pest discoveries and photo credits associated with the Module 3 identification experience. | `PestDexPage`, `PestDex`. | Student only. |
| `/student/leaderboard` | Section-only rankings with Overall, This Week, and By Module tabs; module selector for module rankings; podium, table, rank, and XP explanation. | `LeaderboardPage`, `LeaderboardTable`, `Podium`. | Student only; backend scope is the student's own section. |
| `/student/profile` | Avatar, account identity and section information, password security card, total XP, level, streak, topics cleared, badges, module progress, and recent mission attempts. | `ProfilePage`, `AvatarUploader`, `AccountDetails`, `SecurityCard`. | Student only; personal information and progress. |
| `/student/achievements` | Personal records, badge collection (earned and locked), earned dates, and total XP. | `AchievementsPage`, `BadgeEmblem`. | Student only. |

### Instructor interface and navigation hierarchy

**Sidebar groups:** Overview → Dashboard; Management → Modules, Roster and
Enrollment, Account Requests, Sections (Manage Sections and, conditionally,
School Years), Game settings, and conditionally Course access and Syllabus
versions; Analytics →
Student Performance, Leaderboard; Account → Profile. The pending account
request count appears beside Account Requests. School Years and Course access
navigation are shown only to instructors with Course access.

| Page | Purpose, layout, and actions | Relevant UI | Access |
|---|---|---|---|
| `/instructor` – Dashboard | Section-filtered summary, average progress, at-risk count, syllabus/module analytics, diagnostic blindspots, student progress list, pending approval preview, and notices for closed or temporary-password sections. | `InstructorDashboard`, `InstructorWidgets`, `SectionPasswordNotice`. | Instructor; analytics are scoped to assigned sections. |
| `/instructor/modules` – Manage Modules | Shared module cards and lesson/mission/media counts; instructors without Course access can preview. Course editors can add modules, access history, and restore archived modules. | `ModulesOverviewPage`, `InstructorModuleCard`, `ArchivedList`. | Instructor; content editing/history requires Course access. |
| `/instructor/modules/:moduleId` – Module lessons | Ordered lesson list, add/reorder controls, module title/cover/game settings, history and archive controls. Read-only instructors see the managed-content notice. | `ModuleLessonsPage`, `ReorderableLessonList`, `ModuleSettingsCard`. | Instructor; mutation requires Course access. |
| `/instructor/modules/:moduleId/lessons/:lessonId` – Lesson workspace | Content, preview/theme, media, and mission tabs. Course editors can edit title and rich content, choose theme, manage media and mission levels, save with change notes, view/restore history, and archive lessons. Others get the preview-only view. | `LessonEditorPage`, lazy `RichTextEditor`, `MediaManager`, `MissionManager`, `LessonLivePreview`. | Instructor; editing, mission management, history, and archive require Course access. |
| `/instructor/roster` – Roster and Enrollment | Student table with search, school-year/section/status filters, section/batch, progress, and status. | `RosterPage`, `DataTable`. | Instructor; only students in the instructor's assigned sections are visible for roster operations. |
| `/instructor/requests` – Account Requests | Requests grouped by owned section, Unassigned, or all owned sections; student identity and request date; per-request approve/reject and section-level approve-all. | `AccountRequestsPage`. | Instructor; server restricts owned requests and exposes unassigned requests so they do not remain unattended. |
| `/instructor/sections` – Manage Sections | “My sections” list with counts, open/closed state, temporary-password notices, password actions, join-instruction copying, and claimable sections; separate “All sections” cards show section and instructor assignments. | `SectionsPage`, management modals and password notices. | Instructor. Password-setting is owner-only; rename/delete actions are available from the all-sections list, subject to server constraints. |
| `/instructor/school-years` – School Years | Create upcoming batch, list and rename batches, inspect batch sections, make an upcoming batch current, and open a read-only content snapshot for an ended batch. | `SchoolYearsPage`, `SnapshotView`. | Instructor with Course access; page redirects other instructors to dashboard. |
| Course Syllabus in Manage Modules | The version selector displays each selected mapping in syllabus order. Dedicated dialogs present the original PDF, version history, draft editing and batch assignments. Course editors can start or copy a draft, update its mapping and order, and validate coverage before publishing. | `ModulesOverviewPage`, `SyllabusManagerPage`, `SyllabusPdfViewer`. | Instructors can view published mappings. Course access is required to manage versions, read the instructor PDFs, and assign batches. |
| `/instructor/game-settings` | Select a section, module, and level; adjust supported numeric settings or visibility, reset values to defaults, and save. | `GameSettingsPage`, `LevelForm`. | Instructor; settings are limited to the instructor's assigned sections. |
| `/instructor/course-access` | List instructor Course access status; grant/revoke access; generate or rotate the instructor registration code and copy the new code once. | `CourseAccessPage`. | Instructor with Course access. |
| `/instructor/performance` | School-year and section filters, search/status filters, class summary, topic mastery heatmap, individual records, and full student-history modal. | `StudentPerformancePage`, `MasteryHeatmap`, `StudentHistoryModal`. | Instructor; data is scoped to assigned sections. |
| `/instructor/leaderboard` | Choose an assigned section; view Overall, This Week, or By Module rankings. | `InstructorLeaderboardPage`. | Instructor; only assigned sections. |
| `/instructor/profile` | Avatar, account identity, assigned sections, and password-change security card. | `InstructorProfilePage`, `ProfileDetailsCard`. | Instructor. |
| `/labelling/calibrate`, `/pest-lab/calibrate` | Internal content-authoring/calibration tools for photo label points and pest photo hotspots; copy/download JSON or generator lines for content files. | `LabellingCalibratePage`, `PestLabCalibratePage`. | Available in development or to signed-in instructors in production; not ordinary student navigation. |

Legacy `/instructor/activity` redirects to Manage Modules because history is
shown in module history drawers. `/instructor/terms` redirects to School Years.
The history UI and activity API are restricted to instructors with Course
access.

## 4. Student Features

### Curriculum, lessons, and completion

The course map orders modules and lessons. The progress service obtains
student-specific unlock and completion states; a student reads the lesson and
explicitly selects **I finished this topic**. That records lesson completion
and unlocks the next topic. Completing all module topics unlocks the module's
mission. Module and lesson order are shared course structure, not separate
copies per student.

Lesson content is rich HTML, rendered through the shared lesson document and
sanitizer, with optional images/video/animation metadata and presentation
themes. A lesson view can record an in-progress/viewed state separately from
the explicit completion action.

New lessons are created as unpublished **4 A's drafts**. Course editors save
Activity, Analysis, Abstraction, and Application content separately and publish
only after all four stages pass server validation. Existing legacy lessons
remain readable and can be converted gradually; conversion does not replace
student-visible content until publication. Formative interactions provide
immediate feedback through the backend but do not save student answers, create
progress, or award XP. Supported interaction types are single choice,
multi-select, scenario choice, and guided reflection.
Unpublished lessons and their attached Mission levels remain unavailable to
students; term-end snapshots include published lessons and preserve their
structured 4 A's content.

### Missions and learning games

Missions are scored levels attached to lessons. The module mission map groups
levels into the module's main game and optional review scenarios. Passing a
level unlocks the next level. Mission attempts can be replayed; XP is awarded
incrementally according to the best score rather than repeatedly granting the
entire reward for the same result.

The implementation includes these game families/types:

| Game type(s) | Student interaction |
|---|---|
| Decision-making / scenario | Read a farm scenario and select a decision. |
| Identification / inspection | Inspect plant or leaf imagery with tools and identify symptoms/cause. |
| Matching / pest identification | Examine pest imagery, reveal clues, identify organisms, and choose a natural enemy or tactic. |
| Drag-and-drop / photo labelling | Place labels on parts of real specimen photographs and check the placements. |
| Strategy management / IPM Farm | Manage a simulated field or farm over time using integrated pest-management decisions. |
| Plant Clinic | Examine plant cases with tools, maintain a journal, and diagnose cases. |
| Population simulation | Manage pest populations over a simulated season. |

The code includes 2D implementations and selected 3D variants. Devices without
usable WebGL, or a failing 3D scene, continue in a simple version with the same
server scoring. Some longer game runs use browser-local autosave for resumption;
the server remains responsible for attempt validity and scoring. There is no
separate conventional quiz page, quiz route, or quiz model in the inspected
route/model structure: scored assessments are implemented as missions/games.

### Progress, rewards, and community

- **Progress:** topic and module completion, lesson mastery, attempts, scores,
  weekly activity, and recent mission history.
- **XP and levels:** XP is shown in the student top bar, dashboard, profile,
  mission results, and leaderboard. Level progress is displayed on dashboard
  and profile.
- **Streaks:** mission activity contributes to the current/longest streak.
- **Badges:** a catalog of milestone badges covers first pass, module clears,
  perfect score, consecutive-day play, timed play, and section rank. User
  records store badge codes and earned dates; names, rules, and artwork are
  defined separately.
- **Leaderboard:** students can see rankings only within their own section.
  Periods are overall, this week, and by module.
- **Pest Dex:** Pest Identification discoveries are presented as a student
  reference outside the game.
- **Notifications:** the student can inspect and mark personal notifications
  read from the bell or full notifications page.

### Student account/profile

Students can view their account, school ID, section and batch, instructor,
enrollment date, profile picture, learning/reward stats and recent attempts.
The profile security card supports password changes after verifying the
current password. The server allows profile updates to a limited set of
personal fields; students cannot change their role, school ID, enrollment
section, or account status.

## 5. Instructor Features

### Enrollment, students, and sections

Students choose an open current-year section and enter its section password
during registration. An incorrect password does not create an account. A
successful request is pending until an instructor approves it. Approval
activates the account without changing the selected section. Rejection removes
the pending account. Instructors can deactivate/reactivate or permanently delete student accounts
from roster management. Deactivation keeps learning history. The delete
controller directly deletes the user record; dependent-record cleanup is not
verified (see section 11).

Instructors can create sections, claim unassigned current-year sections, set or
change passwords for their own sections after confirming their own account
password, and copy student join instructions. The section password itself is
stored as a hash and is not shown again. The section model relates a section to
one instructor and one school year; instructor section membership is also
tracked on the instructor record.

The Sections page also presents an all-sections list. The backend permits
instructors to rename a section through that page and to delete a section only
when no students remain. Password management remains restricted to the
instructor responsible for the section; claiming is limited to currently
unassigned sections.

### Shared course content

An instructor can inspect module and lesson structure and preview content.
Editing the shared modules, lessons, game scenarios, themes, media, version
history, archives, and restores requires `canEditCourseContent === true`.
Backend routes enforce this through `requireContentEditor`; a regular
instructor sees a managed-content notice and a preview-only lesson workspace.

Course editors can:

- Add modules and lessons; update module title, game family and cover.
- Reorder lessons; edit lesson title, rich content, theme and media.
- Create, edit, publish/unpublish, archive, and restore mission levels.
- Review version history, compare/read older versions, record change notes,
  restore an older version as a new version, and inspect/export module history.
- Restore archived modules and lessons. Archiving hides content from students
  but preserves history, missions, and results.

The course itself is shared across batches; these edits do not create a
batch-specific curriculum.

Course editors also manage numbered syllabus versions separately from lesson
history. Drafts have a validated mapping to existing published lessons and an
official PDF stored privately in MongoDB GridFS (25 MB maximum). Publishing
makes a version immutable and archives the prior current version. An explicit
assignment points an active batch at the current version; older batch
assignments are not silently replaced. Versions assigned before a later
publication remain readable by that batch.

### School-year management

Instructors with Course access can create an upcoming school year, rename
years, view their sections, and make an upcoming year current. Starting a new
year ends the previous year and saves a snapshot of its module/lesson version
numbers. Students, sections, and results remain associated with their original
year; new sections and registrations use the new current year. Historical
snapshots are read-only. A new batch created while a published syllabus is
current is initially assigned that version; a later version publication does
not automatically alter any existing batch assignment.

### Analytics and games

Instructors see dashboard summaries and per-section rosters, activity,
performance, topic mastery, status/risk summaries, student histories, and
section leaderboards. The specific measures include average progress,
assessment scores, time, at-risk counts, sudden drops, topic best scores, and
diagnostic blindspots, depending on the page.

Game settings are overrides for a specific mission level and section. Current
settings cover pass mark, time per specimen, tries per photo, and whether a
level is shown. These affect newly started games only; attempts already
started and recorded outcomes are not retroactively changed. Instructors do
not edit game questions, correct answers, or scenario content through this
page.

## 6. Authentication and Account Management

### Login and registration

- Students may sign in with email or school ID; instructors use email. The
  login role switch adjusts the field label but does not force the server to
  authenticate as that selected role. After authentication, navigation follows
  the role stored on the account.
- Student registration requires name, email, school ID, section, section
  password, account password, and acceptance of the legal terms. The student
  account starts pending; no session is issued until instructor approval.
- Instructor registration requires an instructor access code, email, password,
  and first section details. The code is verified against a stored hash. The
  instructor account is pending/unverified until the email code is verified;
  verification activates the account and creates or claims the first section.
- Instructor email verification uses six-digit codes with expiry, attempt
  limits, and resend limits. A correct password at login for an unverified
  instructor presents the email-verification flow rather than granting a
  protected session.
- Registration also enforces account-specific rules (including password
  validation and unique email/school ID constraints) on the server.

### Forgot Password and reset

The auth panel offers a four-stage flow: identify the account using email or
school ID, enter the emailed code, exchange a valid code for a short-lived
password-reset token, and set a new password. The code is six digits and expires
after 15 minutes; reset attempts/requests are rate-limited. The new password is
validated before save. The dedicated reset token is purpose-scoped and is not
accepted as an ordinary authenticated session.

Frontend: `PasswordResetFlow` and `frontend/src/services/authService.js`.
Backend endpoints are declared in `backend/routes/auth.routes.js` and handled
by `passwordReset.controller.js`:

| Endpoint | Purpose |
|---|---|
| `POST /api/auth/forgot-password` | Request a reset code. |
| `POST /api/auth/verify-reset-code` | Validate the code and issue reset proof. |
| `POST /api/auth/reset-password` | Set a new password using the reset token. |

The implementation intentionally uses generic account-facing responses where
necessary to avoid revealing whether an identifier belongs to an account.
Successful API submission means the provider accepted a request; it does not
prove that a mailbox received or displayed the email.

### Sessions and profile security

The client stores the bearer token in browser local storage. A session token
contains the user ID and role; protected requests load the current user record
and reject deleted, inactive, or unverified instructor accounts. Route guards
send signed-out visitors to sign-in while preserving the requested destination.
Logout clears the session and user-scoped caches. A separate authenticated
change-password route requires the current password.

### Related implementation

Frontend: `AuthPage`, `AuthPanel`, `RegisterForm`, `LoginForm`,
`VerifyEmailScreen`, `PasswordResetFlow`, `AuthContext`, and `authService`.
Backend: `auth.routes.js`, `auth.controller.js`,
`emailVerification.controller.js`, `passwordReset.controller.js`,
`instructorAccessCode.controller.js`, `middleware/auth.js`, and `models/User.js`.
Email messages are sent through the shared `backend/mail/send.js` utility with
AgriCore-specific templates.

## 7. Complete Feature Inventory

| Feature | How it works / main actions | Frontend | Backend routes and controllers | Main data | Dependencies and limitations |
|---|---|---|---|---|---|
| Curriculum map and lesson delivery | Sequential module/topic unlocks; read rich lesson, view media, mark topic finished. New lessons use four required stages, while legacy lessons remain readable during gradual conversion. | `student/ModulesPage`, `ModuleDetailPage`, `LessonViewerPage`, `CourseMap`, `LessonDocument`, `FourAInteraction`. | `/modules`, `/lessons`, `/progress`; `module`, `lesson`, and `progress` controllers. | `Module`, `Lesson`, `Progress`, `LessonVersion`. | Shared content; completion is student-specific. Formative answers are not persisted or rewarded. |
| 4 A's lesson authoring and delivery | Save private drafts; publish only when all four stages validate; deliver sanitized stage content and optional formative interactions. | `LessonEditorPage`, `LessonLivePreview`, `LessonDocument`, `FourAInteraction`. | `/lessons/:id/four-a-draft`, `/four-a-publish`, `/four-a/:stage/answer`; `lesson.controller.js`. | `Lesson.fourAs`, `Lesson.fourAsDraft`, versioned lesson content. | Existing lessons are not automatically converted; published stages share the lesson's existing ID/progress/history. |
| Mission authoring and delivery | Course editors create/edit/publish/archive missions; students launch ordered levels and submit server-scored attempts. | `LessonEditorPage`, `MissionManager`, `ModuleMissionPage`, `MissionPlayPage`, game components. | `/missions`, `/missionAttempts*`; `mission` and `missionAttempt` controllers. | `Mission`, `MissionSession`, `MissionAttempt`, `Progress`, `Module`, `Lesson`. | Mission answers/scoring are server-validated; game types vary. No separate quiz subsystem. |
| Progress, XP, levels and streaks | Lesson progress plus best-result scoring and activity-derived reward metrics feed dashboard/profile. | `StudentDashboard`, `ProfilePage`, mission results and `progressService`. | `/dashboard`, `/progress`, `/missionAttempts`; dashboard/progress/attempt controllers. | `Progress`, `MissionAttempt`, `User.earnedBadges`. | Attempts record score/XP/time/pass; exact totals are computed from records and current rules. |
| Badges and achievements | Badge rules are evaluated from progress/attempt history; earned codes/timestamps are shown with personal records. | `AchievementsPage`, `BadgeTile`, `BadgeEmblem`, `badgeService`. | `/dashboard`, `/leaderboard`, `/missionAttempts`; progress/reward logic in controllers/utilities. | `User.earnedBadges`, `MissionAttempt`, `Progress`. | Badge catalog is code-defined; no separate Badge collection. |
| Pest Dex | Presents discoveries from pest-identification play and photo attribution. | `PestDexPage`, `PestDex`. | `GET /api/pestDex`; `pestDex.controller.js`. | Mission discovery/attempt records; no separate Pest Dex model is present in `backend/models`. | Discovery coverage depends on the implemented Module 3 game content. |
| Student and instructor dashboards | Load role-appropriate summaries, progress and activity. | `StudentDashboard`, `InstructorDashboard`, dashboard widgets. | `GET /api/dashboard`; dashboard controller plus related analytics routes. | `User`, `Section`, `Progress`, `MissionAttempt`, `Mission`, `Module`. | Instructor reports are constrained to assigned sections; live production figures are not verified here. |
| Section leaderboards | Overall, weekly, or module XP ranking; student board is section-only; instructors select an assigned section. | `LeaderboardPage`, `InstructorLeaderboardPage`, `LeaderboardTable`, `Podium`. | `GET /api/leaderboard`; `leaderboard.controller.js`. | `User`, `Section`, `MissionAttempt`. | Ranking is based on XP from missions and is section-scoped for students. |
| Enrollment and account requests | Student joins section with password, then section instructor approves/rejects; bulk approval is available per owned section. | `RegisterForm`, `AccountRequestsPage`, `RosterPage`. | `/sections/options`, `/account-requests*`, `/users*`; section/account-request/user controllers. | `User`, `Section`, `Notification`. | Pending request keeps its chosen section; unassigned requests are visible to instructors. |
| Section management | Create/claim sections; set owner-only join passwords; inspect sections and roster counts; rename/delete subject to constraints. | `SectionsPage`, `ManagementModals`, password-notice components. | `/sections*`; `section.controller.js`. | `Section`, `User`, `Term`. | Passwords are hashed; section password changes require the instructor's current account password. |
| Roster and student administration | Search/filter roster; deactivate/reactivate or delete students; inspect progress. | `RosterPage`, `DataTable`. | `/users`, `/users/:id`, `/users/:id` DELETE; `user.controller.js`. | `User`, `Section`, progress/attempt records. | Instructors cannot edit student names, email, section, or school ID from roster; delete directly removes the user record, while dependent-record cleanup is unverified. |
| Instructor Course access | Grant/revoke shared-content authority and rotate the instructor access code. | `CourseAccessPage`. | `/users/instructors/course-access`, `/users/:id/course-access`, `/users/instructor-access-code*`; user/access-code controllers. | `User`, `CourseAccessState`, `InstructorAccessCode`, `ActivityLog`. | Explicit `true` grants content edit; last active Course access holder is protected from revocation. |
| Shared course content editing | Edit modules/lessons/media/themes/missions; archive, restore, inspect versions and history. | `ModulesOverviewPage`, `ModuleLessonsPage`, `LessonEditorPage`, history drawers. | `/modules*`, `/lessons*`, `/missions*`, `/modules/:id/activity*`; corresponding controllers. | `Module`, `Lesson`, `Mission`, `ContentVersion`, `ActivityLog`. | Requires Course access; history restore creates a new version; archives preserve results. |
| Game settings | Section-specific pass threshold, time/tries and level visibility overrides. | `GameSettingsPage`. | `/game-settings*`; `gameSettings.controller.js`. | `MissionSetting`, `MissionSession`, `MissionAttempt`, `Section`, `ActivityLog`. | Snapshot of settings is used for new game sessions/attempts; questions and answers cannot be changed here. |
| School years and snapshots | Create, rename, make current, inspect sections, and read ended-batch content snapshots. Newly created batches use the current syllabus version when one exists. | `SchoolYearsPage`, `SnapshotView`. | `/terms*`; `term.controller.js`. | `Term`, `TermSnapshot`, `ContentVersion`, `Section`, `SyllabusVersion`. | Course content stays shared; snapshots store content-version references and remain read-only. Existing unassigned terms require explicit assignment. |
| Syllabus version management | Create numbered drafts, upload the official PDF, map existing published lessons, publish immutable versions, review excluded Mission levels, and assign the current version to an active batch. | `ModulesOverviewPage`, `SyllabusManagerPage`. | `/syllabus/overview`, `/syllabus-versions*`, `/terms/:id/syllabus`, `/syllabus/assigned`; `syllabus.controller.js`. | `SyllabusVersion`, `SyllabusSequence`, `Term.syllabusVersionId`, append-only `Term.syllabusAssignments`; private GridFS PDF bucket. | PDF limit is 25 MB; existing batch records are not auto-assigned or migrated. Shared module/lesson/Mission content is not frozen per batch. |
| Notifications | User-scoped notice feed, unread count, read-one/read-all, pagination. | `NotificationBell`, `NotificationsPage`, `NotificationContext`. | `/notifications*`; `notification.controller.js`. | `Notification`, `User`. | Notifications are attached to a user; delivery/display is in-app and distinct from email. |
| Activity and content history | Per-module timeline, version views, restore, CSV export and archive actions. | Module/lesson history drawers and `historyService`. | `/modules/:moduleId/activity*`, version/archive routes; activity/module/lesson controllers. | `ActivityLog`, `ContentVersion`, `Module`, `Lesson`. | Restricted to Course access instructors; activity records avoid storing content bodies in changed-field summaries. |
| Authentication and transactional email | Login/register, instructor verification, password reset, password changes. | Auth forms and `AuthContext`. | `/auth/*`; auth, email-verification and password-reset controllers. | `User`, `InstructorAccessCode`. | Email delivery depends on external Brevo configuration and deliverability; local code cannot verify inbox receipt. |

## 8. User Workflows

### Student registration and approval

1. At `/register`, choose Student and enter name, email, school ID, current
   section, its password, account password, and terms acceptance.
2. The public section-options endpoint lists current-year sections and whether
   each is open. The server checks the section password.
3. On success the student account is pending and linked to the selected
   section; the UI confirms that instructor approval is required.
4. The instructor responsible for the section approves or rejects the request.
   Approval activates the account without moving it to another section.
5. The student signs in using email or school ID and can access student pages.

### Instructor registration and access-code verification

1. Choose Instructor and provide account details, instructor access code,
   password, and first-section details (or identify a claimable section).
2. The server verifies the access code and creates an unverified pending
   instructor request; it does not issue a protected session yet.
3. The instructor receives a six-digit email code and verifies it in
   `VerifyEmailScreen`; a resend action is available after its cooldown.
4. Successful verification activates the instructor, creates or claims the
   first section with the chosen password, and signs the instructor in.
5. They land on the instructor dashboard; shared course-edit rights are not
   implied by email verification.

### Login, session restore, and logout

1. Student enters email/school ID or instructor enters email plus password.
2. Backend validates credentials and status; an unverified instructor can be
   routed to email verification after correct credentials.
3. The client stores the JWT and bootstraps the user's current account via
   `/auth/me`. The role guard sends the user to the correct role area and
   preserves intended destinations through sign-in.
4. Logout clears token and scoped caches; invalid/expired sessions are cleared
   and the user is asked to sign in again.

### Creating a school year and managing sections

1. A Course access instructor creates an upcoming school year.
2. When ready, they make it current. The previous current year ends and its
   module/lesson versions are snapshotted; previous sections and students stay
   linked to that batch.
3. Instructors create sections in the current year or claim unassigned
   sections. They set a join password and distribute join instructions.
4. Student registration displays current-year sections; approvals and roster
   management remain scoped by section.

### Creating modules, lessons, and missions

1. A Course access instructor opens Manage Modules and creates/selects a
   module.
2. They add/reorder lessons and edit lesson content, theme, and media in the
   lesson workspace.
3. They manage mission levels associated with lessons and publish the desired
   content. Changes are versioned and recorded in module history.
4. Students see shared live content according to module/topic unlock state.
   Course access instructors may archive or restore content; archives do not
   erase its mission history or recorded results.

### Authoring a 4 A's lesson

1. A Course access instructor creates a lesson or starts a 4 A's draft for a
   legacy lesson. Draft content remains private from students.
2. The editor saves the four stage bodies and any supported formative
   interaction. The preview uses the same stage renderer as student delivery.
3. Publish validates all four stages and creates/updates the lesson's
   versioned published content. Legacy content remains unchanged until this
   explicit publish step.
4. A student reads the lesson and can submit formative answers for immediate
   feedback. Answers are not retained, scored for XP, or counted as lesson
   completion; the student still uses the existing topic completion action.

### Publishing and assigning a syllabus

1. A Course access instructor creates a numbered draft, uploads the official
   PDF (PDF content type/signature checked; maximum 25 MB), and maps at least
   one published lesson in each selected module.
2. The coverage review identifies published Mission levels associated with
   lessons omitted from the mapping. Publishing a new version archives the
   previous current version and does not change any existing batch assignment.
3. A newly created batch inherits the current published version only when its
   mapping does not omit published Mission levels. Otherwise, it remains
   unassigned until a Course access instructor explicitly reviews the mapping,
   acknowledges the impact, and provides a rationale. To change an active
   batch, select the current version in Syllabus versions.
4. Students open their assigned course content directly from Modules. The PDF
   API checks their batch's assigned version. Student module, lesson, progress, and Mission APIs
   enforce the assignment scope. Mission levels attached to excluded lessons
   remain visible in the module Mission and remain required/passable after
   mapped lessons are completed.
5. Existing active/ended terms without assignments remain unassigned until a
   Course access instructor assigns an officially reviewed version; no
   historical version is inferred from a school-year name.

### Student completion and rewards

1. The student opens the next unlocked lesson and reads its content.
2. They select **I finished this topic**. Progress is recorded and the next
   topic unlocks; after every topic is complete, the module mission unlocks.
3. The student starts an available mission level. The API creates an attempt
   session and captures relevant section, school-year, and game-setting
   context.
4. The game submits responses/actions for server validation and scoring.
   Passing unlocks the next level. Results record score, pass, time and XP.
5. Updated progress, XP, streaks, badges and leaderboard results appear in
   dashboards/profile/achievement/leaderboard views as applicable.

### Instructor student-management and analytics

1. The instructor reviews pending account requests for their sections (plus
   unassigned requests), approving individually/in bulk or rejecting.
2. In Roster, they filter by batch, section and status; deactivate/reactivate
   accounts or permanently delete students.
3. Dashboard and Student Performance show section-level summaries, topic
   mastery, risk indicators, and student histories. The instructor leaderboard
   can switch among assigned sections and ranking periods.
4. Game settings apply to new sessions for a selected section; prior results
   retain the settings in effect when played.

### Forgot Password

1. From sign-in select **Forgot password?** and enter email or school ID.
2. Enter the emailed six-digit code before it expires.
3. Verify the code to receive reset proof, then choose and confirm a compliant
   password.
4. Sign in with the new password. The reset proof is purpose-scoped and is not
   a general session token.

### Historical batch and course access

1. An ended school year has a saved snapshot of module and lesson version
   numbers.
2. A Course access instructor opens View snapshot and drills into read-only
   module/lesson copies using the referenced version records.
3. Live course edits remain shared and do not rewrite older version records or
   the snapshot references. Student attempts/progress remain in their original
   student/section/year context.

## 9. Role and Permission Matrix

| Capability | Student | Regular instructor | Instructor with Course access |
|---|---|---|---|
| Access own role dashboard/profile/notifications | Yes | Yes | Yes |
| View course modules/lessons | Yes, subject to unlock state | Yes, preview/read-only | Yes |
| Complete lessons and play missions | Yes; own records only | No student gameplay access | No student gameplay access |
| View student leaderboard | Own section only | No student leaderboard route | No student leaderboard route |
| View instructor leaderboard/performance | No | Assigned sections | Assigned sections |
| Edit own profile/avatar/password | Limited personal fields; current password required for password change | Limited personal fields; current password required for password change | Same |
| Change role, school ID, or student section through profile | No | No; student section/identity edits are restricted | No; Course access is not a general account-edit bypass |
| Register/approve student account requests | Register only; must wait for approval | Approve/reject own section requests and see unassigned requests | Same |
| Manage roster | No | View/manage students in assigned sections; status changes and delete | Same |
| Create sections / claim unassigned sections | No | Yes | Yes |
| Set/change section password | No | Only own section; confirms own password | Same |
| Rename any listed section / delete an empty section | No | Yes, within server constraints | Yes |
| Edit shared modules, lessons, missions, media, themes | No | No; preview-only | Yes |
| View/restore shared content history or archives | No | No | Yes |
| Change game settings | No | Assigned sections only | Assigned sections only |
| Create/rename/make current school years; view snapshots | No | No | Yes |
| Read assigned syllabus and download its PDF | Only the version assigned to own batch | No | No |
| Create, edit, publish syllabus versions; review Mission coverage | No | No | Yes |
| Assign/change a syllabus on an active batch | No | No | Yes; acknowledgment and rationale required if published Mission levels are excluded |
| Grant/revoke Course access; rotate instructor registration code | No | No | Yes |
| Change other instructor's account status | No | No | Course access only; server guards changes and prevents removing the last active holder |
| Access calibration tools | No in production | Yes in production | Yes in production |

There is no separate administrator role in the current role model. Course access
is a boolean capability on an instructor account, not a third user role.
Backend route middleware and controller checks are authoritative; the
conditional sidebar and read-only editor are only the matching user interface.
In particular, an instructor's Course access does not widen their section
roster, leaderboard, game-setting, or student-history scope.

## 10. Database and Content Relationships

| Record | Main relationships and purpose |
|---|---|
| `User` | Holds role, account status, identity, password hash, optional student `sectionId`, instructor `assignedSectionIds`, enrollment date, profile image, verification/reset state, Course access flag, and earned badge codes/timestamps. |
| `Term` (displayed as School year / batch) | Has name/current/started/ended metadata, optional assigned `syllabusVersionId`, and append-only `syllabusAssignments` history. Exactly one current year is enforced by a partial unique index. |
| `Section` | Belongs to a `Term` through `termId`; has a section name, one `instructorId`, and a hashed join password. The instructor relationship is also represented in `User.assignedSectionIds`. |
| `Module` | Shared course unit with unique module number, title, game type, cover and description. It is not keyed to a batch. |
| `Lesson` | Belongs to a `Module` through `moduleId`; has its order/number, title, legacy HTML or structured `fourAs` content/draft, theme and media assets. Shared across batches. |
| `Mission` | Belongs to a `Lesson` through `lessonId`; stores level number, maximum XP, scenario data and optional per-mission game type. A module mission sequence is composed from mission levels attached to its lessons. |
| `Progress` | Unique per `(studentId, lessonId)` and stores lesson state/status. |
| `MissionSession` | A live game run tied to a student and mission. Captures start/status, random/game state, `sectionId`, `termId`, and settings used; only one active run per student/mission is enforced. |
| `MissionAttempt` | Persistent result tied to student and mission; stores score, XP, time, pass state, attempt time and optional game-specific result fields. `termId` supports historical reporting. |
| `MissionSetting` | One section-specific override per `(missionId, sectionId)`; it does not duplicate the mission content. |
| `ContentVersion` | Separate lesson/module version schemas retain versioned content, including 4 A's content and draft publication history. |
| `TermSnapshot` | Separate `termSnapshots` collection (`TermSnapshot` model): term/module IDs and module version plus lesson ID/version pairs. Used to render historical course content read-only. |
| `SyllabusVersion` / `SyllabusSequence` | `SyllabusVersion` stores globally numbered draft/current/archived editions, an immutable module/lesson mapping, PDF metadata and publication actors/times. `SyllabusSequence` allocates version numbers. PDF bytes live in the private MongoDB GridFS bucket `syllabusPdfs`. |
| `Notification` | Belongs to a user; stores notification type, text/link/metadata and read state. |
| `ActivityLog` | Records who changed course/settings/term entities, when, summary and changed-field names; linked to module/lesson activity views. |
| `InstructorAccessCode` / `CourseAccessState` | Singleton-style records for hashed instructor registration code and permission-state coordination. |

### Shared versus section/batch-specific data

- Modules, lessons, and missions remain shared live course content. A Term's
  syllabus mapping filters the modules/lessons shown to students but does not
  copy or freeze their content.
- Students have one current section reference; the section determines their
  school-year batch. Instructor assignments may cover multiple sections.
- Student progress and attempts are student-specific. Attempts and sessions
  can carry the school year and session settings that applied when played.
- Game-setting overrides are scoped to a section and mission level.
- School-year snapshots preserve references to the course versions at the year
  boundary. They do not create independent, editable course copies for each
  batch. A Term separately records its assigned syllabus and assignment audit
  history; pre-existing Terms are not automatically backfilled.
- Badges are represented as earned codes/timestamps on the user rather than a
  separate badge collection. The catalog and rules are code-defined.

## 11. Existing System Limitations

The following are implementation constraints or unverified areas, not claims
about live production data:

1. **Legacy lessons still require gradual conversion.** The 4 A's schema and
   publication checks apply to new structured content, but existing legacy
   lessons are not mass-converted. A legacy lesson stays readable until an
   instructor explicitly publishes its 4 A's draft.
2. **Syllabus assignments are explicit for existing batches.** A new batch
   inherits the current version at creation only when its mapping does not
   omit published Mission levels. Otherwise it remains unassigned until a
   Course access instructor reviews and confirms the edition; older/current
   batches remain unassigned. No migration or inferred historical assignment
   runs.
3. **Live course content is shared.** A syllabus mapping selects which shared
   modules/lessons a batch sees, but it does not pin lesson or Mission content
   versions. Term snapshots still capture module/lesson version references
   only when a batch ends.
4. **No standalone quizzes.** The inspected backend model and route structure
   has mission/attempt systems, not a separate quiz feature. Game levels are
   the implemented scored practice/assessment mechanism.
5. **Mission coverage needs careful review.** When selected syllabus mappings
   omit lessons that carry published Mission levels, the levels stay in their
   Module Mission and remain required. Assignment therefore requires Course
   access acknowledgment and a rationale. Mission content is not versioned by
   syllabus.
6. **Current course semantics include fixed module-number assumptions.** The
   game-family mapping and some badge rules identify modules 1–5 by number.
   Changing module numbering or meaning should account for those dependencies.
7. **Course access is a broad content-editor switch.** It gates shared content,
   history and school-year administration. It is not a finer-grained permission
   set for individual content areas.
8. **Some operation scope differs by action.** Student data and settings are
   section-scoped, but the instructor Sections page exposes an all-sections
   directory with rename/delete controls; deletion is blocked while any
   students remain. Password changes remain owner-only.
9. **External service status is not visible in local code.** Live email receipt,
   verified Brevo sender/domain status, deployed environment settings, and
   production database contents cannot be confirmed from this source review.
10. **Student deletion cleanup is unclear.** The roster UI warns that a student's
   attempts and progress will be removed, but the inspected
   `user.controller.js` delete handler directly deletes the `User` record and
   no related-record cleanup was found in the inspected deletion path. Whether
   another database-level cleanup mechanism exists is unverified; do not assume
   dependent progress, attempts, or notifications are cascaded.
11. **PDF storage depends on the configured MongoDB deployment.** Syllabus
   PDFs use the private `syllabusPdfs` GridFS bucket and a 25 MB application
   limit. This code path has not been exercised against production storage;
   backup, retention, and operational recovery policies remain to be verified.
12. **Data-dependent dashboard content is not asserted.** The actual number of
    active sections, users, modules, attempts, and current-year data depends on
    the connected database and was not queried.
13. **Authentication panel composition is unverified.** Access to
    `frontend/src/components/auth/AuthPanel.jsx` was denied, so its exact
    subflow composition and state-specific messages could not be checked.
    Individual auth forms, services, routes, and backend handlers were
    inspected separately; panel-specific transitions should be treated as
    unknown.
14. **README alignment is unverified.** Access to `README.md` was denied for
    this documentation pass. The technical description is based on inspected
    application source and supporting feature documents; any README-specific
    description or discrepancy has not been checked here.

## 12. Compatibility with Proposed Improvements

The proposed 4 A's and syllabus workflows now have workspace implementations.
The notes below identify the integration behavior and remaining compatibility
decisions, not unimplemented first-release features. No production migration or
deployment is implied.

### Mandatory 4 A's lesson framework

**Implemented:** `Lesson` holds structured `fourAs` published content and a
private `fourAsDraft`; `LessonEditorPage` edits each stage, `LessonDocument`
renders both legacy and structured lessons, and lesson version history
snapshots/restores the new fields. New lessons start unpublished. Students keep
the existing lesson ID and completion model.

**Integration points and conflicts:**

- Each stage requires non-empty sanitized learner-facing content to publish.
  Supported formative checks return feedback without retaining a grade,
  student answer, progress event, or XP award.
- Existing legacy lessons are still converted manually and gradually; they
  retain current published content until an instructor publishes a complete
  structured draft.
- Existing progress is tied to lesson identity, not individual stages.
  Stage-level completion/analytics would be a separate behavior and data
  change.

**Backward compatibility:** retain existing HTML and media behavior while
supporting structured-stage fields; author or convert lessons gradually;
ensure old version records and snapshots still render unchanged. An incomplete
draft is not student-visible.

### Syllabus version management

**Implemented:** `SyllabusVersion` and `SyllabusSequence` provide numbered
draft/current/archived versions; mappings reference existing published
Modules/Lessons. Course access routes and Edit Syllabus in Manage Modules manage drafts,
PDF upload, publication, Mission coverage, and active-batch assignment.
`Term.syllabusVersionId` and append-only `syllabusAssignments` preserve the
assignment state and changes. New batches inherit the current version when
its mapping does not omit published Mission levels; otherwise the instructor
must explicitly assign it after acknowledging the coverage. Existing Terms
are not backfilled.

PDF bytes use a private MongoDB GridFS bucket (`syllabusPdfs`), with PDF
signature/content validation and a 25 MB maximum. Student PDF access is scoped
to the student's own assigned version. Module, lesson, mission and progress
responses apply the student's assigned mapping server-side.

**Possible integration points and risks:**

- Syllabus mappings filter shared content but do not pin Lesson/Mission
  versions per batch. Term snapshots still capture content versions at batch
  end; they do not represent a frozen syllabus edition.
- Existing Terms remain unassigned until a Course access instructor confirms
  an official edition. Do not infer editions from school-year names.
- Mission levels tied to omitted lessons stay in the module Mission and remain
  required. Assignment demands explicit acknowledgement and rationale; this
  does not hide or remove levels.
- Verify GridFS backup, retention, recovery and availability on the target
  MongoDB deployment before uploading an official production PDF.
- Existing content versions and completed student progress should remain
  readable if a syllabus version is archived or superseded. Assignment changes
  should not rewrite old attempt, progress, or snapshot references.
- Module-number-sensitive game mapping, badge rules and possibly content
  tooling must be preserved if a syllabus revision reorganizes module
  numbering. Stable IDs or explicit syllabus mapping are safer than treating
  module numbers as version identities.

## 13. Recommendations and Implementation Considerations

1. Select the appropriate official syllabus edition for each existing batch
   through the Course access interface; do not guess historical assignments or
   perform a production backfill without explicit authorization.
2. Pilot 4 A's conversions gradually, validating instructional quality and
   preserving each lesson's ID, progress and Mission relationships.
3. Confirm GridFS availability, backup, retention and recovery procedures on
   the target MongoDB deployment before uploading an official production PDF.
4. Decide separately whether future batches must pin exact Lesson and Mission
   content versions. The current syllabus mapping scopes shared live content
   and does not freeze it.
5. Preserve stable module and lesson identities because progress, attempts,
   badges, histories, and game configuration refer to those records. Review
   module-number-based mappings before any renumbering.
6. Keep backend authorization authoritative. In particular, test permission
   combinations for assigned versus unassigned sections, Course access, and
   changes affecting archived or historical content.
7. When validating future email workflows, distinguish the application's
   provider/API acceptance from actual recipient delivery. Production sender
   verification and deployment settings require separate operational checks.

### Areas not verified

- Current live MongoDB contents and production account/section assignments.
- Whether a production email is delivered to a recipient's inbox, or whether
  the Brevo sender/domain is currently verified.
- Current live Vercel/Render deployment configuration and runtime health.
- Production media/PDF object storage and retention behavior.
- Any production-only feature flag or code path not represented in this
  workspace.

### Source map

| Area | Main paths |
|---|---|
| Frontend routing and auth guards | `frontend/src/routes/AppRouter.jsx`, `frontend/src/routes/RequireRole.jsx` |
| Shared shell and role navigation | `frontend/src/components/layout/AppShell.jsx`, `frontend/src/layouts/StudentLayout.jsx`, `frontend/src/layouts/InstructorLayout.jsx` |
| Auth/session/API | `frontend/src/components/auth/`, `frontend/src/context/AuthContext.jsx`, `frontend/src/services/authService.js`, `frontend/src/services/apiClient.js` |
| Student pages | `frontend/src/pages/student/` |
| Instructor pages | `frontend/src/pages/instructor/` |
| Mission engines | `frontend/src/components/missions/`, `frontend/src/components/missions3d/` |
| Frontend API service layer | `frontend/src/services/` |
| Backend routes/controllers | `backend/routes/`, `backend/controllers/` |
| Backend models | `backend/models/` |
| 4 A's lesson schema and validation | `backend/models/fourAsSchemas.js`, `backend/utils/fourAs.js`, `backend/utils/contentHistory.js` |
| Syllabus versions, assignment scope and private PDFs | `backend/models/SyllabusVersion.js`, `backend/models/Term.js`, `backend/controllers/syllabus.controller.js`, `backend/utils/studentSyllabus.js`, `backend/utils/syllabusStorage.js` |
| Role and ownership checks | `backend/middleware/auth.js`, `backend/utils/instructorSections.js` |
| Email and templates | `backend/mail/`, `backend/controllers/emailVerification.controller.js`, `backend/controllers/passwordReset.controller.js` |
| Existing focused feature documentation | `docs/terms-and-snapshots.md`, `docs/history-log.md`, `docs/section-passwords.md`, `docs/instructor-verification.md`, `docs/game-settings.md` |
