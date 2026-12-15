# AgriCore – 4 A's and Syllabus Version Implementation Blueprint

**Document type:** technical proposal and implementation reference
**Status:** the original sections preserve the design rationale; application
code now implements the first release described in Section 21. This document
is not authorization for production migration or deployment.

Throughout this document:

- **Confirmed requirement** means explicitly requested by the user.
- **Verified existing behavior** means supported by the inspected code/tests.
- **Recommendation** means a proposed implementation choice.
- **Unresolved** means a product or operational decision that code inspection
  cannot establish.

## 1. Executive Summary

AgriCore has a shared course made of Modules, Lessons, and five logical
Module-level Mission experiences. Each Module Mission is the larger challenge
for its Module; students first complete that Module's lessons, then complete
the Mission's levels under existing progression rules. The four A's belong
inside each Lesson. They are not four Missions, and the Module Mission is not
the Application stage.

The recommended first release:

1. Adds required Activity, Analysis, Abstraction, and Application content to
   newly published lessons, with incomplete drafts saved separately from
   student-visible content.
2. Converts legacy lessons gradually. A lesson remains in its current live
   legacy form until its complete four-stage version is published.
3. Uses small, formative, lesson-level interactions where appropriate. Their
   answers provide feedback but do not create Mission attempts, XP, badges, or
   stage progress. The five existing Module Mission experiences remain the
   primary scored challenges.
4. Adds separately numbered, immutable-after-publication syllabus versions
   containing private PDF metadata and mappings to existing Modules, Lessons,
   and learning outcomes.
5. Pins a syllabus version to a Term/batch. Publishing a new version does not
   change existing batch assignments. An authorized Course access instructor
   can explicitly transition an active batch; ended batches remain historical.
6. Keeps existing shared lesson and Mission content as shared live content in
   the first release while using syllabus mappings to determine course
   inclusion. This is **not** historical content freezing. Pinning exact lesson
   and Mission content per batch would require additional versioning.

No PDF storage provider is configured in the inspected lesson-media path. The
provider and upload limits must be selected before implementing uploads.

## 2. Confirmed Requirements and Decisions

| Area | Confirmed requirement |
|---|---|
| 4 A's | Every newly published and converted Lesson must contain Activity, Analysis, Abstraction, and Application. Existing lessons remain usable while conversion proceeds gradually. |
| Drafts | Instructors can save incomplete drafts. Students cannot receive unpublished or incomplete lesson content. |
| Lesson integrity | Preserve Lesson IDs, existing content history, student progress, and Mission relationships. |
| Missions | The five existing Module Mission experiences remain Module-level challenges. Do not create a Mission per Lesson or turn the Module Missions into lesson activities. Preserve their game mechanics, scoring, XP, attempts, unlock rules, and progression absent a verified compatibility issue. |
| Learning flow | Students learn and practice through the four stages in Lessons, then demonstrate Module-level understanding in the existing Mission. Students do not complete a Module Mission after every Lesson. |
| Syllabus versions | Use numbered versions; official syllabus documents are PDFs. Publishing requires existing Course access permission. Students see only the version assigned to their own batch. |
| Batch history | Publishing a new version must not silently replace an active batch's assignment. Historical school-year records remain preserved and read-only. |
| Scope | This is a blueprint only. Do not change application code, configuration, database records, migrations, deployment, or Git history. |

## 3. Verified Existing AgriCore Architecture

### 3.1 Course, lessons, progress, and missions

| Existing element | Verified behavior |
|---|---|
| `Module` | `backend/models/Module.js` stores a unique `moduleNumber`, title, game type, cover and description. Modules are shared course records, not Term-specific copies. |
| `Lesson` | `backend/models/Lesson.js` belongs to a Module via `moduleId`; it stores lesson order, title, one rich-HTML `contentBody`, media assets, theme and archive/editor metadata. There are no four-stage fields or Lesson draft/publication state. |
| Lesson writes | `backend/controllers/lesson.controller.js` creates live lessons and saves edits directly to the live record. The controller sanitizes `contentBody` and records version history. `LessonEditorPage.jsx` saves edits and renders a live student preview. |
| Rich text and rendering | `RichTextEditor.jsx` authors HTML. `LessonDocument.jsx` renders one body, derives a table of contents from headings, and supports current figures/theme/layout. `LessonViewerPage.jsx` is the student lesson page. |
| Progress | `Progress` in `backend/models/Progress.js` is unique per `(studentId, lessonId)`. `progress.controller.js` records opened/completed status; completion is at Lesson level, not stage level. Completed progress is not demoted. |
| Mission records | `backend/models/Mission.js` stores Mission levels with a `lessonId`, `levelNumber`, `scenarioData`, `maxXP`, optional game type and publication/archive fields. `Mission` levels are therefore attached to Lesson records in storage. |
| Module Mission grouping | The application groups playable levels across the Lessons of a Module into one logical Module Mission. `backend/utils/playableMissions.js` collects levels by each Lesson's `moduleId`; `frontend/src/utils/curriculum.js` groups and orders them. `backend/test/moduleMission.test.js` explicitly describes and tests “one mission per module”. |
| Mission progression | `frontend/src/utils/curriculum.js` implements the Module unlock, all-Lessons-before-Mission gate, level access, Module clear, and next-Module progression. `backend/test/moduleMission.test.js` covers these curriculum rules. The backend start endpoint checks student role, publication, section hiding and session behavior, but the inspected `startMissionAttempt` does not enforce the same lesson/module unlock calculation. |
| Results/rewards | `MissionSession` and `MissionAttempt` preserve play sessions, attempts, scores, pass state, XP and timing. Mission completion drives existing badges, notifications, streaks and leaderboard data. |
| Module game identity | `backend/constants/gameTypes.js` and `frontend/src/constants/gameTypes.js` define the main game types for Modules 1–5. Mission levels may be ordered as main-game or review scenarios; a level-specific game type can override the Module game's type. |
| Module-number dependencies | The five manuscript game types are keyed by `moduleNumber` 1–5. Badge rules in `backend/constants/badges.js` and `frontend/src/constants/badges.js` also identify Modules 1–5 by number. Module order is used throughout curriculum and reporting. Do not renumber Modules as part of this work. |

**Mission count clarification:** the confirmed product requirement is five
logical Module Mission experiences. The code stores play levels as `Mission`
documents attached to Lessons and assembles those levels into a Module-level
experience. This blueprint does not claim that the database contains exactly
five `Mission` documents; no database was queried.

