import { memo } from 'react';

/*
 * Original flat cartoon art for the Pest Identification game (no copied
 * artwork): the leafy field behind the specimen cards, the clean fallback
 * illustrations used only where a real photo is not available yet (always
 * labelled "Illustration"), and the Pest Dex silhouettes.
 */
const INK = '#2f3a2a';

/** The soft leafy field behind the cards. */
export const FieldBackdrop = memo(function FieldBackdrop() {
  return (
    <svg className="pid-backdrop" viewBox="0 0 800 500" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="pid-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#dff3fb" /><stop offset="1" stopColor="#f3fbe9" /></linearGradient>
      </defs>
      <rect width="800" height="500" fill="url(#pid-sky)" />
      <circle cx="690" cy="70" r="38" fill="#fff3b0" />
      <path d="M0 300 Q140 250 300 285 T600 270 T800 280 V500 H0 Z" fill="#cdeab8" />
      <path d="M0 360 Q160 320 340 350 T800 340 V500 H0 Z" fill="#b5df98" />
      {Array.from({ length: 16 }, (_, i) => (
        <g key={i} transform={`translate(${20 + i * 50} ${420 + (i % 3) * 18})`} className="pid-sway" style={{ '--d': `${(i % 5) * -0.7}s` }}>
          <path d="M0 40 Q-4 10 -16 -6 M0 40 Q2 6 10 -14 M0 40 Q6 18 22 4" fill="none" stroke="#6fb352" strokeWidth="5" strokeLinecap="round" />
        </g>
      ))}
    </svg>
  );
});

/** The plain outlines used for illustrations and silhouettes. */
const SHAPES = {
  insect: (
    <g>
      <ellipse cx="50" cy="62" rx="12" ry="22" />
      <ellipse cx="50" cy="36" rx="9" ry="8" />
      <circle cx="50" cy="24" r="7" />
      <path d="M46 18 Q38 6 30 4 M54 18 Q62 6 70 4" fill="none" strokeWidth="2.5" />
      <path d="M41 38 L24 30 M41 44 L22 48 M42 52 L26 64 M59 38 L76 30 M59 44 L78 48 M58 52 L74 64" fill="none" strokeWidth="2.5" />
    </g>
  ),
  spider: (
    <g>
      <ellipse cx="50" cy="60" rx="15" ry="17" />
      <circle cx="50" cy="38" r="10" />
      {[-1, 1].map((sd) => [0, 1, 2, 3].map((i) => <path key={`${sd}${i}`} d={`M${50 + sd * 8} ${36 + i * 4} Q${50 + sd * 30} ${22 + i * 10} ${50 + sd * 42} ${34 + i * 12}`} fill="none" strokeWidth="2.5" />))}
    </g>
  ),
  rodent: (
    <g>
      <ellipse cx="46" cy="58" rx="26" ry="16" />
      <circle cx="72" cy="50" r="11" />
      <circle cx="70" cy="38" r="5" />
      <path d="M20 62 Q4 70 8 86" fill="none" strokeWidth="3" />
    </g>
  ),
  bird: (
    <g>
      <ellipse cx="46" cy="56" rx="22" ry="15" />
      <circle cx="68" cy="42" r="10" />
      <path d="M77 42 L88 45 L77 48 Z" />
      <path d="M26 54 L8 48 L24 64 Z" />
      <path d="M44 70 L42 84 M52 70 L54 84" fill="none" strokeWidth="2.5" />
    </g>
  ),
  fungus: (
    <g>
      <ellipse cx="50" cy="62" rx="12" ry="22" />
      {Array.from({ length: 12 }, (_, i) => <circle key={i} cx={42 + (i % 4) * 6} cy={46 + Math.floor(i / 4) * 12} r="3.5" />)}
    </g>
  ),
};
SHAPES.mite = SHAPES.spider;
SHAPES.arthropod = SHAPES.insect;

/** A clean fallback illustration (only where a real photo is still missing). */
export function SpecimenIllustration({ kind = 'insect', label }) {
  return (
    <div className="pid-illus">
      <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false" fill="#bfe3a8" stroke={INK} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
        {SHAPES[kind] ?? SHAPES.insect}
      </svg>
      <span className="pid-illus__tag">Illustration{label ? ` · ${label}` : ''}</span>
    </div>
  );
}

/** A Pest Dex silhouette (not yet discovered). */
export function Silhouette({ kind = 'insect' }) {
  return (
    <svg className="pid-silhouette" viewBox="0 0 100 100" aria-hidden="true" focusable="false" fill="#9aa59a" stroke="#9aa59a" strokeWidth="3">
      {SHAPES[kind] ?? SHAPES.insect}
    </svg>
  );
}
