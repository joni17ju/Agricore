# The 4 A's practice type editor (StepEditor)

Teachers build the Activity, Analysis and Application of a 4 A's lesson in
three steps: 1 Choose a practice type, 2 Add your questions, 3 Settings and
preview. This page lists what already existed before the step by step editor
and what was added.

## What already existed (audit, 2026-12-20)

- Editor: `frontend/src/components/instructor/gameEditor/GameEditor.jsx` with a
  type gallery (icon cards), a CONTENT tab (cards), a SETTINGS tab (attempts,
  shuffle, hints, feedback texts, read only XP lines) and a live preview
  (`GamePreview.jsx`, desktop and phone, Edit and Preview tabs on phones).
- Types and rules: `frontend/src/constants/fourAGames.js` and
  `backend/utils/fourAGames.js` (the server checks them again on publish).
- Permission: key `content.games` ("Edit 4 A's games and settings") next to
  `content.edit` ("Edit lesson content"). The server splits a draft save into
  the two parts (`fourAsChangeNeeds` in `backend/utils/fourAs.js`).
- Saving: the lesson editor autosaves a private draft 4 seconds after a
  change; publishing the draft makes a new lesson version with the editor's
  name and time (v1 stays as it is).
- Pictures: lesson figures (`mediaAssets`, JPG, PNG or WebP, scaled in the
  browser to 1600 px wide, stored as data URLs). Questions could point at a
  figure (`picture.assetId`), and match, sort and order items and choices
  could carry an `assetId`.
- Student components: `FourASteps.jsx` (QuestionCard), `QuestionKinds.jsx`
  (picture choice, sort, order, spot), `MatchPairs.jsx` (colored lines),
  `GameParts.jsx` (intro, case, flip deck, think prompt), `QuestionPager.jsx`.

## Question kinds (server side, `backend/utils/questionKinds.js`)

| Kind | Graded by |
| --- | --- |
| plain choice (no kind) | `correctOptionId` (also True or False, fill in the blank, farm decision) |
| `picture-choice` | `correctOptionId`, every choice has a picture |
| `match` | `answer` pairs, with right or wrong per pair |
| `sort` | `answer` card to group |
| `order` | `answer` order of step ids |
| `spot` | a spot on a photo |

Answer keys (`correctOptionId`, `answer`, `matchKey`) stay on the server; the
editor API adds them back only for admin and instructor roles.

## Practice types (13)

| Section | Practice type | Stored `gameType` | Before | Now |
| --- | --- | --- | --- | --- |
| Activity | Match pairs | `match` | supported | reused, pictures added |
| Activity | Multiple choice | `choice` | supported | reused, pictures added |
| Activity | True or False | `true-false` | supported | reused, pictures added |
| Activity | Sort into groups | `sort` | supported | reused, pictures added |
| Activity | Order the steps | `order` | supported | reused, pictures added |
| Activity | Fill in the blank | `blank` | supported | reused, pictures added |
| Activity | Flip cards | `flip` | supported | reused, pictures added |
| Analysis | Case: multiple choice with a reason | `case-choice` | supported | reused, pictures added |
| Analysis | Case: True or False with why | `case-true-false` | supported | reused, pictures added |
| Analysis | Case: complete the sentence | `case-blank` | supported | reused, pictures added |
| Analysis | Think about it | `think` | only an optional prompt | built (reflection, no score) |
| Application | Open the mission level | `mission` | supported | reused |
| Application | Farm decision | `farm-decision` | supported | reused, pictures added |

"Case and questions" is the three case types above (one card each in the
gallery). The stored names (`game`, `gameType`) did not change, so every old
lesson opens, renders and scores as before.

## Naming

- The editor says "practice type" (never "game type"). The permission label
  is "Edit 4 A's practice types and settings" with the same key
  `content.games`.
- The mission games (Plant Clinic, Bug Lab and others) keep the word mission.
- A search of the repo for the word for a multi step setup helper found no
  matches before this work, and the component is called StepEditor.

## Pictures in questions

- Where: the question (every type), each choice (multiple choice, case,
  farm decision), both sides of a pair, sort items and groups, order steps,
  the case photo, and both sides of a flip card.
- Editor: "Add picture" (or drop a photo) opens a small panel with the
  crop (Original, 4 by 3, Square), "Describe the picture" (required) and
  "Photo credit" (optional). "Choose from this lesson's figures" reuses a
  figure; then "Use the caption" can fill the description.
- Upload: JPG, PNG or WebP up to 5 MB. The browser crops, makes the long
  side at most 1600 px and writes WebP of about 150 to 300 KB plus a 480 px
  thumbnail. `POST /api/lessons/:id/pictures` (needs "Edit lesson content")
  checks the real type and size and strips metadata (EXIF location, XMP,
  comments) again. Pictures are stored once (`lessonpictures`) and never
  changed, so every lesson version keeps showing them.
- Served: `GET /api/lesson-pictures/:key` (and `?size=thumb`), cached for a
  year. The key is random and says nothing about the question.
- Stored on the question: `image: { pictureId | assetId, alt, credit, width, height }`.
  Additive: older questions have no `image` and render and score as before.
- The description and the credit reach students, so the server refuses
  words that give the answer away (such as "correct" or "the answer").
- Students: the picture keeps its shape with a reserved box, loads lazily
  (thumbnail for small places), never overflows, opens larger with a tap
  (Esc or the close button closes it), and shows a calm box with its
  description if it cannot load.
