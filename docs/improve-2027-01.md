# Improvements, January 2027

Instructor, lesson editor and student polish. This page holds the audit, the decisions, the logic and the activity table.

## 1. Where things live (audit)

| Part | Where | How it worked before |
| --- | --- | --- |
| Lesson editor page | `frontend/src/pages/instructor/LessonEditorPage.jsx` | One rich text editor for each of the 4 A's steps, practice editor under it |
| Rich text editor, Insert menu | `components/instructor/RichTextEditor.jsx`, `LessonInsertTools.jsx` | The same tools in every step |
| "Lesson look and video cards" panel | `LessonThemeGallery.jsx`, `WatchCardEditor.jsx` in a closed panel under the lesson | Theme did not change the writing page |
| Video card data | `lesson.mediaAssets[]` with `placement: 'watch'` and `anchor` (words of the paragraph it follows). Every lesson has one (27 cards, all YouTube) | The editor drew a plain box, not the real card |
| Video card for students | `components/common/lesson/WatchCard.jsx`, placed by `renderLessonContent` | Poster, retry and error card are built in |
| Theme | `lesson.theme`, `constants/lessonThemes.js`, `lessonThemes.css` | |
| Practice types | `backend/utils/fourAGames.js` (`STAGE_GAMES`) and `questionKinds.js`; stored in `fourAs.activity.game.gameType` and `fourAs.activity.questions[]` | Older lessons have cards but no practice type |
| Match lines | `components/common/lesson/MatchPairs.jsx`, `question-kinds.css` | One smooth colored curve for each pair |
| Leaderboard background | `.lb-page::before` in `components/leaderboard/leaderboard.css` | It only reached the page padding, so cut lines showed on wide screens and at the bottom |
| Student pages | `layouts/StudentLayout.jsx`, `AppShell.jsx` (`main.app-content`, at most 1320 px wide) | No shared background |
| History panel | `components/history/ModuleHistoryDrawer.jsx` | Two CSV buttons in a footer bar |
| Course Content notice | `components/instructor/ModuleSharedInfo.jsx` on the module page | |
| Points and rules | `CourseContentTabs.jsx`, `?tab=rules` | Instructors saw it read only |
| Permission keys | `backend/utils/permissions.js`; stored in `users.permissions` | The 4 A's practice types and settings key is `content.games` |

### Opening texts of the practice steps

The 28 lessons have 84 opening texts (Activity, Analysis and Application). All 84 are one plain paragraph. **No shipped lesson needs the old rich editor for them.** An instructor may have added formatting on the live site, so the page decides for each lesson and step when it opens (see D6).

## 2. Decisions

