# Plant Clinic photos: audit (2026-12-17)

Module 2 Plant Clinic, 5 levels, 40 plant cards. Each card has three real photos:
the whole plant (on the shelf), one leaf (Closer Inspection, where the student
marks symptoms) and the stem (the stem tool). This table is about the leaf photo,
the one the student inspects. Source data: `backend/content/plant-clinic/module-2.json`
and `photos-manifest.json`; files in `frontend/public/images/inspection/module-2/c/`.

## Findings

- Every leaf photo is a real photograph (iNaturalist and Wikimedia Commons, each with a credit). No drawings.
- Size: 24 of 40 leaf photos are under 1200 px on the long side (smallest 707 px). None is over 400 KB.
- Background: square crops of the original photo with its natural background (no cut out, no transparency).
- Duplicates (same file on two cards): 6. L1 Tomato = L2 Tomato B (same file); L1 Pepper = L3 Pepper (same file); L2 Tomato D = L4 Tomato B (same file); L2 Eggplant = L4 Eggplant (same file); L2 Rice B = L4 Rice B (same file); L3 Rice B = L5 Rice B (same file).
- Near duplicates (perceptual hash, distance 6 or less) other than those: none.
- The plant (shelf) and stem photos are shared by plants of the same crop: 13 plant files and 14 stem files for 40 cards.
- Zoom: yes, 1x to 20x with buttons and + and -. Drag: only after zooming in (see the cause below).

## Why dragging fails

In `ZoomScope.jsx` the pan limit is `half = 50 / zoom` and the centre is clamped
to `[half, 100 - half]`. At 1x that range is exactly 50 to 50, so the centre can
never move: every drag at 1x is clamped to zero, and the photo looks frozen. On
phones most students stay at 1x first, so dragging "does not work". Pointer
events and pointer capture are in place; the lens has no `touch-action` rule, so
a touch drag can also start a page scroll instead of a pan. Nothing overlays the lens.

## Every card

