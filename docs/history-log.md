# Version history and activity log (modules and lessons)

## What is kept

* **lessonVersions**: lessonId, versionNumber, title, contentBody, theme, mediaAssets,
  editedBy, editorName, editedAt, changeType (created, edited, restored, baseline),
  changeNote, isOriginal.
* **moduleVersions**: moduleId, versionNumber, title, coverImage, editedBy, editorName,
  editedAt, changeType, changeNote, isOriginal.
* **activityLog**: entityType (module, lesson, gameSettings, term), entityId,
  entityTitle, action, actorId, actorName, actorRole, at, summary, changedFields.
  changedFields holds field names only (title, content, theme, media, cover, game),
  never the content, answers or secrets.

## The original

Version 1 of every item is marked **Original** and is never changed or deleted (the
database layer refuses it). For items that existed before history was added, the
original is **the content at the time history was added** (made by
`scripts/install-history.js`, shown as "System", note "Original version at the time
history was added"). It is not the content from the first day of the course.

## When a version is made

One shared service, `backend/utils/contentHistory.js`, is called by every route that
changes a lesson or a module (create, edit, restore). A save that changes nothing
makes no version.

* The same editor saving again within 10 minutes, with no restore in between, updates
  their latest version instead of adding a new one, so many quick saves do not flood
  the history. The original is never touched.
* If an item was changed outside the editor (for example by an install script), its
  state is saved as its own version first, so nothing is lost.
* **Restore** puts an old version back as a NEW version (changeType restored). Nothing
  is deleted.

## Archive instead of delete

Deleting a lesson or module now **archives** it (isArchived, archivedBy, archivedAt).
It is hidden from students and from every count, but keeps its versions, missions and
student data. A module can be archived only when it has no live lessons. Archived items
are listed under "Archived lessons" (module page) and "Archived modules" (Modules page),
where they can open their history or be brought back (at the end of the list).

## Who can do what

* Viewing the history, restoring, archiving and the activity log: the admin and
  instructors who can edit course content (`canEditCourseContent`).
* Everyone else gets 403. Students never see any of it.
* Make someone the admin: `npm run set-admin -- <email> true`.

## Activity log page

Instructor menu, "Activity log": a table (date, user, action, item, summary) with
filters (action, user, item type, item name, dates), paging, and "Download CSV".

## Install

```
cd backend
node scripts/install-history.js                      # dry run
node scripts/install-history.js --apply              # backup, then version 1 for every item
node scripts/install-history.js                      # "Nothing to change."
node scripts/install-history.js --restore backups/<file> --apply   # undo the install
```

No module or lesson is changed by the install.

## Who created and who last edited

Every module and lesson keeps `createdBy`, `createdByName`, `updatedBy` and
`updatedByName` next to `createdAt` and `updatedAt`.

* The shared history save (`recordChange` in `utils/contentHistory.js`) sets them,
  so every route that creates, edits or restores an item fills them in. The first
  save sets `createdBy` and it never changes after that.
* The name is saved as it was at the time of the change.
* Shown name: the account's current name if the account still exists, else the
  saved name, else "Former user". Scripts and the original content show "System".
* The fields are hidden by default (`select: false`). Only instructor and admin
  routes ask for them, so students never receive them. Only the name and a role
  badge (Admin, Instructor, System) are shown, never an email or school ID.

Where they show (instructor side only):

* Lesson editor header: "Created by ... on ... · Last edited by ... on ...".
* Lesson list in a module and the Manage modules cards: "Last edited by ..., 2 days
  ago", with the full date when you hover.
* History drawer and Activity log: the name and a role badge.
* Game settings: "Last changed by ... on ..." under each level with saved changes,
  taken from the activity log.

Archiving, unarchiving and reordering do not change "last edited by", but they do
move `updatedAt`.

Fill in existing items (version 1 gives "created by", the newest version gives
"last edited by"; nothing else changes):

```
cd backend
node scripts/install-editor-names.js                      # dry run
node scripts/install-editor-names.js --apply              # backup, then fill in
node scripts/install-editor-names.js                      # "Nothing to change."
node scripts/install-editor-names.js --restore backups/<file> --apply   # undo
```
