import { useCallback, useEffect, useRef, useState } from 'react';
import { FARM_GRID, PESTS } from '../../../utils/ipmFarm.js';
import Icon from '../../common/Icon.jsx';
import { MAP_H, MAP_W, PEST_SPRITE, TILE, drawBackground, drawFarm, drawRain, plotAt } from './farmArt.js';

const ZOOMS = [1, 1.5, 2, 3];
/** Art pixels are drawn at this many canvas pixels, then shown with image-rendering: pixelated. */
const SCALE = 3;

/** What the map shows of the farm this frame. */
function viewOf(game) {
  const { farm } = game;
  const day = farm.state.day;
  const ecap = farm.params.enemies.cap;
  const plots = farm.params.plots.map((def) => {
    const live = farm.plots[def.index];
    const pestSprites = [];
    for (const [id, n] of Object.entries(live.pests)) {
      const ratio = n / PESTS[id].et;
      const count = ratio >= 0.35 ? Math.min(9, Math.round(ratio * 2.5)) : 0;
      for (let i = 0; i < count; i += 1) pestSprites.push({ sprite: PEST_SPRITE[id] });
    }
    const friendSprites = [];
    const enemies = Math.round((live.enemies / ecap) * 3);
    for (let i = 0; i < enemies; i += 1) friendSprites.push({ sprite: i % 2 ? 'ladybug' : 'spider' });
    for (let i = 0; i < Math.min(3, Math.round(live.wasps / 2)); i += 1) friendSprites.push({ sprite: 'wasp' });
    if (live.ducksUntil >= day) for (let i = 0; i < 3; i += 1) friendSprites.push({ sprite: 'duck' });
    return { ...def, health: live.health, pestSprites, friendSprites };
  });
  const farmSprites = [];
  if (game.last.water >= 65) farmSprites.push({ sprite: 'frog', x: 26, y: 186, r: 8 }, { sprite: 'frog', x: 40, y: 200, r: 6 });
  const bees = Math.round(game.last.pollinators / 30);
  const flowerSpots = farm.state.flowerStrip >= 0 ? [{ x: 140, y: 4 }, { x: 260, y: 244 }] : [];
  const vegSpots = farm.params.plots.filter((x) => x.crop === 'eggplant' || x.crop === 'tomato').map((x) => ({ x: (x.rect[0] + x.rect[2] / 2) * TILE, y: x.rect[1] * TILE + 10 }));
  const spots = [...flowerSpots, ...vegSpots];
  for (let i = 0; i < bees && spots.length; i += 1) farmSprites.push({ sprite: 'bee', ...spots[i % spots.length], r: 14 });
  return { plots, farmSprites, stage: day / farm.params.days };
}