**Unlock enforcement finding:** the existing student curriculum provides the
intended progression in the UI, but `backend/controllers/missionAttempt.controller.js`
`startMissionAttempt` does not itself check that the Module and level are
unlocked before starting a session. The smallest justified compatibility fix
for this work is a server-side guard that mirrors the existing
`canAccessMission`/curriculum rules, including the existing behavior for
already-passed levels. Do not redesign the unlock sequence. Add direct-API
regression tests so the client UI and server enforce the same rule.

### 3.2 History, permissions, and Terms

| Existing element | Verified behavior |
|---|---|
| Lesson/module versions | `backend/models/ContentVersion.js` defines `LessonVersion` and `ModuleVersion`. `backend/utils/contentHistory.js` snapshots Lesson title, `contentBody`, theme and media; a changed save creates a new immutable version, and restore creates another version. |
| Conflict and audit behavior | Lesson editing uses `baseVersion` to reject stale writes. History views use `HistoryDrawer.jsx` and `historyService.js`. `ActivityLog` stores summaries and changed-field names, not full lesson HTML. |
| Term/Section relationship | `Section.termId` points to a `Term`; students are associated through `User.sectionId`. A student does not have a direct school-year/syllabus field. |
| Term snapshots | `backend/utils/terms.js` snapshots live module and lesson version numbers when a school year ends. `TermSnapshot` is one row per Term/Module with lesson-version references. Snapshot routes are read-only. Mission scenario content has no equivalent immutable version history. |
| Course access | Existing authoring and Term-management routes use the instructor role plus `requireContentEditor` in `backend/middleware/auth.js`. The frontend checks `canEditCourseContent`. Course access is a capability on an instructor account, not a separate user role. |

### 3.3 Existing media constraints

Current lesson media is not a suitable official-PDF storage service:

- `frontend/src/services/lessonService.js` and `MediaManager.jsx` use data URLs
  for image/video lesson assets.
- `backend/utils/lessonMedia.js` validates selected image/video data URLs,
  shipped app assets and supported video links. It does not allow PDF assets.
- `backend/app.js` parses JSON with a 4 MB limit. No private PDF upload or
  object-storage path was found in the reviewed lesson routes.
- Render local disk and public frontend assets are not an appropriate sole
  durable/private store for official syllabus documents.

### 3.4 Relevant inspected files

- Existing project reference: `docs/AGRICORE-SYSTEM-DOCUMENTATION.md`.
- Models/history: `backend/models/Lesson.js`, `Module.js`, `Mission.js`,
  `Progress.js`, `MissionAttempt.js`, `MissionSession.js`, `ContentVersion.js`,
  `Term.js`, `Section.js`, `User.js`; `backend/utils/contentHistory.js`.
- Mission/progression: `backend/utils/playableMissions.js`,
  `backend/controllers/mission.controller.js`,
  `backend/controllers/missionAttempt.controller.js`,
  `backend/controllers/module.controller.js`,
  `frontend/src/utils/curriculum.js`,
  `backend/constants/gameTypes.js`,
  `frontend/src/constants/gameTypes.js`,
  `backend/constants/badges.js`, `frontend/src/constants/badges.js`.
- Lesson UI and services: `frontend/src/pages/instructor/LessonEditorPage.jsx`,
  `frontend/src/pages/student/LessonViewerPage.jsx`,
  `frontend/src/components/instructor/RichTextEditor.jsx`,
  `frontend/src/components/common/lesson/LessonDocument.jsx`,
  `frontend/src/components/instructor/MediaManager.jsx`,
  `frontend/src/services/lessonService.js`,
  `frontend/src/services/progressService.js`,
  `frontend/src/utils/curriculum.js`.
- Terms/security: `backend/controllers/term.controller.js`,
  `backend/utils/terms.js`, `backend/middleware/auth.js`,
  `frontend/src/pages/instructor/SchoolYearsPage.jsx`,
  `frontend/src/services/termService.js`.
- Tests: `backend/test/moduleMission.test.js`,
  `backend/test/contentHistory.test.js`, `backend/test/terms.test.js`,
  `backend/test/schoolYears.test.js`, `backend/test/access.test.js`,
  `backend/test/courseAccess.test.js`, `backend/test/courseAccessUi.test.js`,
  `backend/test/unpublishedLevels.test.js`,
  `backend/test/playableMissions.test.js`,
  `backend/test/progressNoDemote.test.js`,
  `backend/test/missionSessions.test.js`,
  `backend/test/lessonThemes.test.js`,
  `backend/test/lessonFigures.test.js`.

## 4. Four A's Lesson Structure

Every published lesson has four ordered, named sections. Each section contains
learner-facing content; appropriate sections may also include a small
interaction. Interactions support learning but are not independent Mission
experiences.

| Stage | Learning purpose | Recommended student experience | Suitable content/interaction |
|---|---|---|---|
| **Activity** | Engage the student and activate prior knowledge. | Observe, notice, identify or predict before formal explanation. | Agricultural photo/specimen, short field situation, “what do you notice?” prompt, optional low-stakes recognition choice. |
| **Analysis** | Examine the Activity and reason about what was observed. | Compare evidence, identify patterns, explain likely causes. | Guided questions, compare/contrast, classify observations, short reflection with instructor-authored feedback. |
| **Abstraction** | Learn the concepts, terminology and principles. | Connect observations to the formal knowledge needed for the topic. | Structured instruction, diagrams, illustrations, definitions, examples and optional concept check. |
| **Application** | Apply the concepts to a realistic agricultural situation. | Choose or explain an action using the ideas learned in the preceding stages. | Short case, practical decision prompt, crop-protection scenario or a response with explanatory feedback. It is not the Module Mission. |

### Required and optional lesson content

**Recommendation:** each of the four sections is required and must have
non-empty sanitized learner-facing content before publication. Figures,
captions, an optional interaction, or media can supplement the text. Do not
silently treat an empty section as complete. The exact minimum text and whether
an interaction-only section can qualify remain unresolved.

The authoring data should distinguish:

- **Required:** stage identity/order and learner-facing stage body.
- **Optional:** figures/media references, an interaction, answer feedback,
  instructor notes, or a reference to existing course content.
- **Not part of the four A's:** a new Mission record or a copy of the Module
  Mission.

## 5. Gamification Design for Each A

### 5.1 Recommended hybrid approach

Use lightweight formative interactions inside the four A's, and retain the
existing five Module Missions as the scored, larger-scale game experiences.
Do not embed or launch a full Module Mission as a lesson interaction.