- **D1. A video card is one block in the lesson text.** It is stored as `<div data-video="youtube" data-id="..." data-card="true" data-size="medium" data-title="..." data-notice="...">`. "What you will see" and the credit of an old card stay on the block (`data-about`, `data-credit`), so nothing is lost.
- **D2. "Video card" takes the place of "Video" in the Insert menu and the toolbar.** Two kinds of video blocks would confuse. Plain videos that are already in a lesson still show.
- **D3. A pasted video link opens the Video card form** with the link filled in, so every new video is checked.
- **D4. The link is checked when the card is added or its link changes.** The server asks YouTube or Vimeo (the same function as `check:lesson-videos`). A save only checks the shape of the card, so a slow video site never blocks saving.
- **D5. Old lessons with one text (not in the 4 A's format) may hold video cards too**, because that text is their lesson text.
- **D6. Plain instruction or old editor.** An opening text with only plain paragraphs opens in the small box (each paragraph is one line). Anything else (bold, links, lists, headings, pictures, boxes) keeps the rich editor for that step only. An old text longer than 300 characters stays whole; it can only get shorter in the box.
- **D7. The instruction is optional**, so a practice step can be published without one.
- **D8. "Load more" in the History panel moved to the end of the list**, so no footer bar is left. The "Created by, Last edited by" line moved into the same panel.
- **D9. Practice types that do not exist yet** are listed as gaps in section 4. The next best type is used.
- **D10. Student background.** One shared layer in the app shell for the normal student pages. Lesson and game pages keep their own full page look. It is `.app-backdrop` in `layout.css` (`utils/pageBackground.js` decides where). `check:responsive` tests on every student page that its box equals the page area and that text on it has at least 4.5:1 contrast.
- **D11. Old cards open at Full width.** A card from the old media list opens as a block at the same place with the size Full width, so students see no change until the instructor picks another size. The next save stores it in the text and takes it out of the media list. A video that is already a block is never shown twice.
- **D12. Old cards that are a video file** (not a YouTube or Vimeo link) stay locked figures in the editor: they can be moved and removed, not edited. No shipped lesson has one.
- **D13. The link is checked when a card is added or its link changes**, not on every save, so a slow video site never blocks saving.
- **D14. The instruction is optional** in Activity, Analysis and Application. Only the Abstraction needs text. The box takes 300 characters; the server accepts longer old texts.
- **D15. The Look window stays open** while the teacher tries looks; Done or Esc closes it.
- **D16. Plain embedded videos** (no card) in old texts still show and play. New ones are added as video cards only.
- **D17. Legacy mode lessons: none.** All 84 opening texts of the shipped lessons are plain text. The rule is in the code (`utils/stepInstruction.js`) for texts an instructor formatted.

- **D18. Types changed from the first plan** after reading every lesson: 1.1 True or False, 1.2 Sort, 1.3 True or False, 1.4 Sort and 2.1 Put in order fit the texts better than the draft table of Unit 1.
- **D19. Reviewer notes.** A suggested draft has the note "Suggested by system, please review." (`fourAsDraft.reviewNote`, staff only, gone after publishing). The source sentences are in `answerEvidence` of each card and never go to students.
- **D20. The script writes only the draft field.** A lesson with an open draft, another title or a changed text is skipped and listed. `--restore` takes out only drafts nobody worked on.
- **D21. Pencil lines.** The line between two cards is graphite; the cards keep their number and soft color, so a pair is easy to follow. The grain is a dashed stroke, not a filter, so it stays fast on phones. Right is a green line with a tick, wrong a red line with a cross. The sign sits near the term, so signs of crossing lines never cover each other.
- **D22. The permission script** gives keys to one account and never takes any away. `--restore` puts the old list back; if an administrator changed the list since, it takes out only the keys the script gave. The backup holds the account id, the masked email and the key lists, no password hash.

## 3. Logic

1. The Activity type follows what the lesson teaches, never chance.
2. The lesson text lives only in the Abstraction. The other steps are practice with a short plain instruction.
3. The place of a video card in the text is its place for students. One component draws it in the editor and for students.
4. Old video cards still show. In the editor they open as blocks at the same place. Saving makes a new version.
5. "Edit mission content" is for games. "Edit 4 A's practice types and settings" is for activities.

## 4. Practice type gaps

| Wanted type | In the code today | Used instead |
| --- | --- | --- |
| Label the picture | Only as a mission game (Module 4), not for lessons | Sort into groups, or Match when the parts have meanings |
| Tap the picture | The card kind `spot` exists for older cards, but the editor does not offer it as a practice type | Choose the best answer with the lesson's picture on the card |
| Swipe cards | Not in the code | True or False |

## 5. Activity types

The cards are in `backend/content/activity-types.js`. The script `scripts/suggest-activity-types.js` makes them drafts with the note "Suggested by system, please review." Every item has its source sentence; the editor shows it under each card ("From the lesson text"). The table shows the first one.

| Lesson | Type | Why it fits | Source sentence (first) |
| --- | --- | --- | --- |
| 1.1 World Population and Food Supply | True or False | The lesson corrects common ideas about food supply and pests, so students judge ideas. | "Pest outbreaks and epidemics cause sudden shortfalls" |
| 1.2 Role of Crop Protection | Sort into groups | The lesson puts control methods into strategies, so students sort examples into groups. | "Hand weeding, traps, nets, heat treatment" |
| 1.3 Definition of Pests | True or False | What counts as a pest is often misunderstood, so students judge right and wrong ideas. | "any organism (animal, pathogen or plant)" |
| 1.4 Economic Importance of Pests | Sort into groups | The lesson splits the costs of pests into two groups: direct and indirect effects. | "Export rejection, quarantine restrictions, and lost markets" |
| 1.5 Various Disciplines Involved in Crop Protection | Match the pairs | Each discipline has its own work: real pairs of a name and what it does. | "Identifying pests and beneficial insects" |
| 2.1 Plant Pathology | Put in order | The lesson teaches one fixed order for checking a plant. | "Identify the host (crop, variety, growth stage)" |
| 2.2 Concepts of Plant Diseases | Sort into groups | The lesson separates two groups that students often mix: symptoms and signs. (Tap the picture fits the signs too; not in the editor yet.) | "Hard resting bodies of fungi" |
| 2.3 Causes of Plant Diseases | Match the pairs | Every cause has its own description: real pairs of a term and its meaning. | "Tiny particles that live inside plant cells" |
| 2.4 Disease Cycle | Put in order | The disease cycle is a row of stages. | "can start an infection when it reaches a host" |
| 2.5 Disease Epidemiology | Sort into groups | The elements of an epidemic form groups: host, pathogen and environment. | "virulence, amount of initial inoculum, reproduction rate" |
| 2.6 Variability of Plant Pathogens | True or False | Students often think a resistant variety works forever, so they judge right and wrong ideas. | "A variety that resists one race may be susceptible to another" |
| 3.1 Arthropod Pests | Sort into groups | The lesson tells two groups apart by their body: insects, and mites and spiders. (Label the picture fits the body parts too; not for lessons yet.) | "8 legs in adults; no antennae; no wings" |
| 3.2 Why Insects Succeed and How They Affect People | Put in order | Insects grow in life stages that follow each other. | "The insect passes through egg, larva, pupa and adult" |
| 3.3 Recognizing Insect Orders | Match the pairs | Each insect order has its own key feature: real pairs. | "Hard, shell-like front wings" |
| 3.4 Representative Insect Pests and Principles of Insect Pest Management | Sort into groups | The management toolbox puts tactics into groups. | "Parasitoid wasps, predatory spiders and bugs" |
| 3.5 Vertebrate Pests | True or False | Many beliefs about rats and birds are wrong, so students judge ideas. | "most birds seen in rice fields do not eat rice" |
| 3.6 Natural Enemies of Insects and Vertebrate Pests | Sort into groups | Natural enemies come in three groups: predators, parasitoids and pathogens. | "earwigs and the egg-larval parasitoid Chelonus formosanus" |
| 4.1 Weed Science | Match the pairs | The same plant is a weed in one place and useful in another: real pairs of a plant and its use. | "Eaten as a vegetable in many places" |
| 4.2 Classification of Weeds | Sort into groups | The lesson puts weeds into three groups: grasses, sedges and broadleaves. | "Triangular and solid, no nodes" |
| 4.3 Effects of Weeds on Human Affairs | True or False | Weeds have harmful and helpful effects, and many ideas about them are wrong. | "Weeds are not always bad" |
| 4.4 Reproduction and Establishment of Weeds | Sort into groups | The ways weed seeds travel form groups. | "seeds that cling to fur" |
| 4.5 Crop-Weed Competition | True or False | Timing of weed control is often misunderstood, so students judge ideas. | "Weeds that emerge with the crop are the most damaging" |
| 4.6 Change in Weed Population | Sort into groups | Farm practices form two groups: those that cause a weed shift and those that prevent it. | "Do not rely on one tactic or one herbicide mode of action year after year" |
| 4.7 Invasive Species | Put in order | A biological invasion happens in stages. | "move a species outside its natural range" |
| 5.1 Pest Problem Diagnosis | Put in order | Diagnosis is a step by step procedure. | "Examine roots, stems, leaves, flowers and fruits" |
| 5.2 Pest Management Concepts | Match the pairs | The lesson defines key terms: real pairs of a term and its meaning. | "The inherited ability of a pest population to survive a pesticide dose that formerly controlled it" |
| 5.3 Pest Management Strategies | Sort into groups | The toolbox puts tactics into groups. | "Quarantine, certified planting material" |
| 5.4 Planning Pest Management Programs | True or False | Safe pesticide use is full of risky wrong ideas, so students judge ideas. | "Never apply more or less than the label states" |

- Match is used once in each module, only where the lesson has real pairs (Modules 1 to 5: lessons 1.5, 2.3, 3.3, 4.1, 5.2).
- No two lessons next to each other share a type, so there are no exceptions to list.
- Please check when reviewing: lesson 3.6 puts ladybird beetles and earwigs under predators. The lesson names them as natural enemies and lists the three groups, but it does not say predator next to each name.

