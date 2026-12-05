import { memo } from 'react';

/**
 * The Bug Lab's background: a STILL, bright green field in the AgriCore
 * cartoon style, drawn as one inline SVG (no image files). Blue sky with a
 * soft gradient, a sun, a few still clouds, layered rolling hills, a red barn
 * and a fence far away, rows of crops, flowers in yellow, pink and purple,
 * bushes and a path.
 *
 * Nothing in it moves: no animation, transition or parallax (a test checks
 * this), so it looks the same with reduced motion. preserveAspectRatio
 * "slice" makes it cover any box without distortion. `variant="field"` is the
 * close-up meadow behind the field defence (fewer far details, more crop).
 */
const GreenField = memo(function GreenField({ className = '', variant = 'wide' }) {
  const id = variant === 'field' ? 'gf-f' : 'gf-w';
  const flowers = [];
  const colours = ['#ffd84a', '#ff8fc0', '#b48cff', '#ffffff', '#ffb347'];
  for (let i = 0; i < 46; i += 1) {
    const x = (i * 97) % 1200 + ((i * 13) % 17);
    const y = 560 + ((i * 53) % 220);
    const c = colours[i % colours.length];
    flowers.push(
      <g key={i} transform={`translate(${x} ${y})`}>
        <path d="M0 0 V14" stroke="#3f9a35" strokeWidth="2.5" />
        <circle cx="-4" cy="-2" r="4" fill={c} />
        <circle cx="4" cy="-2" r="4" fill={c} />
        <circle cx="0" cy="-6" r="4" fill={c} />
        <circle cx="0" cy="2" r="4" fill={c} />
        <circle cx="0" cy="-2" r="2.6" fill="#f2a01d" />
      </g>,
    );
  }
  return (
    <svg className={`pid-greenfield ${className}`} viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false" data-static-bg="">
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5ec4f2" />
          <stop offset="0.6" stopColor="#a9e3fb" />
          <stop offset="1" stopColor="#e6f8ff" />
        </linearGradient>
        <linearGradient id={`${id}-near`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6fcf4a" />
          <stop offset="1" stopColor="#3fa83a" />
        </linearGradient>
        <radialGradient id={`${id}-sun`}>
          <stop offset="0" stopColor="#fff6b0" />
          <stop offset="0.6" stopColor="#ffe14d" />
          <stop offset="1" stopColor="#ffd23f" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="1200" height="800" fill={`url(#${id}-sky)`} />
      <circle cx="1030" cy="120" r="120" fill={`url(#${id}-sun)`} />
      <circle cx="1030" cy="120" r="58" fill="#ffe14d" />
      {[[180, 110, 1], [520, 70, 0.8], [800, 150, 0.7]].map(([x, y, s]) => (
        <g key={x} transform={`translate(${x} ${y}) scale(${s})`} fill="#ffffff">
          <ellipse cx="0" cy="0" rx="70" ry="30" />
          <ellipse cx="-45" cy="10" rx="45" ry="24" />
          <ellipse cx="50" cy="12" rx="50" ry="22" />
          <ellipse cx="10" cy="-20" rx="40" ry="28" />
        </g>
      ))}
      {/* Far hills, a red barn and a fence. */}
      <path d="M0 420 Q150 330 330 380 T700 360 T1050 350 T1200 370 V800 H0 Z" fill="#9ddc78" />
      {variant !== 'field' && (
        <g transform="translate(820 300)">
          <rect x="0" y="30" width="90" height="62" fill="#d8432f" />
          <path d="M-8 32 L45 -6 L98 32 Z" fill="#a52a1f" />
          <rect x="34" y="56" width="22" height="36" fill="#fff4dc" />
          <path d="M34 56 L56 92 M56 56 L34 92" stroke="#d8432f" strokeWidth="3" />
          <rect x="10" y="44" width="16" height="12" fill="#fff4dc" />
          <rect x="64" y="44" width="16" height="12" fill="#fff4dc" />
          <rect x="100" y="54" width="26" height="38" rx="12" fill="#e7e2d4" />
        </g>
      )}
      <g stroke="#b07b47" strokeWidth="4" strokeLinecap="round">
        {Array.from({ length: 14 }, (_, i) => <path key={i} d={`M${560 + i * 26} 398 V418`} />)}
        <path d="M556 404 H904 M556 412 H904" strokeWidth="3" />
      </g>
      <path d="M0 470 Q200 410 420 450 T860 440 T1200 430 V800 H0 Z" fill="#7cd157" />
      <path d="M0 520 Q260 470 520 505 T1000 495 T1200 500 V800 H0 Z" fill={`url(#${id}-near)`} />
      {/* Rows of crops. */}
      <g stroke="#2f8a2c" strokeWidth="3" strokeLinecap="round" fill="none">
        {Array.from({ length: 7 }, (_, r) => {
          const y = 540 + r * 34;
          return Array.from({ length: 26 }, (_, i) => {
            const x = 10 + i * 46 + (r % 2) * 23;
            return <path key={`${r}-${i}`} d={`M${x} ${y + 16} Q${x - 6} ${y} ${x - 10} ${y - 6} M${x} ${y + 16} Q${x + 2} ${y - 2} ${x + 4} ${y - 10} M${x} ${y + 16} Q${x + 8} ${y + 2} ${x + 14} ${y - 4}`} />;
          });
        })}
      </g>
      {/* A path through the field. */}
      <path d="M560 800 Q600 680 640 600 Q670 545 700 520 L716 520 Q700 560 690 610 Q672 700 690 800 Z" fill="#e8c98a" />
      {/* Bushes. */}
      {[[60, 520], [300, 500], [1110, 505]].map(([x, y]) => (
        <g key={x} transform={`translate(${x} ${y})`} fill="#2f8f3a">
          <circle cx="0" cy="0" r="34" />
          <circle cx="34" cy="6" r="28" />
          <circle cx="-30" cy="8" r="26" />
          <circle cx="6" cy="-22" r="24" fill="#3aa448" />
        </g>
      ))}
      {flowers}
    </svg>
  );
});

export default GreenField;