| Stage | Interaction recommendation | Existing game reuse | Results/rewards |
|---|---|---|---|
| Activity | Optional observation/identification prompt; one simple choice or “notice and predict” action. | Reuse existing image/media display and common buttons/forms where suitable. Do not launch the Module 2 identification game or other full game here. | Immediate formative feedback; no Mission attempt and no XP. |
| Analysis | Guided compare, classify, explain or reflection prompt. Open response can remain private and ephemeral. | Reuse accessible form and feedback presentation, not the scoring/game engine. | No attempt record, grade or XP in the first release. |
| Abstraction | Instructional content plus optional one-question concept check or matching activity. | Reuse shared interaction controls if available; no generic four-A activity framework was verified. | Immediate explanation; no Mission attempt or XP. |
| Application | Short lesson-level decision/case with explanation of consequences. | Reuse an existing small question UI if appropriate; do not reuse the full Module 1 decision game as a Lesson Mission. | No competitive score or XP; existing Module Mission remains the summative challenge. |

### 5.2 Activity data and student answers

**Recommendation:** store optional lightweight interaction definitions inline
within each four-A section of the Lesson and its published `LessonVersion`.
Start with a small, typed set such as single choice, multi-select, ordering,
and reflection. Do not create a separate `LessonActivity` collection unless
future requirements establish independent activity lifecycle, analytics or
reuse across lessons.

For automatically evaluated formative checks:

- Keep answer keys and evaluator feedback server-side; do not include correct
  answers in the student's initial lesson payload.
- Submit an answer to a stateless evaluation endpoint and return feedback.
- Do not persist student answer attempts or scores in the first release.
- Do not attach the response to `MissionAttempt`, `Progress`, badges or XP.
- Allow retries and revisiting. If later analytics or retention is required,
  approve a separate data model, retention policy and privacy behavior.

For open reflection, the client may show an optional local response; no server
storage is needed unless an instructor-reviewed response feature is separately
approved. No reusable generic 4 A's interaction model/component was verified;
reuse existing accessible controls and media presentation rather than adapting
the five full Mission game engines.

## 6. Relationship Between Lessons and the Five Existing Module Missions

The intended hierarchy is:

```text
Module
  ├─ Lesson 1: Activity → Analysis → Abstraction → Application
  ├─ Lesson 2: Activity → Analysis → Abstraction → Application
  ├─ Other Lessons belonging to this Module
  └─ Existing Module Mission: larger challenge across the Module
       └─ Existing levels, scoring, XP, attempts, rewards and progression
```

### Verified storage detail and required preservation

The product has one logical Module Mission experience per Module, as documented
and tested by `backend/test/moduleMission.test.js`. The underlying `Mission`
schema stores individual levels against `lessonId`. Runtime grouping uses each
Lesson's `moduleId` to assemble those levels into the Module Mission. Preserve
that existing association; do not move the Mission to a new collection or
create a new Mission for each four-A stage or Lesson.

The current progression already supports the intended top-level sequence:

1. The student opens the Module and its ordered Lessons.
2. The student completes the Module's Lessons.
3. The Module Mission unlocks when the Module itself is unlocked and all its
   Lessons are complete.
4. The student plays the Module Mission's existing levels according to current
   level rules. The UI already gates these; the implementation should add a
   backend check matching that rule because the current start route does not
   perform the unlock calculation.
5. Passing the required levels clears the Module and drives current rewards
   and subsequent Module progression.
6. Completed Lessons remain available for review; a Mission is not required
   after every Lesson.

`moduleMission.test.js` verifies one Module Mission grouping, the
all-Lessons-before-Mission gate, level unlock behavior, Module clear behavior,
and prior Module progression. Retain those tests and semantics. When syllabus
mapping excludes Lessons, the existing “all lessons complete” calculation
must use the student's assigned required Lessons; the full-course default
mapping must reproduce today's behavior exactly.

### Preserve identities and reward rules

- Keep Module IDs, Lesson IDs, Mission level IDs, `MissionAttempt` records and
  `Progress` records. Do not recreate them during conversion.
- Do not alter Mission `maxXP`, scenario data, scoring, attempts, badges,
  leaderboard inputs, or gameplay because a Lesson is reformatted.
- Do not award XP for reading a stage, submitting a formative answer, or
  publishing a converted Lesson.
- Keep each Module's Mission as its existing integrated assessment. A new
  syllabus that removes a topic may conflict with an existing Mission level
  covering that topic; flag and review that case rather than silently deleting
  a level or changing its scoring.
- Do not renumber Modules. Numbers 1–5 are referenced by main-game mapping,
  badges, display, ordering and unlock behavior. Store any syllabus display
  order in the syllabus mapping, not by changing `Module.moduleNumber`.

## 7. Complete Student Learning Experience

### Recommended learner flow

1. Student opens the assigned Course/Module list. Only Modules and Lessons
   allowed by the student's assigned syllabus are returned by the backend.
2. Student opens a Lesson. Published legacy Lessons use the current single-body
   renderer; published four-A Lessons show all four ordered sections.
3. Student follows the Activity → Analysis → Abstraction → Application
   sequence. Each stage can include clear next/back navigation and optional
   formative checks.
4. Student can revisit any stage and can reopen a completed Lesson. Keep
   existing Lesson-level completion; do not add a required stage completion
   record or stage XP.
5. After completing all required Lessons in an unlocked Module, the existing
   Module Mission becomes available. The Mission remains the larger challenge
   and follows its current level rules.
6. Existing Mission results and rewards are shown as they are today. Completing
   the Mission does not remove access to prior Lessons.

**Navigation recommendation:** guide learners forward through the four A's,
but keep all four sections available in a contents control so learners can
revisit or navigate freely. Hard-locking stages in sequence would require
stage-level tracking and a backend completion rule that do not exist today.
Keep the current Lesson completion action and Module unlock rules.

### Desktop and mobile

- Reuse `LessonDocument`'s responsive contents rail/dropdown, typography,
  figures, and footer. Add an accessible four-stage navigation control.
- Show one stage heading and its content clearly at a time; users may navigate
  between sections without losing answers in an ephemeral interaction.
- Ensure all choices and matching interactions work with keyboard, touch and
  screen readers; do not require drag-only mobile gestures.
- Preserve visible locked state and accessible explanation for the Module
  Mission until the existing completion and unlock conditions are met.

## 8. Instructor Authoring Experience

Course access instructors should be able to:

1. Create a new lesson in 4 A's format.
2. Open each section and author rich content using the existing editor.
3. Add optional figures and supported lightweight interactions.
4. Preview the full student sequence on desktop/mobile layouts.
5. Save an incomplete draft; see which required stages remain incomplete.
6. Publish only after all four stages pass server-side validation.
7. Edit a published lesson through a draft copy, leaving the published version
   live until the new draft is published.
