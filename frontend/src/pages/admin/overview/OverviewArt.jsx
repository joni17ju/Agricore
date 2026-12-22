/** Small original drawings for the Overview page: flat, rounded, AgriCore greens and earth tones. No text inside. */

/** A farm scene: sun, hills, a barn, a silo and crop rows. */
export function FarmScene() {
  return (
    <svg className="ao-art" viewBox="0 0 320 180" role="img" aria-label="A drawing of a small farm with a barn and crop rows">
      <circle cx="252" cy="42" r="22" fill="#f6c453" />
      <circle cx="252" cy="42" r="30" fill="#f6c453" opacity=".25" />
      <path d="M0 120c50-34 98-30 150-8 56 24 110 8 170-14v82H0Z" fill="#9fd9b0" />
      <path d="M0 140c60-24 120-20 180-2 50 14 100 8 140-6v48H0Z" fill="#4cc97f" />
      <g>
        <rect x="70" y="86" width="64" height="48" rx="4" fill="#b8553a" />
        <path d="M62 90 102 58l40 32Z" fill="#8e3f2b" />
        <rect x="92" y="104" width="20" height="30" rx="3" fill="#f3e6c8" />
        <path d="M92 104h20M102 104v30" stroke="#b8553a" strokeWidth="2.5" />
        <rect x="144" y="76" width="22" height="58" rx="9" fill="#e7dcc0" />
        <path d="M144 84a11 9 0 0 1 22 0Z" fill="#c9bb98" />
      </g>
      <path d="M0 158h320v22H0Z" fill="#15924a" />
      <g stroke="#0e4d2c" strokeWidth="3" strokeLinecap="round" fill="none">
        <path d="M14 176c0-10 4-16 4-16M34 176c0-10 4-16 4-16M54 176c0-10 4-16 4-16M200 176c0-10 4-16 4-16M220 176c0-10 4-16 4-16M240 176c0-10 4-16 4-16M260 176c0-10 4-16 4-16M280 176c0-10 4-16 4-16M300 176c0-10 4-16 4-16" />
      </g>
      <g fill="#86d9a5">
        <ellipse cx="22" cy="160" rx="6" ry="3.5" /><ellipse cx="42" cy="160" rx="6" ry="3.5" /><ellipse cx="62" cy="160" rx="6" ry="3.5" />
        <ellipse cx="208" cy="160" rx="6" ry="3.5" /><ellipse cx="228" cy="160" rx="6" ry="3.5" /><ellipse cx="248" cy="160" rx="6" ry="3.5" />
        <ellipse cx="268" cy="160" rx="6" ry="3.5" /><ellipse cx="288" cy="160" rx="6" ry="3.5" /><ellipse cx="308" cy="160" rx="6" ry="3.5" />
      </g>
      <g fill="#fff" opacity=".9"><ellipse cx="60" cy="34" rx="22" ry="8" /><ellipse cx="78" cy="28" rx="14" ry="7" /><ellipse cx="170" cy="22" rx="18" ry="6" /></g>
    </svg>
  );
}

/** A tiny sprout for empty states. */
export function SproutArt() {
  return (
    <svg className="ao-sprout" viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r="30" fill="#dcf5e4" />
      <path d="M32 50V30" stroke="#0f7a3a" strokeWidth="4" strokeLinecap="round" />
      <path d="M32 32c-10 0-14-7-14-13 9 0 14 5 14 13Z" fill="#22b35e" />
      <path d="M32 28c0-8 5-13 14-13 0 8-5 13-14 13Z" fill="#4cc97f" />
      <path d="M22 52h20" stroke="#b8553a" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}
