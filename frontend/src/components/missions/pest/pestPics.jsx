/**
 * Bug Lab drawings (plain SVG, currentColor):
 *   - SlotIcon: the Field Card slot icons (legs, wings, mouth, antennae, body
 *     covering, beak or teeth…), also shown on a locked key question;
 *   - OptionPic: the pictures on the key's answer buttons. They draw the
 *     OPTIONS (6 legs, 8 legs, many legs…), never the specimen, so they give
 *     nothing away; the key data names them (option.pic);
 *   - Silhouette: the bug or animal outline on the Field Card that fills in as
 *     the slots light up (a transform only, so it stays still under reduced
 *     motion).
 */

const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round', strokeLinejoin: 'round' };
const fill = { fill: 'currentColor', stroke: 'none' };

/** A small round-bodied bug with legs, used by several pictures. */
const bugLegs = (n, { cx = 32, cy = 24, spread = 13 } = {}) => {
  const per = n / 2;
  const out = [];
  for (let i = 0; i < per; i += 1) {
    const y = cy - 5 + (per === 1 ? 5 : (i * 10) / (per - 1));
    out.push(<path key={`l${i}`} d={`M${cx - 6} ${y} l${-spread / 2} ${-3 + i * 2} l${-spread / 2} ${3 + i}`} {...line} />);
    out.push(<path key={`r${i}`} d={`M${cx + 6} ${y} l${spread / 2} ${-3 + i * 2} l${spread / 2} ${3 + i}`} {...line} />);
  }
  return out;
};

const SLOTS = {
  legs: <g>{bugLegs(6, { cx: 12, cy: 12, spread: 8 })}<ellipse cx="12" cy="12" rx="3.2" ry="6" {...fill} /></g>,
  wings: <g><path d="M12 13 C6 3 1 6 3 13 C4 17 9 16 12 13 Z" {...line} /><path d="M12 13 C18 3 23 6 21 13 C20 17 15 16 12 13 Z" {...line} /><path d="M12 9 v11" {...line} /></g>,
  mouthparts: <g><path d="M6 6 C4 12 8 17 12 18 C16 17 20 12 18 6" {...line} /><path d="M9 14 l3 4 l3 -4" {...line} /></g>,
  antennae: <g><path d="M10 14 C8 8 5 5 2 4" {...line} /><path d="M14 14 C16 8 19 5 22 4" {...line} /><circle cx="12" cy="17" r="4" {...fill} /></g>,
  covering: <g><path d="M4 16 C4 8 9 4 12 4 C15 4 20 8 20 16 Z" {...line} /><path d="M4 16 h16 M8 9 l8 0 M6 12.5 h12" {...line} /></g>,
  body: <g><circle cx="12" cy="5" r="2.6" {...fill} /><ellipse cx="12" cy="11" rx="3" ry="3.2" {...fill} /><ellipse cx="12" cy="18.5" rx="3.8" ry="4.5" {...fill} /></g>,
  tail: <g><path d="M3 12 C8 8 12 16 17 12 S21 6 22 8" {...line} /></g>,
  feet: <g><path d="M12 4 v10 M12 14 l-6 6 M12 14 l0 7 M12 14 l6 6" {...line} /></g>,
  lifecycle: <g><path d="M12 4 a8 8 0 1 1 -7.5 5" {...line} /><path d="M4 4 v5 h5" {...line} /></g>,
  damage: <g><path d="M4 20 C4 10 10 4 20 4 C20 14 14 20 4 20 Z" {...line} /><circle cx="13" cy="11" r="2.4" {...fill} /></g>,
  habitat: <g><path d="M3 20 h18 M6 20 C6 14 8 10 8 6 M12 20 C12 13 15 9 17 6 M17 20 C17 16 19 13 21 11" {...line} /></g>,
};
/** Beak or teeth on a vertebrate or mixed card. */
const BEAK_OR_TEETH = <g><path d="M3 10 L14 6 L21 12 L14 15 Z" {...line} /><path d="M14 15 L12 20" {...line} /></g>;

export function SlotIcon({ cat, group = 'arthropod', size = 22 }) {
  const art = cat === 'mouthparts' && group !== 'arthropod' ? BEAK_OR_TEETH : (SLOTS[cat] ?? SLOTS.body);
  return <svg className="pid-sloticon" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false">{art}</svg>;
}