8. Browse, compare and restore published content versions.
9. Convert a legacy lesson gradually: copy/author content into four stages,
   preview it, then publish. The old legacy content remains available until
   successful publication.

### Draft and publish contract

**Proposed Lesson fields:**

```text
contentFormat: "legacy" | "four-a"
isPublished: Boolean                    // old missing value means published
fourAs: { activity, analysis, abstraction, application }?
fourAsDraft: {
  basedOnVersion: Number
  draftRevision: Number
  activity, analysis, abstraction, application
  updatedBy: UserId
  updatedAt: Date
}?
```

- A new four-A Lesson starts unpublished with an incomplete draft.
- A conversion draft does not hide or replace the published legacy Lesson.
- Draft saves accept incomplete stages and use a `draftRevision` for concurrent
  editing; published `baseVersion` conflict detection remains separate.
- On publish, the backend sanitizes every stage, validates required content and
  relationships, checks the expected published version, and atomically updates
  the live content, publication state and version history.
- A published four-A edit creates a draft from the current published version.
  Students continue seeing the previous publication until the replacement is
  valid and published.
- If an underlying legacy edit changes while a conversion draft is open, reject
  stale publication with the existing conflict pattern and require review/rebase.

Regular instructors keep their existing permissions. They cannot edit or
publish shared course content unless they have the existing Course access
capability.

## 9. Syllabus Version Management

### Proposed lifecycle

Create a separate `SyllabusVersion`, not a new type of Term. A syllabus
version is the official curriculum edition; a Term is the school year/batch.
Multiple Terms can point to the same SyllabusVersion.

| Status | Meaning |
|---|---|
| Draft | Editable by Course access instructors; invisible to students and not assignable. |
| Current | The latest published version available for new batch assignments. Publishing does not change existing Term assignments. |
| Archived | Superseded and immutable. Existing assigned batches retain access; it cannot be selected for new assignments in the recommended first release. |

### Instructor workflow

1. Open a Course access-only Syllabus management page.
2. Create a draft from the current version or create the first version.
3. Atomically allocate the next version number; numbers are unique, monotonic,
   and never reused.
4. Upload the official PDF to private durable storage.
5. Enter effective academic year/semester and change notes.
6. Map official syllabus items and outcomes to stable Module/Lesson IDs.
7. Review PDF, mapping completeness, additions/removals/order, and affected
   Modules/Missions.
8. Publish explicitly. The current version becomes archived and the new
   version becomes current in one atomic operation.
9. Assign the published version to eligible batches using a separate,
   explicit assignment workflow.
10. Keep prior versions and PDFs for historical assignments.

Published records are immutable. Corrections, a revised PDF, or mapping changes
create a new version rather than changing the published record in place.

## 10. Syllabus-to-Content Mapping

### Proposed mapping shape

Embed mappings in each immutable published SyllabusVersion; do not copy all
Lesson or Module content into every version.

```text
SyllabusVersion
  versionNumber
  status
  effectivePeriod
  pdfMetadata
  items: [{
    itemKey
    sequence
    officialReference
    outcomeCode?
    outcomeText
    requiredness: "required" | "optional"
    moduleId?: ModuleId
    lessonId?: LessonId
    mappingState: "mapped" | "content-not-yet-available"
  }]
```

One official outcome may map to more than one Lesson; multiple outcomes may
map to one Lesson. Keep official outcome wording as a version-local snapshot.
Use stable existing IDs, not mutable titles or lesson numbers, as references.

### Change cases

| Syllabus change | Recommended handling |
|---|---|
| Adds a topic | Add a mapping item. Create a new Lesson/Module only through the existing Course content workflow and keep its identity stable thereafter. Do not publish a required item as if it has content when no Lesson exists; record it as a visible gap and require an explicit resolution before final publication. |
| Removes a topic | Omit/exclude it in the new version's mapping; do not delete the Lesson or its history. The old batch's assigned version retains its mapping. Review any existing Module Mission levels that still assess the removed topic. |
| Reorganizes topics | Record the official sequence in the mapping. Do not renumber Modules or Lessons to match it. The initial release should preserve current Module progression order; if the official order must govern progression, explicitly change the scoped curriculum/unlock implementation and test it separately. |
| Reuses a Lesson | Reference the existing Lesson ID. The syllabus mapping does not copy or freeze its HTML. |
| No current AgriCore Lesson | Keep a mapping gap with a clear state; block publication of required gaps unless an authorized policy accepts the gap. Do not silently omit official content. |
| Lesson not in new syllabus | It is absent from that version's allowed Lesson mapping but remains in the database, history, and prior batch mappings. Student APIs must enforce the mapping; hiding a link alone is insufficient. |

### Mission compatibility when the syllabus changes

The current module Mission consists of levels linked to Lesson IDs, grouped into
one Module experience. Hiding an entire Module should also prevent access to
its Mission under the assigned syllabus. Excluding individual Lessons creates
a harder compatibility case: the Mission may still contain levels associated
with those Lessons, and its content is not versioned by syllabus.

**Recommendation:** require an explicit review of Mission coverage whenever a
syllabus removes or materially changes a topic. Preserve all existing Mission
records, scores and unlock rules in the first release. Do not silently delete
or renumber levels. If excluded Lesson-level Mission levels must also be
excluded for a batch, add an explicit versioned allowed-level mapping and
adapt Module clear/XP rules only after a separately approved design.

## 11. Batch Assignment and Historical Preservation

### Assignment behavior

| Situation | Recommended behavior |
|---|---|
| New batch/Term | Assign the currently published SyllabusVersion at creation. Never assign a draft. If the feature is not yet enabled or no version exists, leave the Term explicitly unassigned and preserve the pre-feature course behavior; do not infer a version. |
| Existing active batch | Keep its current assignment when a new syllabus is published. |
| Intentional active transition | Require Course access, confirmation, affected-batch display, reason, actor, timestamp and effective time. Update the whole Term/batch in the first release. Do not change student progress or Mission attempts. |
| Ended batch | No reassignment; retain final assignment/history as read-only. |
| New version published | Make it available for future assignment. Do not silently replace any current or historical batch's version. |

### Minimal Term extension

**Recommendation:** add an assignment pointer and append-only history to the
existing `Term`:

```text
syllabusVersionId: SyllabusVersionId | null
syllabusAssignments: [{
  syllabusVersionId
  assignedAt
  effectiveAt
  assignedBy
  reason
}]
```

