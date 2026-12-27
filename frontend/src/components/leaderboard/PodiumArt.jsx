import { useId } from 'react';

/*
 * Original artwork for the Leaderboard podium, drawn for AgriCore as small inline SVG
 * (no outside images; see leaderboardArt.js). Nothing here moves by itself; the page adds a
 * gentle shimmer only when reduced motion is off.
 */

const METALS = {
  1: { light: '#fff3b0', mid: '#f5c542', dark: '#b7860b', ribbon: ['#1f9d55', '#14713c'] },
  2: { light: '#ffffff', mid: '#cfd6dd', dark: '#8a96a3', ribbon: ['#3b82c4', '#255f95'] },
  3: { light: '#ffe0c2', mid: '#d98c4a', dark: '#94531f', ribbon: ['#c2410c', '#8a2e08'] },
};

/** A medal with a ribbon: gold (1), silver (2) or bronze (3), the place in the middle. */
export function Medal({ place, size = 28 }) {
  const id = useId().replace(/:/g, '');
  const m = METALS[place] ?? METALS[3];
  return (
    <svg className="lb-medal" width={size} height={size * 1.25} viewBox="0 0 32 40" aria-hidden="true">
      <defs>
        <linearGradient id={`m-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={m.light} />
          <stop offset="0.55" stopColor={m.mid} />
          <stop offset="1" stopColor={m.dark} />
        </linearGradient>
      </defs>
      <path d="M8 0h7l4 12h-7z" fill={m.ribbon[0]} />
      <path d="M24 0h-7l-4 12h7z" fill={m.ribbon[1]} />
      <circle cx="16" cy="25" r="13" fill={`url(#m-${id})`} stroke={m.dark} strokeWidth="1.5" />
      <circle cx="16" cy="25" r="9.5" fill="none" stroke={m.light} strokeOpacity="0.8" strokeWidth="1" />
      <path d="M9.5 20a8 8 0 0 1 6-4.5" fill="none" stroke="#fff" strokeOpacity="0.85" strokeWidth="1.6" strokeLinecap="round" />
      <text x="16" y="29.5" textAnchor="middle" fontSize="12" fontWeight="800" fontFamily="system-ui, sans-serif" fill={m.dark}>{place}</text>
    </svg>
  );
}

/** A laurel branch (left or right), in soft gold, for the sides of first place. */
export function Laurel({ side = 'left', size = 44 }) {
  const flip = side === 'right' ? 'scale(-1 1) translate(-48 0)' : undefined;
  return (
    <svg className={`lb-laurel lb-laurel--${side}`} width={size} height={size * 1.5} viewBox="0 0 48 72" aria-hidden="true">
      <g transform={flip} fill="#e9b949" stroke="#b7860b" strokeWidth="0.8">
        <path d="M30 70C14 60 8 42 12 22" fill="none" strokeWidth="2.2" />
        {[[13, 58, -40], [9, 47, -25], [8, 36, -10], [10, 25, 8], [14, 15, 25], [22, 64, -60]].map(([x, y, r]) => (
          <ellipse key={`${x}-${y}`} cx={x} cy={y} rx="7.5" ry="3.4" transform={`rotate(${r} ${x} ${y})`} />
        ))}
        {[[21, 52, 30], [18, 40, 45], [19, 29, 60]].map(([x, y, r]) => (
          <ellipse key={`${x}-${y}`} cx={x} cy={y} rx="6.5" ry="3" transform={`rotate(${r} ${x} ${y})`} fill="#f5d27a" />
        ))}
      </g>
    </svg>
  );
}

/** Static sparkles and confetti scattered over the hero panel. */
export function Sparkles() {
  const stars = [[12, 18, 1], [86, 14, 0.8], [26, 46, 0.6], [74, 40, 0.7], [50, 8, 1.1], [92, 58, 0.5], [6, 62, 0.6]];
  const bits = [[18, 30, '#f5c542', 20], [80, 26, '#ffffff', -30], [36, 20, '#86efac', 45], [64, 18, '#f5c542', -15], [42, 52, '#ffffff', 60], [58, 58, '#fcd34d', 10], [90, 36, '#86efac', 70], [8, 40, '#fcd34d', -45]];
  return (
    <svg className="lb-sparkles" viewBox="0 0 100 70" preserveAspectRatio="none" aria-hidden="true">
      {bits.map(([x, y, c, r]) => <rect key={`${x}-${y}`} x={x} y={y} width="1.6" height="0.7" rx="0.3" fill={c} opacity="0.75" transform={`rotate(${r} ${x} ${y})`} />)}
      {stars.map(([x, y, s]) => (
        <path key={`${x}-${y}`} className="lb-sparkle" d={`M${x} ${y - 2 * s}L${x + 0.5 * s} ${y - 0.5 * s}L${x + 2 * s} ${y}L${x + 0.5 * s} ${y + 0.5 * s}L${x} ${y + 2 * s}L${x - 0.5 * s} ${y + 0.5 * s}L${x - 2 * s} ${y}L${x - 0.5 * s} ${y - 0.5 * s}Z`} fill="#fff7d1" />
      ))}
    </svg>
  );
}

/** A small crown over first place. */
export function Crown({ size = 40 }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg className="lb-crown" width={size} height={size * 0.75} viewBox="0 0 40 30" aria-hidden="true">
      <defs>
        <linearGradient id={`c-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff3b0" />
          <stop offset="0.6" stopColor="#f5c542" />
          <stop offset="1" stopColor="#b7860b" />
        </linearGradient>
      </defs>
      <path d="M3 10l8 7 9-14 9 14 8-7-3 17H6z" fill={`url(#c-${id})`} stroke="#9a6f07" strokeWidth="1.2" strokeLinejoin="round" />
      <rect x="6" y="24" width="28" height="4" rx="1.5" fill="#d9a521" />
      <circle cx="20" cy="15" r="2.4" fill="#1f9d55" />
      <circle cx="12" cy="19" r="1.6" fill="#e11d48" />
      <circle cx="28" cy="19" r="1.6" fill="#e11d48" />
    </svg>
  );
}
