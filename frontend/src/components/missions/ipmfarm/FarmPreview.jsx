import { useEffect, useRef } from 'react';
import { PESTS } from '../../../utils/ipmFarm.js';
import { MAP_H, MAP_W, PEST_SPRITE, TILE, drawBackground, drawFarm } from './farmArt.js';

const MAX_SCALE = 6;

/**
 * A still picture of a level's own farm for the intro: its real plots and
 * crops on the usual map (house, pond, paths), with a few of the level's
 * pests and some natural enemies, bees and frogs. Drawn with the game's own
 * pixel art (farmArt.js) into a canvas at a whole-number scale of the
 * device's pixels, so it stays sharp. It idles slowly (crops sway, insects
 * wander); under reduced motion, or while off screen, it is drawn once.
 */
export default function FarmPreview({ params, label }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    const bg = document.createElement('canvas');
    bg.width = MAP_W;
    bg.height = MAP_H;
    drawBackground(bg.getContext('2d'), params.plots, { flowerStrip: Boolean(params.seasonPlan) });

    // A healthy mid-season farm: two sprites of each of the plot's pests, one or two natural enemies.
    const plots = params.plots.map((def, i) => ({
      ...def,
      health: 1,
      pestSprites: (def.pests ?? []).flatMap((x) => (PESTS[x.id] ? [{ sprite: PEST_SPRITE[x.id] }, { sprite: PEST_SPRITE[x.id] }] : [])),
      friendSprites: i % 2 ? [{ sprite: 'ladybug' }] : [{ sprite: 'spider' }, { sprite: 'ladybug' }],
    }));
    const veg = params.plots.filter((x) => x.crop === 'eggplant' || x.crop === 'tomato').map((x) => ({ x: (x.rect[0] + x.rect[2] / 2) * TILE, y: x.rect[1] * TILE + 10 }));
    const farmSprites = [
      { sprite: 'frog', x: 26, y: 186, r: 8 },
      ...(veg.length ? [{ sprite: 'bee', ...veg[0], r: 14 }] : []),
      ...(params.seasonPlan ? [{ sprite: 'bee', x: 140, y: 4, r: 14 }] : []),
    ];
    const view = { plots, farmSprites, stage: 0.55, selected: null, cursor: null, effects: [], flash: {} };

    let scale = 1;
    const fit = () => {
      const w = canvas.getBoundingClientRect().width || MAP_W;
      const h = canvas.getBoundingClientRect().height || MAP_H;
      const dpr = window.devicePixelRatio || 1;
      // Cover the box (the banner may crop the map's edges on narrow screens).
      const need = Math.max((w * dpr) / MAP_W, (h * dpr) / MAP_H);
      const next = Math.max(1, Math.min(MAX_SCALE, Math.ceil(need)));
      if (next !== scale || canvas.width !== MAP_W * next) {
        scale = next;
        canvas.width = MAP_W * scale;
        canvas.height = MAP_H * scale;
      }
    };
    const paint = (t) => {
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(bg, 0, 0);
      drawFarm(ctx, view, t);
    };
    fit();
    paint(4000);

    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    let last = 0;
    let visible = true;
    const loop = (t) => {
      raf = window.requestAnimationFrame(loop);
      if (!visible || t - last < 120) return;
      last = t;
      paint(t);
    };
    if (!calm) raf = window.requestAnimationFrame(loop);
    const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver(([e]) => { visible = e.isIntersecting; }) : null;
    io?.observe(canvas);
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { fit(); paint(performance.now()); }) : null;
    ro?.observe(canvas);
    return () => {
      window.cancelAnimationFrame(raf);
      io?.disconnect();
      ro?.disconnect();
    };
  }, [params]);

  return <canvas ref={canvasRef} className="ipm-intro__map" role="img" aria-label={label} width={MAP_W} height={MAP_H} />;
}