For the first release, an embedded history avoids a separate
`SyllabusAssignment` collection when assignment changes are infrequent and
Term-wide. Update the pointer and append the event in a conditional write that
requires the Term is not ended. If later requirements include multiple
enrollment cohorts, scheduled effective dates, or per-section assignments,
revisit a separate assignment model.

Publishing a new SyllabusVersion changes only the global `current` state.
Changing a Term assignment is a separate action. New Term creation and
assignment must be consistent if they race with a publication; use a
transaction or compare-and-set design so the chosen version is explicit.

### TermSnapshot compatibility and exact content pinning

Keep existing per-Module `TermSnapshot` rows and their lesson/module version
references. Add the final Term-level syllabus assignment/history to the
read-only snapshot response; do not duplicate identical syllabus metadata on
every per-Module snapshot row. The ended Term retains the final assignment.

Two content semantics are possible:

1. **Syllabus assignment only (recommended first release):** scope the batch's
   visible curriculum to the assigned version's mapping, but read shared live
   Lesson/Mission content. This minimizes schema and migration risk but does
   not freeze content.
2. **Historical content pinning:** preserve exactly what students received
   when assigned. This needs assignment-time Module/Lesson version references
   (or a batch content snapshot), version-aware reads, and Mission scenario
   versioning. The existing end-of-year snapshot is too late for active-term
   pinning, and Mission scenario content has no current immutable versions.

Do not claim or imply that mapping-only assignment provides historical content
freezing. If exact content preservation is a requirement, resolve it before
implementation; it materially expands the design.

## 12. PDF Upload and Storage Security

The existing lesson image/video data-URL path is not a suitable PDF solution.
Use a separate upload flow and a storage adapter; select a provider only after
the deployment owner approves it. No provider is assumed to exist.

Recommended security requirements:

- Accept only a configured size limit of PDF files. The exact maximum is
  unresolved; do not reuse the JSON 4 MB request cap as an implicit product
  limit.
- Validate the byte signature (`%PDF-`), actual content type, size and
  filename on the server. Do not trust browser MIME or `.pdf` extension.
- Store file bytes in private durable object storage, not public frontend
  assets, data URLs, MongoDB documents, or Render's ephemeral local disk.
- Store only a private object key and metadata (original name, bytes, digest,
  uploader, timestamps) in MongoDB.
- Upload and validate before making a draft reference; do not publish a
  version if the object is missing or storage failed.
- Restrict preview/download to authenticated users with authorization checks.
  For students, resolve access from their authenticated `User.sectionId` →
  `Section.termId` → assigned SyllabusVersion. Use an authenticated stream or
  short-lived signed URL; never return a permanent public URL.
- Preserve archived PDFs while any batch is assigned to them or policy requires
  historical retention. Replacement creates a new version; never overwrite an
  archived file in place.
- Test unauthorized, expired, malformed, oversized and failed-storage cases
  with mocked storage. Do not use real production files in automated tests.

## 13. Proposed Database Architecture

```text
User(sectionId)
   └─ Section(termId)
        └─ Term(syllabusVersionId, syllabusAssignments[])
             ├─ SyllabusVersion
             │    ├─ private PDF metadata/key
             │    └─ immutable syllabus-item mappings
             │          └─ ModuleId / LessonId
             └─ TermSnapshot(module and lesson version numbers)

Module(moduleNumber, gameType)
   └─ Lesson(contentBody OR fourAs, moduleId)
        ├─ LessonVersion(published content snapshots)
        └─ Mission levels(lessonId; grouped into the Module Mission)
              ├─ MissionSession
              └─ MissionAttempt(studentId, missionId, score, XP, pass, ...)

User + Lesson ── Progress(studentId, lessonId)
```

| Model/record | Proposed change and purpose | Required first release? | Compatibility |
|---|---|---|---|
| `Lesson` | Add content format, published four-A sections, publication state, and draft/revision fields. | Yes. | Old records with missing format remain legacy; missing publication flag means published. Keep IDs and `contentBody`. |
| `LessonVersion` | Include format and all published four-A sections in full snapshots. | Yes. | Old versions without the fields remain legacy and can be restored. |
| `Term` | Add assigned syllabus pointer and append-only assignment events. | Yes. | Does not replace Term lifecycle or `Section.termId`. Existing null assignment is explicit, not guessed. |
| `SyllabusVersion` | Numbered draft/current/archived version, PDF metadata/key, effective period, immutable mapping and audit fields. | Yes. | New model only; does not duplicate Modules/Lessons. |
| Syllabus number allocator | Atomic singleton counter/sequence for unique monotonic version numbers. | Recommended. | A unique `versionNumber` index is still required. A max-plus-one retry strategy is an alternative if concurrency is proven sufficient. |
| `SyllabusAssignment` collection | Separate assignment/event model. | No, not initially. | Embedded Term history is smaller for one assignment per whole batch; reconsider for cohorts or scheduling. |
| `LessonActivity` / attempt model | Stores reusable activities or student answers. | No, not initially. | Embed a small typed interaction in the stage; do not persist student results or duplicate `MissionAttempt`. |
| `TermSnapshot` | Keep current per-Module snapshot rows. Surface Term assignment metadata with the snapshot response. | No structural rewrite. | Existing module/lesson version rows remain readable and immutable. |
| `Module`, `Mission`, `Progress`, `MissionAttempt`, `User` | No identity replacement. Reuse existing links and records. | No schema redesign. | Keep module numbers, game type mapping, lesson progress and Mission history. |

## 14. Permissions and Access Control

| Capability | Student | Regular instructor | Instructor with Course access |
|---|---|---|---|
| Read a published Lesson | Only if allowed by the assigned syllabus and existing student rules | Existing instructor preview behavior | Yes |
| Read a Lesson draft or published history | No | No shared-content authoring access | Yes |
| Create/edit/publish/restore shared 4 A's | No | No, unless existing capability is granted | Yes |
| Submit formative answers | Yes, for published assigned content | Preview only, not a student record | Preview/manage content |
| Read/download syllabus PDF | Only the assigned version for their own batch | No access to student-only endpoint | Yes, including versions needed for management |
| Create/edit/publish/archive syllabus versions | No | No | Yes |
| Assign/change active batch syllabus | No | No | Yes; explicit and recorded |
| Change ended batch assignment | No | No | No |
| Play existing Module Mission | Own allowed Module, under existing progression and syllabus scope | Existing preview/tool access only | Existing preview/tool access only |

Use the existing backend `requireAuth`, instructor role check, and
`requireContentEditor` pattern for shared course and syllabus management.
Resolve student scope from the authenticated user; do not trust a client
`studentId`, `termId`, or `syllabusVersionId` as authorization.

