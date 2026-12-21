# Lesson editor parity

What students see must be something a teacher can make, change and copy in the
lesson editor. This page lists every format lessons use and where the editor
falls short. It drives the work in units 2 to 7.

## Where things live

| Part | File |
| --- | --- |
| Student renderer | `frontend/src/components/common/lesson/lessonContent.jsx` (prepares and draws the HTML), `LessonDocument.jsx`, `lesson.css` |
| Allow-list (browser) | `frontend/src/utils/richText.js` `ALLOWED_TAGS`, `sanitizeRichHtml` |
| Allow-list (server) | `backend/utils/lessonHtml.js` `sanitizeLessonHtml` (runs on every save) |
| Editor | `frontend/src/components/instructor/RichTextEditor.jsx` (Tiptap 3.31), nodes and marks in `editorExtensions.jsx`, Insert menu in `LessonInsertTools.jsx` |
| Paste | `transformPastedHTML` (Word only, `utils/wordPaste.js`) and `handlePaste` (video links) in `RichTextEditor.jsx` |
| Built in figures | "Watch and learn" cards: lesson `mediaAssets` with `placement: 'watch'` and an `anchor`, drawn by the renderer after the matching paragraph (`backend/content/animations.js`). They are not in the stored HTML. |

## What the stored lessons use

Read only census of the live lessons (144 HTML sections, Activity to
Application and the older `contentBody`), plus the seed files:

- Tags: `p` 947, `ul` 691, `li` 2760, `strong` 2594, `h2` 404, `h3` 131, `h4` 42, `em` 196, `a` 120, `img` 78, `ol` 34, `figure` 22, `figcaption` 22, `div` 36, `table` 10 (with `thead`, `tbody`, `tr`, `th`, `td`), `mark` 1.
- Classes and data attributes: `ul.lesson-objectives` 33, `ul.lesson-key-terms` 8, `figure[data-layout=center]` 22, `img[data-layout=center]` 56 (bare pictures), `div[data-callout=info]` 24, `warning` 6, `tip` 6, `mark[style="background-color: #fde9b0"]` 1.
- No other class, style or data attribute is stored.

How the looks named in the task come about:

| Look on the student page | Stored as | Drawn by |
| --- | --- | --- |
| Learning objectives box (dark top line, title, numbers) | `<ul class="lesson-objectives">` | renderer wraps it in `aside[data-lesson-box=objectives]` |
| Numbered section heading | `<h2>` (and `<h3>` for 1.1) | CSS counters, ids from `outlineHeadings` |
| Tan "key term" label (World population, Current world population:, Projection by the US:) | `<strong>` in a paragraph or callout | `.lesson-prose > p strong` ochre wash; in lists `li > strong:first-child` label |
| Yellow highlight | `<mark style="background-color: #fde9b0">` | inline colour |
| Indented list with left rule and dash bullets | a `<ul>` inside a `<li>` | `lesson.css` nested list rules |
| Callouts | `div[data-callout=info|warning|tip]` | `Callout` component |
| Figures | `figure[data-layout] > img + figcaption`, or a bare `img[data-layout]` | `wrapFigures`, `numberFigures`, zoom button |
| Tables | `table > thead/tbody > tr > th/td` | nothing: both allow-lists unwrap them |
| Videos | `div[data-video][data-id]` | `VideoEmbed` |
| Key terms list | `<ul class="lesson-key-terms">` | renderer term rows |
| Watch and learn card | lesson `mediaAssets` | renderer insert |

## Parity table

Yes = works today. GAP = missing or broken, with the unit that closes it.

