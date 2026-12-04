import { ICON_PAL, PIXEL_ICONS } from './pixelIcons.js';

/** One icon's rectangles: each row's runs of the same colour merged into one rect. */
const cache = new Map();
function rectsOf(name) {
  if (cache.has(name)) return cache.get(name);
  const rows = PIXEL_ICONS[name] ?? PIXEL_ICONS.practice;
  const rects = [];
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      let end = x + 1;
      while (end < row.length && row[end] === ch) end += 1;
      if (ch !== '.' && ICON_PAL[ch]) rects.push({ x, y, w: end - x, fill: ICON_PAL[ch] });
      x = end;
    }
  });
  cache.set(name, rects);
  return rects;
}

/**
 * A pixel-art icon of the farm game (pixelIcons.js) as a crisp inline SVG,
 * the same size everywhere it is used. Decorative unless `label` is given.
 */
export default function PixelIcon({ name, size = 24, label, className = '' }) {
  return (
    <svg
      className={`ipm-pixicon ${className}`}
      width={size}
      height={size}
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : 'true'}
      focusable="false"
    >
      {rectsOf(name).map((r) => <rect key={`${r.x}-${r.y}`} x={r.x} y={r.y} width={r.w} height={1} fill={r.fill} />)}
    </svg>
  );
}