Enforce publication and syllabus scope on backend list/full-read endpoints,
student dashboard/curriculum assembly, progress writes, and Mission starts.
Hidden frontend buttons are not an access boundary. Ensure the student response
omits draft fields and answer keys.

## 15. Backward Compatibility and Content History

1. **Legacy reads:** records without `contentFormat` render as legacy. Existing
   records without `isPublished` remain visible as published.
2. **Gradual conversion:** incomplete conversion drafts do not replace the live
   legacy body. Students continue using the old Lesson until a successful
   publication.
3. **Stable IDs:** never replace a Lesson to add the four A's. Existing
   `Progress` and Mission-level references remain valid.
4. **Append-only history:** extend `lessonSnapshot` and `LessonVersion` with
   four-A content. Each publish creates a version; restore creates a new
   version. Never overwrite an original snapshot.
5. **Draft isolation:** latest draft fields and draft revision are separate
   from published history. Draft saves do not appear as published Lesson
   versions. If draft audit history is required, it is a separate decision.
6. **Comparison and restore:** compare each A section and its interactions.
   Restoring a legacy version returns to legacy rendering. Restoring a four-A
   version restores all four sections and remains published; it is recorded as
   a new version.
7. **Term snapshots:** old snapshots continue resolving the same
   `LessonVersion` numbers. New snapshots resolve four-A version bodies through
   the extended `LessonVersion` record.
8. **Mission data:** no migration of `Mission`, attempts, `maxXP`, score,
   earned badges, or Mission associations. Existing Mission game rules remain
   attached to the same Module/Lesson identities.
9. **Syllabus assignments:** do not infer an edition for a historical Term
   based on its name or date. Leave it unassigned until the official PDF and
   mapping are confirmed.
10. **Deployment migration:** any schema/index/backfill script must be
    idempotent and dry-run capable, rehearsed against a copy, and separately
    authorized before production execution. This blueprint does not run one.

## 16. Risks and Mitigation

| Risk | Impact | Mitigation |
|---|---|---|
| Partial four-A content becomes visible | Students receive incomplete teaching sequence. | Separate draft from publication; server validates all four stages atomically. |
| Legacy lessons disappear during conversion | Disrupts students and loses the live source. | Keep legacy publication while draft is incomplete; publish in place with same Lesson ID. |
| Lesson history loses stages | Restore/snapshot cannot recover four-A content. | Extend snapshot, compare, restore, and version schema as one change; add round-trip tests. |
| New Mission model duplicates existing progression | XP, attempts, unlocks and results diverge. | Do not create Lesson Missions; keep five existing Module Mission experiences and their current level documents. |
| Module Mission gets unlocked too early/late | Changes student progression and completion awards. | Preserve tested rules; default syllabus includes all current required Lessons; scope the required Lesson set only when syllabus assignment explicitly changes it. |
| Mission levels become inaccessible after syllabus removes a Lesson | Existing module-level challenge can reference the removed Lesson. | Flag Mission coverage in syllabus review. Do not silently delete levels; define explicit versioned level scope only if approved. |
| XP/rewards inflate | Students earn Mission rewards from small checks. | Formative interactions award no XP and do not write `MissionAttempt`. |
| Module reordering breaks game/badges | Module numbers 1–5 select main games and badge rules. | Never renumber to match a syllabus; keep stable IDs/numbers and separate syllabus sequence metadata. |
| Draft/API leak | Direct requests bypass hidden UI. | Filter every student data path and enforce publish/assignment checks server-side. |
| Wrong syllabus silently reaches a batch | Officially incorrect course assignment. | Explicit Term pointer/history, Course access confirmation, no fallback to global current for old batches. |
| Mapping-only is mistaken for historical freezing | A mapped lesson or Mission can change globally while a batch still uses its assigned PDF. | Document shared-live behavior; implement assignment-time content pins only if explicitly required. |
| PDF exposed or lost | Unauthorized access or loss of official record. | Private durable storage, authenticated access, signature/size checks, retention, no public URLs. |
| Numbering race | Duplicate or missing version numbers. | Atomic sequence allocation and unique index; concurrency tests. |
| School-year close races with assignment | Ended Term gets inconsistent history. | Conditional assignment writes requiring open Term; capture final assignment at close. |

## 17. Phased Implementation Roadmap

| Phase | Main work and likely files | Dependencies and risks | Tests and completion criteria |
|---|---|---|---|
| **0 — Finalize design** | Decide exact stage validation/interactions; answer storage; mission coverage when syllabus removes topics; mapping granularity/order; historical content pinning; PDF provider/limit; active and historical batch assignment policy. No code change. | Must precede schema decisions. Avoid designing around assumptions that contradict mission grouping. | Approved behavior matrix; explicit decision on shared live content versus pinned content; identify pilot Term and official PDF without touching production data. |
| **1 — Four A's backend foundation** | Extend `backend/models/Lesson.js`, `ContentVersion.js`, `backend/utils/contentHistory.js`, `lesson.controller.js`, `lesson.routes.js`; add draft save/publish validation and audience-safe serializers. | Existing lesson immediate-save behavior and stale-version conflicts; ensure missing fields remain legacy/published. | Incomplete draft save, publish validation, legacy reads, publish conflict, version/restore round-trip; no Mission/progress identity change. |
| **2 — Four A's instructor/student UI** | Extend `LessonEditorPage.jsx`, `RichTextEditor.jsx`, `LessonDocument.jsx`, `LessonViewerPage.jsx`, lesson/history services, curriculum utility. Add simple typed interactions only if approved. | Avoid mounting four expensive editors at once; don't add stage-level progress. Preserve mobile accessibility. | Legacy and four-A render tests; draft status; preview/publish failures; interaction feedback; existing lesson completion and `moduleMission.test.js` behavior unchanged. Pilot conversion before broader rollout. |
| **3 — Syllabus version core** | Add `SyllabusVersion`, version sequence/unique indexes, mapping/publish lifecycle, activity summaries, Course access-only routes and services. | Requires decision on global versus per-program sequence and mapping semantics. No PDF provider assumed. | Unique numbering under concurrency; draft invisibility; published immutability; atomic current/archive transition; permission tests. |
| **4 — PDF storage** | Add provider-neutral storage adapter, upload validation, private access/download endpoint and retention handling. | Select provider and operational credentials/configuration separately; no existing PDF upload path. | Mocked storage tests for bad signature, wrong MIME, oversize, storage failure, unauthorized access, URL expiry and archived retention. |
| **5 — Batch assignment and student access** | Extend Term with assignment pointer/history; update Term creation/transition/snapshot response; implement shared student syllabus-scope helper across module, lesson, mission, progress and attempt reads. Add a backend Mission-start guard mirroring the existing frontend unlock rules. Add student syllabus page and School Years controls. | Must preserve exact existing module/mission order when default mapping includes the full course. Existing unassigned terms need explicit compatibility behavior. | New/active/ended Term tests, publish does not alter assignment, close/transition race, direct-ID access denial, direct attempts to start a locked Mission are rejected, and mapped lesson completion unlocks the existing Module Mission. |
| **6 — Testing and controlled rollout** | Rehearse idempotent dry-run assignment tooling; create Version 1 from confirmed official PDF/mapping; assign only approved Terms; convert lessons gradually. | Requires backup and Course access review; no automatic historical backfill. | Compare progress, attempts, XP, badges, module numbers, snapshots, and lesson IDs before/after in test copy; complete focused regression suite; proceed only after approval. |