| Format | Renderer | Editor can create (toolbar or Insert) | Editor keeps it on load and save | Copy and paste |
| --- | --- | --- | --- | --- |
| Bold, italic, underline, strike | Yes | Yes | Yes | Yes inside the editor; GAP from preview (U6) |
| Key term (tan label) | Yes | GAP: only as "Bold", nobody knows (U3) | Yes | GAP from preview (U6) |
| Yellow highlight `#fde9b0` | Yes | GAP: one highlight button with the last used colour, no named styles (U3) | Yes | GAP from preview (U6) |
| Green, blue, pink highlights (`data-color` legacy) | Yes | GAP: no named swatch (U3) | Yes (read as hex) | GAP (U6) |
| Headings h2, h3, h4 | Yes | Yes (h2, h3 toolbar) | Yes | GAP from preview: ids and numbers come along (U6) |
| Numbered section heading | Yes | GAP: not in Insert (U4) | Yes | as headings |
| Bulleted and numbered lists | Yes | Yes | Yes (a lone `<p>` is added inside `li`, same look) | Yes |
| Notes list (nested list with rule and dashes) | Yes | GAP: only by Tab inside a list (U4) | Yes | GAP from preview (U6) |
| Learning objectives box | Yes | Insert dialog only; GAP: no add, remove or reorder inside the box (U4) | Yes | GAP from preview: the `aside` box is lost (U6) |
| Key terms list | Yes | Insert dialog | Yes | GAP from preview (U6) |
| Callouts info, warning, tip | Yes | Yes (Insert) | Yes | GAP from preview: the drawn box is not `div[data-callout]` (U6) |
| Divider | Yes | Yes | Yes | Yes |
| Links | Yes | Yes | Yes | Yes |
| Figure with caption | Yes | GAP: hidden behind `SHOW_FIGURE_TOOLS` (U5) | Yes | GAP from preview: zoom button and number (U6) |
| Bare picture `img[data-layout]` | Yes (wrapped as figure) | Insert image | Yes, but a different node from figures (U5) | Yes |
| Picture size, align, credit, link | GAP: only 3 layouts (U5) | GAP (U5) | n/a | n/a |
| Clicking a picture (ring, toolbar, keyboard) | n/a | GAP: small layout bar only, no caption, alt or replace (U5) | n/a | n/a |
| Tables | GAP: unwrapped to loose text (U4) | GAP: no table node (U4) | GAP: opening and saving turns a table into paragraphs (U4) | GAP (U6) |
| Videos | Yes | Yes | Yes | GAP from preview: player markup (U6) |
| Watch and learn card | Yes | GAP: not shown in the editor (U5) | n/a (not in HTML) | n/a |
| Pictures pasted from outside | n/a | GAP: Word pictures dropped with a notice, others kept as data or remote links (U6) | n/a | GAP (U6) |
| Paste and match style | n/a | Yes in Tiptap (Ctrl+Shift+V), untested (U6) | n/a | n/a |
| Copy a section from another lesson | n/a | GAP (U6) | n/a | n/a |

## Decisions

- Key term is `<strong>`, exactly as the AI made lessons store it. No new class.
- Tables get real support: `table`, `thead`, `tbody`, `tr`, `th`, `td` with no attributes, in both allow-lists and the editor. Five published Abstraction sections (Arthropod Pests, Pest Management Strategies, Causes of Plant Diseases, Definition of Pests, Recognizing Insect Orders) then show their tables as tables instead of loose text. The stored data does not change.
- Notes list is ordinary nested list markup, so no new class is needed.
- Pictures: one `figure` node. A picture stored as a bare `img` stays a bare `img` on save until the teacher adds a caption, size, credit or link, so unchanged lessons save the same HTML.

## Result (2026-12-21)

Every gap in the parity table is closed:

| Gap | Closed by |
| --- | --- |
| Long green notice above the editor | U2: one "Used in ..." line with an info popover (admin only), and a yellow bar only when a published lesson with students is edited |
| Key term and highlights picked from a free colour picker | U3: named styles (Yellow, Key term, Green, Blue, Pink, Remove), Ctrl+Shift+H and Ctrl+Shift+K |
| Objectives, numbered sections, Notes list, tables not in Insert | U4: Insert menu blocks with a block bar (move, duplicate, remove, add a line above or below) |
| Tables unwrapped into loose text on save | U4: real table support in both allow-lists, scroll box on the student page |
| Pictures not clickable, two picture types | U5: one picture node with a bar (Replace, Size, Align, Caption, Alt text, Credit, Link, Move, Duplicate, Remove); built in figures shown locked |
| Paste lost lesson blocks; Word only | U6: editor copy kept exactly; Preview markup, Google Docs and Word mapped back; Ctrl+Shift+V; outside pictures copied in; "Copy lesson content from another lesson" |
| Callouts with a list lost the list; a picture alone in a paragraph left an empty line | U7: callouts hold lists; the picture keeps its paragraph |

Checks in U7: all 133 shipped sections (seed, 4 A's, expanded, AI made) open and save back unchanged
(test/editorGoldenUi.test.js), and the World Population Abstraction section is rebuilt with only
Insert, the toolbar, the picture bar and typing. Two differences are ignored on purpose because they
draw the same: white space between blocks, and list item text with or without its own paragraph.
