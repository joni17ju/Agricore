# Module 1 audio and art guide

This guide is for adding real recordings and pictures to the Module 1 game
(Introduction to Crop Protection). **Nothing here is required**: every sound
and picture is generated in code, so the game is complete without files. A
file you add simply replaces the generated version.

## How it works

- Put files in the folders below, with the exact names.
- Run `npm run check:audio` in `frontend/`. It lists what is present,
  missing (still generated) or too large, checks the credits, and writes
  `frontend/public/module-1-assets.json`. **The game only uses files listed
  there**, so run it after adding or removing files, and commit that file
  with your sounds and pictures.
- Every audio file needs an entry in
  `frontend/public/audio/module-1/credits.json` (see Credits). Students can
  read the credits from the game's sound panel.
- MP3 is required (every browser plays it). An `.ogg` copy is optional.

## 1. Character voices

Folder: `frontend/public/audio/module-1/voice/`

One file per speech bubble, named `{scenario}-{bubble}.mp3`, and one per
outcome line, named `{scenario}-outcome-{decision}.mp3`. Scenario ids are
`l{level}-{scenarioId}` (for example `l1-s1` is Level 1, scenario s1),
because scenario ids repeat between levels. Record the text **exactly** as
written: it is also the caption on screen.

The characters (original designs):

| Character | Who | Voice to aim for |
|---|---|---|
| Ma'am Mila | The guide, an agriculture technician (the recurring face) | Warm, clear, encouraging adult woman |
| Mang Ramon | An older rice farmer | Calm, slower, deeper adult man |
| Aling Nena | A market vendor | Lively, friendly adult woman |
| Jun | A young farmer | Energetic young man |

While a voice file plays, the character's mouth moves and the music is
lowered (to about 40%). Without a file the game plays short "voice blips"
while the text types; the sound panel also has an optional **Read aloud**
switch that uses the browser's own voice (off by default).