## 18. Testing Strategy

### Existing tests to extend

- `backend/test/moduleMission.test.js` — the key contract for one logical
  Mission per Module, aggregation/grouping, existing unlocks, progression and
  clear state. Add tests proving four-A conversion does not add Mission levels
  or alter module numbers.
- `backend/test/contentHistory.test.js` — lesson versions, stale writes,
  restore, archive and immutable original behavior.
- `backend/test/terms.test.js`, `backend/test/schoolYears.test.js` — Term
  transitions, historical snapshots and unchanged live content/results.
- `backend/test/access.test.js`, `backend/test/courseAccess.test.js`,
  `backend/test/courseAccessUi.test.js` — permission enforcement and UI gates.
- `backend/test/unpublishedLevels.test.js`,
  `backend/test/playableMissions.test.js` — existing publish visibility
  patterns for Mission levels.
- `backend/test/progressNoDemote.test.js` — completed progress remains
  completed.
- `backend/test/missionSessions.test.js` — session and attempt compatibility.
- `backend/test/lessonThemes.test.js`, `backend/test/lessonFigures.test.js` —
  lesson rendering/media behavior.
- `backend/test/schoolYearsUi.test.js` — school-year UI changes.

No syllabus model, PDF upload test or syllabus-specific route test currently
exists in the inspected test directory.

### New regression cases

| Area | Required verification |
|---|---|
| Four-A draft/publish | Each incomplete draft saves; each missing/empty stage blocks publication; invalid HTML is sanitized; publish creates one version; stale draft/published base returns conflict. |
| Legacy compatibility | Old records render as legacy and published; conversion draft leaves legacy visible; after publish the same Lesson ID renders four stages. |
| Content history | Four-A versions include all sections/interactions; compare is per stage; restore legacy and four-A versions; original remains immutable; TermSnapshot resolves correct content. |
| Student access | Draft absent from every list/outline/dashboard/full read; direct progress write to draft is rejected; only assigned/mapped published lessons are visible. |
| Lightweight activities | Feedback is correct; answer keys are not in student payload; answers do not persist; no MissionAttempt, XP, badge, or stage-progress row is created. |
| Module Missions | Exactly the existing five logical Module Mission experiences remain; no new Mission per Lesson/A; level IDs, game types, `maxXP`, attempts, scores, XP, badges, and unlock requirements remain. |
| Module numbering | Modules 1–5 keep their IDs/numbers; `MANUSCRIPT_GAME_TYPES` and badge rules still resolve; syllabus order does not renumber shared Modules. |
| Syllabus lifecycle | Number allocation is unique under concurrent creation; drafts are not visible/assignable; publishing archives previous current atomically; published mapping/PDF metadata is immutable. |
| Mapping | Existing IDs resolve; duplicate/missing references rejected; additions/removals/reordering behave per approved contract; required unmapped content cannot be silently presented as available. |
| PDF security | Valid PDF accepted; fake extension/MIME and bad signature rejected; max size enforced; private access checks; failed upload cannot be published; archived file remains accessible only to authorized assignments. |
| Batch assignment | New batch receives current published version; publishing leaves active assignments unchanged; explicit transition records actor/time/reason; ended Term cannot change; close/transition race is consistent. |
| Historical preservation | Old TermSnapshot records remain readable; final assigned syllabus appears with ended Term; no attempt, progress, score, XP, or history row changes during assignment. |
| Syllabus scope and Mission progression | Default full mapping reproduces existing `moduleMission.test.js` rules; assigned required Lesson set gates the Module Mission; removed-topic/Mission coverage follows the approved policy. |
| Backend unlock enforcement | Starting an unpublished, section-hidden, out-of-syllabus, prior-Module-locked, or not-yet-unlocked Mission level directly through the API is rejected; already-passed-level behavior remains consistent with `canAccessMission`. |

Automated PDF tests should mock storage. Do not query or modify production data,
upload a real syllabus during tests, or run database migration scripts as part
of this blueprint.

## 19. Unresolved Decisions

| Issue | Available approaches | Recommendation | Required before implementation? |
|---|---|---|---|
| Minimum required content for each A | Non-empty rich text only; text plus interaction; allow approved media/interaction-only sections. | Require non-empty learner-facing content; define interaction/media exceptions explicitly. | Yes, for publish validation. |
| Activity grading/answer storage | Client-only; stateless server evaluation; persisted attempts/analytics. | Stateless server evaluation with immediate feedback, no result persistence or XP in v1. | Yes, before schema/API work. |
| Stage navigation | Hard sequential locks or free navigation with guided sequence. | Guided order, free revisit/navigation; no stage progress. | Confirm during UX review; recommended default is low-risk. |
| Module Mission format | Keep existing aggregation; create new Lesson missions; embed full games in stages. | Keep existing Module-level Mission aggregation; no Lesson Missions or full-game embedding. | Confirmed requirement; implementation should not reopen absent a concrete conflict. |
| Syllabus removes a topic covered by Mission level(s) | Keep all levels; exclude levels per syllabus; version Mission content by batch. | Preserve levels first; flag coverage conflict and require resolution before publishing an assignment that makes the mismatch misleading. | Yes, for first syllabus with exclusions. |
| Syllabus mapping granularity | Module-only; Lesson-level; official outcome-to-Lesson many-to-many. | Store outcome-to-Lesson mappings with Module ID derived/validated; include version sequence and requiredness. | Yes. |
| Syllabus order versus current progression | Keep existing order; reorder only display; make progression syllabus-specific. | Preserve current Module progression in v1; do not renumber. If official order must control progression, separately adapt `curriculum.js` and backend enforcement. | Yes, before supporting reordered versions. |
| Active Term transition timing | Immediate whole Term; scheduled transition; new-enrollees only. | Immediate, explicit, whole Term in v1, with timestamp and reason. | Yes for transition UI. |
| Existing active/ended Term assignments | Assign from official records; leave unassigned; guess from year/name. | Never guess; leave unassigned until official PDF/mapping is confirmed. | Yes before enabling student syllabus gating for those Terms. |
| Exact historical content | Shared live Lesson/Mission content; pin versions/snapshots per assignment. | Shared live content for practical v1, clearly labeled; pin content only if required. | Must be explicitly accepted before claiming historical course freezing. |
| PDF storage/provider | Provider-neutral adapter, private object store, or self-managed storage. | Choose durable private storage compatible with deployment; do not assume one is configured. | Yes before upload implementation. |
| PDF size/retention | Fixed limit and retention period selected by policy. | Configure explicit maximum and retain archived PDFs for historical assignments. | Yes before production upload. |
| Version sequence scope | One global course sequence or per program/semester. | One sequence for the current single course; add scope only if multiple programs are confirmed. | Confirm before first version number is allocated. |