/** Wings drawn from above: `kind` picks the style. */
const wingsPic = (kind) => {
  const body = <ellipse cx="32" cy="26" rx="3.4" ry="13" {...fill} />;
  const leftFront = 'M30 18 C20 6 6 8 6 16 C6 22 20 24 30 22 Z';
  const rightFront = 'M34 18 C44 6 58 8 58 16 C58 22 44 24 34 22 Z';
  const leftBack = 'M30 26 C22 22 10 26 10 32 C10 37 22 36 30 30 Z';
  const rightBack = 'M34 26 C42 22 54 26 54 32 C54 37 42 36 34 30 Z';
  switch (kind) {
    case 'wings-1': return <g><path d={leftFront} {...line} /><path d={rightFront} {...line} /><circle cx="24" cy="30" r="1.8" {...fill} /><circle cx="40" cy="30" r="1.8" {...fill} />{body}</g>;
    case 'wings-2': return <g><path d={leftFront} {...line} /><path d={rightFront} {...line} /><path d={leftBack} {...line} /><path d={rightBack} {...line} />{body}</g>;
    case 'wings-hard': return <g><path d="M32 12 C20 12 16 24 18 36 C20 42 30 44 32 42 Z" {...fill} opacity="0.85" /><path d="M32 12 C44 12 48 24 46 36 C44 42 34 44 32 42 Z" {...fill} opacity="0.85" /><path d="M32 10 v34" stroke="#fff" strokeWidth="2" /><circle cx="32" cy="8" r="4" {...fill} /></g>;
    case 'wings-scales': return <g><path d={leftFront} {...line} /><path d={rightFront} {...line} /><path d={leftBack} {...line} /><path d={rightBack} {...line} />{[12, 18, 24, 40, 46, 52].map((x) => <circle key={x} cx={x} cy="15" r="1.4" {...fill} />)}{[16, 22, 42, 48].map((x) => <circle key={x} cx={x} cy="31" r="1.4" {...fill} />)}{body}</g>;
    case 'wings-leathery': return <g><path d="M30 14 L10 40 L16 42 L31 20 Z" {...fill} opacity="0.85" /><path d="M34 14 L54 40 L48 42 L33 20 Z" {...fill} opacity="0.85" />{body}</g>;
    case 'wings-fringe': return <g><path d="M30 16 L8 30" {...line} /><path d="M34 16 L56 30" {...line} />{[10, 14, 18, 22, 26].map((x, i) => <path key={x} d={`M${x} ${29 - i * 2.6} l-2 5`} {...line} strokeWidth="1.4" />)}{[38, 42, 46, 50, 54].map((x, i) => <path key={x} d={`M${x} ${18.5 + i * 2.6} l2 5`} {...line} strokeWidth="1.4" />)}{body}</g>;
    case 'wings-net': return <g><path d={leftFront} {...line} /><path d={rightFront} {...line} /><path d="M10 14 L28 20 M14 10 L18 22 M22 10 L24 22 M54 14 L36 20 M50 10 L46 22 M42 10 L40 22" {...line} strokeWidth="1.2" />{body}</g>;
    case 'wings-flat': return <g><path d="M30 16 L4 12 L4 20 L30 20 Z" {...line} /><path d="M34 16 L60 12 L60 20 L34 20 Z" {...line} /><path d="M30 24 L6 26 L6 32 L30 28 Z" {...line} /><path d="M34 24 L58 26 L58 32 L34 28 Z" {...line} /><rect x="30.5" y="10" width="3" height="36" rx="1.5" {...fill} /><circle cx="32" cy="9" r="4" {...fill} /></g>;
    case 'wings-roof': return <g><path d="M8 38 L32 10 L56 38" {...line} /><path d="M14 38 L32 17 L50 38" {...line} strokeWidth="1.4" /><ellipse cx="32" cy="38" rx="16" ry="4" {...fill} /></g>;
    case 'wings-yes': return <g><path d={leftFront} {...line} /><path d={rightFront} {...line} />{body}<path d="M44 40 l4 4 l8 -9" {...line} /></g>;
    default: return null;
  }
};