| Level | Card | Crop | Diagnosis | Leaf photo | Size (px) | KB | Real photo | Source | Same leaf photo as |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Peanut A | peanut | peanut-leaf-spot | `4922a8ac.webp` | 1152x1152 (small) | 80 | yes | inaturalist.org, CC BY 4.0 | none |
| 1 | Peanut B | peanut | healthy | `11a97ee4.webp` | 1110x1110 (small) | 138 | yes | inaturalist.org, CC0 1.0 | none |
| 1 | Bean A | bean | healthy | `b36fa727.webp` | 1190x1190 (small) | 143 | yes | commons.wikimedia.org, CC0 1.0 | none |
| 1 | Bean B | bean | bean-rust | `4c44e443.webp` | 1600x1600 | 136 | yes | inaturalist.org, CC BY 4.0 | none |
| 1 | Tomato | tomato | healthy | `134b9459.webp` | 1190x1190 (small) | 138 | yes | commons.wikimedia.org, CC BY-SA 4.0 | L2 Tomato B |
| 1 | Pepper | pepper | healthy | `2d54e6e5.webp` | 1200x1200 | 76 | yes | commons.wikimedia.org, CC BY-SA 3.0 | L3 Pepper |
| 2 | Tomato A | tomato | bacterial-wilt | `24810690.webp` | 1478x1478 | 64 | yes | commons.wikimedia.org, Public domain | none |
| 2 | Tomato B | tomato | healthy | `134b9459.webp` | 1190x1190 (small) | 138 | yes | commons.wikimedia.org, CC BY-SA 4.0 | L1 Tomato |
| 2 | Tomato C | tomato | water-stress | `6433ad5c.webp` | 1355x1355 | 57 | yes | commons.wikimedia.org, Public domain | none |
| 2 | Tomato D | tomato | root-knot | `82fedb7b.webp` | 1056x1056 (small) | 139 | yes | commons.wikimedia.org, CC BY-SA 4.0 | L4 Tomato B |
| 2 | Eggplant | eggplant | healthy | `d6517d02.webp` | 939x939 (small) | 135 | yes | commons.wikimedia.org, CC BY-SA 4.0 | L4 Eggplant |
| 2 | Pepper B | pepper | zinc-deficiency | `5326ffa7.webp` | 1078x1078 (small) | 106 | yes | commons.wikimedia.org, CC BY-SA 3.0 | none |
| 2 | Pepper A | pepper | mosaic-virus | `f52b7f59.webp` | 971x971 (small) | 135 | yes | commons.wikimedia.org, Public domain | none |
| 2 | Rice B | rice | healthy | `5da3d72f.webp` | 1152x1152 (small) | 91 | yes | inaturalist.org, CC0 1.0 | L4 Rice B |
| 3 | Cucumber A | cucumber | powdery-mildew | `d3ae14f3.webp` | 711x711 (small) | 138 | yes | commons.wikimedia.org, CC BY-SA 3.0 | none |
| 3 | Cucumber B | cucumber | powdery-mildew | `ea1a2440.webp` | 707x707 (small) | 138 | yes | commons.wikimedia.org, CC BY-SA 3.0 | none |
| 3 | Cucumber C | cucumber | healthy | `bb34a99d.webp` | 1360x1360 | 140 | yes | commons.wikimedia.org, CC BY-SA 4.0 | none |
| 3 | Rice A | rice | rice-brown-spot | `30509d88.webp` | 1600x1600 | 129 | yes | commons.wikimedia.org, CC BY 3.0 US | none |
| 3 | Rice B | rice | healthy | `08f05ffe.webp` | 921x921 (small) | 49 | yes | inaturalist.org, CC0 1.0 | L5 Rice B |
| 3 | Mango A | mango | anthracnose | `290ca041.webp` | 921x921 (small) | 91 | yes | inaturalist.org, CC BY 4.0 | none |
| 3 | Mango B | mango | healthy | `1e026517.webp` | 1152x1152 (small) | 143 | yes | commons.wikimedia.org, CC BY-SA 4.0 | none |
| 3 | Pepper | pepper | healthy | `2d54e6e5.webp` | 1200x1200 | 76 | yes | commons.wikimedia.org, CC BY-SA 3.0 | L1 Pepper |
| 4 | Tomato A | tomato | late-blight | `941aba34.webp` | 1600x1600 | 145 | yes | commons.wikimedia.org, CC0 1.0 | none |
| 4 | Tomato B | tomato | healthy | `82fedb7b.webp` | 1056x1056 (small) | 139 | yes | commons.wikimedia.org, CC BY-SA 4.0 | L2 Tomato D |
| 4 | Pepper A | pepper | sunscald | `3d249f9d.webp` | 1464x1464 | 74 | yes | commons.wikimedia.org, CC BY-SA 4.0 | none |
| 4 | Rice A | rice | bacterial-leaf-blight | `5c54e4b2.webp` | 1069x1069 (small) | 96 | yes | commons.wikimedia.org, CC BY 3.0 US | none |
| 4 | Rice B | rice | healthy | `5da3d72f.webp` | 1152x1152 (small) | 91 | yes | inaturalist.org, CC0 1.0 | L2 Rice B |
| 4 | Corn A | corn | corn-rust | `773b4a71.webp` | 1536x1536 | 145 | yes | inaturalist.org, CC BY 4.0 | none |
| 4 | Corn B | corn | healthy | `c69c58d9.webp` | 1600x1600 | 123 | yes | commons.wikimedia.org, CC BY 3.0 US | none |
| 4 | Eggplant | eggplant | healthy | `d6517d02.webp` | 939x939 (small) | 135 | yes | commons.wikimedia.org, CC BY-SA 4.0 | L2 Eggplant |
| 5 | Banana A (Cavendish) | banana | fusarium-wilt | `bdad5ba9.webp` | 1600x1600 | 139 | yes | commons.wikimedia.org, CC0 1.0 | none |
| 5 | Banana B (Cavendish) | banana | water-stress | `b2dfe41d.webp` | 1360x1360 | 139 | yes | commons.wikimedia.org, CC BY-SA 4.0 | none |
| 5 | Banana C (Lakatan) | banana | sigatoka | `be7c0a8e.webp` | 1156x1156 (small) | 144 | yes | commons.wikimedia.org, CC0 1.0 | none |
| 5 | Rice A ("resistant") | rice | bacterial-leaf-blight | `f0f2ee31.webp` | 962x962 (small) | 82 | yes | commons.wikimedia.org, CC BY 3.0 US | none |
| 5 | Rice B | rice | healthy | `08f05ffe.webp` | 921x921 (small) | 49 | yes | inaturalist.org, CC0 1.0 | L3 Rice B |
| 5 | Rice C ("blast-resistant") | rice | rice-blast | `5bc90e0e.webp` | 1600x1600 | 109 | yes | commons.wikimedia.org, Public domain | none |
| 5 | Calamansi | citrus | citrus-canker | `9d0845d4.webp` | 1533x1533 | 129 | yes | inaturalist.org, CC BY 4.0 | none |
| 5 | Banana D (Cavendish) | banana | healthy | `3001aff2.webp` | 1156x1156 (small) | 146 | yes | commons.wikimedia.org, CC BY-SA 4.0 | none |
| 5 | Corn | corn | healthy | `fc59a4d4.webp` | 1600x1600 | 111 | yes | commons.wikimedia.org, CC BY 3.0 US | none |
| 5 | Mango | mango | healthy | `b2af7237.webp` | 960x960 (small) | 143 | yes | commons.wikimedia.org, CC BY-SA 4.0 | none |

Zoom and drag for every card: zoom yes (1x to 20x); drag only above 1x (bug above).
