# AgriCore Use Case Audit

Read-only audit of the current use case diagram (`AgriCore_diagram.pdf`) against the code in this repository, following the ITP140 "How to Make a Use Case Diagram" guide.

Nothing in the code or the database was changed. Every claim cites the file that proves it. Paths are relative to the repository root. Where something could not be confirmed from the code, it says **unverified**.

---

## 0. What I read

**The guide (ITP140 Use Case Diagram Full Guide, 15 slides).** All slides are images, and every one was readable, including:

- the building-blocks table (slide 4);
- the sample "Online enrollment system" diagram (slide 7);
- the template (slide 10);
- the filled-in UC-02 example (slide 11).

The template used in section 4 is the guide's own twelve fields:

| Field | Field |
|---|---|
| Use case ID | Trigger |
| Use case name | Main flow |
| Primary actor | Alternative flows |
| Secondary actor | Exception flows |
| Description | Postconditions |
| Preconditions | Includes / extends |

**`AgriCore_diagram.pdf` (1 page, image).** Readable. Observations about the drawing itself:

| # | What the drawing shows | Guide rule it breaks |
|---|---|---|
| D1 | A plain line joins **Register Account** to **Log In**, and another joins **Log In** to **Access Learning Module**. | "Drawing lines between ... use cases without include/extend" (slide 13). |
| D2 | **Register Account** appears to have no line to the Student actor; its only line goes to Log In. | "Every use case should connect to at least one actor" (slide 6, step 5). |
| D3 | The Instructor actor is not connected to **Log In**, although instructors sign in. | The diagram omits a real instructor goal (slide 6, step 7). |
| D4 | Three ovals are cut off: "Manage Learning", "Manage Student" and "View Feedback on". Your message names them "Manage Learning Modules & Content", "Manage Student Roster & Progress" and "View Feedback on Performance". | "Names that differ between the diagram, descriptions, and other chapters" (slide 13). |
| D5 | Two use cases start with "Manage". | "Naming use cases with vague words like 'Manage'" (slide 13). |
| D6 | The boundary title sits above the box. The guide's sample places it inside the boundary. | Cosmetic only. |

D2 is read off an image, so it is reported as "appears to".

The actors are outside the boundary and the Student is on the left, as the guide asks.

---

## 1. Verdict on each use case in the current diagram

| # | Current use case | Verdict | Evidence (page/route → service → endpoint) |
|---|---|---|---|
| 1 | Register Account | **Implemented**, students only | `/register` and the landing-page dialog (`frontend/src/routes/AppRouter.jsx`); form in `frontend/src/components/auth/RegisterForm.jsx`; `POST /api/auth/register` in `backend/routes/auth.routes.js` → `register()` in `backend/controllers/auth.controller.js`. The account is created as `pending` and no token is issued. Any role other than student is refused with 403. |
| 2 | Log In | **Implemented**, both actors | `/login` and the landing dialog; `frontend/src/components/auth/LoginForm.jsx` (sign in with email or school ID); `POST /api/auth/login` → `login()` in `auth.controller.js`. Pending and deactivated accounts get their own messages. |
| 3 | Access Learning Module | **Implemented** | Student routes `/student/modules`, `/student/modules/:moduleId` and `/student/lessons/:lessonId` (`AppRouter.jsx`); `frontend/src/pages/student/ModulesPage.jsx`, `ModuleDetailPage.jsx`, `LessonViewerPage.jsx`; lock rules in `frontend/src/utils/curriculum.js`; data from `GET /api/modules`, `/api/lessons` and `/api/progress`. Opening a topic records `in-progress` through `PATCH /api/progress` (`markLessonViewed` in `frontend/src/services/progressService.js`). |
| 4 | View Gamified Dashboard (XP, Level, Achievements) | **Implemented** | `/student` → `frontend/src/pages/student/StudentDashboard.jsx` and `frontend/src/components/student/DashboardWidgets.jsx`. Widgets: welcome banner with streak, level bar and total XP; Current Module; Achievements; Leaderboard; Active Objectives; Weekly Activity. Built by `getStudentDashboard()` in `progressService.js`. |
| 5 | Complete Mission Activity | **Implemented** (five game types) | `/student/missions` (`MissionsPage.jsx`) and `/student/missions/:missionId/play` (`MissionPlayPage.jsx`); games in `frontend/src/components/missions/*`; `POST /api/missionAttempts` → `createMissionAttempt()` in `backend/controllers/missionAttempt.controller.js`, which re-scores the answers on the server. |
| 6 | **Take Module Quiz** | **Not found in the code** | The word "quiz" appears in no file under `frontend/src`, `backend/controllers`, `backend/models`, `backend/routes` or `backend/constants`. No quiz route, page, model or endpoint exists. The only assessments are the mission levels of each topic. Whether the proposal planned a quiz was **not checked** in this audit. |
| 7 | View Feedback on Performance | **Partly implemented** | Students see feedback only on the **result screen right after an attempt**: `frontend/src/components/missions/MissionResult.jsx`, built from the server's scoring breakdown by `frontend/src/components/missions/missionFeedback.js` (details below). There is no page to revisit feedback for an earlier attempt and no instructor-written feedback. The profile's "Recent Missions" card (`frontend/src/pages/student/ProfilePage.jsx`) shows only pass/fail, score, XP and time. |
| 8 | View Leaderboard & Section Ranking | **Implemented**, but section-only | `/student/leaderboard` → `frontend/src/pages/student/LeaderboardPage.jsx`, with tabs "Overall Rank", "This Week" and "By Module"; `GET /api/leaderboard?sectionId=&period=overall\|week\|module` → `backend/controllers/leaderboard.controller.js`. The subtitle reads "rankings are visible only within your section". There is no ranking of sections against each other, so "Section Ranking" means the ranking *inside* the student's section. |
| 9 | Manage Learning Modules & Content | **Implemented**, but the name is too vague (see the split in section 3) | `/instructor/modules`, `/instructor/modules/:moduleId` and `/instructor/modules/:moduleId/lessons/:lessonId` (`ModulesOverviewPage.jsx`, `ModuleLessonsPage.jsx`, `LessonEditorPage.jsx`); endpoints `POST/PATCH/DELETE /api/modules`, `/api/lessons` (including `PATCH /api/lessons/reorder`) and `/api/missions` in `backend/routes/*.routes.js`, all `requireRole('instructor')`. |
| 10 | Monitor Student Performance | **Implemented** | `/instructor/performance` → `frontend/src/pages/instructor/StudentPerformancePage.jsx`: summary tiles, Topic Mastery Heatmap, "Individual Student Lesson Records" with a status filter, and a history modal (`components/instructor/StudentHistoryModal.jsx`). Rules are in `frontend/src/utils/analytics.js` and `frontend/src/constants/rules.js`. Data comes from `GET /api/users`, `/api/missionAttempts` and `/api/progress`. |
| 11 | Manage Student Roster & Progress | **Partly implemented**: the roster is fully implemented; progress is view-only | `/instructor/roster` → `frontend/src/pages/instructor/RosterPage.jsx` (edit, change section, deactivate, reactivate, bulk deactivate, delete; "Add student" was removed); `PATCH /api/users/:id` and `DELETE /api/users/:id` in `backend/routes/user.routes.js`. No screen lets an instructor change a student's progress; progress only changes when the student plays. The name is also vague. |

### What "View Feedback on Performance" actually shows

After every submitted attempt, `MissionResult.jsx` shows the following.

**Header and score:**

- a headline: "Mission Cleared!", "Module Cleared!" or "Not quite yet";
- on a fail, the line "You need 70% to pass. Review the feedback below and try again — only improvements earn more XP.";
- a score ring, XP earned, the level bar and total XP;
- "Level up!" and a "Rank #x → #y" pill when they apply.

**Unlocks and badges:**

- unlock banners for a new topic or module;
- newly earned badges.

**A "Feedback" list, one line per item, with a tick or a cross** (`missionFeedback.js`):

| Game type | What the feedback lines say |
|---|---|
| Decision-Making | For each scenario: the card chosen, the best decision, and the explanation. |
| Identification | Symptoms marked (x of y, with −5 per mark on healthy tissue), the pathogen with its scientific name, wrong guesses (−25 each), and "Why". |
| Matching | Each column's answer, the correct match, the "Beat the clock (+10)" result, and the pest explanation. |
| Drag-and-Drop | Each target's label and, if wrong, the correct label; then the specimen explanation. |
| Strategy & Management | The diagnosis, the tactics combination, the environmental score and grade, and "Why". |

**Actions:** "Back to Module", "Try Again" or "Play Again", and a link to the next step.

Once the student leaves this screen, it cannot be reopened.

---

## 2. Features in the code that the diagram does not show

### Both actors