const PICS = {
  shell: <g><path d="M14 30 C14 16 22 10 32 10 C42 10 50 16 50 30 Z" {...fill} opacity="0.85" /><path d="M14 30 h36 M20 18 h24 M17 24 h30" stroke="#fff" strokeWidth="1.6" />{[18, 26, 38, 46].map((x, i) => <path key={x} d={`M${x} 30 l${i < 2 ? -4 : 4} 6 l${i < 2 ? -2 : 2} 6`} {...line} />)}</g>,
  'fur-feathers': <g><path d="M8 34 C10 22 20 18 28 22 C24 26 26 30 22 34 Z" {...fill} opacity="0.85" />{[12, 16, 20, 24].map((x) => <path key={x} d={`M${x} 33 l-2 5`} {...line} strokeWidth="1.6" />)}<path d="M36 40 C40 24 50 12 58 10 C56 22 48 34 36 40 Z" {...line} /><path d="M36 40 L54 14 M44 28 l-5 -2 M48 22 l-5 -2 M42 32 l6 1 M47 26 l6 1" {...line} strokeWidth="1.4" /></g>,
  fur: <g><path d="M10 36 C12 18 30 12 46 18 C54 22 56 30 52 36 Z" {...fill} opacity="0.85" />{[14, 20, 26, 32, 38, 44, 50].map((x) => <path key={x} d={`M${x} 35 l-2 6`} {...line} strokeWidth="1.6" />)}</g>,
  feathers: <g><path d="M16 42 C20 22 34 8 50 6 C48 22 36 36 16 42 Z" {...line} /><path d="M16 42 L46 10 M28 30 l-7 -3 M34 22 l-7 -3 M40 16 l-6 -3 M30 30 l8 2 M36 22 l8 2" {...line} strokeWidth="1.4" /></g>,
  scales: <g>{[0, 1, 2].map((r) => [0, 1, 2, 3].map((c) => <path key={`${r}${c}`} d={`M${12 + c * 12 + (r % 2) * 6} ${16 + r * 9} a6 6 0 0 0 12 0`} {...line} />))}</g>,
  teeth: <g><path d="M10 14 C22 6 44 6 54 16 L46 20 C38 24 20 24 10 14 Z" {...line} /><rect x="38" y="20" width="4" height="12" rx="1" {...fill} /><rect x="43" y="20" width="4" height="12" rx="1" {...fill} /><circle cx="26" cy="13" r="2" {...fill} /></g>,
  'teeth-pointed': <g><path d="M6 16 C20 10 44 12 58 20 L6 24 Z" {...line} />{[16, 22, 28, 34, 40, 46].map((x) => <path key={x} d={`M${x} 23 l2 6 l2 -6`} {...fill} />)}</g>,
  beak: <g><circle cx="24" cy="22" r="12" {...line} /><circle cx="22" cy="18" r="2" {...fill} /><path d="M35 17 L52 22 L35 28 Z" {...fill} /></g>,
  'beak-hook': <g><circle cx="22" cy="22" r="12" {...line} /><circle cx="20" cy="18" r="2" {...fill} /><path d="M33 16 C44 14 52 20 50 30 L46 26 C42 24 38 26 33 26 Z" {...fill} /></g>,
  'mouth-beak': <g><circle cx="32" cy="12" r="8" {...fill} /><path d="M32 20 L32 44" {...line} strokeWidth="3" /><path d="M24 10 L18 4 M40 10 L46 4" {...line} /></g>,
  'mouth-jaws': <g><circle cx="32" cy="14" r="9" {...fill} /><path d="M26 22 C20 28 22 34 28 34 M38 22 C44 28 42 34 36 34" {...line} strokeWidth="3" /><path d="M24 10 L18 4 M40 10 L46 4" {...line} /></g>,
  larva: <g>{[14, 22, 30, 38, 46].map((x) => <circle key={x} cx={x} cy="26" r="5.5" {...fill} opacity="0.85" />)}<circle cx="53" cy="24" r="5" {...fill} /><path d="M4 8 L60 40" stroke="currentColor" strokeWidth="2" opacity="0.5" /></g>,
  'larva-prolegs': <g>{[14, 22, 30, 38, 46].map((x) => <circle key={x} cx={x} cy="22" r="5.5" {...fill} opacity="0.85" />)}<circle cx="53" cy="20" r="5" {...fill} />{[47, 51].map((x) => <path key={x} d={`M${x} 26 l-1 6`} {...line} strokeWidth="1.8" />)}{[22, 30, 38].map((x) => <rect key={x} x={x - 2.5} y="27" width="5" height="6" rx="2" {...fill} />)}<rect x="11.5" y="27" width="5" height="6" rx="2" {...fill} /></g>,
  'larva-grub': <g><path d="M46 14 C30 8 16 14 16 26 C16 38 30 42 42 36" fill="none" stroke="currentColor" strokeWidth="9" strokeLinecap="round" opacity="0.85" /><circle cx="48" cy="16" r="6" {...fill} />{[40, 44, 48].map((x) => <path key={x} d={`M${x} 22 l2 6`} {...line} strokeWidth="1.8" />)}</g>,
};