## 20. Recommended Implementation Order

1. Approve the unresolved contracts for four-A interactions, Mission coverage,
   syllabus mapping/order, active-batch transition, historical content
   semantics, and private PDF storage.
2. Implement four-A published/draft fields and extend Lesson history while
   preserving legacy reads, Lesson IDs, progress and Module Mission links.
3. Add backend draft filtering and publication checks before exposing any new
   editor controls.
4. Build instructor authoring and student four-stage rendering; pilot a small
   manually reviewed set of legacy conversions.
5. Add SyllabusVersion numbering, mapping and immutable publication lifecycle
   with Course access checks.
6. Select and implement private PDF storage with mocked upload/download
   security tests.
7. Add Term assignment/history and backend student mapping scope. Prove the
   default full-course mapping reproduces existing Module Mission unlocks and
   rewards exactly.
8. Add student syllabus view and explicit batch assignment controls.
9. Dry-run any assignment/backfill on a non-production copy. Only assign
   existing batches from confirmed official documents; never infer historical
   editions.
10. Run focused tests and regression checks, then seek separate approval before
    any production migration or deployment.

The original blueprint did not authorize implementation. Section 21 records the
subsequent workspace implementation state. Production configuration, database
records/migrations, deployment, Git commits and pushes remain out of scope.

## 21. Workspace Implementation State

The following code is present in the workspace; production deployment and live
database contents have not been verified:

| Area | Implemented behavior | Main paths |
|---|---|---|
| 4 A's content | New lessons are unpublished drafts; legacy lessons can be converted without replacing live content until publication. Published stages require sanitized non-empty content. Formative choice, multi-select, scenario-choice, and local reflection interactions return feedback without saving answers or awarding XP. | `backend/models/fourAsSchemas.js`, `backend/utils/fourAs.js`, `backend/controllers/lesson.controller.js`, `frontend/src/pages/instructor/LessonEditorPage.jsx`, `frontend/src/components/common/lesson/LessonDocument.jsx`, `frontend/src/components/common/lesson/FourAInteraction.jsx` |
| Lesson history | Published four-stage content and media are included in version snapshots and restore behavior; unpublished lesson drafts are excluded from term-end snapshots. | `backend/utils/contentHistory.js`, `backend/models/ContentVersion.js`, `backend/utils/terms.js`, `backend/test/contentHistory.test.js` |
| Mission enforcement | Backend student lesson access, progress writes, formative answers, and Mission starts use the existing unlock rules. Mapped lessons determine the lesson sequence; published Mission levels in the selected modules remain represented even when attached to omitted lessons, and remain required/passed as part of the module Mission. | `backend/utils/studentCurriculum.js`, `backend/controllers/missionAttempt.controller.js`, `backend/controllers/progress.controller.js`, `frontend/src/utils/curriculum.js` |
| Syllabus versions | Globally sequenced drafts transition to one current version; older versions archive. Published mappings reference existing Modules and published Lessons. Course editors have create/edit/publish/assign routes and UI. | `backend/models/SyllabusVersion.js`, `backend/models/SyllabusSequence.js`, `backend/controllers/syllabus.controller.js`, `backend/routes/syllabus.routes.js`, `frontend/src/pages/instructor/SyllabusManagerPage.jsx` |
| Private PDF | Official PDFs stream to the `syllabusPdfs` MongoDB GridFS bucket, are validated as PDFs, limited to 25 MB, and accessible to Course editors or students assigned that version. No new environment variable or external storage credential is required by this code path. | `backend/utils/syllabusStorage.js`, `backend/controllers/syllabus.controller.js`, `frontend/src/services/syllabusService.js` |
| Batch assignment | `Term` stores the assigned version and append-only assignment events. New batches inherit a current version only if its mapping does not omit published Mission levels; otherwise the Course editor must explicitly review and acknowledge coverage. Existing batches are not inferred/backfilled. | `backend/models/Term.js`, `backend/utils/terms.js`, `backend/controllers/term.controller.js`, `frontend/src/pages/instructor/SyllabusManagerPage.jsx` |
| Student access | Student modules, lessons, progress and Mission listings are syllabus-scoped server-side. Students open assigned content directly from Modules. The private PDF endpoint checks the batch assignment. | `backend/utils/studentSyllabus.js`, `backend/controllers/module.controller.js`, `backend/controllers/lesson.controller.js`, `backend/controllers/mission.controller.js`, `backend/controllers/dashboard.controller.js`, `frontend/src/pages/student/ModulesPage.jsx` |

### Remaining constraints

- Existing lessons require intentional manual 4 A's conversion; they are not
  bulk migrated.
- Existing Terms remain unassigned until a Course access instructor confirms
  the appropriate official edition. New batches inherit the current edition
  only when its mapping does not omit published Mission levels.
- Syllabus mappings filter shared live content; they do not pin Lesson or
  Mission versions per batch. Term snapshots still capture module/lesson
  version references at batch end.
- Mission levels tied to omitted lessons remain in that module's Mission and
  must still be passed. The assignment acknowledgement does not change level
  visibility or scoring.
- MongoDB GridFS availability, backup/retention and production operational
  policy require deployment-level verification before uploading an official
  production document.
- Backend suites cover 4 A's, syllabus and batch behavior, including access to
  an archived PDF after a newer edition is published. The Mission session suite
  also checks legacy submissions against their configured cutoff.
