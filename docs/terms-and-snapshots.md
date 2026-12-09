# School years and read only snapshots

The course runs once a year, so a school year is the "batch" of its sections and
students. In the database a school year is still called a **term** (the `terms`
collection and the `termId` fields keep their names); everything users see says
"school year".

## What is kept

* **terms** (school years): name, startedAt, endedAt, isCurrent. Exactly one is
  current (the database refuses a second one).
* **termSnapshots**: termId, moduleId, moduleVersionNumber, lessons [{ lessonId,
  versionNumber }], createdBy, at. A snapshot holds version numbers only; the content
  itself is in the version history (docs/history-log.md), which is never changed.
* **sections.termId**: the school year of the section. New sections get the current
  one automatically. Sections from before school years count as the first one.
* **users.enrolledAt**: when an instructor approved the student. Older active students
  got their account's creation date from the install.
* New game sessions and new attempts store **termId** (the current school year when the
  game started). It is only carried along: it changes no score, pass or XP.

## Names

A school year is named from the date: from June to December it is this year to the next
("A.Y. 2026-2027"), from January to May the year before to this year. `SCHOOL_YEAR_NAME`
in backend/.env overrides it. The admin can rename a school year on the School years
page ("Rename", 3 to 40 characters). Each rename is written to the activity log.

## Install

`scripts/install-terms.js` creates the first school year, if there is none.
`scripts/install-school-year.js` then:

1. renames the current school year from "Current term" to its school year name,
2. puts every section with no school year in the current one,
3. gives active students with no enrolment date their account's creation date,
4. drops a unique index on the section name alone, if one exists (there was none: the
   "same name" check is in the app, and it now looks only at one school year).

```
cd backend
node scripts/install-school-year.js                    # dry run
node scripts/install-school-year.js --apply            # backup, then write
node scripts/install-school-year.js                    # "Nothing to change."
node scripts/install-school-year.js --restore backups/<file> --apply   # undo
```

No attempts, scores, XP or progress are changed.

## Starting a new school year

Only the admin (`npm run set-admin -- <email> true`) sees "School years" in the menu.
"Start new school year" asks for a name (filled in from the date) and, after a
confirmation:

1. closes the current school year (endedAt is set),
2. saves a snapshot of every live module and lesson at its latest version for it (an
   item with no history first gets its version 1 from its current content),
3. creates the new school year and marks it current,
4. writes an entry in the activity log.

The sections and students of the ended school year stay in it as history; nothing is
lost. The new school year starts with no sections: instructors create or claim
sections for it, and the same section name (for example "BSA 1-A") can be used again.
Registration lists only the sections of the current school year.

Nothing in the live content and nothing in students' results changes. The page sends the
id of the school year it showed as current; it is closed with one atomic update, so a
repeated click, or two admins at once, can never start two school years.

## Who sees what

* The admin: the School years page (list, Start new school year, Rename, View snapshot).
  The old address `/instructor/terms` goes to it; instructors who open it go to their
  dashboard.
* Instructors: a school year chip on each section (Sections page), and a "School year"
  filter (the current one by default) on the Roster and Student Performance, with the
  school year under each student's section.
* Students: one quiet line on their dashboard and profile, for example
  "A.Y. 2026-2027 · BSA 1-A · Instructor: Ana Reyes · Enrolled Aug 12, 2026"
  (`GET /api/users/me/batch`, their own data only).

## Records by school year

`GET /api/missionAttempts?termId=<id>` returns the attempts of that school year (for the
first one, also the attempts with no termId). On Student Performance the "School year"
filter shows that year's attempts and the students of that year's sections.