/** The nearest plot in a direction from another (keyboard cursor). */
function neighbour(plots, fromId, dx, dy) {
  const from = plots.find((p) => p.id === fromId) ?? plots[0];
  const cx = (p) => p.rect[0] + p.rect[2] / 2;
  const cy = (p) => p.rect[1] + p.rect[3] / 2;
  let best = null;
  let bestScore = Infinity;
  for (const p of plots) {
    if (p.id === from.id) continue;
    const vx = cx(p) - cx(from);
    const vy = cy(p) - cy(from);
    const along = vx * dx + vy * dy;
    if (along <= 0) continue;
    const score = along + Math.abs(vx * dy - vy * dx) * 2;
    if (score < bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best?.id ?? from.id;
}

/**
 * The farm map: a canvas drawn every animation frame from the engine's state,
 * inside a scrollable viewport (drag or swipe to pan; buttons, Ctrl+wheel or
 * pinch to zoom). Tap or click a plot to use the selected tool on it; with
 * the keyboard, arrows move a cursor between plots and Enter picks one.
 */
export default function FarmMap({ game, selected, onPick, highlightPlot, label }) {
  const canvasRef = useRef(null);
  const viewportRef = useRef(null);
  const bgRef = useRef(null);
  const bgKey = useRef('');
  const pointers = useRef(new Map());
  const drag = useRef(null);
  const pinch = useRef(null);
  const [zoom, setZoom] = useState(1);
  const [cursor, setCursor] = useState(game.params.plots[0]?.id ?? null);
  const [focused, setFocused] = useState(false);
  const gameRef = useRef(game);
  const ui = useRef({ selected, cursor, focused, highlightPlot });

  useEffect(() => {
    gameRef.current = game;
    ui.current = { selected, cursor, focused, highlightPlot };
  });

  // The animation loop (requestAnimationFrame stops by itself while the tab is hidden).
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    let raf = 0;
    let lastDraw = 0;
    const draw = (t) => {
      raf = window.requestAnimationFrame(draw);
      if (t - lastDraw < 33) return;
      lastDraw = t;
      const g = gameRef.current;
      const flowerStrip = g.farm.state.flowerStrip >= 0;
      const key = `${flowerStrip}`;
      if (!bgRef.current || bgKey.current !== key) {
        const bg = document.createElement('canvas');
        bg.width = MAP_W;
        bg.height = MAP_H;
        drawBackground(bg.getContext('2d'), g.params.plots, { flowerStrip });
        bgRef.current = bg;
        bgKey.current = key;
      }
      ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(bgRef.current, 0, 0);
      const view = viewOf(g);
      const u = ui.current;
      drawFarm(ctx, {
        ...view,
        selected: u.selected ?? u.highlightPlot,
        cursor: u.focused ? u.cursor : null,
        effects: g.effects.current,
        flash: g.flash.current,
      }, t);
      if (g.farm.isRainy()) drawRain(ctx, t);
    };
    raf = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const pickAt = useCallback((clientX, clientY) => {
    const rect = canvasRef.current.getBoundingClientRect();
    const tx = Math.floor(((clientX - rect.left) / rect.width) * FARM_GRID.cols);
    const ty = Math.floor(((clientY - rect.top) / rect.height) * FARM_GRID.rows);
    const plot = plotAt(game.params.plots, tx, ty);
    if (plot) {
      setCursor(plot.id);
      onPick(plot.id);
    }
  }, [game.params.plots, onPick]);

  const zoomTo = useCallback((next, focus) => {
    const vp = viewportRef.current;
    const value = Math.max(ZOOMS[0], Math.min(ZOOMS[ZOOMS.length - 1], next));
    setZoom((old) => {
      if (vp && old !== value) {
        // Keep the point under the fingers (or the centre) in place.
        const rect = vp.getBoundingClientRect();
        const fx = focus ? focus.x - rect.left : rect.width / 2;
        const fy = focus ? focus.y - rect.top : rect.height / 2;
        const ratio = value / old;
        window.requestAnimationFrame(() => {
          vp.scrollLeft = (vp.scrollLeft + fx) * ratio - fx;
          vp.scrollTop = (vp.scrollTop + fy) * ratio - fy;
        });
      }
      return value;
    });
  }, []);
  const stepZoom = (dir) => {
    const i = ZOOMS.findIndex((z) => z >= zoom - 0.01);
    zoomTo(ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, i + dir))]);
  };

  const onPointerDown = (e) => {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom };
      drag.current = null;
      return;
    }
    const vp = viewportRef.current;
    drag.current = { x: e.clientX, y: e.clientY, left: vp.scrollLeft, top: vp.scrollTop, moved: false, mouse: e.pointerType === 'mouse' };
  };
  const onPointerMove = (e) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      zoomTo(Math.round(pinch.current.zoom * (dist / pinch.current.dist) * 4) / 4, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      return;
    }
    const d = drag.current;
    if (!d) return;
    if (Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) > 6) d.moved = true;
    // Touch pans natively (scrolling); a mouse drags the map.
    if (d.mouse && d.moved) {
      const vp = viewportRef.current;
      vp.scrollLeft = d.left - (e.clientX - d.x);
      vp.scrollTop = d.top - (e.clientY - d.y);
    }
  };
  const onPointerUp = (e) => {
    const d = drag.current;
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (d && !d.moved && pointers.current.size === 0) pickAt(e.clientX, e.clientY);
    drag.current = null;
  };
  const onWheel = (e) => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    zoomTo(zoom + (e.deltaY < 0 ? 0.5 : -0.5), { x: e.clientX, y: e.clientY });
  };
  useEffect(() => {
    const vp = viewportRef.current;
    vp.addEventListener('wheel', onWheel, { passive: false });
    return () => vp.removeEventListener('wheel', onWheel);
  });

  const onKeyDown = (e) => {
    const dirs = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (dirs[e.key]) {
      e.preventDefault();
      setCursor((c) => neighbour(game.params.plots, c, ...dirs[e.key]));
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (cursor) onPick(cursor);
    } else if (e.key === '+' || e.key === '=') stepZoom(1);
    else if (e.key === '-') stepZoom(-1);
  };
  const cursorPlot = game.params.plots.find((p) => p.id === cursor);

  return (
    <div className="ipm-map">
      <div
        ref={viewportRef}
        className="ipm-map__viewport"
        tabIndex={0}
        role="application"
        aria-roledescription="farm map"
        aria-label={label}
        aria-describedby="ipm-map-help"
        onKeyDown={onKeyDown}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={(e) => {
          // The browser took over (native scrolling): not a tap.
          pointers.current.delete(e.pointerId);
          pinch.current = null;
          drag.current = null;
        }}
      >
        <canvas
          ref={canvasRef}
          className="ipm-map__canvas"
          width={MAP_W * SCALE}
          height={MAP_H * SCALE}
          style={{ width: `${zoom * 100}%` }}
          aria-hidden="true"
        />
      </div>
      <p id="ipm-map-help" className="visually-hidden">
        Arrow keys move between plots, Enter uses the selected tool on the plot, plus and minus zoom.
      </p>
      <p className="visually-hidden" aria-live="polite">{focused && cursorPlot ? `${cursorPlot.name}, ${cursorPlot.crop}` : ''}</p>
      <div className="ipm-map__zoom" role="group" aria-label="Zoom">
        <button type="button" onClick={() => stepZoom(1)} aria-label="Zoom in" disabled={zoom >= ZOOMS[ZOOMS.length - 1]}><Icon name="plus" size={18} /></button>
        <button type="button" onClick={() => stepZoom(-1)} aria-label="Zoom out" disabled={zoom <= ZOOMS[0]}><Icon name="minus" size={18} /></button>
      </div>
    </div>
  );
}