| Scenario | Character | Line (exact text) | File name | Target length |
|---|---|---|---|---|
| l1-s1 (Level 1, s1) | Ma'am Mila (agriculture technician) | World population is rapidly growing, creating a massive food shortage crisis. | `l1-s1-1.mp3` | 4 s |
| l1-s1 (Level 1, s1) | Ma'am Mila (agriculture technician) | How should farmers respond to ensure everyone has enough to eat? | `l1-s1-2.mp3` | 4 s |
| l1-s1 outcome, card "Raise Food Production" | Ma'am Mila (agriculture technician) | Harvests grow and more families are fed. Protecting those crops keeps the gains. | `l1-s1-outcome-c1.mp3` | 5 s |
| l1-s1 outcome, card "Maintain Current Output" | Ma'am Mila (agriculture technician) | Supply stays flat while demand keeps rising — the shortage gets worse. | `l1-s1-outcome-c2.mp3` | 5 s |
| l1-s1 outcome, card "Halt Farm Expansion" | Ma'am Mila (agriculture technician) | Land is conserved, but nothing is done to close the food gap. | `l1-s1-outcome-c3.mp3` | 5 s |
| l1-s2 (Level 1, s2) | Mang Ramon (rice farmer) | A province loses about 30% of its rice harvest to pests and diseases every season. | `l1-s2-1.mp3` | 6 s |
| l1-s2 (Level 1, s2) | Mang Ramon (rice farmer) | Before clearing any new land, what is the most effective first step? | `l1-s2-2.mp3` | 5 s |
| l1-s2 outcome, card "Clear New Farmland" | Ma'am Mila (agriculture technician) | More land is planted, but the same losses continue and forests are lost. | `l1-s2-outcome-c1.mp3` | 5 s |
| l1-s2 outcome, card "Reduce Crop Losses" | Ma'am Mila (agriculture technician) | Recovering even part of the lost 30% adds food without clearing land. | `l1-s2-outcome-c2.mp3` | 5 s |
| l1-s2 outcome, card "Rely on Imports" | Ma'am Mila (agriculture technician) | Shortages ease for now, but costs rise and local farmers do not benefit. | `l1-s2-outcome-c3.mp3` | 5 s |
| l2-s1 (Level 2, s1) | Jun (young farmer) | Two weeks before harvest, a tomato farmer sees leaf spots spreading across the field. | `l2-s1-1.mp3` | 5 s |
| l2-s1 (Level 2, s1) | Jun (young farmer) | The buyer has warned that blemished fruit will be rejected. | `l2-s1-2.mp3` | 4 s |
| l2-s1 outcome, card "Ignore It" | Ma'am Mila (agriculture technician) | The disease spreads to the fruit and much of the harvest is rejected. | `l2-s1-outcome-c1.mp3` | 5 s |
| l2-s1 outcome, card "Monitor and Protect" | Ma'am Mila (agriculture technician) | The spread slows, fruit quality is kept and the buyer accepts the harvest. | `l2-s1-outcome-c2.mp3` | 5 s |
| l2-s1 outcome, card "Harvest Everything Now" | Ma'am Mila (agriculture technician) | Unripe fruit sells poorly and the yield potential is lost. | `l2-s1-outcome-c3.mp3` | 4 s |
| l2-s2 (Level 2, s2) | Aling Nena (market vendor) | Harvested corn stored in a humid warehouse has started to grow mold. | `l2-s2-1.mp3` | 5 s |
| l2-s2 outcome, card "Dry and Ventilate" | Ma'am Mila (agriculture technician) | Mold growth stops and the grain stays safe to eat. | `l2-s2-outcome-c1.mp3` | 4 s |
| l2-s2 outcome, card "Sell It Quickly" | Ma'am Mila (agriculture technician) | Moldy grain can carry mycotoxins that harm people and animals. | `l2-s2-outcome-c2.mp3` | 4 s |
| l2-s2 outcome, card "Blend With Clean Grain" | Ma'am Mila (agriculture technician) | The contamination spreads to the clean grain. | `l2-s2-outcome-c3.mp3` | 3 s |
| l3-s1 (Level 3, s1) | Jun (young farmer) | A farmer finds several lady beetles on eggplant leaves and wants to spray right away. | `l3-s1-1.mp3` | 6 s |
| l3-s1 outcome, card "Spray Immediately" | Ma'am Mila (agriculture technician) | The spray kills beneficial insects that were eating aphids. | `l3-s1-outcome-c1.mp3` | 3 s |
| l3-s1 outcome, card "Identify First" | Ma'am Mila (agriculture technician) | Lady beetles are natural enemies — keeping them helps control aphids. | `l3-s1-outcome-c2.mp3` | 4 s |
| l3-s1 outcome, card "Remove by Hand" | Ma'am Mila (agriculture technician) | Time is wasted removing helpful predators. | `l3-s1-outcome-c3.mp3` | 2 s |
| l3-s2 (Level 3, s2) | Mang Ramon (rice farmer) | Golden apple snails are eating newly transplanted rice seedlings in a paddy. | `l3-s2-1.mp3` | 5 s |
| l3-s2 outcome, card "They Are Pests" | Ma'am Mila (agriculture technician) | Correct — mollusks that injure crops are pests and need management. | `l3-s2-outcome-c1.mp3` | 4 s |
| l3-s2 outcome, card "Not Pests" | Ma'am Mila (agriculture technician) | Pests include mollusks, vertebrates, weeds and pathogens — not only insects. | `l3-s2-outcome-c2.mp3` | 4 s |
| l3-s2 outcome, card "Only if Diseased" | Ma'am Mila (agriculture technician) | Direct feeding damage is already enough to make them pests. | `l3-s2-outcome-c3.mp3` | 4 s |
| l5-s1 (Level 5, s1) | Mang Ramon (rice farmer) | Banana plants are wilting. Older leaves turn yellow and the inside of the pseudostem shows brown streaks. | `l5-s1-1.mp3` | 7 s |
| l5-s1 outcome, card "Plant Pathologist" | Ma'am Mila (agriculture technician) | Vascular discoloration and wilting point to a disease — the right expert. | `l5-s1-outcome-c1.mp3` | 5 s |
| l5-s1 outcome, card "Entomologist" | Ma'am Mila (agriculture technician) | Borers can be checked, but the symptoms point mainly to a disease. | `l5-s1-outcome-c2.mp3` | 5 s |
| l5-s1 outcome, card "Agricultural Economist" | Ma'am Mila (agriculture technician) | Useful later for decisions, but cannot diagnose the problem. | `l5-s1-outcome-c3.mp3` | 3 s |
| l5-s2 (Level 5, s2) | Aling Nena (market vendor) | Farmers in a village spray pesticides every week whether or not pests are present. | `l5-s2-1.mp3` | 5 s |
| l5-s2 outcome, card "Extension Worker" | Ma'am Mila (agriculture technician) | Farmers learn to monitor and spray only when needed. | `l5-s2-outcome-c1.mp3` | 3 s |
| l5-s2 outcome, card "Pesticide Chemist" | Ma'am Mila (agriculture technician) | Stronger chemicals do not fix the habit of unnecessary spraying. | `l5-s2-outcome-c2.mp3` | 4 s |
| l5-s2 outcome, card "Plant Breeder" | Ma'am Mila (agriculture technician) | Helpful in the long term, but the spraying habit remains. | `l5-s2-outcome-c3.mp3` | 4 s |

