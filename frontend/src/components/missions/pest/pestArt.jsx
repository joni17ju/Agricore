
/*
 * Original flat cartoon art for the Bug Lab (no copied artwork): the clean
 * fallback illustrations used only where a real photo is not available yet
 * (always labelled "Illustration"), the Pest Dex silhouettes, the drawings of
 * the tactics in the field-defence tray, and the crop plants of the field.
 * The background scene is GreenField.jsx.
 */
const INK = '#2f3a2a';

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

/** The tactics of the field-defence tray, as round drawings (natural enemies use their real photos). */
const TRAY = {
  sanitation: (
    <g>
      <path d="M30 70 L58 30" stroke="#8a5a2b" strokeWidth="6" strokeLinecap="round" />
      <path d="M50 28 L74 20 L70 34 Z" fill="#c9a36b" stroke={INK} strokeWidth="3" />
      <ellipse cx="34" cy="74" rx="22" ry="8" fill="#a8763d" stroke={INK} strokeWidth="3" />
      <path d="M22 70 L28 62 M36 70 L40 60 M46 72 L52 64" stroke={INK} strokeWidth="3" strokeLinecap="round" />
    </g>
  ),
  'pheromone-trap': (
    <g>
      <path d="M50 18 V34" stroke={INK} strokeWidth="3" />
      <path d="M22 54 L50 34 L78 54 Z" fill="#ffffff" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <rect x="24" y="54" width="52" height="14" rx="3" fill="#ffd84a" stroke={INK} strokeWidth="3" />
      <circle cx="50" cy="48" r="4" fill="#ff8fc0" />
      <path d="M66 26 q6 -6 12 0 M70 20 q6 -6 12 0" fill="none" stroke="#ff8fc0" strokeWidth="3" strokeLinecap="round" />
    </g>
  ),
  'sticky-trap': (
    <g>
      <rect x="28" y="16" width="44" height="52" rx="4" fill="#ffe14d" stroke={INK} strokeWidth="3" />
      <path d="M50 68 V86" stroke="#8a5a2b" strokeWidth="5" />
      <circle cx="40" cy="30" r="2.5" fill={INK} /><circle cx="58" cy="40" r="2.5" fill={INK} /><circle cx="46" cy="52" r="2.5" fill={INK} /><circle cx="62" cy="58" r="2.5" fill={INK} />
    </g>
  ),
  resistant: (
    <g>
      <path d="M30 22 H70 V54 Q70 76 50 84 Q30 76 30 54 Z" fill="#7ad08c" stroke={INK} strokeWidth="3" />
      <path d="M50 70 V40 M50 50 Q40 44 38 36 M50 46 Q60 40 62 32" fill="none" stroke="#1f6a2b" strokeWidth="4" strokeLinecap="round" />
    </g>
  ),
  spray: (
    <g>
      <rect x="34" y="34" width="32" height="46" rx="6" fill="#ff8a7a" stroke={INK} strokeWidth="3" />
      <rect x="42" y="22" width="16" height="12" fill="#b4b4b4" stroke={INK} strokeWidth="3" />
      <path d="M58 26 H72" stroke={INK} strokeWidth="3" />
      <path d="M76 20 l6 -4 M78 26 h8 M76 32 l6 4" stroke="#9a9a9a" strokeWidth="3" strokeLinecap="round" />
      <path d="M44 48 L56 62 M56 48 L44 62" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" />
    </g>
  ),
  'bird-scarer': (
    <g>
      <path d="M50 30 V86" stroke="#8a5a2b" strokeWidth="5" />
      <path d="M28 44 H72" stroke="#8a5a2b" strokeWidth="5" />
      <circle cx="50" cy="24" r="10" fill="#ffd8a8" stroke={INK} strokeWidth="3" />
      <path d="M38 18 H62 L58 10 H42 Z" fill="#c9a36b" stroke={INK} strokeWidth="2.5" />
      <path d="M28 44 l-6 10 l10 -2 M72 44 l6 10 l-10 -2" fill="#ff8fc0" stroke={INK} strokeWidth="2" />
      <path d="M40 48 H60 V66 H40 Z" fill="#5ec4f2" stroke={INK} strokeWidth="3" />
    </g>
  ),
  storage: (
    <g>
      <rect x="26" y="34" width="48" height="46" rx="6" fill="#9ad7ee" stroke={INK} strokeWidth="3" />
      <rect x="22" y="24" width="56" height="12" rx="4" fill="#3f7fd0" stroke={INK} strokeWidth="3" />
      <rect x="44" y="48" width="12" height="16" rx="2" fill="#ffd84a" stroke={INK} strokeWidth="2.5" />
    </g>
  ),
  'sync-plant': (
    <g>
      <rect x="22" y="22" width="56" height="50" rx="6" fill="#ffffff" stroke={INK} strokeWidth="3" />
      <rect x="22" y="22" width="56" height="12" rx="4" fill="#d8432f" stroke={INK} strokeWidth="3" />
      {[0, 1, 2].map((i) => <path key={i} d={`M${34 + i * 16} 66 V48 M${34 + i * 16} 54 q-5 -4 -6 -10 M${34 + i * 16} 52 q5 -4 6 -10`} fill="none" stroke="#2f8a2c" strokeWidth="3" strokeLinecap="round" />)}
    </g>
  ),
  stubble: (
    <g>
      <path d="M16 76 H84" stroke="#8a5a2b" strokeWidth="5" strokeLinecap="round" />
      {[24, 36, 48, 60, 72].map((x) => <path key={x} d={`M${x} 76 V60`} stroke="#c9a36b" strokeWidth="5" strokeLinecap="round" />)}
      <path d="M58 40 L80 18 M70 18 H80 V28" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" />
    </g>
  ),
};
export function TrayIcon({ name }) {
  return (
    <svg className="pid-trayicon" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <circle cx="50" cy="50" r="48" fill="#fff8de" />
      {TRAY[name] ?? TRAY.sanitation}
    </svg>
  );
}

