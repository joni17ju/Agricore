import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { MAP_ZOOMS as ZOOMS, fitSize } from '../../../utils/mapView.js';
import { FARM_GRID, PESTS } from '../../../utils/ipmFarm.js';
import Icon from '../../common/Icon.jsx';
import { MAP_H, MAP_W, PEST_SPRITE, TILE, drawBackground, drawFarm, drawRain, plotAt } from './farmArt.js';
import { landState } from './landEffects.js';
import PixelIcon from './PixelIcon.jsx';
import { MAP_KEY } from './ipmText.js';

/** Whether the student asked for less motion (read once, then kept up to date). */
function useReducedMotion() {
  const ref = useRef(typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return undefined;
    const on = () => { ref.current = mq.matches; };
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  return ref;
}

export function MapKey() {
  return (
    <details className="ipm-mapkey" data-tour="legend">
      <summary><PixelIcon name="guide" size={16} /> Map key: what the land shows</summary>
      <ul>
        {MAP_KEY.map((k) => <li key={k.icon}><PixelIcon name={k.icon} size={20} /> <span>{k.text}</span></li>)}
        <li className="ipm-mapkey__words"><span className="ipm-float-sample is-good">Green words</span> good effects · <span className="ipm-float-sample is-bad">Red words</span> harm</li>
      </ul>
    </details>
  );
}

const MAX_SCALE = 8;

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
 * inside a viewport the student pans by dragging (mouse or finger) and zooms
 * with the buttons, Ctrl+wheel or a pinch. The page itself never scrolls or
 * bounces while the map is touched (touch-action: none). The canvas backing
 * store follows its displayed size × devicePixelRatio, rounded up to whole
 * art pixels, so the pixel art stays crisp at every size and after rotation.
 *
 * Tap or click a plot to use the selected tool on it; with the keyboard,
 * arrows move a cursor between plots and Enter picks one.
 */
const FarmMap = forwardRef(function FarmMap({ game, view, selected, onPick, highlightPlot, label }, ref) {
  const canvasRef = useRef(null);
  const viewportRef = useRef(null);
  const bgRef = useRef(null);
  const bgKey = useRef('');
  const scaleRef = useRef(3);
  const pointers = useRef(new Map());
  const drag = useRef(null);
  const pinch = useRef(null);
  // Zoom and pan live in the game's view store, so a tool, a panel or a re-render never changes them.
  const zoom = useSyncExternalStore(view.subscribe, () => view.get().zoom);
  const [box, setBox] = useState({ width: 0, height: 0 });
  const fit = fitSize(box.width, box.height, MAP_W / MAP_H);
  const [cursor, setCursor] = useState(game.params.plots[0]?.id ?? null);
  const [focused, setFocused] = useState(false);
  const gameRef = useRef(game);
  const ui = useRef({ selected, cursor, focused, highlightPlot });
  const reduced = useReducedMotion();

  useEffect(() => {
    gameRef.current = game;
    ui.current = { selected, cursor, focused, highlightPlot };
  });

  // Backing-store size: displayed width × devicePixelRatio, in whole art-pixel steps.
  useEffect(() => {
    const canvas = canvasRef.current;
    const fit = () => {
      const w = canvas.getBoundingClientRect().width || MAP_W;
      const dpr = window.devicePixelRatio || 1;
      const scale = Math.max(1, Math.min(MAX_SCALE, Math.ceil((w * dpr) / MAP_W)));
      if (scale !== scaleRef.current || canvas.width !== MAP_W * scale) {
        scaleRef.current = scale;
        canvas.width = MAP_W * scale;
        canvas.height = MAP_H * scale;
      }
    };
    fit();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : null;
    ro?.observe(canvas);
    window.addEventListener('resize', fit);
    window.addEventListener('orientationchange', fit);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', fit);
      window.removeEventListener('orientationchange', fit);
    };
  }, []);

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
      const key = `${flowerStrip}:${g.params.plots.length}`;
      if (!bgRef.current || bgKey.current !== key) {
        const bg = document.createElement('canvas');
        bg.width = MAP_W;
        bg.height = MAP_H;
        drawBackground(bg.getContext('2d'), g.params.plots, { flowerStrip });
        bgRef.current = bg;
        bgKey.current = key;
      }
      const scale = scaleRef.current;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(bgRef.current, 0, 0);
      const view = viewOf(g);
      const u = ui.current;
      drawFarm(ctx, {
        ...view,
        land: landState(g.farm),
        still: reduced.current,
        rate: Math.max(1, g.speed),
        selected: u.selected ?? u.highlightPlot,
        cursor: u.focused ? u.cursor : null,
        effects: g.effects.current,
        flash: g.flash.current,
      }, t);
      if (g.farm.isRainy()) drawRain(ctx, reduced.current ? 0 : t);
    };
    raf = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(raf);
  }, [reduced]);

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

  // The space the map may use: the "fit" size (zoom 1) is the whole map inside it.
  useLayoutEffect(() => {
    const vp = viewportRef.current;
    const measure = () => setBox((old) => (old.width === vp.clientWidth && old.height === vp.clientHeight ? old : { width: vp.clientWidth, height: vp.clientHeight }));
    measure();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    ro?.observe(vp);
    // Resize also fires when the browser's own zoom changes.
    window.addEventListener('resize', measure);
    window.addEventListener('orientationchange', measure);
    // Back to where the student left the map (a remount keeps the view).
    vp.scrollLeft = view.get().left;
    vp.scrollTop = view.get().top;
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('orientationchange', measure);
    };
  }, [view]);

  const zoomTo = useCallback((next, focus) => {
    const vp = viewportRef.current;
    const old = view.get().zoom;
    const value = Math.max(ZOOMS[0], Math.min(ZOOMS[ZOOMS.length - 1], next));
    if (old === value) return;
    view.set({ zoom: value });
    if (!vp) return;
    // Keep the point under the fingers (or the centre of the map) in place.
    const rect = vp.getBoundingClientRect();
    const fx = focus ? focus.x - rect.left : rect.width / 2;
    const fy = focus ? focus.y - rect.top : rect.height / 2;
    const ratio = value / old;
    window.requestAnimationFrame(() => {
      vp.scrollLeft = (vp.scrollLeft + fx) * ratio - fx;
      vp.scrollTop = (vp.scrollTop + fy) * ratio - fy;
    });
  }, [view]);
  const fitMap = () => {
    view.fit();
    const vp = viewportRef.current;
    if (vp) {
      vp.scrollLeft = 0;
      vp.scrollTop = 0;
    }
  };
  const stepZoom = (dir) => {
    const i = ZOOMS.findIndex((z) => z >= zoom - 0.01);
    zoomTo(ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, i + dir))]);
  };

  // For the tutorial: reset the view, and where a plot is on screen.
  useImperativeHandle(ref, () => ({
    resetZoom: fitMap,
    plotRect: (id) => {
      const def = game.params.plots.find((x) => x.id === id);
      const canvas = canvasRef.current;
      const vp = viewportRef.current;
      if (!def || !canvas || !vp) return undefined;
      const c = canvas.getBoundingClientRect();
      const v = vp.getBoundingClientRect();
      const [x, y, w, h] = def.rect;
      // The part of the plot that is visible: inside the map viewport and the window.
      const left = Math.max(v.left, 0, c.left + (x / FARM_GRID.cols) * c.width);
      const top = Math.max(v.top, 0, c.top + (y / FARM_GRID.rows) * c.height);
      const right = Math.min(v.right, window.innerWidth, c.left + ((x + w) / FARM_GRID.cols) * c.width);
      const bottom = Math.min(v.bottom, window.innerHeight, c.top + ((y + h) / FARM_GRID.rows) * c.height);
      if (right <= left || bottom <= top) return undefined;
      return new DOMRect(left, top, right - left, bottom - top);
    },
  }), [game.params.plots, view]);

  const onPointerDown = (e) => {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom };
      drag.current = null;
      return;
    }
    const vp = viewportRef.current;
    drag.current = { x: e.clientX, y: e.clientY, left: vp.scrollLeft, top: vp.scrollTop, moved: false };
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
    if (Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) > 8) d.moved = true;
    // Mouse and finger both drag the map (the page does not scroll: touch-action is none).
    if (d.moved) {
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
          pointers.current.delete(e.pointerId);
          pinch.current = null;
          drag.current = null;
        }}
        onContextMenu={(e) => e.preventDefault()}
        onScroll={(e) => view.set({ left: e.currentTarget.scrollLeft, top: e.currentTarget.scrollTop })}
        data-mission-stage=""
        data-stage-scale={fit.width ? ((fit.width * zoom) / MAP_W).toFixed(3) : ''}
        data-zoom={zoom}
      >
        <canvas
          ref={canvasRef}
          className="ipm-map__canvas"
          width={MAP_W * 3}
          height={MAP_H * 3}
          style={fit.width ? { width: `${Math.round(fit.width * zoom)}px` } : { width: '100%' }}
          aria-hidden="true"
        />
      </div>
      <p id="ipm-map-help" className="visually-hidden">
        Arrow keys move between plots, Enter uses the selected tool on the plot, plus and minus zoom.
      </p>
      <p className="visually-hidden" aria-live="polite">{focused && cursorPlot ? `${cursorPlot.name}, ${cursorPlot.crop}` : ''}</p>
      <div className="ipm-map__zoom" role="group" aria-label="Zoom" data-tour="zoom">
        <button type="button" onClick={() => stepZoom(1)} aria-label="Zoom in" disabled={zoom >= ZOOMS[ZOOMS.length - 1]}><Icon name="plus" size={18} /></button>
        <button type="button" onClick={() => stepZoom(-1)} aria-label="Zoom out" disabled={zoom <= ZOOMS[0]}><Icon name="minus" size={18} /></button>
        <button type="button" className="ipm-map__fit" onClick={fitMap} aria-label="Fit the whole farm on screen" disabled={zoom === 1}>Fit</button>
      </div>
    </div>
  );
});

export default FarmMap;