Total: 11 bubble lines and 24 outcome lines.

If the scenarios are edited in the mission editor, update the line list
(`frontend/src/components/missions/scenario/module1-lines.json`) from the new
text before recording, so the files match what is shown.

## 2. Background music

Folder: `frontend/public/audio/module-1/music/`. Each file loops seamlessly,
30 to 90 seconds, soft and cheerful, with no vocals.

| File | Feel | Used for |
|---|---|---|
| `calm.mp3` | Gentle, relaxed, sunny field | Calm field scenes, the farmers' meeting |
| `curious.mp3` | Light, wondering, a little playful | The market, the tomato field, the field school |
| `tense.mp3` | Tense but playful, never scary | Pest scenes (rice pests, snails, the storehouse) |
| `happy.mp3` | Warm and bright | Optional, for future scenes |
| `victory.mp3` | Festive, short, loops well | The final screen |
| `sad.mp3` | Soft and slow, gentle | Optional, for future scenes |

Scenes and their music and ambience:

| Scene id | Scene | Music | Ambience |
|---|---|---|---|
| `village-market` | A crowded village market | curious | crowd |
| `rice-pests` | Pests swarming a rice field | tense | insects |
| `tomato-disease` | Leaf spots spreading in a tomato field | curious | birds |
| `storehouse` | Moldy corn in a humid storehouse | tense | rain |
| `eggplant-garden` | Lady beetles on eggplant leaves | calm | birds |
| `snail-paddy` | Golden apple snails in a flooded paddy | tense | water |
| `banana-lab` | A field school beside a wilting banana farm | curious | wind |
| `farmers-meeting` | A farmers’ meeting in the village plaza | calm | crowd |
| `corn-field` | Weeds choking a corn field | calm | wind |
| `harvest-festival` | A full granary at harvest time | victory | birds |

## 3. Ambience

Folder: `frontend/public/audio/module-1/ambience/`. Quiet, seamless loops
under the music (30 to 60 seconds).

| File | Sound | Without a file |
|---|---|---|
| `birds.mp3` | Birds and a light breeze in a field | Generated chirps |
| `wind.mp3` | Soft wind | Generated filtered noise |
| `crowd.mp3` | Murmur of a village market crowd | Silent (a generated crowd sounds poor) |
| `insects.mp3` | Insects buzzing over a field | Generated soft buzz |
| `water.mp3` | Water in a flooded paddy or canal | Generated filtered noise |
| `crickets.mp3` | Crickets at dusk | Generated chirps |
| `rain.mp3` | Light rain | Generated filtered noise |

## 4. Sound effects

Folder: `frontend/public/audio/module-1/sfx/`. Short (under 1 second except
the jingle), soft, never harsh, each under 30 KB.