/** A crop plant in the defence field (the pest medallion sits on it). */
const PLANTS = {
  rice: (
    <g fill="none" strokeLinecap="round">
      {[-24, -12, 0, 12, 24].map((d) => <path key={d} d={`M60 118 Q${60 + d * 0.6} 70 ${60 + d * 1.6} 20`} stroke="#3f9a35" strokeWidth="5" />)}
      {[-14, 0, 14].map((d) => <path key={d} d={`M${60 + d * 1.4} 30 q4 -10 10 -14`} stroke="#e3b23c" strokeWidth="5" />)}
    </g>
  ),
  corn: (
    <g strokeLinecap="round">
      <path d="M60 118 V20" stroke="#3f9a35" strokeWidth="7" fill="none" />
      {[90, 70, 50].map((y, i) => <path key={y} d={`M60 ${y} Q${i % 2 ? 20 : 100} ${y - 16} ${i % 2 ? 12 : 108} ${y - 4}`} stroke="#4cb23f" strokeWidth="6" fill="none" />)}
      <ellipse cx="72" cy="64" rx="7" ry="16" fill="#ffd84a" stroke="#c9971c" strokeWidth="2" />
    </g>
  ),
  banana: (
    <g strokeLinecap="round">
      <path d="M60 118 V50" stroke="#7a9a3a" strokeWidth="10" />
      <path d="M60 52 Q20 30 6 50 Q30 50 60 60 Z M60 52 Q100 30 114 50 Q90 50 60 60 Z M60 50 Q50 14 70 4 Q70 30 62 52 Z" fill="#5fc24a" stroke="#2f8a2c" strokeWidth="2" />
    </g>
  ),
  coconut: (
    <g strokeLinecap="round">
      <path d="M58 118 Q62 80 60 40" stroke="#a8763d" strokeWidth="9" fill="none" />
      {[-50, -25, 0, 25, 50].map((d) => <path key={d} d={`M60 40 Q${60 + d} ${20 - Math.abs(d) * 0.2} ${60 + d * 1.6} ${40 + Math.abs(d) * 0.3}`} stroke="#3f9a35" strokeWidth="6" fill="none" />)}
      <circle cx="54" cy="46" r="6" fill="#7a4a25" /><circle cx="66" cy="46" r="6" fill="#7a4a25" />
    </g>
  ),
  flower: (
    <g strokeLinecap="round">
      <path d="M60 118 V50" stroke="#3f9a35" strokeWidth="5" />
      <path d="M60 80 q-20 -6 -26 -20 M60 70 q20 -6 26 -18" stroke="#4cb23f" strokeWidth="5" fill="none" />
      {[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cx="60" cy="34" rx="9" ry="16" fill="#ff8fc0" transform={`rotate(${a} 60 44)`} />)}
      <circle cx="60" cy="44" r="8" fill="#ffd84a" />
    </g>
  ),
  store: (
    <g>
      <path d="M14 60 L60 24 L106 60 Z" fill="#a52a1f" />
      <rect x="22" y="58" width="76" height="60" fill="#d8432f" />
      <rect x="48" y="80" width="24" height="38" fill="#fff4dc" />
      <rect x="30" y="92" width="14" height="22" fill="#e8c98a" stroke="#8a5a2b" strokeWidth="2" />
    </g>
  ),
};
export function Plant({ kind = 'rice' }) {
  return (
    <svg className="pid-plant" viewBox="0 0 120 120" aria-hidden="true" focusable="false">
      <ellipse cx="60" cy="116" rx="40" ry="6" fill="rgba(47, 58, 42, 0.18)" />
      {PLANTS[kind] ?? PLANTS.rice}
    </svg>
  );
}