/** The picture on a key answer button (null when the key names no picture). */
export function OptionPic({ pic }) {
  if (!pic) return null;
  let art = null;
  if (pic === 'legs-6' || pic === 'legs-8') {
    const n = pic === 'legs-6' ? 6 : 8;
    art = <g>{bugLegs(n, { cx: 32, cy: 24, spread: 22 })}<ellipse cx="32" cy="24" rx={n === 6 ? 5 : 7} ry={n === 6 ? 13 : 9} {...fill} />{n === 6 && <path d="M30 10 L24 3 M34 10 L40 3" {...line} />}</g>;
  } else if (pic === 'legs-many') {
    art = <g>{[10, 18, 26, 34, 42, 50].map((x) => <g key={x}><path d={`M${x} 20 l-2 -8 M${x + 3} 20 l2 -8 M${x} 28 l-2 8 M${x + 3} 28 l2 8`} {...line} strokeWidth="1.6" /><rect x={x - 2} y="19" width="8" height="10" rx="3" {...fill} /></g>)}<circle cx="59" cy="24" r="3.5" {...fill} /></g>;
  } else if (pic.startsWith('wings-')) {
    art = wingsPic(pic);
  } else {
    art = PICS[pic] ?? null;
  }
  if (!art) return null;
  return <svg className="pid-optpic" viewBox="0 0 64 48" aria-hidden="true" focusable="false">{art}</svg>;
}

const SHAPES = {
  // A beetle-like bug.
  arthropod: 'M50 14 C44 14 42 20 42 22 C36 24 34 32 34 40 C34 60 42 76 50 78 C58 76 66 60 66 40 C66 32 64 24 58 22 C58 20 56 14 50 14 Z M42 30 L24 20 M42 40 L22 40 M42 52 L24 64 M58 30 L76 20 M58 40 L78 40 M58 52 L76 64 M46 15 L38 4 M54 15 L62 4',
  // A small rodent sitting.
  vertebrate: 'M26 70 C14 70 12 56 20 46 C26 38 38 34 50 34 C56 22 70 18 78 26 C86 34 82 46 74 50 C76 58 72 70 60 70 Z M78 26 C80 20 86 18 88 22 C90 26 86 30 82 30 M26 70 C16 74 8 80 4 84',
  // A mystery specimen: a leaf with a question.
  mixed: 'M18 78 C18 40 40 16 82 14 C82 54 60 78 18 78 Z M18 78 L60 36',
};

/** The Field Card silhouette: fills from the bottom as the level's slots light up (share 0–1). */
export function Silhouette({ group = 'arthropod', share = 0 }) {
  const d = SHAPES[group] ?? SHAPES.arthropod;
  const id = `pid-sil-${group}`;
  return (
    <svg className="pid-sil" viewBox="0 0 100 90" aria-hidden="true" focusable="false">
      <defs><clipPath id={id}><path d={d} /></clipPath></defs>
      <path d={d} className="pid-sil__base" />
      <g clipPath={`url(#${id})`}>
        <rect className="pid-sil__fill" x="0" y="0" width="100" height="90" style={{ transform: `scaleY(${Math.max(0, Math.min(1, share))})` }} />
      </g>
      <path d={d} className="pid-sil__line" />
      {group === 'mixed' && <text x="54" y="58" className="pid-sil__q">?</text>}
    </svg>
  );
}
