# Mission screens fit the screen (2026-12-29)

## What students saw (Module 5, IPM Farm)

The mission opened "zoomed in": only the top part of the farm showed, and the tools were below the screen, so the page had to be scrolled. When a tool was pressed, the farm suddenly "zoomed out" to normal by itself.

## The cause

1. The farm map was sized by width only. The canvas was `zoom × 100%` of the map column's width with a 3:2 shape, inside a box capped at `min(72dvh, 780px)`. On a wide laptop the column is about 950 px wide, so the map was about 630 px tall and was cut by the cap: the student saw only the top of the farm, as if zoomed in.
2. The HUD, the map, the plot chips and the tool bar were stacked under each other in a normal page. On laptops with little height (browser bars and Windows scaling leave about 560 to 730 px) the tools fell below the screen and the page scrolled.
3. Pressing a tool opened the side panel. That added a second grid column (`.ipm-game.has-panel .ipm-stage`), the map column got narrower, and because the map followed the column width, the whole farm became smaller: the "zoom out by itself". The zoom level itself never changed; the layout around it did. Opening the Map key (a `<details>` under the map) did the same in height.
4. The page shell kept a large bottom padding (space for floating buttons, about 92 px) and the normal page height while a level was open, so every game on a short laptop screen scrolled by about 92 px.

## The fix

- The mission page is exactly the visible height (`100dvh`, flex column: a bar of at most 56 px, then the game), for every game and also for the intro and the result (frontend/src/components/missions/mission-fit.css, loaded last). While a level is played the page never scrolls; only panels inside a game do.
- IPM Farm: the map gets the space that is left (flex), and FarmMap draws the whole farm inside it with a computed "contain" fit (utils/mapView.js `fitSize`), centred, no edge cut off. It is measured again on resize, rotation and browser zoom (ResizeObserver and the resize event).
- Zoom and pan live in one small store (`createMapView`) made once per level. Tools, panels and re-renders never touch it; only the zoom buttons, pinch, Ctrl+wheel, dragging, the new "Fit" button and the tutorial do. Zoom buttons zoom around the centre of the map; the default is Fit.
- The farm is a grid with a fixed place for everything, so opening a tool, a list or a panel never changes the map size. Wide screens: tools at the left, the map, and a side area for one list (Objectives, Challenges or Map key) or the panel; the plots are under the map. Phones and tablets upright: one column with all tools in two rows at the bottom, and the panel is a bottom sheet. Phones held sideways: tools, map, and stats in three columns.
- On short laptop screens the HUD is slimmer (compact speed buttons, no small extra lines).
- 3D games (Module 1 field simulation) on tablets and phones: the scene has a fixed height and the panel scrolls inside itself, with the actions at its top.
- Every IPM button is at least 44 px (objective toggles, "Skip tutorial", "Skip to harvest"); the population speed buttons and "End the season now" too.

## The check

`check:responsive` has a "mission fit" check (`checkMissionFit`) for every published level of every module (`mission-fit-m<module>-l<level>` pages) at 1366x600, 1280x560, 1536x730, 1024x600, 360x740, 412x915, 768x1024, 1024x768 and 1366x768. With the level open (intro started, tutorial skipped) it requires: no vertical or sideways page scroll, the game stage and every tool fully on screen, tools at least 44 px, and after pressing each tool the same stage size and scale. On the intro screen the start button must be on screen without scrolling.

```
cd backend
npm run check:responsive -- --pages mission-fit
```

## The full check

`check:mission-fit` plays every level (all 25) from the intro to the result at seven sizes: 360x740, 412x915, 740x360, 768x1024, 1024x768, 1366x768 and 1366x600. It presses each tool, opens each panel, answers, and loses or wins the level. In every state it fails when the page scrolls, a button is under 44 px, covered, cut or off the screen, text is under 14 px, shortened, cut, covered or off the screen, the bar is over 56 px, more than one side panel shows at 360x740, or a tool changes the size of the work area.

```
cd backend
npm run check:mission-fit                          (all levels, about an hour)
npm run check:mission-fit -- --levels m5 --shots   (one module, with pictures)
```
