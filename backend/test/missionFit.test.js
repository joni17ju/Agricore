// Mission fit: the map's zoom and pan live in one store that tools never touch,
// the map is drawn at a "contain" fit size, and the page is a fixed-height screen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const { createMapView, fitSize, MAP_ZOOMS } = await import(pathToFileURL(path.join(ROOT, 'frontend/src/utils/mapView.js')).href);

test('the view store keeps zoom and pan until a zoom control changes them; Fit goes back to the whole map', () => {
  const view = createMapView();
  assert.deepEqual(view.get(), { zoom: 1, left: 0, top: 0 });
  let calls = 0;
  const off = view.subscribe(() => { calls += 1; });
  view.set({ zoom: 2, left: 120, top: 40 });
  assert.deepEqual(view.get(), { zoom: 2, left: 120, top: 40 });
  view.set({ zoom: 2, left: 120, top: 40 });
  assert.equal(calls, 1, 'no change, no update');
  view.set({ zoom: 9 });
  assert.equal(view.get().zoom, MAP_ZOOMS[MAP_ZOOMS.length - 1], 'zoom is capped');
  view.fit();
  assert.deepEqual(view.get(), { zoom: 1, left: 0, top: 0 });
  off();
});

test('fit size is "contain": the whole map, aspect kept, never larger than the box', () => {
  assert.deepEqual(fitSize(900, 300, 1.5), { width: 450, height: 300 });
  assert.deepEqual(fitSize(300, 900, 1.5), { width: 300, height: 200 });
  assert.deepEqual(fitSize(0, 500, 1.5), { width: 0, height: 0 });
});

test('the IPM farm makes one view store per level and no tool or panel code touches it', () => {
  const game = read('frontend/src/components/missions/ipmfarm/IpmFarmGame.jsx');
  assert.match(game, /const \[mapView\] = useState\(createMapView\);/);
  assert.match(game, /<FarmMap ref=\{mapRef\} game=\{game\} view=\{mapView\}/);
  assert.equal((game.match(/\bmapView\b(?!\.js)/g) ?? []).length, 2, 'created once, passed to the map, nothing else');
  const map = read('frontend/src/components/missions/ipmfarm/FarmMap.jsx');
  assert.match(map, /useSyncExternalStore\(view\.subscribe, \(\) => view\.get\(\)\.zoom\)/);
  assert.ok(!/useState\(1\)/.test(map), 'no local zoom state that a re-render could reset');
  assert.match(map, /fitSize\(box\.width, box\.height, MAP_W \/ MAP_H\)/);
  assert.match(map, /aria-label="Fit the whole farm on screen"/);
  assert.match(map, /data-stage-scale=/);
  // The side area is always in the layout, so a tool or a panel cannot change the map width.
  assert.match(game, /<aside className="ipm-side">/);
  assert.equal((game.match(/data-mission-tool=""/g) ?? []).length, 3, 'every tool button is marked for the fit check');
});

test('every mission page is one screen high, and the farm map only follows its own field', () => {
  const shell = read('frontend/src/components/missions/mission-fit.css');
  assert.match(shell, /\.mission-page \{[^}]*height: 100vh; height: 100dvh;[^}]*overflow: hidden; \}/);
  assert.match(read('frontend/src/main.jsx'), /mission-phone\.css[\s\S]*mission-fit\.css/, 'loaded last');
  const css = read('frontend/src/components/missions/ipmfarm/ipmfarm.css');
  assert.match(css, /\.ipm-map__viewport \{[^}]*aspect-ratio: 3 \/ 2;/);
  assert.match(css, /\.ipm-map__canvas \{[^}]*margin: auto;/);
  assert.match(css, /\.ipm-toolbar \{ display: grid; grid-template-columns: repeat\(4, minmax\(0, 1fr\)\); \}/, 'all tools in view on phones');
});

test('check:responsive has the mission fit check at the laptop, tablet and phone sizes', () => {
  const src = read('backend/scripts/check-responsive.js');
  assert.match(src, /MISSION_FIT_VIEWPORTS = \['1366x600', '1280x560', '1536x730', '1024x600', '360x740', '412x915', '768x1024', '1024x768', '1366x768'\]/);
  for (const rule of ['the page scrolls down', 'the stage is not fully on screen', 'changed the stage scale', 'changed the stage size', "the intro's start button is below the screen"]) assert.ok(src.includes(rule), rule);
});