| Feature | Evidence |
|---|---|
| **Log out**: clears the token and the cached course data, then returns to the landing page `/`. | "Log out" in `frontend/src/components/layout/AppShell.jsx`; `logout()` in `frontend/src/context/AuthContext.jsx` and `frontend/src/services/authService.js`. Local only; there is no server endpoint. |
| **Forgot password / reset password**: a three-step flow (send code, verify code, choose new password). | `frontend/src/components/auth/PasswordResetFlow.jsx`; `POST /api/auth/forgot-password`, `/verify-reset-code` and `/reset-password` → `backend/controllers/passwordReset.controller.js`; limits in `backend/utils/passwordReset.js`. |
| **Change password** (Profile → Security → "Change Password"). | `frontend/src/components/common/SecurityCard.jsx`; `PATCH /api/auth/change-password` → `changePassword()` in `auth.controller.js`. |
| **Profile page and profile picture** (upload, change, remove). | Student: `/student/profile` → `ProfilePage.jsx`. Instructor: `/instructor/profile` → `InstructorProfilePage.jsx` and `ProfileDetailsCard.jsx`. Picture: `frontend/src/components/common/AvatarUploader.jsx` → `uploadAvatar` and `removeAvatar` in `frontend/src/services/userService.js` → `PATCH /api/users/:id { avatarUrl }`. **No screen edits one's own name or email**, although the API would accept it (`EDITABLE` in `backend/controllers/user.controller.js`). |
| **Notifications**: bell with an unread count, polled every 30 s; "Mark all as read"; "View all notifications" page with an unread filter. | `frontend/src/components/common/NotificationBell.jsx`, `frontend/src/context/NotificationContext.jsx` (`POLL_MS = 30000`), `frontend/src/pages/NotificationsPage.jsx`; `GET /api/notifications`, `/unread-count`, `PATCH /read-all` and `/:id/read` in `backend/routes/notification.routes.js`. Types are listed in `backend/models/Notification.js`. |
| **Section leaderboard** (the instructor has one too). | Student: `LeaderboardPage.jsx`. Instructor: `/instructor/leaderboard` → `InstructorLeaderboardPage.jsx` ("Section Leaderboard", restricted to the instructor's assigned sections). |

### Student

| Feature | Evidence |
|---|---|
| **Achievements page**: "Personal Records" (Longest Streak, Perfect Missions, Best XP Day, Section Rank) and "Awards", showing earned and locked badges. | `/student/achievements` → `frontend/src/pages/student/AchievementsPage.jsx`. Reached through "View all" on the dashboard and profile, not from the sidebar. |
| **Badges awarded automatically** by the server (10 badges). | `backend/constants/badges.js`, `backend/utils/badgeRules.js`, `backend/utils/awards.js`; awarded inside `createMissionAttempt()`. |
| **Missions page**: every mission level per module, with lock state. | `/student/missions` → `MissionsPage.jsx` (sidebar label "Mission"). |
| **Mission intro**: "how to play" and "Review Topic". | `MissionPlayPage.jsx`, with `HOW_TO_PLAY` in `missionFeedback.js`. |

### Instructor: content

| Feature | Evidence |
|---|---|
| **Create module**: title, game type and optional cover. | `frontend/src/components/instructor/AddModuleTile.jsx` → `POST /api/modules`. |
| **Rename module and edit its cover image** (upload or remove), on the "Module settings" card. | `ModuleLessonsPage.jsx` → `updateModuleTitle` and `updateModuleCover` in `frontend/src/services/moduleService.js` → `PATCH /api/modules/:id`. |
| **Delete module**, only when it has no lessons. | `ModuleLessonsPage.jsx`; `deleteModule()` in `backend/controllers/module.controller.js` returns 409 while lessons remain. |
| **Add lesson** (title plus optional description). | "Add Lesson" in `ModuleLessonsPage.jsx` → `POST /api/lessons`. |
| **Reorder lessons** (long-press and drag). | `frontend/src/components/instructor/ReorderableLessonList.jsx` → `PATCH /api/lessons/reorder`. |
| **Rename lesson and edit its content** ("Lesson Content Editor" tab, "Save Lesson"). | `LessonEditorPage.jsx` → `PATCH /api/lessons/:id`. |
| **Rich-text editor features** (see the list below). | `frontend/src/components/instructor/RichTextEditor.jsx`, `ColorMenu.jsx`, `editorExtensions.jsx`. |
| **Delete lesson**, which renumbers the remaining lessons. | `LessonEditorPage.jsx` → `DELETE /api/lessons/:id` (`backend/controllers/lesson.controller.js`). |
| **Media tab**: upload an image or video with title, type and caption, or remove it (1.5 MB limit). | `frontend/src/components/instructor/MediaManager.jsx`; `uploadMediaAsset` and `removeMediaAsset` in `frontend/src/services/lessonService.js`. `updateMediaAsset` exists in the service but **no screen calls it**. |
| **Mission levels** ("Missions" tab): add, edit (game-specific fields, max XP, timer), "Preview as student", duplicate, and delete (which also deletes students' attempts on that level). | `frontend/src/components/instructor/MissionManager.jsx`, `missionEditor/MissionEditor.jsx`, `missionEditor/PreviewModal.jsx`; `POST`, `PATCH` and `DELETE /api/missions` (`backend/controllers/mission.controller.js`); validation in `backend/utils/missionValidation.js`. |

The rich-text editor's tools:

- **Text formatting:** paragraph, heading, subheading, bold, italic, underline, strikethrough.
- **Colour:** highlight and text colour.
- **Structure:** bulleted and numbered lists, quote, divider, and Note, Tip and Warning callouts.
- **Alignment:** left, centre and right.
- **Insertions:** links, images (upload or URL, alt text, layout), the media library, and video embeds.
- **History:** undo, redo and clear formatting.

### Instructor: class

| Feature | Evidence |
|---|---|
| **Instructor dashboard**: "Dashboard Overview" with "Pending approvals", "Syllabus Descriptive Analytics" (module completion and "Top Diagnostic Blindspots") and "Students Progress", filtered by section. | `/instructor` → `frontend/src/pages/instructor/InstructorDashboard.jsx`, `components/instructor/InstructorWidgets.jsx`; `getInstructorDashboard()` in `frontend/src/services/analyticsService.js`. |
| **Account requests by section**: one view per section with its count, "All my sections", approve, reject (rejecting deletes the pending record) and "Approve all" for the section shown. Only the instructor's own sections (and unassigned ones). The sidebar badge shows how many are pending. | `/instructor/requests` → `AccountRequestsPage.jsx`; `listAccountRequests`, `approveStudent`, `approveAllInSection` and `rejectStudent` in `userService.js` → `/api/account-requests` (`accountRequest.controller.js`). Approval notifies the student (`notifyAccountApproved` in `backend/utils/notify.js`). |
| **Roster** ("Manage Roster and Enrollment"): edit student (name, email, school ID, section, status), deactivate, reactivate, bulk deactivate, delete permanently, and search and filter by status. | `RosterPage.jsx`; `updateRosterStudent`, `setUserStatus`, `removeRosterStudent` and `deleteUser` in `userService.js` → `/api/users`. "Add student" was removed (`POST /api/users` answers 410); students join with a section password. |
| **Sections**: "My sections" (open or closed, change the section password, copy join instructions), "Create section" with a required section password, rename, assign or unassign an instructor, and delete (refused while students are enrolled). | `/instructor/sections` → `SectionsPage.jsx`, `components/instructor/ManagementModals.jsx`; `POST`, `PATCH` and `DELETE /api/sections` → `backend/controllers/section.controller.js`. |
| **Student performance**: summary tiles (Students, Average progress, Avg. assessment score, Sudden drops, At risk), Topic Mastery Heatmap, per-student records with status, and a "Student Performance History" modal. | `StudentPerformancePage.jsx`, `InstructorWidgets.jsx` (`MasteryHeatmap`), `StudentHistoryModal.jsx`; rules in `frontend/src/utils/analytics.js`. |
| **At-risk notification**, sent when a student's average best score first falls below 60% (after at least 3 missions). | `detectAtRiskTransition()` in `backend/utils/awards.js`; `notifyStudentAtRisk()` in `notify.js`. |
| **Instructor leaderboard** ("Section Leaderboard"). | `InstructorLeaderboardPage.jsx`. |

### Not present (checked, so it is not added)

- **Instructor self-registration.** The backend refuses it (`auth.controller.js`, `register()`).
- **Administrator role.** It does not exist; only `student` and `instructor` are used (`backend/controllers/user.controller.js`, `managementRefusal`).
- **Application data model page.** None is registered in `frontend/src/routes/AppRouter.jsx`; `docs/data-model.dbml` is a documentation artifact, not an application page.
- **Quizzes.** See section 1.
- **Editing another instructor's account.** This is refused with 403 (`managementRefusal`).

---

## 3. Verified, corrected use case list

**How the names were chosen:**

- Every name is verb + noun, matching the app's wording where the app has one.
- The four diagrams follow the guide's "one overview plus one diagram per module" advice (slide 13).
- Log In is not drawn as «include» on every use case (you allowed only 1–2 «extend» relationships and no include). Instead, every use case outside the overview lists "signed in (UC-02)" as a precondition.
- "Within 10 to 12" is treated as a **maximum**, per slide 13. The student diagram therefore has only 6 use cases rather than padded ones.

### Overview (shared): 9 use cases

| ID | Use case | Actor(s) |
|---|---|---|
| UC-01 | Register Account | Student |
| UC-02 | Log In | Student, Instructor |
| UC-03 | Reset Password | Student, Instructor |
| UC-04 | Log Out | Student, Instructor |
| UC-05 | Change Password | Student, Instructor |
| UC-06 | View Profile | Student, Instructor |
| UC-07 | Change Profile Picture | Student, Instructor |
| UC-08 | View Notifications | Student, Instructor |
| UC-09 | View Section Leaderboard | Student, Instructor |

### Student diagram: 6 use cases

| ID | Use case | Actor |
|---|---|---|
| UC-10 | View Gamified Dashboard | Student |
| UC-11 | Access Learning Module | Student |
| UC-12 | Complete Mission Activity | Student |
| UC-13 | View Mission Feedback | Student |
| UC-14 | Earn Badge | Student |
| UC-15 | View Achievements | Student |

### Instructor content-management diagram: 11 use cases

| ID | Use case | Actor |
|---|---|---|
| UC-16 | Create Module | Instructor |
| UC-17 | Edit Module Settings | Instructor |
| UC-18 | Delete Module | Instructor |
| UC-19 | Add Lesson | Instructor |
| UC-20 | Edit Lesson Content | Instructor |
| UC-21 | Reorder Lessons | Instructor |
| UC-22 | Delete Lesson | Instructor |
| UC-23 | Add Lesson Media | Instructor |
| UC-24 | Add Mission Level | Instructor |
| UC-25 | Edit Mission Level | Instructor |
| UC-26 | Delete Mission Level | Instructor |

### Instructor class-management diagram: 12 use cases

| ID | Use case | Actor |
|---|---|---|
| UC-27 | View Instructor Dashboard | Instructor |
| UC-28 | Approve Account Request | Instructor |
| UC-29 | Reject Account Request | Instructor |
| UC-30 | Add Student | Instructor |
| UC-31 | Edit Student Details | Instructor |
| UC-32 | Change Student Status | Instructor |
| UC-33 | Delete Student | Instructor |
| UC-34 | Create Section | Instructor |
| UC-35 | Rename Section | Instructor |
| UC-36 | Assign Section Instructor | Instructor |
| UC-37 | Delete Section | Instructor |
| UC-38 | Monitor Student Performance | Instructor |

### Mapping from the old diagram

| Old use case | Becomes |
|---|---|
| Register Account | UC-01 |
| Log In | UC-02 |
| Access Learning Module | UC-11 |
| View Gamified Dashboard (XP, Level, Achievements) | UC-10, plus UC-15 for the full achievements page |
| Complete Mission Activity | UC-12 |
| Take Module Quiz | **Removed.** No quiz exists in the code. |
| View Feedback on Performance | UC-13, renamed because the feedback is per mission attempt |
| View Leaderboard & Section Ranking | UC-09, now shared, since instructors have it too |
| Manage Learning Modules & Content | Split into UC-16 to UC-26 |
| Monitor Student Performance | UC-38 |
| Manage Student Roster & Progress | Split into UC-28 to UC-37. "Progress" is not editable; it is monitored in UC-38. |

### Suggested «extend» relationships (only these two)

1. **Earn Badge «extend» Complete Mission Activity.** Badges are awarded only when a rule is met after a submitted attempt, and a plain attempt earns none. The rules are first pass, module cleared, 100% score, a 5-day streak, a fast timed pass, and top 3 in the section (`backend/utils/badgeRules.js`, called from `createMissionAttempt()`). That makes it optional and conditional, which is what the guide reserves «extend» for (slide 6, step 6).
2. **Reset Password «extend» Log In.** It is an optional branch the user takes from the sign-in form ("Forgot password?" in `LoginForm.jsx`) only when they cannot sign in.

No other include or extend lines are suggested.

- **View Mission Feedback** is shown automatically after every attempt. It is drawn as its own use case with that precondition, rather than as an «include», which you ruled out.
- **Log In** is a precondition, not an «include».

---

## 4. Use case descriptions (guide template)

Rules quoted below come from the code:

| Rule | Value | Source |
|---|---|---|
| Pass mark | 70% | `PASSING_SCORE`, `backend/constants/rules.js` |
| XP per level | 500 | `XP_PER_LEVEL`, same file |
| XP award | `round(maxXP × score / 100)`, only when passed; a replay earns only the gain over the previous best passed score | `calculateXpAward()`, `backend/utils/gamification.js` |
| Minimum password length | 8 | `backend/constants/auth.js` |
| Reset code | 6 digits, valid 15 min, 5 wrong tries, 3 requests per 15 min | `backend/utils/passwordReset.js` |
| Upload limit | 1.5 MB | `MAX_MOCK_UPLOAD_BYTES`, `frontend/src/constants/rules.js` |
| Lock rules | Module 1 open; Module N opens when N−1 is cleared; Topic N opens when N−1 is completed; a topic is completed when every mission level in it is passed | `frontend/src/utils/curriculum.js` |

### UC-01 Register Account

| Field | Content |
|---|---|
| Use case ID | UC-01 |
| Use case name | Register Account |
| Primary actor | Student |
| Secondary actor | Instructor (receives the request) |
| Description | A student creates an account, which waits for an instructor's approval before it can be used. |
| Preconditions | The student has no account with the same email or school ID. At least one section is open (its instructor set a section password), and the student has that password from their instructor. |
| Trigger | The student chooses to create an account from the landing page or `/register`. |
| Main flow | 1. The system displays the registration form, with the open sections (name and instructor name) from the public section list.<br>2. The student enters first and last name, email, school ID and section; a "Section password" box appears under the section, and the student types the password from their instructor; then the password and confirmation.<br>3. The student submits the form.<br>4. The system validates the input and checks the section password on the server.<br>5. The system saves the account with the status "pending", in that section only.<br>6. The system notifies the instructor(s) of that section: "<Student> asked to join <Section>".<br>7. The system shows "Request sent. Your instructor for <Section> will approve your account." |
| Alternative flows | 2a. The student leaves the section password box empty and submits: a dialog "Enter the password for <Section>" asks for it, with Join and Cancel; Join continues at step 4. |
| Exception flows | 4a. A field is missing or invalid: the system shows the matching message (for example "School ID number must be in the format …").<br>4b. The email or school ID is already registered: the system shows "That email address is already registered." or "That school ID number is already registered."<br>4c. The section password is wrong (or the section is closed or does not exist): "That section password is not correct." in the dialog; nothing is created.<br>4d. Too many wrong section passwords: "Too many tries. Please wait and try again."<br>1a. No section is open: "No sections are open yet. Please ask your instructor." and Create account is disabled. |
| Postconditions | A pending student account exists and appears in the instructor's Account Requests. The student cannot sign in until it is approved. |
| Includes / extends | None. Approval happens in UC-28. |

Sources: `RegisterForm.jsx`, `authService.register`, `auth.controller.js` `register()`, `notify.js` `notifyAccountRequest()`.

### UC-02 Log In

| Field | Content |
|---|---|
| Use case ID | UC-02 |
| Use case name | Log In |
| Primary actor | Student, Instructor |
| Secondary actor | None |
| Description | A user signs in with an email or school ID and a password and reaches the home page for their role. |
| Preconditions | The user has an account with a password set. |
| Trigger | The user chooses Login on the landing page or opens `/login`. |
| Main flow | 1. The system displays the sign-in form with a Student/Instructor toggle.<br>2. The user enters an email or school ID and a password.<br>3. The user submits the form.<br>4. The system checks the credentials.<br>5. The system checks that the account is active.<br>6. The system starts a session (valid 7 days by default).<br>7. The system opens the Student dashboard or the Instructor dashboard, based on the account's actual role. |
| Alternative flows | 1a. The user cannot remember the password: UC-03 Reset Password.<br>2a. The toggle only changes the field label and hint; an account of either role can sign in from either setting. |
| Exception flows | 4a. Unknown account or wrong password: the system shows one combined message and does not reveal which part was wrong.<br>5a. The account is pending: "Your account is waiting for approval by your instructor."<br>5b. The account is deactivated: "This account has been deactivated. Please contact your instructor." |
| Postconditions | The user is signed in and sees their role's dashboard. |
| Includes / extends | Extended by UC-03 Reset Password. |

Sources: `LoginForm.jsx`, `auth.controller.js` `login()`, `middleware/auth.js` (`TOKEN_TTL`), `RequireRole.jsx`.

### UC-03 Reset Password

| Field | Content |
|---|---|
| Use case ID | UC-03 |
| Use case name | Reset Password |
| Primary actor | Student, Instructor |
| Secondary actor | None. The email service is outside the system and is not drawn as an actor. |
| Description | A user who has forgotten the password receives an emailed code and sets a new password. |
| Preconditions | The user is signed out. The server's email sending is configured. |
| Trigger | The user chooses "Forgot password?" on the sign-in form. |
| Main flow | 1. The system asks for an email address or school ID.<br>2. The user enters it.<br>3. The system emails a 6-digit code, valid for 15 minutes, and shows a neutral message.<br>4. The user enters the code.<br>5. The system verifies the code.<br>6. The user enters and confirms a new password of at least 8 characters.<br>7. The system saves the new password and ends the reset session.<br>8. The system shows "Password updated" and offers to return to sign-in. |
| Alternative flows | 4a. The user goes back to step 1 to request a new code; the identifier is kept. |
| Exception flows | 3a. No such account: the system shows the same neutral message and sends nothing.<br>3b. More than 3 requests in 15 minutes: the same neutral message, and no new code is sent.<br>3c. Email is not configured: "Password reset email is not configured on this server."<br>5a. Wrong or expired code: "That code is incorrect or has expired." After 5 wrong tries the code is cancelled.<br>7a. The reset session has expired: "This reset session has expired. Start again to get a new code." |
| Postconditions | The account has the new password, and the old code and session can no longer be used. |
| Includes / extends | Extends UC-02 Log In. |

Sources: `PasswordResetFlow.jsx`, `passwordReset.controller.js`, `utils/passwordReset.js`.

### UC-04 Log Out

| Field | Content |
|---|---|
| Use case ID | UC-04 |
| Use case name | Log Out |
| Primary actor | Student, Instructor |
| Secondary actor | None |
| Description | The user ends the session on this device and returns to the public home page. |
| Preconditions | The user is signed in (UC-02). |
| Trigger | The user chooses "Log out" in the sidebar (also in the mobile menu). |
| Main flow | 1. The user chooses to log out.<br>2. The system closes the menu.<br>3. The system forgets the session and the cached course data on this device.<br>4. The system stops checking for notifications.<br>5. The system shows the landing page. |
| Alternative flows | None. |
| Exception flows | None found in the code. |
| Postconditions | No session remains on the device. Opening a protected page now leads to the sign-in page. |
| Includes / extends | None. |

Sources: `AppShell.jsx` `handleLogout`, `AuthContext.jsx` `logout`, `NotificationContext.jsx`, `RequireRole.jsx`.

### UC-05 Change Password

| Field | Content |
|---|---|
| Use case ID | UC-05 |
| Use case name | Change Password |
| Primary actor | Student, Instructor |
| Secondary actor | None |
| Description | A signed-in user replaces their password after confirming the current one. |
| Preconditions | The user is signed in (UC-02). |
| Trigger | The user chooses "Change Password" in the Security section of the profile. |
| Main flow | 1. The system shows the change-password form.<br>2. The user enters the current password, a new password and its confirmation.<br>3. The user submits.<br>4. The system checks the new password: at least 8 characters, matching the confirmation, and different from the current one.<br>5. The system verifies the current password.<br>6. The system saves the new password and confirms. |
| Alternative flows | 2a. The user cancels, and nothing changes. |
| Exception flows | 4a. A rule is not met: the matching message is shown.<br>5a. The current password is wrong: "Current password is incorrect." |
| Postconditions | The user signs in with the new password from now on. |
| Includes / extends | None. |

Sources: `SecurityCard.jsx`, `authService.changePassword`, `auth.controller.js` `changePassword()`.

### UC-06 View Profile

| Field | Content |
|---|---|
| Use case ID | UC-06 |
| Use case name | View Profile |
| Primary actor | Student, Instructor |
| Secondary actor | None |
| Description | The user views their account details and, for students, a progress summary. |
| Preconditions | The user is signed in (UC-02). |
| Trigger | The user opens "Profile" in the sidebar. |
| Main flow | 1. The user opens the profile.<br>2. The system shows the picture, name, role and account information: full name, email, ID number (students only) and role.<br>3. For an instructor, the system also lists the assigned sections.<br>4. For a student, the system also shows Total XP, Level, Day streak, Topics cleared, Badges, Module Progress and Recent Missions (score and XP per attempt). |
| Alternative flows | 4a. The student follows "View all" to UC-15 View Achievements. |
| Exception flows | The profile cannot be loaded: the system shows an error with a retry option. |
| Postconditions | None; nothing is changed. |
| Includes / extends | None. |

Sources: `ProfilePage.jsx`, `InstructorProfilePage.jsx`, `ProfileDetailsCard.jsx`.

### UC-07 Change Profile Picture

| Field | Content |
|---|---|
| Use case ID | UC-07 |
| Use case name | Change Profile Picture |
| Primary actor | Student, Instructor |
| Secondary actor | None |
| Description | The user uploads, replaces or removes their profile picture. |
| Preconditions | The user is on their profile (UC-06). |
| Trigger | The user chooses to change the profile picture. |
| Main flow | 1. The user selects an image file.<br>2. The system checks that it is an image of at most 1.5 MB.<br>3. The system saves the picture to the account.<br>4. The system shows the new picture everywhere the user's avatar appears. |
| Alternative flows | 1a. The user removes the current picture, and the system shows the initials instead. |
| Exception flows | 2a. Not an image: "Choose an image file (PNG, JPG or WebP)."<br>2b. Too large: "Images must be 1.5 MB or smaller." |
| Postconditions | The account has the new picture, or none. |
| Includes / extends | None. |

Sources: `AvatarUploader.jsx`, `userService.uploadAvatar` and `removeAvatar`, `user.controller.js` `updateUser()`.

### UC-08 View Notifications

| Field | Content |
|---|---|
| Use case ID | UC-08 |
| Use case name | View Notifications |
| Primary actor | Student, Instructor |
| Secondary actor | None |
| Description | The user reads system notifications and marks them as read. |
| Preconditions | The user is signed in (UC-02). |
| Trigger | The user opens the bell in the top bar. |
| Main flow | 1. The system shows the unread count on the bell, refreshed every 30 seconds.<br>2. The user opens the bell.<br>3. The system lists recent notifications.<br>4. The user opens a notification, which is marked as read.<br>5. The user marks all as read, or opens "View all notifications".<br>6. The system shows the full list, with an option to show only unread ones. |
| Alternative flows | 3a. There are none: "No notifications at the moment." |
| Exception flows | The list cannot be loaded: an error is shown. |
| Postconditions | The chosen notifications are marked read, and the unread count updates. |
| Includes / extends | None. |

Students receive: badge earned, mission passed, module cleared and account approved. Instructors receive: new account request and "may need support" (at risk).

Sources: `NotificationBell.jsx`, `NotificationContext.jsx`, `NotificationsPage.jsx`, `backend/utils/notify.js`, `backend/models/Notification.js`.

### UC-09 View Section Leaderboard

| Field | Content |
|---|---|
| Use case ID | UC-09 |
| Use case name | View Section Leaderboard |
| Primary actor | Student, Instructor |
| Secondary actor | None |
| Description | The user views the XP ranking of the students in one section. |
| Preconditions | The user is signed in (UC-02). A student must be in a section; an instructor must have at least one assigned section. |
| Trigger | The user opens "Leaderboard" in the sidebar. |
| Main flow | 1. The system shows the ranking for the student's own section, or for the instructor's first assigned section.<br>2. The user chooses "Overall Rank", "This Week" or "By Module".<br>3. For "By Module", the user picks a module.<br>4. The system ranks the students by XP for that period. Equal XP shares a rank.<br>5. On "Overall Rank", the system shows each student's movement since a week ago.<br>6. For a student, the system highlights their row and shows "Your Rank" out of the section total. |
| Alternative flows | 1a. An instructor switches to another of their assigned sections. |
| Exception flows | 4a. No one has XP yet: "No XP earned yet".<br>1b. An instructor with no sections: "No assigned sections". |
| Postconditions | None; nothing is changed. |
| Includes / extends | None. |

Sources: `LeaderboardPage.jsx`, `InstructorLeaderboardPage.jsx`, `leaderboardService.js`, `leaderboard.controller.js`.

### UC-10 View Gamified Dashboard

| Field | Content |
|---|---|
| Use case ID | UC-10 |
| Use case name | View Gamified Dashboard |
| Primary actor | Student |
| Secondary actor | None |
| Description | The student sees XP, level, streak, current module, objectives and recent activity at a glance. |
| Preconditions | The student is signed in (UC-02). |
| Trigger | The student signs in or opens "Dashboard". |
| Main flow | 1. The system greets the student and shows the day streak.<br>2. The system shows the level and its progress (500 XP per level) and total XP.<br>3. The system shows the Current Module and its progress.<br>4. The system shows Active Objectives: the next mission or topic, "Pass 3 missions this week" and, if the student has a streak, keeping it.<br>5. The system shows an Achievements preview, a Leaderboard preview and the Weekly Activity chart.<br>6. The student follows an objective or preview to the related page. |
| Alternative flows | 4a. Everything is done: "All caught up". |
| Exception flows | The dashboard cannot be loaded: an error with a retry option. |
| Postconditions | None; nothing is changed. |
| Includes / extends | None. |

Sources: `StudentDashboard.jsx`, `DashboardWidgets.jsx`, `progressService.getStudentDashboard` (`WEEKLY_PASS_GOAL = 3`).

### UC-11 Access Learning Module

| Field | Content |
|---|---|
| Use case ID | UC-11 |
| Use case name | Access Learning Module |
| Primary actor | Student |
| Secondary actor | None |
| Description | The student opens an unlocked module and reads one of its topics. |
| Preconditions | The student is signed in (UC-02). |
| Trigger | The student opens "Modules". |
| Main flow | 1. The system shows "Course Modules", each locked, available, in progress or completed.<br>2. The student opens an unlocked module.<br>3. The system lists its topics with their states.<br>4. The student opens an unlocked topic.<br>5. The system shows the topic content and media, and records the topic as started.<br>6. The system shows the topic's mission levels and best scores.<br>7. The student moves to the previous or next unlocked topic, or starts a mission (UC-12). |
| Alternative flows | 3a. The module has no topics yet: "No topics yet". |
| Exception flows | 4a. The topic is locked: "This topic is locked. Complete the previous topic first." |
| Postconditions | The topic is marked as started for the student. A completed topic is never set back. |
| Includes / extends | None. |

Lock rules: Module 1 is open, Module N opens when Module N−1 is cleared, Topic N opens when Topic N−1 is completed, and a topic is completed when all its mission levels are passed.

Sources: `ModulesPage.jsx`, `ModuleDetailPage.jsx`, `LessonViewerPage.jsx`, `utils/curriculum.js`, `progressService.markLessonViewed`.

### UC-12 Complete Mission Activity

| Field | Content |
|---|---|
| Use case ID | UC-12 |
| Use case name | Complete Mission Activity |
| Primary actor | Student |
| Secondary actor | None |
| Description | The student plays a mission level of a topic and receives a score and XP. |
| Preconditions | The student is signed in (UC-02). The mission's topic is unlocked. |
| Trigger | The student starts a mission from a topic, the Missions page or a dashboard objective. |
| Main flow | 1. The system shows the mission intro with how to play.<br>2. The student starts the mission.<br>3. The student plays the module's game: Decision-Making, Identification, Matching, Drag-and-Drop or Strategy & Management.<br>4. The student finishes, and the system submits the answers and time spent.<br>5. The system scores the answers itself; 70% or more is a pass.<br>6. If passed, the system awards XP: maxXP × score ÷ 100, minus the previous best passed XP on that mission.<br>7. The system records the attempt and marks the topic completed once every level in it is passed.<br>8. The system notifies the student of a first pass or a module cleared.<br>9. The system shows the result (UC-13). |
| Alternative flows | 1a. The student chooses "Review Topic" and returns to UC-11.<br>6a. Failed, or no improvement on a replay: 0 XP is awarded.<br>7a. Completing a topic or module unlocks the next one. |
| Exception flows | 2a. The mission is locked: "This mission is locked. Complete the previous topic first."<br>4a. Submission fails: an error is shown and nothing is recorded. |
| Postconditions | An attempt with score, XP and pass flag is saved, and the student's progress, XP, level and rank reflect it. |
| Includes / extends | Extended by UC-14 Earn Badge. |

Sources: `MissionPlayPage.jsx`, `missionService.submitAttempt`, `missionAttempt.controller.js`, `utils/gamification.js`, `utils/scoring.js`.

### UC-13 View Mission Feedback

| Field | Content |
|---|---|
| Use case ID | UC-13 |
| Use case name | View Mission Feedback |
| Primary actor | Student |
| Secondary actor | None |
| Description | Right after an attempt, the student sees the result and item-by-item feedback explaining what was right and wrong. |
| Preconditions | The student has just submitted a mission attempt (UC-12). |
| Trigger | The system finishes scoring the attempt. |
| Main flow | 1. The system shows "Mission Cleared!", "Module Cleared!" or "Not quite yet".<br>2. The system shows the score, XP earned, level progress and total XP, with "Level up!" and rank change when they apply.<br>3. The system shows any newly unlocked topic or module.<br>4. The system shows any newly earned badges.<br>5. The system lists feedback lines, each marked correct or incorrect, with the correct answer and an explanation.<br>6. The student goes back to the module, tries or plays again, or continues to the next step. |
| Alternative flows | 1a. On a fail, the system reminds the student that 70% is needed and that only improvements earn more XP. |
| Exception flows | None found in the code. |
| Postconditions | None. The feedback is not stored and cannot be reopened later. |
| Includes / extends | None. It follows UC-12 as a precondition rather than an «include». |

Sources: `MissionResult.jsx`, `missionFeedback.js`.

### UC-14 Earn Badge

| Field | Content |
|---|---|
| Use case ID | UC-14 |
| Use case name | Earn Badge |
| Primary actor | Student |
| Secondary actor | None |
| Description | When an attempt meets a badge rule, the student is awarded that badge. |
| Preconditions | A mission attempt has just been recorded (UC-12), and the student does not already hold the badge. |
| Trigger | The system checks the badge rules after the attempt is saved. |
| Main flow | 1. The system evaluates the badge rules against all of the student's attempts.<br>2. The system finds the badges the student now qualifies for.<br>3. The system adds them to the student's awards with the date.<br>4. The system notifies the student ("Badge earned: …").<br>5. The system shows the new badges on the result screen. |
| Alternative flows | 2a. No rule is newly met: nothing is awarded and the use case ends. |
| Exception flows | 3a. Awarding fails: the attempt is still saved and scored, and the failure is only logged. |
| Postconditions | The badge appears as earned in UC-15. |
| Includes / extends | Extends UC-12 Complete Mission Activity. |

The rules are:

- **First Harvest:** first pass.
- **Five module badges (Crop Guardian to IPM Strategist):** every mission in that module passed.
- **Sharp Eye:** 100% on any mission.
- **Steady Grower:** a mission played on 5 days in a row.
- **Quick Scout:** a timed pass with at least half the countdown left.
- **Top Grower:** top 3 in the section with at least one pass.

Sources: `backend/constants/badges.js`, `backend/utils/badgeRules.js`, `backend/utils/awards.js`, `missionAttempt.controller.js`.

### UC-15 View Achievements

| Field | Content |
|---|---|
| Use case ID | UC-15 |
| Use case name | View Achievements |
| Primary actor | Student |
| Secondary actor | None |
| Description | The student reviews earned and locked badges and personal records. |
| Preconditions | The student is signed in (UC-02). |
| Trigger | The student chooses "View all" on the dashboard or profile Achievements card. |
| Main flow | 1. The system shows "Achievements".<br>2. The system shows Personal Records: Longest Streak, Perfect Missions, Best XP Day and Section Rank.<br>3. The system shows the Awards: earned badges first, then locked ones with what is needed to earn them.<br>4. The system shows the total XP earned. |
| Alternative flows | None. |
| Exception flows | The page cannot be loaded: an error with a retry option. |
| Postconditions | None; nothing is changed. |
| Includes / extends | None. |

Sources: `AchievementsPage.jsx`, `badgeService.getStudentAchievements`.

### UC-16 Create Module

| Field | Content |
|---|---|
| Use case ID | UC-16 |
| Use case name | Create Module |
| Primary actor | Instructor |
| Secondary actor | None |
| Description | The instructor adds a new learning module with its game type. |
| Preconditions | The instructor is signed in (UC-02). |
| Trigger | The instructor chooses "Add module" on "Manage Modules". |
| Main flow | 1. The system shows the new-module form.<br>2. The instructor enters the module title.<br>3. The instructor chooses the mission game type.<br>4. Optionally, the instructor adds a cover image.<br>5. The instructor saves.<br>6. The system validates the input and gives the module the next module number.<br>7. The system shows the new module in the list. |
| Alternative flows | 5a. The instructor cancels, and nothing is created. |
| Exception flows | 6a. A required field is missing or the image is invalid: a message is shown. |
| Postconditions | The new module exists. It is locked for students until the previous module is cleared. |
| Includes / extends | None. |

Sources: `AddModuleTile.jsx`, `moduleService.createModule`, `module.controller.js`.

### UC-17 Edit Module Settings

| Field | Content |
|---|---|
| Use case ID | UC-17 |
| Use case name | Edit Module Settings |
| Primary actor | Instructor |
| Secondary actor | None |
| Description | The instructor renames a module or changes or removes its cover image. |
| Preconditions | The instructor is signed in (UC-02). The module exists. |
| Trigger | The instructor opens a module and uses "Module settings". |
| Main flow | 1. The system shows the module's title and cover image.<br>2. The instructor edits the title and saves it.<br>3. The system saves the new title.<br>4. The instructor uploads a new cover image.<br>5. The system saves the cover and shows it. |
| Alternative flows | 4a. The instructor removes the cover, and the module shows its default look. |
| Exception flows | 3a. Empty title: a message is shown.<br>5a. Invalid or oversized image: a message is shown. |
| Postconditions | Students and instructors see the new title and cover. |
| Includes / extends | None. |

Sources: `ModuleLessonsPage.jsx`, `moduleService.updateModuleTitle` and `updateModuleCover`.

### UC-18 Delete Module

| Field | Content |
|---|---|
| Use case ID | UC-18 |
| Use case name | Delete Module |
| Primary actor | Instructor |
| Secondary actor | None |
| Description | The instructor removes an empty module. |
| Preconditions | The instructor is signed in (UC-02). The module has no lessons. |
| Trigger | The instructor chooses "Delete module" in the module settings. |
| Main flow | 1. The system asks for confirmation, noting that later modules will be renumbered.<br>2. The instructor confirms.<br>3. The system checks that the module has no lessons.<br>4. The system deletes the module and renumbers the modules after it.<br>5. The system returns to the module list. |
| Alternative flows | 2a. The instructor cancels. |
| Exception flows | 3a. The module still has lessons: "This module still has n lessons. Delete its lessons first." |
| Postconditions | The module no longer exists, and module numbers stay continuous. |
| Includes / extends | None. |

Sources: `ModuleLessonsPage.jsx`, `module.controller.js` `deleteModule()`.

### UC-19 Add Lesson

| Field | Content |
|---|---|
| Use case ID | UC-19 |
| Use case name | Add Lesson |
| Primary actor | Instructor |
| Secondary actor | None |
| Description | The instructor adds a lesson (a "topic" for students) to a module. |
| Preconditions | The instructor is signed in (UC-02). The module exists. |
| Trigger | The instructor chooses "Add Lesson" in a module. |
| Main flow | 1. The system shows the Add Lesson form.<br>2. The instructor enters the lesson title and an optional short description.<br>3. The instructor saves.<br>4. The system creates the lesson at the end of the module, using the description as its opening paragraph.<br>5. The system opens the lesson so its content can be added (UC-20). |
| Alternative flows | 3a. The instructor cancels. |
| Exception flows | 4a. Missing title: a message is shown. |
| Postconditions | The new lesson is the last in the module. |
| Includes / extends | None. |

Sources: `ModuleLessonsPage.jsx`, `lessonService.createLesson`, `lesson.controller.js`.

### UC-20 Edit Lesson Content

| Field | Content |
|---|---|
| Use case ID | UC-20 |
| Use case name | Edit Lesson Content |
| Primary actor | Instructor |
| Secondary actor | None |
| Description | The instructor renames a lesson and writes or formats its content in the rich-text editor. |
| Preconditions | The instructor is signed in (UC-02). The lesson exists. |
| Trigger | The instructor opens a lesson. |
| Main flow | 1. The system shows the "Lesson Content Editor" with the title and content.<br>2. The instructor edits the title.<br>3. The instructor writes and formats content: headings, text styles, text and highlight colours, lists, quotes, callouts, alignment, links, images and embedded video.<br>4. The instructor saves the lesson.<br>5. The system cleans the content and saves it.<br>6. The system confirms the save. |
| Alternative flows | 4a. The instructor discards the changes. |
| Exception flows | 5a. The save fails: the error is shown and the edits stay in the editor. |
| Postconditions | Students see the updated lesson. |
| Includes / extends | None. |

Sources: `LessonEditorPage.jsx`, `RichTextEditor.jsx`, `lessonService.updateLesson`.

### UC-21 Reorder Lessons

| Field | Content |
|---|---|
| Use case ID | UC-21 |
| Use case name | Reorder Lessons |
| Primary actor | Instructor |
| Secondary actor | None |
| Description | The instructor changes the order of the lessons in a module. |
| Preconditions | The instructor is signed in (UC-02). The module has two or more lessons. |
| Trigger | The instructor long-presses a lesson in the module's list. |
| Main flow | 1. The instructor drags the lesson to its new position.<br>2. The instructor releases it.<br>3. The system saves the new order and renumbers the lessons.<br>4. The system shows the list in the new order. |
| Alternative flows | 1a. A short tap opens the lesson instead (UC-20). |
| Exception flows | 3a. The save fails: the error is shown and the list returns to the saved order. |
| Postconditions | Lessons are numbered in the new order, which also decides the students' unlock order. |
| Includes / extends | None. |

Sources: `ReorderableLessonList.jsx`, `ModuleLessonsPage.jsx`, `lesson.controller.js` `reorderLessons()`.

### UC-22 Delete Lesson

| Field | Content |
|---|---|
| Use case ID | UC-22 |
| Use case name | Delete Lesson |
| Primary actor | Instructor |
| Secondary actor | None |
| Description | The instructor removes a lesson together with its mission levels. |
| Preconditions | The instructor is signed in (UC-02). The lesson exists. |
| Trigger | The instructor chooses "Delete" in the lesson editor. |
| Main flow | 1. The system asks for confirmation and explains what will be removed.<br>2. The instructor confirms.<br>3. The system deletes the lesson, its mission levels and the students' progress for it.<br>4. The system renumbers the remaining lessons.<br>5. The system returns to the module. |
| Alternative flows | 2a. The instructor cancels. |
| Exception flows | 3a. The deletion fails: the error is shown. |
| Postconditions | The lesson is gone and numbering stays continuous. Students' attempts on its missions are **not** deleted (see Inconsistency I-3). |
| Includes / extends | None. |

Sources: `LessonEditorPage.jsx`, `lesson.controller.js` `deleteLesson()`.

### UC-23 Add Lesson Media

| Field | Content |
|---|---|
| Use case ID | UC-23 |
| Use case name | Add Lesson Media |
| Primary actor | Instructor |
| Secondary actor | None |
| Description | The instructor attaches an image or video to a lesson, or removes one. |
| Preconditions | The instructor is signed in (UC-02). The lesson exists. |
| Trigger | The instructor opens the lesson's "Media" tab and chooses "Upload media". |
| Main flow | 1. The system shows the upload form.<br>2. The instructor chooses a file.<br>3. The instructor enters a title, type and optional caption.<br>4. The instructor uploads.<br>5. The system checks that the file is an image or video of at most 1.5 MB.<br>6. The system saves it to the lesson and lists it.<br>7. Students see the media below the lesson content. |
| Alternative flows | 2a. The instructor removes an existing item after confirming "Remove media?". |
| Exception flows | 5a. Wrong type: "Upload an image or video file."<br>5b. Too large: a size message is shown. |
| Postconditions | The lesson's media list is updated. |
| Includes / extends | None. |

Sources: `MediaManager.jsx`, `lessonService.uploadMediaAsset` and `removeMediaAsset`.

### UC-24 Add Mission Level

| Field | Content |
|---|---|
| Use case ID | UC-24 |
| Use case name | Add Mission Level |
| Primary actor | Instructor |
| Secondary actor | None |
| Description | The instructor creates a new mission level for a lesson, using the module's game type. |
| Preconditions | The instructor is signed in (UC-02). The lesson exists. |
| Trigger | The instructor opens the lesson's "Missions" tab and adds a level. |
| Main flow | 1. The system shows the mission editor for the module's game type.<br>2. The instructor fills in the scenario fields.<br>3. The instructor sets the maximum XP and, where the game has one, the timer.<br>4. Optionally, the instructor previews the mission as a student.<br>5. The instructor saves.<br>6. The system validates the mission and adds it as the next level number. |
| Alternative flows | 1a. The instructor duplicates an existing level, which is added as the next level. |
| Exception flows | 6a. A field is invalid or missing (for example "Mission title is required."): the problems are shown. |
| Postconditions | Students see the new level under the lesson. |
| Includes / extends | None. |

Sources: `MissionManager.jsx`, `missionEditor/MissionEditor.jsx`, `PreviewModal.jsx`, `mission.controller.js`, `utils/missionValidation.js`.

### UC-25 Edit Mission Level

| Field | Content |
|---|---|
| Use case ID | UC-25 |
| Use case name | Edit Mission Level |
| Primary actor | Instructor |
| Secondary actor | None |
| Description | The instructor changes an existing mission level's content, XP or timer. |
| Preconditions | The instructor is signed in (UC-02). The level exists. |
| Trigger | The instructor opens a level from the "Missions" tab. |
| Main flow | 1. The system shows the level in the mission editor, with how many attempts it already has.<br>2. The instructor edits its fields, maximum XP or timer.<br>3. Optionally, the instructor previews the mission as a student.<br>4. The instructor saves.<br>5. The system validates and saves the changes. |
| Alternative flows | 2a. The instructor leaves without saving and confirms "Discard changes". |
| Exception flows | 5a. Validation fails: the problems are shown. |
| Postconditions | Students play the updated level. Past attempts keep their scores. |
| Includes / extends | None. |

Sources: `MissionEditor.jsx`, `missionService.updateMission`, `mission.controller.js`.

### UC-26 Delete Mission Level

| Field | Content |
|---|---|
| Use case ID | UC-26 |
| Use case name | Delete Mission Level |
| Primary actor | Instructor |
| Secondary actor | None |
| Description | The instructor removes a mission level and the students' attempts on it. |
| Preconditions | The instructor is signed in (UC-02). The level exists. |
| Trigger | The instructor chooses to delete a level. |
| Main flow | 1. The system warns that students' attempts on this level will also be deleted.<br>2. The instructor confirms.<br>3. The system deletes the level and its attempts.<br>4. The system renumbers the remaining levels.<br>5. The system reports how many attempts were removed. |
| Alternative flows | 2a. The instructor cancels. |
| Exception flows | 3a. The deletion fails: the error is shown. |
| Postconditions | The level and its attempts are gone, and students' XP no longer counts them. |
| Includes / extends | None. |

Sources: `MissionManager.jsx`, `mission.controller.js` `deleteMission()`.

### UC-27 View Instructor Dashboard

| Field | Content |
|---|---|
| Use case ID | UC-27 |
| Use case name | View Instructor Dashboard |
| Primary actor | Instructor |
| Secondary actor | None |
| Description | The instructor sees pending approvals and class-wide progress at a glance. |
| Preconditions | The instructor is signed in (UC-02). |
| Trigger | The instructor signs in or opens "Dashboard". |
| Main flow | 1. The system shows "Dashboard Overview" with a welcome.<br>2. The system shows "Pending approvals".<br>3. The system shows "Syllabus Descriptive Analytics": module completion and "Top Diagnostic Blindspots".<br>4. The system shows "Students Progress".<br>5. The instructor filters by section.<br>6. The instructor follows a card to the related page. |
| Alternative flows | 3a. No data yet: "No blindspots yet". |
| Exception flows | The dashboard cannot be loaded: an error with a retry option. |
| Postconditions | None; nothing is changed. |
| Includes / extends | None. |

Sources: `InstructorDashboard.jsx`, `InstructorWidgets.jsx`, `analyticsService.getInstructorDashboard`.

### UC-28 Approve Account Request

| Field | Content |
|---|---|
| Use case ID | UC-28 |
| Use case name | Approve Account Request |
| Primary actor | Instructor |
| Secondary actor | Student (notified) |
| Description | The instructor approves a pending student so the student can sign in. |
| Preconditions | The instructor is signed in (UC-02). A pending request exists (UC-01). |
| Trigger | The instructor opens "Account Requests". The sidebar shows the pending count. |
| Main flow | 1. The system lists every pending student with their details and section.<br>2. The instructor approves a request.<br>3. The system makes the account active.<br>4. The system notifies the student "Your account was approved".<br>5. The system removes the request from the list. |
| Alternative flows | 1a. There are no requests: "No pending requests". |
| Exception flows | 3a. Approval fails: the error is shown. |
| Postconditions | The student can sign in and appears on the roster. |
| Includes / extends | None. |

Sources: `AccountRequestsPage.jsx`, `userService.approveStudent`, `user.controller.js` `updateUser()`, `notify.js`.

### UC-29 Reject Account Request

| Field | Content |
|---|---|
| Use case ID | UC-29 |
| Use case name | Reject Account Request |
| Primary actor | Instructor |
| Secondary actor | None |
| Description | The instructor turns down a pending request. The record is removed so the person can register again. |
| Preconditions | The instructor is signed in (UC-02). A pending request exists. |
| Trigger | The instructor chooses to reject a request in "Account Requests". |
| Main flow | 1. The system asks "Reject this request?".<br>2. The instructor confirms.<br>3. The system checks that the account is still pending.<br>4. The system deletes the pending account.<br>5. The system removes it from the list. |
| Alternative flows | 2a. The instructor cancels. |
| Exception flows | 3a. The account is no longer pending: "Only a pending request can be rejected." |
| Postconditions | The email and school ID are free to register again. The student is not notified. |
| Includes / extends | None. |

Sources: `AccountRequestsPage.jsx`, `userService.rejectStudent`.

### UC-30 Add Student (removed)

Removed: the roster no longer has "Add student", and `POST /api/users` answers 410. Students join a section with its section password (UC-01) and are approved per section (UC-28). The table below is kept for the record.

| Field | Content |
|---|---|
| Use case ID | UC-30 |
| Use case name | Add Student |
| Primary actor | Instructor |
| Secondary actor | None |
| Description | The instructor creates a student account directly, skipping the approval queue. |
| Preconditions | The instructor is signed in (UC-02). The instructor has at least one section. |
| Trigger | The instructor chooses "Add student" on the roster. |
| Main flow | 1. The system shows the add-student form.<br>2. The instructor enters the name, email, optional school ID and section.<br>3. The instructor saves.<br>4. The system validates the input.<br>5. The system creates an active student account with the default starting password.<br>6. The system confirms that the student can sign in straight away. |
| Alternative flows | 3a. The instructor cancels. |
| Exception flows | 4a. Missing name, invalid email or no section: a message is shown.<br>4b. The email is already in use: "That email address is already in use." |
| Postconditions | The student is active and on the roster. |
| Includes / extends | None. |

Sources: `RosterPage.jsx`, `userService.createStudent`, `user.controller.js` `createUser()`.

### UC-31 Edit Student Details

| Field | Content |
|---|---|
| Use case ID | UC-31 |
| Use case name | Edit Student Details |
| Primary actor | Instructor |
| Secondary actor | None |
| Description | The instructor corrects a student's details or moves the student to another section. |
| Preconditions | The instructor is signed in (UC-02). The student is in one of the instructor's sections. |
| Trigger | The instructor chooses to edit a student on the roster. |
| Main flow | 1. The system shows "Edit student" with the current details.<br>2. The instructor changes the first or last name, email, school ID, section or status.<br>3. The instructor chooses "Save changes".<br>4. The system validates the changes and checks that the new section is also the instructor's.<br>5. The system saves the changes and refreshes the roster. |
| Alternative flows | 3a. The instructor cancels. |
| Exception flows | 4a. Empty name or invalid email: a message is shown.<br>4b. The email is used by someone else: "That email address is already in use."<br>4c. The section is not the instructor's: refused. |
| Postconditions | The student's details or section are updated. |
| Includes / extends | None. |

Sources: `RosterPage.jsx`, `userService.updateRosterStudent`, `user.controller.js`.

### UC-32 Change Student Status

| Field | Content |
|---|---|
| Use case ID | UC-32 |
| Use case name | Change Student Status |
| Primary actor | Instructor |
| Secondary actor | None |
| Description | The instructor deactivates a student, keeping their progress, or reactivates them. |
| Preconditions | The instructor is signed in (UC-02). The student is in one of the instructor's sections. |
| Trigger | The instructor chooses to deactivate or reactivate a student on the roster. |
| Main flow | 1. For deactivation, the system asks for confirmation and explains that progress is kept and the student can be reactivated.<br>2. The instructor confirms.<br>3. The system marks the student inactive.<br>4. The system confirms the change and refreshes the roster. |
| Alternative flows | 1a. Reactivate: the system marks the student active again without asking.<br>1b. Bulk: the instructor selects several students and deactivates them together. |
| Exception flows | 3a. The change fails: the error is shown. |
| Postconditions | An inactive student cannot sign in, and an open session stops working. A reactivated student can sign in again. |
| Includes / extends | None. |

Sources: `RosterPage.jsx`, `userService.setUserStatus` and `removeRosterStudent`, `middleware/auth.js` (refuses inactive accounts).

### UC-33 Delete Student

| Field | Content |
|---|---|
| Use case ID | UC-33 |
| Use case name | Delete Student |
| Primary actor | Instructor |
| Secondary actor | None |
| Description | The instructor permanently removes a student's account. |
| Preconditions | The instructor is signed in (UC-02). The target is a student. |
| Trigger | The instructor chooses to delete a student on the roster. |
| Main flow | 1. The system asks "Delete this student?" and suggests deactivating instead.<br>2. The instructor confirms "Delete permanently".<br>3. The system checks that the target is a student and not the instructor's own account.<br>4. The system deletes the account.<br>5. The system confirms and refreshes the roster. |
| Alternative flows | 2a. The instructor cancels. |
| Exception flows | 3a. The target is not a student: "Instructors can only manage student accounts." |
| Postconditions | The account no longer exists. Its attempts and progress records are **not** deleted by the server (see Inconsistency I-2). |
| Includes / extends | None. |

Sources: `RosterPage.jsx`, `userService.deleteUser`, `user.controller.js` `deleteUser()`.

### UC-34 Create Section

| Field | Content |
|---|---|
| Use case ID | UC-34 |
| Use case name | Create Section |
| Primary actor | Instructor |
| Secondary actor | None |
| Description | The instructor adds a class section, optionally with an instructor. |
| Preconditions | The instructor is signed in (UC-02). |
| Trigger | The instructor chooses "Create Section" on "Sections". |
| Main flow | 1. The system shows the section form.<br>2. The instructor enters the section name.<br>3. Optionally, the instructor chooses an instructor.<br>4. The instructor saves.<br>5. The system creates the section and confirms "Section created." |
| Alternative flows | 4a. The instructor cancels. |
| Exception flows | 5a. Missing name or an inactive instructor: a message is shown. |
| Postconditions | The section appears in the Sections list and in the registration form's section list. |
| Includes / extends | None. |

Sources: `SectionsPage.jsx`, `ManagementModals.jsx`, `sectionService.createSection`, `section.controller.js`.

### UC-35 Rename Section

| Field | Content |
|---|---|
| Use case ID | UC-35 |
| Use case name | Rename Section |
| Primary actor | Instructor |
| Secondary actor | None |
| Description | The instructor changes a section's name. |
| Preconditions | The instructor is signed in (UC-02). The section exists. |
| Trigger | The instructor chooses to rename a section. |
| Main flow | 1. The system shows the current name.<br>2. The instructor enters the new name.<br>3. The instructor saves.<br>4. The system saves it and confirms "Section renamed." |
| Alternative flows | 3a. The instructor cancels. |
| Exception flows | 4a. Empty name: a message is shown. |
| Postconditions | The new name appears everywhere the section is shown. |
| Includes / extends | None. |

Sources: `SectionsPage.jsx`, `sectionService.updateSection`.

### UC-36 Assign Section Instructor

| Field | Content |
|---|---|
| Use case ID | UC-36 |
| Use case name | Assign Section Instructor |
| Primary actor | Instructor |
| Secondary actor | None |
| Description | The instructor sets or clears the instructor responsible for a section. |
| Preconditions | The instructor is signed in (UC-02). The section exists. |
| Trigger | The instructor chooses to assign an instructor to a section. |
| Main flow | 1. The system lists the instructors.<br>2. The instructor picks one, or none.<br>3. The instructor chooses "Save assignment".<br>4. The system checks that the chosen instructor is active.<br>5. The system saves the assignment and confirms "Instructor assigned." or "Instructor unassigned." |
| Alternative flows | 3a. The instructor cancels. |
| Exception flows | 4a. Inactive instructor: "Only active instructors can be assigned to a section." |
| Postconditions | The assigned instructor sees the section on the roster and leaderboard and receives its at-risk alerts. |
| Includes / extends | None. |

Sources: `SectionsPage.jsx`, `ManagementModals.jsx`, `sectionService.assignInstructor`.

### UC-37 Delete Section

| Field | Content |
|---|---|
| Use case ID | UC-37 |
| Use case name | Delete Section |
| Primary actor | Instructor |
| Secondary actor | None |
| Description | The instructor removes a section that has no students. |
| Preconditions | The instructor is signed in (UC-02). No students are enrolled in the section. |
| Trigger | The instructor chooses to delete a section. |
| Main flow | 1. The system asks "Delete section?" and explains the rule.<br>2. The instructor confirms.<br>3. The system checks that no students are enrolled.<br>4. The system removes the section from every instructor's assignments.<br>5. The system deletes the section and confirms "Section deleted." |
| Alternative flows | 2a. The instructor cancels. |
| Exception flows | 3a. Students are still enrolled: "Move the n enrolled student(s) to another section first." |
| Postconditions | The section no longer exists. |
| Includes / extends | None. |

Sources: `SectionsPage.jsx`, `section.controller.js` `deleteSection()`.

### UC-38 Monitor Student Performance

| Field | Content |
|---|---|
| Use case ID | UC-38 |
| Use case name | Monitor Student Performance |
| Primary actor | Instructor |
| Secondary actor | None |
| Description | The instructor reviews class and individual performance to find students who need support. |
| Preconditions | The instructor is signed in (UC-02). |
| Trigger | The instructor opens "Student Performance", or follows an at-risk notification. |
| Main flow | 1. The system shows the totals: Students, Average progress, Avg. assessment score, Sudden drops and At risk.<br>2. The system shows the Topic Mastery Heatmap, banded as Mastered ≥85, Proficient ≥70, Developing ≥55, and Struggling below that.<br>3. The system lists each student's lesson records with a status: At Risk, Sudden Drop, In Progress or On Track.<br>4. The instructor filters by section or status, or searches.<br>5. The instructor opens a student's history.<br>6. The system shows "Student Performance History": total XP, weighted score, time spent, attempts and each attempt. |
| Alternative flows | 5a. The student has no attempts: "No attempts yet." |
| Exception flows | The data cannot be loaded: an error with a retry option. |
| Postconditions | None; nothing is changed. |
| Includes / extends | None. |

Status rules, in priority order:

1. **At Risk:** no attempts, inactive for 7 days or more, average best score under 60, or progress under half the section average.
2. **Sudden Drop:** a drop of 20 points or more across the last 3 attempts.
3. **In Progress:** below the section average.
4. **On Track:** everyone else.

Sources: `StudentPerformancePage.jsx`, `InstructorWidgets.jsx`, `StudentHistoryModal.jsx`, `utils/analytics.js`, `constants/rules.js`.

---

## 5. Inconsistencies

### Code vs. code (behaviour differs from what the app tells the user)

| # | Where | What differs |
|---|---|---|
| I-1 | `frontend/src/services/authService.js`, comment above `register()` | The comment says "Students are active immediately and signed in; instructors wait for approval." The server does the opposite: students are created `pending`, and instructor sign-up is refused (`auth.controller.js` `register()`). The comment is stale; the UI follows the server. |
| I-2 | Delete Student: `RosterPage.jsx` confirmation text and `userService.deleteUser` comment, vs. `user.controller.js` `deleteUser()` | The confirmation promises that the account, **attempts and progress** "will be permanently removed". The server only deletes the user record, and no model hooks cascade (none found in `backend/models`). The student's attempts and progress rows remain in the database. |
| I-3 | Delete Lesson: `LessonEditorPage.jsx` confirmation text vs. `lesson.controller.js` `deleteLesson()` | The confirmation says "student attempts on those levels" are deleted. The server deletes the missions and progress rows but **not the attempts**. Total XP is a sum of all of a student's attempts (`calculateTotalXP`, and the leaderboard controller), so XP from a deleted lesson appears to keep counting. This is inferred from the code and **not verified at runtime**. Delete Mission Level (UC-26) does remove attempts, so the two behave differently. |
| I-4 | Lock rules | Locked topics and missions are enforced in the browser (`progressService.js`, `missionService.js`, `utils/curriculum.js`). `POST /api/missionAttempts` does not check the lock. The rule holds in the app, but not at the API. |
| I-5 | `userService.removeRosterStudent` | Named "remove", but it deactivates. The toast after a single deactivation says the student "was removed from the active roster", while the dialog says "Deactivate this student?". |
| I-6 | `lessonService.updateMediaAsset` | Exists, but no screen uses it, so media titles and captions cannot be edited after upload. |
| I-7 | Own profile editing | The API lets users edit their own name and email (`EDITABLE` in `user.controller.js`), but no screen offers it. Only the picture and password can be changed. |

### Diagram vs. code

| # | What differs |
|---|---|
| I-8 | **Take Module Quiz** has no implementation. |
| I-9 | **View Feedback on Performance** suggests ongoing feedback. The app gives per-attempt feedback once, right after the attempt. |
| I-10 | **Manage Student Roster & Progress**: progress cannot be managed by the instructor, only monitored. |
| I-11 | **View Leaderboard & Section Ranking** suggests sections are ranked. Only students inside one section are ranked. Instructors also have a leaderboard, which the diagram omits. |
| I-12 | **Instructor and Log In**: the diagram does not connect the instructor to Log In, and omits Log Out, Reset Password, Change Password, Profile and Notifications for both actors. |
| I-13 | **Account approval**: the diagram has no approval use case, although every student registration depends on it. |
| I-14 | **Diagram structure**: lines between use cases without «include»/«extend», and Register Account apparently not connected to the Student (D1, D2). |

### Wording (UI vs. diagram vs. UI)

| # | Wording that differs |
|---|---|
| I-15 | Sign in: "Login" (landing nav and form button), "Sign in" (landing CTA and the subtitle "Sign in to your AgriCore account") and "Log In" (diagram). The corrected list uses **Log In** (the guide's sample uses "Log in"). Consider making the UI consistent. |
| I-16 | Lesson vs. Topic: instructors see **Lesson** ("Add Lesson", "Lesson Content Editor"); students see **Topic** ("Topic 1", "Topic cleared", "This topic is locked"). The badge texts say "topic". Pick one for the manuscript, or state that they are the same thing. |
| I-17 | Mission vs. Missions: the student sidebar says "Mission" (`StudentLayout.jsx`); the page title says "Missions". |
| I-18 | Roster naming: the sidebar says "Roster and Enrollment"; the page title says "Manage Roster and Enrollment"; the diagram says "Manage Student Roster & Progress". |
| I-19 | Modules naming: the instructor page title is "Manage Modules"; the diagram says "Manage Learning Modules & Content". |
| I-20 | Achievements naming: "Achievements" is the page title and card name; earned items are shown under "Awards"; the code and notifications say "Badge". |
| I-21 | Truncated ovals: "Manage Learning", "Manage Student" and "View Feedback on" in the PDF differ from the full names in your message (D4). |

---

## 6. Diagram source (PlantUML)

The format is **PlantUML**. Paste each block into https://www.plantuml.com/plantuml, or in draw.io use *Arrange → Insert → Advanced → PlantUML*.

- Actors are outside the boundary, with the Student on the left.
- Each boundary is titled with one sentence.
- The only line between use cases is an «extend», drawn as a dashed arrow from the extending use case to the base.

### 6.1 Overview (shared)

```plantuml
@startuml AgriCore_Overview
left to right direction
skinparam packageStyle rectangle
skinparam usecase {
  BackgroundColor #DFF5E1
  BorderColor #2E7D32
}
actor Student
actor Instructor

rectangle "AgriCore lets students and instructors of Principles of Crop Protection I access their accounts and shared features." {
  usecase "Register Account" as UC01
  usecase "Log In" as UC02
  usecase "Reset Password" as UC03
  usecase "Log Out" as UC04
  usecase "Change Password" as UC05
  usecase "View Profile" as UC06
  usecase "Change Profile Picture" as UC07
  usecase "View Notifications" as UC08
  usecase "View Section Leaderboard" as UC09
}

Student -- UC01
Student -- UC02
Student -- UC03
Student -- UC04
Student -- UC05
Student -- UC06
Student -- UC07
Student -- UC08
Student -- UC09

UC02 -- Instructor
UC03 -- Instructor
UC04 -- Instructor
UC05 -- Instructor
UC06 -- Instructor
UC07 -- Instructor
UC08 -- Instructor
UC09 -- Instructor

UC03 .> UC02 : <<extend>>
@enduml
```

### 6.2 Student diagram

```plantuml
@startuml AgriCore_Student
left to right direction
skinparam packageStyle rectangle
skinparam usecase {
  BackgroundColor #DFF5E1
  BorderColor #2E7D32
}
actor Student

rectangle "AgriCore lets a signed-in student learn crop protection through modules, mission games and rewards." {
  usecase "View Gamified Dashboard" as UC10
  usecase "Access Learning Module" as UC11
  usecase "Complete Mission Activity" as UC12
  usecase "View Mission Feedback" as UC13
  usecase "Earn Badge" as UC14
  usecase "View Achievements" as UC15
}

Student -- UC10
Student -- UC11
Student -- UC12
Student -- UC13
Student -- UC14
Student -- UC15

UC14 .> UC12 : <<extend>>
@enduml
```

### 6.3 Instructor content-management diagram

```plantuml
@startuml AgriCore_Instructor_Content
left to right direction
skinparam packageStyle rectangle
skinparam usecase {
  BackgroundColor #DFF5E1
  BorderColor #2E7D32
}
actor Instructor

rectangle "AgriCore lets an instructor build and maintain the course modules, lessons, media and mission levels." {
  usecase "Create Module" as UC16
  usecase "Edit Module Settings" as UC17
  usecase "Delete Module" as UC18
  usecase "Add Lesson" as UC19
  usecase "Edit Lesson Content" as UC20
  usecase "Reorder Lessons" as UC21
  usecase "Delete Lesson" as UC22
  usecase "Add Lesson Media" as UC23
  usecase "Add Mission Level" as UC24
  usecase "Edit Mission Level" as UC25
  usecase "Delete Mission Level" as UC26
}

Instructor -- UC16
Instructor -- UC17
Instructor -- UC18
Instructor -- UC19
Instructor -- UC20
Instructor -- UC21
Instructor -- UC22
Instructor -- UC23
Instructor -- UC24
Instructor -- UC25
Instructor -- UC26
@enduml
```

### 6.4 Instructor class-management diagram

```plantuml
@startuml AgriCore_Instructor_Class
left to right direction
skinparam packageStyle rectangle
skinparam usecase {
  BackgroundColor #DFF5E1
  BorderColor #2E7D32
}
actor Instructor

rectangle "AgriCore lets an instructor manage student accounts and sections and monitor student performance." {
  usecase "View Instructor Dashboard" as UC27
  usecase "Approve Account Request" as UC28
  usecase "Reject Account Request" as UC29
  usecase "Add Student" as UC30
  usecase "Edit Student Details" as UC31
  usecase "Change Student Status" as UC32
  usecase "Delete Student" as UC33
  usecase "Create Section" as UC34
  usecase "Rename Section" as UC35
  usecase "Assign Section Instructor" as UC36
  usecase "Delete Section" as UC37
  usecase "Monitor Student Performance" as UC38
}

Instructor -- UC27
Instructor -- UC28
Instructor -- UC29
Instructor -- UC30
Instructor -- UC31
Instructor -- UC32
Instructor -- UC33
Instructor -- UC34
Instructor -- UC35
Instructor -- UC36
Instructor -- UC37
Instructor -- UC38
@enduml
```

**Layout note.** In 6.1, writing the instructor links as `UCxx -- Instructor` keeps the Instructor on the right, the guide's place for the secondary actor. PlantUML decides the final layout itself, so check the rendered image and nudge the actors in draw.io if a line crosses the boundary title.
