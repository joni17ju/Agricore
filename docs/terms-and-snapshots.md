# Semester terms and read only snapshots

## What is kept

* **terms**: name, startedAt, endedAt, isCurrent. Exactly one term is current (the
  database refuses a second one).
* **termSnapshots**: termId, moduleId, moduleVersionNumber, lessons [{ lessonId,
  versionNumber }], createdBy, at. A snapshot holds version numbers only; the content
  itself is in the version history (docs/history-log.md), which is never changed.
* New game sessions and new attempts store **termId** (the current term when the game
  started). It is only carried along: it changes no score, pass or XP.

## The first term

`scripts/install-terms.js` creates the first term, marked current. Its name comes from
`TERM_NAME` in backend/.env, or "Current term".

```
cd backend
node scripts/install-terms.js                    # dry run
node scripts/install-terms.js --apply            # backup, then create the first term
node scripts/install-terms.js                    # "Nothing to change."
node scripts/install-terms.js --restore backups/<file> --apply   # only while nothing uses it
```

Attempts made before terms existed have no termId. The records pages count them in the
**first term**.

## Starting a new term

Only the admin (`npm run set-admin -- <email> true`) sees "Start a new term" on the Terms
page. After a confirmation it:

1. closes the current term (endedAt is set),
2. saves a snapshot of every live module and lesson at its latest version for that term
   (an item with no history first gets its version 1 from its current content),
3. creates the new term and marks it current,
4. writes an entry in the Activity log.

Nothing in the live content and nothing in students' results changes. The page sends the
id of the term it showed as current; the term is closed with one atomic update, so a
repeated click, or two admins at once, can never start two terms (the second gets "The
term has already changed").

## Viewing

The Terms page lists every term with its dates. An ended term has "View snapshot": its
modules and lessons, each opening in a view labelled "Snapshot of <term name>, read
only". Lessons are shown exactly as students saw them. There is no way to edit a
snapshot.

Who can view: the admin and instructors who can edit course content. Starting a term:
the admin only.

## Records by term

`GET /api/missionAttempts?termId=<id>` returns the attempts of that term (for the first
term, also the attempts with no term). The Student Performance page has a "Term" filter.