| File | When it plays |
|---|---|
| `deal.mp3` | The three cards are dealt (a swoosh) |
| `flip.mp3` | A card turns face up |
| `hover.mp3` | A card is hovered or focused (a tiny tick) |
| `select.mp3` | A card is picked |
| `confirm.mp3` | The choice is confirmed |
| `correct.mp3` | The best choice (a small cheer) |
| `wrong.mp3` | A weaker choice (a funny, gentle "oops") |
| `xp.mp3` | The XP pop (a coin) |
| `streak.mp3` | Two or more best choices in a row (a chime) |
| `transition.mp3` | Moving to the next scene (a whoosh) |
| `bubble.mp3` | A speech bubble appears (a pop) |
| `click.mp3` | A button is pressed |
| `complete.mp3` | The mission is finished (a happy jingle) |
| `whoosh.mp3` | A decision effect: something moves fast (a ship, a truck, the drying fan) |
| `spray.mp3` | A decision effect: a sprayer mists the crop |
| `sprout.mp3` | A decision effect: crops grow, helpers arrive (a bright rising sound) |
| `buzz.mp3` | A decision effect: pests or mold spread (a low buzz) |
| `gate.mp3` | A decision effect: something stops (a gate or sign slams shut) |

## 5. Format and size

| Kind | Format | Target |
|---|---|---|
| Voice | MP3, mono, 64–96 kbps, 44.1 kHz | under 160 KB per line |
| Music | MP3, stereo, 96–128 kbps | 30–90 s, under 1.6 MB |
| Ambience | MP3, 64–96 kbps | 30–60 s, under 1.2 MB |
| Effects | MP3, mono, 64–128 kbps | under 1 s, under 30 KB |

Trim the silence at both ends, normalise voices to about −16 LUFS, and keep
music and ambience quieter than the voices. The checker warns about files
over these limits. Free tools: Audacity (edit, normalise, export MP3), or
ffmpeg, for example `ffmpeg -i in.wav -ac 1 -b:a 80k l1-s1-1.mp3`.

## 6. Where to find or make sounds legally

Use only sounds you made yourselves, or sounds whose license allows use in a
school app:

- **Record voices with classmates or teachers** (with their permission), or
  generate them with a text-to-speech tool whose terms allow use in your
  project. Keep the line text exact.
- **CC0 / public domain** (no credit required, but credit anyway): Kenney.nl
  audio packs, OpenGameArt.org (filter by CC0), itch.io CC0 sound packs,
  Freesound.org (filter by "Creative Commons 0").
- **Royalty-free with a license**: Pixabay Music and Sound Effects (Pixabay
  Content License), the YouTube Audio Library (check each track: some need
  attribution), Freesound.org files under CC BY (credit the author as asked).
- **Never use** copyrighted music or songs, or voices and sounds taken from
  movies, TV, games or cartoons, even short clips, and never imitate a known
  character's voice.

## 7. Credits

`frontend/public/audio/module-1/credits.json` lists every audio file used:

```json
{
  "credits": [
    { "file": "audio/module-1/music/calm.mp3", "title": "Morning Field", "author": "Jane Doe", "license": "CC0", "source": "https://..." },
    { "file": "audio/module-1/voice/l1-s1-1.mp3", "title": "Ma'am Mila, line 1", "author": "Recorded by the AgriCore team", "license": "Own recording" }
  ]
}
```

The checker reports any file without an entry. The game shows this list under
**Sound credits** in its sound panel (it says that everything is generated
while the list is empty).

## 8. Replacing drawn art with pictures

The game's art is drawn in code, but any part can be replaced by an image
(then run `npm run check:audio`, which also registers images):

- **Scene layers**: `frontend/public/images/scenes/module-1/{scene}/{layer}.webp`
  (or `.png`). Layers are drawn back to front; their names are in
  `frontend/src/components/missions/scenario/scenes.js` (for example `sky`,
  `clouds`, `hills`, `village`, `ground`, `market`, `crowd`, `birds`, `rice`,
  `bugs`, `rats`, `fx`). Use 1600 × 900 (16:9), transparent PNG or WebP for
  every layer except the sky; the stage covers the screen and keeps the
  bottom of the picture in view.
- **Characters**: `frontend/public/images/characters/{id}-{expression}.webp`
  (or `{id}.webp` for every expression); ids `mila`, `ramon`, `nena`, `jun`;
  expressions `neutral`, `happy`, `worried`, `thinking`, `shocked`. Portrait
  ratio 200 × 280, transparent background.
- **Card pictures**: `frontend/public/images/cards/module-1/{icon}.webp`
  where `{icon}` is the decision's icon name (for example `spray`, `search`,
  `tractor`, `shield`). About 400 × 240.

Original or licensed art only, as for sounds.
