/**
 * Original pixel art for the IPM Farm Manager, drawn entirely in code: no
 * image files, no third-party assets (so nothing to license or credit).
 *
 * Sprites are small strings of palette letters, rendered once into tiny
 * canvases and then drawn scaled up with smoothing off, so every pixel stays
 * crisp. Tiles, crops and buildings are drawn procedurally with fillRect at
 * the 16 px tile grid; the whole map is 24 × 16 tiles (384 × 256 art pixels).
 *
 * Randomness here is only decoration (which grass tufts are darker): it uses
 * a fixed hash of the tile position, never the game's seed or Math.random,
 * so the farm looks the same every time it is drawn.
 */
import { FARM_GRID, PESTS } from '../../../utils/ipmFarm.js';

export const TILE = 16;
export const MAP_W = FARM_GRID.cols * TILE;
export const MAP_H = FARM_GRID.rows * TILE;

const PAL = {
  k: '#2b2118', w: '#f6f1df', y: '#f0c93f', Y: '#c9971c', b: '#7a4a25', B: '#4e2e16', g: '#4c9a2a', G: '#2f6b1e',
  l: '#8fd14f', r: '#d83a2e', R: '#8f1f17', o: '#e98a2b', p: '#f19ab0', P: '#6b3fa0', n: '#1b1b1b', s: '#9a9a9a',
  S: '#5f5f5f', u: '#3f7fd0', c: '#9ad7ee', e: '#c58a4a', t: '#e3cf9f',
};

/** Sprites: one string per row, '.' is transparent. Two frames where they move. */
const SPRITES = {
  moth: [['.w...w.', 'wtw.wtw', 'wtwkwtw', '.wtktw.', '..yky..', '...k...'], ['.......', 'wtw.wtw', 'wtwkwtw', 'wwtktww', '..yky..', '...k...']],
  borer: [['w.....w', 'wbw.wbw', 'wwwkwww', '.wbkbw.', '..wkw..'], ['.......', 'wbw.wbw', 'wwwkwww', 'wwbkbww', '..wkw..']],
  hopper: [['..bb...', '.beBb..', 'bbBBbbk', '.k.k.k.'], ['..bb...', '.beBb..', 'bbBBbbk', 'k.k.k..']],
  snail: [['..YYY..', '.YyBYY.', 'YyBByY.', 'eYYYYYe', 'eeeeeee'], ['..YYY..', '.YyBYY.', 'YyBByY.', 'eYYYYYe', '.eeeeee']],
  caterpillar: [['.......', 'gGgGgGk', 'GgGgGgk', '.k.k.k.'], ['.gGgG..', 'gG.GgGk', 'G...ggk', '.k...k.']],
  aphid: [['.l..l.', 'lgl.lg', '.l.lgl', 'l.lgl.', '.lg...'], ['l..l..', 'lgllg.', '.l.lgl', '.lgl..', 'lg..l.']],
  ladybug: [['.k.k.', 'rrkrr', 'rkrkr', 'rrkrr', '.rkr.'], ['k...k', 'rrkrr', 'rkrkr', 'rrkrr', '.rkr.']],
  spider: [['k.k.k.k', '.kknkk.', 'k.nnn.k', '.k.n.k.'], ['.k.k.k.', 'k.knk.k', '.knnnk.', 'k..n..k']],
  wasp: [['.cc.cc.', '..ckc..', '.oknko.', '..oko..', '...k...'], ['c.c.c.c', '.cckcc.', '.oknko.', '..oko..', '...k...']],
  frog: [['.g...g.', 'gwg.gwg', 'ggggggg', 'GgGGGgG', 'g.G.G.g'], ['.......', 'gwg.gwg', 'ggggggg', 'GgGGGgG', '.gG.Gg.']],
  duck: [['...ww...', '..wwnw..', '..wwwoo.', 'wwwwww..', 'wwwwwww.', '.cccccc.'], ['...ww...', '..wwnw..', '..wwwoo.', 'wwwwww..', 'wwwwwww.', 'cccccccc']],
  bee: [['.c.c.', 'ccncc', 'ynyny', '.yny.', '..k..'], ['c...c', '.cnc.', 'ynyny', '.yny.', '..k..']],
  coin: [['.yyy.', 'yYyYy', 'yyYyy', 'yYyYy', '.yyy.']],
};

const cache = new Map();
/** A sprite frame as a small canvas (created once, then reused). */
export function sprite(name, frame = 0) {
  const frames = SPRITES[name];
  if (!frames) return null;
  const rows = frames[frame % frames.length];
  const key = `${name}:${frame % frames.length}`;
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas');
  c.width = rows[0].length;
  c.height = rows.length;
  const ctx = c.getContext('2d');
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x += 1) {
      const ch = row[x];
      if (ch === '.' || !PAL[ch]) continue;
      ctx.fillStyle = PAL[ch];
      ctx.fillRect(x, y, 1, 1);
    }
  });
  cache.set(key, c);
  return c;
}

export const PEST_SPRITE = Object.fromEntries(Object.entries(PESTS).map(([id, p]) => [id, p.sprite]));

/** A fixed hash of a tile position (decoration only). */
const hash = (x, y, k = 0) => {
  let h = (x * 374761393 + y * 668265263 + k * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

function grass(ctx, tx, ty) {
  const x0 = tx * TILE;
  const y0 = ty * TILE;
  ctx.fillStyle = (tx + ty) % 2 ? '#6fb04a' : '#73b54d';
  ctx.fillRect(x0, y0, TILE, TILE);
  for (let i = 0; i < 6; i += 1) {
    const x = Math.floor(hash(tx, ty, i) * 15);
    const y = Math.floor(hash(tx, ty, i + 9) * 14);
    ctx.fillStyle = i % 3 ? '#5c9a3c' : '#8cc860';
    ctx.fillRect(x0 + x, y0 + y, 1, 2);
  }
}

function path(ctx, tx, ty) {
  const x0 = tx * TILE;
  const y0 = ty * TILE;
  ctx.fillStyle = '#d9c28c';
  ctx.fillRect(x0, y0, TILE, TILE);
  for (let i = 0; i < 5; i += 1) {
    ctx.fillStyle = i % 2 ? '#c4a96f' : '#e8d6a8';
    ctx.fillRect(x0 + Math.floor(hash(tx, ty, i) * 15), y0 + Math.floor(hash(tx, ty, i + 4) * 15), 2, 1);
  }
}

function hedge(ctx, tx, ty) {
  grass(ctx, tx, ty);
  const x0 = tx * TILE;
  const y0 = ty * TILE;
  ctx.fillStyle = '#2f6b1e';
  ctx.fillRect(x0, y0 + 3, TILE, 11);
  ctx.fillStyle = '#3d8326';
  for (let i = 0; i < 4; i += 1) ctx.fillRect(x0 + i * 4, y0 + 2 + (i % 2), 4, 5);
  ctx.fillStyle = '#5aa437';
  ctx.fillRect(x0 + 2, y0 + 4, 2, 1);
  ctx.fillRect(x0 + 10, y0 + 5, 2, 1);
}

function flowers(ctx, tx, ty) {
  grass(ctx, tx, ty);
  const colors = ['#f4d03f', '#f19ab0', '#ffffff', '#c39bd3', '#f39c12'];
  for (let i = 0; i < 7; i += 1) {
    const x = tx * TILE + 1 + Math.floor(hash(tx, ty, i + 20) * 13);
    const y = ty * TILE + 1 + Math.floor(hash(tx, ty, i + 40) * 13);
    ctx.fillStyle = '#3d8326';
    ctx.fillRect(x, y + 1, 1, 2);
    ctx.fillStyle = colors[i % colors.length];
    ctx.fillRect(x - 1, y, 3, 1);
    ctx.fillRect(x, y - 1, 1, 3);
  }
}

function fence(ctx, tx, ty) {
  grass(ctx, tx, ty);
  const x0 = tx * TILE;
  const y0 = ty * TILE;
  ctx.fillStyle = '#8a5a2b';
  ctx.fillRect(x0 + 6, y0, 2, TILE);
  ctx.fillStyle = '#a8743d';
  ctx.fillRect(x0 + 4, y0 + 4, 6, 2);
  ctx.fillRect(x0 + 4, y0 + 11, 6, 2);
}

function house(ctx, x, y) {
  // 3 × 3 tiles: roof, walls, door, windows.
  const X = x * TILE;
  const Y = y * TILE;
  ctx.fillStyle = '#e9d8b4';
  ctx.fillRect(X + 3, Y + 18, 42, 28);
  ctx.fillStyle = '#b5483b';
  for (let i = 0; i < 10; i += 1) ctx.fillRect(X + i * 2, Y + 18 - i * 2, 48 - i * 4, 2);
  ctx.fillStyle = '#8f3329';
  for (let i = 0; i < 9; i += 2) ctx.fillRect(X + 6 + i * 4, Y + 10, 2, 8);
  ctx.fillStyle = '#7a4a25';
  ctx.fillRect(X + 20, Y + 32, 9, 14);
  ctx.fillStyle = '#f0c93f';
  ctx.fillRect(X + 26, Y + 39, 1, 1);
  ctx.fillStyle = '#9ad7ee';
  ctx.fillRect(X + 7, Y + 26, 8, 7);
  ctx.fillRect(X + 34, Y + 26, 8, 7);
  ctx.fillStyle = '#5b3a1e';
  ctx.fillRect(X + 10, Y + 26, 1, 7);
  ctx.fillRect(X + 37, Y + 26, 1, 7);
}

function shed(ctx, x, y) {
  const X = x * TILE;
  const Y = y * TILE;
  ctx.fillStyle = '#9b6b3d';
  ctx.fillRect(X + 3, Y + 10, 42, 22);
  ctx.fillStyle = '#86592f';
  for (let i = 0; i < 42; i += 5) ctx.fillRect(X + 3 + i, Y + 10, 1, 22);
  ctx.fillStyle = '#6d7a83';
  ctx.fillRect(X + 1, Y + 4, 46, 7);
  ctx.fillStyle = '#8c99a3';
  for (let i = 0; i < 46; i += 4) ctx.fillRect(X + 1 + i, Y + 4, 2, 7);
  ctx.fillStyle = '#3e2612';
  ctx.fillRect(X + 18, Y + 18, 12, 14);
  ctx.fillStyle = '#c9a36b';
  ctx.fillRect(X + 23, Y + 18, 2, 14);
}

function pond(ctx, x, y, w, h, frame) {
  const X = x * TILE;
  const Y = y * TILE;
  ctx.fillStyle = '#c9b27a';
  ctx.fillRect(X + 2, Y + 2, w * TILE - 4, h * TILE - 4);
  ctx.fillStyle = '#3f7fd0';
  ctx.fillRect(X + 4, Y + 4, w * TILE - 8, h * TILE - 8);
  ctx.fillStyle = '#5d99e0';
  for (let i = 0; i < 6; i += 1) {
    const px = X + 8 + Math.floor(hash(x, y, i) * (w * TILE - 20));
    const py = Y + 8 + Math.floor(hash(x, y, i + 6) * (h * TILE - 18));
    ctx.fillRect(px + ((frame + i) % 3), py, 4, 1);
  }
  ctx.fillStyle = '#4c9a2a';
  ctx.fillRect(X + 12, Y + 16, 5, 3);
  ctx.fillRect(X + 28, Y + 30, 5, 3);
}

/** Which plot (if any) covers a tile. */
export function plotAt(plots, tx, ty) {
  return plots.find((p) => tx >= p.rect[0] && tx < p.rect[0] + p.rect[2] && ty >= p.rect[1] && ty < p.rect[1] + p.rect[3]) ?? null;
}

/**
 * The static farm: grass, paths, hedgerows, the house, the shed, the pond and
 * the fence to the neighbour's field. Drawn once into an offscreen canvas.
 */
export function drawBackground(ctx, plots, { flowerStrip = false, frame = 0 } = {}) {
  for (let ty = 0; ty < FARM_GRID.rows; ty += 1) {
    for (let tx = 0; tx < FARM_GRID.cols; tx += 1) {
      if (tx === FARM_GRID.cols - 1) fence(ctx, tx, ty);
      else if (ty === 0 || ty === FARM_GRID.rows - 1) (flowerStrip && tx >= 5 ? flowers : hedge)(ctx, tx, ty);
      else if (tx === 5 || ty === 7 || ty === 8 || ((tx === 11 || tx === 17) && !plotAt(plots, tx, ty))) path(ctx, tx, ty);
      else grass(ctx, tx, ty);
    }
  }
  house(ctx, 1, 1);
  shed(ctx, 1, 4);
  pond(ctx, 1, 10, 3, 4, frame);
}

/** The soil of a plot, under its plants. */
function soil(ctx, plot, crop) {
  const [x, y, w, h] = plot.rect;
  const X = x * TILE;
  const Y = y * TILE;
  if (crop === 'rice') {
    ctx.fillStyle = '#6f8a5a';
    ctx.fillRect(X, Y, w * TILE, h * TILE);
    ctx.fillStyle = '#5f7d8f';
    for (let i = 0; i < w * 4; i += 1) ctx.fillRect(X + i * 4 + 1, Y + ((i * 7) % (h * TILE)), 3, 1);
    ctx.fillStyle = '#8a6a43';
    ctx.fillRect(X, Y, w * TILE, 1);
    ctx.fillRect(X, Y + h * TILE - 1, w * TILE, 1);
    ctx.fillRect(X, Y, 1, h * TILE);
    ctx.fillRect(X + w * TILE - 1, Y, 1, h * TILE);
  } else {
    ctx.fillStyle = '#8b5e34';
    ctx.fillRect(X, Y, w * TILE, h * TILE);
    ctx.fillStyle = '#74491f';
    for (let r = 0; r < h * 2; r += 1) ctx.fillRect(X, Y + r * 8 + 6, w * TILE, 2);
  }
}

/** One plant at its growth stage (0 to 1) and health (wilted below 0.85). */
function plant(ctx, crop, x, y, stage, health, sway) {
  const sick = health < 0.85;
  const leaf = health < 0.6 ? '#b59b3a' : sick ? '#8aa83a' : '#3f8f3a';
  const dark = health < 0.6 ? '#8a7426' : '#2a6a26';
  const h = stage < 0.25 ? 3 : stage < 0.6 ? 6 : 8;
  if (crop === 'rice') {
    ctx.fillStyle = dark;
    ctx.fillRect(x, y - h, 1, h);
    ctx.fillStyle = leaf;
    ctx.fillRect(x - 1 + sway, y - h + 1, 1, h - 1);
    ctx.fillRect(x + 1 - sway, y - h + 2, 1, h - 2);
    if (stage >= 0.65) {
      ctx.fillStyle = sick ? '#f6f1df' : '#e8c547';
      ctx.fillRect(x + sway, y - h - 2, 2, 2);
    }
  } else if (crop === 'corn') {
    ctx.fillStyle = dark;
    ctx.fillRect(x, y - h - 2, 1, h + 2);
    ctx.fillStyle = leaf;
    ctx.fillRect(x - 2 + sway, y - h + 2, 2, 1);
    ctx.fillRect(x + 1, y - h + 4, 2 - sway, 1);
    if (stage >= 0.6) {
      ctx.fillStyle = '#e8c547';
      ctx.fillRect(x + 1, y - h + 1, 1, 3);
      ctx.fillStyle = '#d8b44a';
      ctx.fillRect(x, y - h - 3, 1, 1);
    }
  } else {
    ctx.fillStyle = leaf;
    ctx.fillRect(x - 2, y - h + 1, 5, Math.max(2, h - 2));
    ctx.fillStyle = dark;
    ctx.fillRect(x, y - 2, 1, 2);
    if (stage >= 0.55) {
      ctx.fillStyle = crop === 'eggplant' ? '#6b3fa0' : '#d83a2e';
      ctx.fillRect(x - 2 + sway, y - 3, 2, 2);
      if (stage >= 0.75) ctx.fillRect(x + 2, y - 4, 2, 2);
    }
  }
}

/**
 * Everything that changes: crops by growth stage and health, damage tiles,
 * pests and beneficials (moving), the selection and keyboard cursor.
 * `view` holds what the student is allowed to see.
 */
export function drawFarm(ctx, view, t) {
  const { plots, stage, selected, cursor, effects, flash } = view;
  const frame = Math.floor(t / 280);
  for (const plot of plots) {
    soil(ctx, plot, plot.crop);
    const [x, y, w, h] = plot.rect;
    // Damage tiles: patches of brown, dead plants where health was lost.
    const dead = Math.round((1 - plot.health) * w * h * 1.6);
    for (let ty = 0; ty < h; ty += 1) {
      for (let tx = 0; tx < w; tx += 1) {
        const k = ty * w + tx;
        const deadTile = hash(x + tx, y + ty, 99) * w * h < dead;
        for (let i = 0; i < 4; i += 1) {
          const px = (x + tx) * TILE + 3 + (i % 2) * 8;
          const py = (y + ty) * TILE + 6 + Math.floor(i / 2) * 8;
          const sway = (frame + k + i) % 6 === 0 ? 1 : 0;
          if (deadTile) {
            ctx.fillStyle = '#9b7a43';
            ctx.fillRect(px - 1, py - 2, 3, 2);
          } else plant(ctx, plot.crop, px, py, stage, plot.health, sway);
        }
      }
    }
    // Pests: more sprites as the density rises; they crawl.
    const box = { X: x * TILE + 2, Y: y * TILE + 2, W: w * TILE - 10, H: h * TILE - 10 };
    plot.pestSprites.forEach((sp, i) => {
      const img = sprite(sp.sprite, frame + i);
      if (!img) return;
      const drift = (t / (900 + (i % 5) * 140) + i * 1.7) % 1;
      const px = box.X + Math.floor((hash(i, plot.index, 3) * box.W + drift * 12) % box.W);
      const py = box.Y + Math.floor((hash(i, plot.index, 5) * box.H + Math.sin(t / 700 + i) * 2 + box.H) % box.H);
      ctx.drawImage(img, px, py);
    });
    // Beneficials.
    plot.friendSprites.forEach((sp, i) => {
      const img = sprite(sp.sprite, frame + i);
      if (!img) return;
      const a = t / (1600 + i * 300) + i * 2.1;
      const px = box.X + Math.floor(box.W / 2 + Math.cos(a) * (box.W / 2 - 2));
      const py = box.Y + Math.floor(box.H / 2 + Math.sin(a * 1.3) * (box.H / 2 - 2));
      ctx.drawImage(img, px, py);
    });
    // Damage flash.
    const f = flash[plot.id];
    if (f && t - f < 700) {
      ctx.fillStyle = `rgba(216,58,46,${0.35 * (1 - (t - f) / 700)})`;
      ctx.fillRect(x * TILE, y * TILE, w * TILE, h * TILE);
    }
    // Selection and keyboard cursor.
    const outline = (color, inset, dash) => {
      ctx.fillStyle = color;
      const X = x * TILE + inset;
      const Y = y * TILE + inset;
      const W = w * TILE - inset * 2;
      const H = h * TILE - inset * 2;
      for (let i = 0; i < W; i += dash) {
        ctx.fillRect(X + i, Y, Math.min(dash - 1, W - i), 1);
        ctx.fillRect(X + i, Y + H - 1, Math.min(dash - 1, W - i), 1);
      }
      for (let i = 0; i < H; i += dash) {
        ctx.fillRect(X, Y + i, 1, Math.min(dash - 1, H - i));
        ctx.fillRect(X + W - 1, Y + i, 1, Math.min(dash - 1, H - i));
      }
    };
    if (selected === plot.id) {
      outline('#ffffff', 0, 2);
      outline('#ffd34d', 1, 99);
    }
    if (cursor === plot.id && selected !== plot.id) outline('#ffffff', 1, (frame % 2) + 3);
  }
  // Farm-wide beneficials: frogs at the pond, bees at the flowers.
  view.farmSprites.forEach((sp, i) => {
    const img = sprite(sp.sprite, frame + i);
    if (!img) return;
    const a = t / (1800 + i * 250) + i;
    ctx.drawImage(img, Math.floor(sp.x + Math.cos(a) * sp.r), Math.floor(sp.y + Math.sin(a * 1.4) * sp.r * 0.6));
  });
  drawEffects(ctx, effects, t);
}

/** Spray clouds, trap catches, releases, coin pops: short animations over a plot. */
function drawEffects(ctx, effects, t) {
  for (const e of effects) {
    const age = t - e.start;
    if (age < 0 || age > e.life) continue;
    const k = age / e.life;
    const [x, y, w, h] = e.rect;
    const cx = (x + w / 2) * TILE;
    const cy = (y + h / 2) * TILE;
    if (e.type === 'spray') {
      for (let i = 0; i < 26; i += 1) {
        const a = i * 2.39996;
        const r = (6 + k * w * 7) * (0.4 + hash(i, 1, 7) * 0.6);
        ctx.fillStyle = `rgba(${e.broad ? '226,232,240' : '200,240,210'},${0.75 * (1 - k)})`;
        const s = 2 + Math.floor(hash(i, 2, 7) * 3);
        ctx.fillRect(Math.floor(cx + Math.cos(a) * r), Math.floor(cy + Math.sin(a) * r * 0.8 - k * 6), s, s);
      }
    } else if (e.type === 'catch') {
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        const r = 4 + k * 14;
        ctx.fillStyle = `rgba(255,236,140,${1 - k})`;
        ctx.fillRect(Math.floor(cx + Math.cos(a) * r), Math.floor(cy + Math.sin(a) * r), 2, 2);
      }
    } else if (e.type === 'release') {
      for (let i = 0; i < 10; i += 1) {
        const px = x * TILE + 4 + hash(i, 3, 9) * (w * TILE - 8);
        const py = (y + h) * TILE - 4 - k * (h * TILE) * (0.5 + hash(i, 4, 9) * 0.5);
        ctx.fillStyle = `rgba(120,220,120,${1 - k})`;
        ctx.fillRect(Math.floor(px), Math.floor(py), 2, 2);
        ctx.fillStyle = `rgba(255,255,255,${0.8 * (1 - k)})`;
        ctx.fillRect(Math.floor(px) + 1, Math.floor(py) - 1, 1, 1);
      }
    } else if (e.type === 'scout') {
      const r = 6 + k * 18;
      ctx.strokeStyle = `rgba(255,255,255,${1 - k})`;
      ctx.lineWidth = 1;
      ctx.strokeRect(Math.floor(cx - r), Math.floor(cy - r * 0.7), Math.floor(r * 2), Math.floor(r * 1.4));
    } else if (e.type === 'coin' && e.text) {
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = `rgba(0,0,0,${0.6 * (1 - k)})`;
      ctx.fillText(e.text, cx + 1, cy - 4 - k * 14 + 1);
      ctx.fillStyle = e.good ? `rgba(160,255,150,${1 - k})` : `rgba(255,226,120,${1 - k})`;
      ctx.fillText(e.text, cx, cy - 4 - k * 14);
      const img = sprite('coin');
      if (img) ctx.drawImage(img, Math.floor(cx - ctx.measureText(e.text).width / 2 - 7), Math.floor(cy - 11 - k * 14));
    } else if (e.type === 'drift') {
      for (let i = 0; i < 30; i += 1) {
        const px = (x + w) * TILE + 8 - k * (w * TILE + 12) - hash(i, 5, 3) * 20;
        const py = y * TILE + hash(i, 6, 3) * h * TILE;
        ctx.fillStyle = `rgba(190,200,170,${0.7 * (1 - k)})`;
        ctx.fillRect(Math.floor(px), Math.floor(py), 3, 2);
      }
    }
  }
}

/** Rain drops over the whole map (rainy week). */
export function drawRain(ctx, t) {
  ctx.fillStyle = 'rgba(40,60,90,0.18)';
  ctx.fillRect(0, 0, MAP_W, MAP_H);
  ctx.fillStyle = 'rgba(210,230,255,0.55)';
  for (let i = 0; i < 90; i += 1) {
    const x = Math.floor((hash(i, 0, 11) * MAP_W + t / 30) % MAP_W);
    const y = Math.floor((hash(i, 1, 11) * MAP_H + t / 6) % MAP_H);
    ctx.fillRect(x, y, 1, 3);
  }
}
