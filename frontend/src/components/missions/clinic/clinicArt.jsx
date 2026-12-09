/*
 * Plant Clinic art: original flat cartoon drawings (thick soft outlines,
 * bright colours), built from reusable parts so any plant can be drawn
 * healthy or with symptoms. Nothing here knows the answers: it draws the
 * look and the spots it is given (the server decides what they mean).
 *
 *   Greenhouse        the sunny glasshouse behind the shelves (sway, motes, drips)
 *   PottedPlant       a plant in its pot, by crop family, in a given look
 *   LeafSpecimen      one leaf (or a photo) with its spots, for the zoom scope
 *   UndersideView, RootsView, MicroscopeView, CompareView   what the tools show
 */
import { memo, useEffect, useId, useState } from 'react';

export const INK = '#2f3a2a';
const S = { stroke: INK, strokeWidth: 3, strokeLinejoin: 'round', strokeLinecap: 'round' };
const S2 = { ...S, strokeWidth: 2 };
const range = (n) => Array.from({ length: n }, (_, i) => i);
const rnd = (i, salt = 1) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

/** Crop → drawing family and colours. */
export const CROPS = {
  tomato: { family: 'bush', leaf: 'compound', fruit: '#e8503a', label: 'Tomato' },
  pepper: { family: 'bush', leaf: 'oval', fruit: '#e23b2e', fruitShape: 'long', label: 'Pepper' },
  eggplant: { family: 'bush', leaf: 'oval', fruit: '#7b4fa0', fruitShape: 'long', label: 'Eggplant' },
  bean: { family: 'bush', leaf: 'trifoliate', fruit: '#6fbf4a', fruitShape: 'pod', label: 'Bean' },
  peanut: { family: 'bush', leaf: 'oval', small: true, label: 'Peanut' },
  rice: { family: 'grass', leaf: 'blade', label: 'Rice' },
  corn: { family: 'grass', leaf: 'blade', wide: true, fruit: '#f2c94c', label: 'Corn' },
  cucumber: { family: 'vine', leaf: 'palmate', fruit: '#4f9a3a', fruitShape: 'long', label: 'Cucumber' },
  mango: { family: 'tree', leaf: 'lance', fruit: '#f2b233', label: 'Mango' },
  citrus: { family: 'tree', leaf: 'oval', fruit: '#f28c1e', small: true, label: 'Calamansi' },
  banana: { family: 'banana', leaf: 'banana', label: 'Banana' },
};
const cropOf = (crop) => CROPS[crop] ?? CROPS.tomato;

/** Leaf colours for a plant's look. */
export function leafColors(look) {
  switch (look) {
    case 'yellow': return { fill: '#d9d65a', vein: '#a9a23a', dark: '#b8b43f' };
    case 'pale': return { fill: '#b9d98a', vein: '#8fb062', dark: '#9fc172' };
    case 'scorched': return { fill: '#8fbf4f', vein: '#5f8f35', dark: '#6fa03c' };
    default: return { fill: '#6cc04a', vein: '#3f8f2e', dark: '#4fa23a' };
  }
}

/* ── The greenhouse ── */
export const Greenhouse = memo(function Greenhouse() {
  return (
    <svg className="pc-gh" viewBox="0 0 1200 420" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="pc-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#bfe8ff" />
          <stop offset="1" stopColor="#e9fbf2" />
        </linearGradient>
      </defs>
      <rect width="1200" height="420" fill="url(#pc-sky)" />
      {/* Hills and trees seen through the glass */}
      <path d="M0 300 Q200 230 420 290 T820 270 T1200 280 V420 H0 Z" fill="#a9df8f" />
      <path d="M0 330 Q260 290 520 325 T1200 315 V420 H0 Z" fill="#8fd174" />
      {/* Sunlight beams */}
      {range(4).map((i) => <path key={i} className="pc-beam" style={{ '--d': `${i * 1.3}s` }} d={`M${180 + i * 260} 0 L${260 + i * 260} 0 L${120 + i * 260} 420 L${40 + i * 260} 420 Z`} fill="#fffbd6" opacity="0.35" />)}
      {/* Glass panes and the frame */}
      {range(7).map((i) => <line key={`v${i}`} x1={i * 200} y1="0" x2={i * 200} y2="420" stroke="#f7fffb" strokeWidth="10" />)}
      <line x1="0" y1="140" x2="1200" y2="140" stroke="#f7fffb" strokeWidth="8" />
      <path d="M0 0 H1200" stroke="#f7fffb" strokeWidth="16" />
      {range(7).map((i) => <line key={`vv${i}`} x1={i * 200} y1="0" x2={i * 200} y2="420" stroke="#cfe8de" strokeWidth="3" />)}
      {/* Hanging plants (they sway) */}
      {[150, 560, 980].map((x, i) => (
        <g key={x} className="pc-hang" style={{ '--d': `${i * 0.8}s`, transformOrigin: `${x}px 0px` }}>
          <line x1={x} y1="0" x2={x} y2="70" stroke="#8a6a44" strokeWidth="3" />
          <path d={`M${x - 26} 70 h52 l-8 30 h-36 z`} fill="#e0794a" {...S} />
          {range(5).map((k) => <path key={k} d={`M${x - 20 + k * 10} 96 q${(k - 2) * 6} 30 ${(k - 2) * 4} 60`} fill="none" stroke="#4fa23a" strokeWidth="5" strokeLinecap="round" />)}
          {range(5).map((k) => <ellipse key={`l${k}`} cx={x - 22 + k * 11 + (k - 2) * 3} cy={120 + (k % 2) * 18} rx="8" ry="5" fill="#6cc04a" stroke={INK} strokeWidth="2" />)}
          {i === 1 && <circle className="pc-drip" cx={x + 2} cy="104" r="4" fill="#7cc8f0" stroke={INK} strokeWidth="1.5" />}
        </g>
      ))}
      {/* Dust motes in the light */}
      {range(14).map((i) => <circle key={`m${i}`} className="pc-mote" style={{ '--d': `${(i % 7) * 1.1}s`, '--x': `${(rnd(i) - 0.5) * 60}px` }} cx={100 + rnd(i, 2) * 1000} cy={80 + rnd(i, 3) * 260} r={2 + rnd(i, 4) * 2.5} fill="#fff8d0" opacity="0.8" />)}
    </svg>
  );
});

/* ── Leaves (used on the potted plants) ── */
function LeafShape({ kind, x, y, rot = 0, s = 1, col, droop = 0 }) {
  const t = `translate(${x} ${y}) rotate(${rot + droop}) scale(${s})`;
  if (kind === 'blade') return <path transform={t} d="M0 0 Q6 -30 2 -64 Q-2 -30 -4 0 Z" fill={col.fill} {...S2} />;
  if (kind === 'palmate') return <path transform={t} d="M0 0 C-14 -4 -20 -16 -14 -24 C-18 -32 -8 -40 0 -34 C8 -40 18 -32 14 -24 C20 -16 14 -4 0 0 Z" fill={col.fill} {...S2} />;
  if (kind === 'lance') return <path transform={t} d="M0 0 Q9 -16 0 -38 Q-9 -16 0 0 Z" fill={col.fill} {...S2} />;
  if (kind === 'banana') return <path transform={t} d="M0 0 Q30 -10 58 -46 Q24 -50 -2 -6 Z" fill={col.fill} {...S2} />;
  if (kind === 'trifoliate') {
    return (
      <g transform={t}>
        {[-40, 0, 40].map((r) => <path key={r} transform={`rotate(${r})`} d="M0 0 Q9 -10 0 -22 Q-9 -10 0 0 Z" fill={col.fill} {...S2} />)}
      </g>
    );
  }
  if (kind === 'compound') {
    return (
      <g transform={t}>
        <path d="M0 0 V-30" stroke={col.vein} strokeWidth="2" />
        {[[-7, -10, -50], [7, -14, 50], [-6, -22, -40], [6, -24, 40], [0, -32, 0]].map(([dx, dy, r], i) => <path key={i} transform={`translate(${dx} ${dy}) rotate(${r})`} d="M0 0 Q6 -6 0 -13 Q-6 -6 0 0 Z" fill={col.fill} {...S2} />)}
      </g>
    );
  }
  return <path transform={t} d="M0 0 Q12 -12 0 -28 Q-12 -12 0 0 Z" fill={col.fill} {...S2} />;
}

function MottleDots({ look, n = 5, box }) {
  if (look !== 'mottled') return null;
  return range(n).map((i) => <circle key={i} cx={box[0] + rnd(i, 5) * box[2]} cy={box[1] + rnd(i, 6) * box[3]} r={4 + rnd(i, 7) * 4} fill="#e5ec8a" opacity="0.85" />);
}

/** Small marks on a potted plant for symptoms that show without magnification. */
function PlantSpots({ spots = [], box }) {
  const seen = spots.filter((s) => s.minZoom <= 1 && !['tear', 'insect-bite', 'dust', 'water-drop'].includes(s.look)).slice(0, 4);
  const color = (look) => ({ 'white-powder': '#ffffff', 'orange-pustule': '#e07b24', 'yellow-streak': '#f3e05a', 'mosaic-patch': '#e5ec8a', 'water-soaked': '#55705a', canker: '#b98a4e', 'necrotic-edge': '#9a6b3a' }[look] ?? '#7a4b25');
  return seen.map((s, i) => <circle key={s.id} cx={box[0] + (s.x / 100) * box[2]} cy={box[1] + ((s.y / 100) * box[3] + i * 3)} r="3.2" fill={color(s.look)} stroke={INK} strokeWidth="1" />);
}

/** A leaf photo (from the hand lens clue) in the shape LeafSpecimen takes; the same picture is base and reveal. */
export const leafShot = (ph) => (ph?.src ? { base: ph.src, reveal: ph.src } : null);

/*
 * Where a real plant photo sits in the pot (viewBox units). The cut-out is
 * fitted in a box above the pot, its stem base (anchor) put on the soil just
 * behind the rim, so the pot's front edge hides the cut.
 */
export const PHOTO_BOX = Object.freeze({ cx: 60, base: 106, maxW: 104, maxH: 100 });
export function photoPlacement(photo) {
  const ar = photo?.w > 0 && photo?.h > 0 ? photo.w / photo.h : 0.8;
  const k = photo?.scale ?? 1;
  let h = PHOTO_BOX.maxH * k;
  let w = h * ar;
  if (w > PHOTO_BOX.maxW * k) {
    w = PHOTO_BOX.maxW * k;
    h = w / ar;
  }
  // A mirrored photo is flipped around the pot centre, so its anchor still lands there.
  const [ax, ay] = photo?.anchor ?? [0.5, 1];
  const r = (v) => Math.round(v * 100) / 100;
  return { x: r(PHOTO_BOX.cx - ax * w), y: r(PHOTO_BOX.base - ay * h), w: r(w), h: r(h) };
}

/**
 * A plant in its pot (viewBox 0 0 120 150). look: healthy | wilted | yellow |
 * mottled | stunted | pale | scorched. With photo (a real cut-out), the photo
 * is the plant; the drawing comes back if the photo cannot load.
 */
export const PottedPlant = memo(function PottedPlant({ crop, look = 'healthy', spots = [], fruit = true, className = '', title, photo = null, big = false }) {
  const pid = useId().replace(/:/g, '');
  const [shot, setShot] = useState({ src: null, state: 'loading' });
  const src = photo ? (big ? photo.src : photo.small || photo.src) : null;
  const state = shot.src === src ? shot.state : 'loading';
  const usePhoto = Boolean(src) && state !== 'failed';
  // The photo shows once it has loaded; if it cannot load, the drawing comes back.
  useEffect(() => {
    if (!src) return undefined;
    let live = true;
    const img = new Image();
    img.onload = () => live && setShot({ src, state: 'ok' });
    img.onerror = () => live && setShot({ src, state: 'failed' });
    img.src = src;
    return () => {
      live = false;
    };
  }, [src]);
  const c = cropOf(crop);
  const col = leafColors(look);
  const droop = look === 'wilted' ? 1 : 0;
  const scale = look === 'stunted' ? 0.74 : c.small ? 0.86 : 1;
  const curl = look === 'scorched';
  let body;
  if (c.family === 'grass') {
    const n = c.wide ? 6 : 9;
    body = (
      <g>
        {range(n).map((i) => {
          const a = (i - (n - 1) / 2) * (c.wide ? 13 : 9);
          return <LeafShape key={i} kind="blade" x={60 + (i - (n - 1) / 2) * 3} y="104" rot={a} s={c.wide ? 1.25 : 1} col={col} droop={droop ? Math.sign(a || 1) * 40 : 0} />;
        })}
        {c.wide && fruit && <g transform="translate(66 74) rotate(18)"><ellipse rx="6" ry="13" fill={c.fruit} {...S2} /><path d="M-6 6 Q0 18 6 6" fill="#9ccf6a" {...S2} /></g>}
      </g>
    );
  } else if (c.family === 'vine') {
    body = (
      <g>
        <line x1="60" y1="104" x2="60" y2="22" stroke="#b08a5a" strokeWidth="5" strokeLinecap="round" />
        <path d="M60 100 C40 86 80 72 58 58 C40 46 78 36 60 24" fill="none" stroke="#3f8f2e" strokeWidth="3" />
        {[[44, 90, -50], [76, 74, 50], [42, 58, -40], [78, 40, 45]].map(([x, y, r], i) => <LeafShape key={i} kind="palmate" x={x} y={y} rot={r} s={1.05} col={col} droop={droop * (r > 0 ? 60 : -60)} />)}
        {fruit && <ellipse cx="70" cy="86" rx="5" ry="13" transform="rotate(-14 70 86)" fill={c.fruit} {...S2} />}
      </g>
    );
  } else if (c.family === 'tree') {
    body = (
      <g>
        <path d="M58 104 Q56 80 60 56 L64 56 Q66 80 64 104 Z" fill="#9a6b3a" {...S2} />
        <ellipse cx="61" cy="46" rx="38" ry="30" fill={col.dark} {...S} />
        {range(9).map((i) => <LeafShape key={i} kind={c.leaf} x={34 + (i % 5) * 13} y={40 + Math.floor(i / 5) * 18} rot={(i % 3 - 1) * 40} s={0.8} col={col} droop={droop * 70} />)}
        {fruit && [[44, 60], [76, 54]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={c.small ? 5 : 8} fill={c.fruit} {...S2} />)}
      </g>
    );
  } else if (c.family === 'banana') {
    body = (
      <g>
        <path d="M54 106 Q52 70 56 46 L66 46 Q70 70 68 106 Z" fill="#a8c66a" {...S} />
        {[[60, 50, -150], [62, 48, -30], [60, 56, -120], [62, 56, -60], [61, 44, -90]].map(([x, y, r], i) => <LeafShape key={i} kind="banana" x={x} y={y} rot={r + 60} s={0.9} col={col} droop={droop * (i % 2 ? 50 : -50)} />)}
      </g>
    );
  } else {
    body = (
      <g>
        <path d="M60 104 V40" stroke="#4f8f2e" strokeWidth="5" strokeLinecap="round" />
        {[[60, 92, -60], [60, 86, 60], [60, 72, -50], [60, 66, 50], [60, 52, -35], [60, 46, 35], [60, 40, 0]].map(([x, y, r], i) => (
          <LeafShape key={i} kind={c.leaf} x={x} y={y} rot={r} s={curl ? 0.85 : 1} col={col} droop={droop * (r > 0 ? 70 : r < 0 ? -70 : 0) + (curl ? (i % 2 ? 25 : -25) : 0)} />
        ))}
        {fruit && c.fruit && (c.fruitShape === 'long'
          ? <path d="M70 70 q8 2 6 20 q-2 6 -6 -2 q-2 -10 0 -18 z" fill={c.fruit} {...S2} />
          : c.fruitShape === 'pod'
            ? <path d="M68 74 q10 10 4 26" fill="none" stroke={c.fruit} strokeWidth="5" strokeLinecap="round" />
            : <circle cx="72" cy="78" r="7" fill={c.fruit} {...S2} />)}
      </g>
    );
  }
  const at = usePhoto ? photoPlacement(photo) : null;
  return (
    <svg className={`pc-plant ${look === 'wilted' && !usePhoto ? 'is-wilted' : ''} ${usePhoto ? 'is-photo' : ''} ${className}`} viewBox="0 0 120 150" role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : 'true'} focusable="false">
      <ellipse cx="60" cy="144" rx="36" ry="5" fill="#000" opacity="0.12" />
      {usePhoto ? (
        <g className="pc-plant__photo">
          <defs>
            {/* A very light warm grade and a thin soft light edge, so the photo sits in the drawn scene */}
            <filter id={`pw${pid}`} x="-4%" y="-4%" width="108%" height="108%" colorInterpolationFilters="sRGB">
              <feColorMatrix type="matrix" values="1.03 0.02 0 0 0.01  0 1.01 0 0 0.005  0 0.01 0.95 0 0  0 0 0 1 0" result="warm" />
              <feMorphology in="SourceAlpha" operator="dilate" radius="0.3" result="grow" />
              <feGaussianBlur in="grow" stdDeviation="0.35" result="soft" />
              <feFlood floodColor="#fff6dc" floodOpacity="0.55" />
              <feComposite in2="soft" operator="in" result="edge" />
              <feMerge><feMergeNode in="edge" /><feMergeNode in="warm" /></feMerge>
            </filter>
            <filter id={`ps${pid}`} x="-20%" y="-100%" width="140%" height="300%"><feGaussianBlur stdDeviation="1.6" /></filter>
          </defs>
          {/* A neutral placeholder until the photo has loaded */}
          {state !== 'ok' && <path className="pc-plant__wait" d="M60 104 C30 100 30 40 60 30 C90 40 90 100 60 104 Z" fill="#cfdcc4" opacity="0.55" />}
          {/* The soft contact shadow on the soil */}
          <ellipse cx="60" cy="100" rx="22" ry="3.4" fill="#2b1d10" opacity="0.32" filter={`url(#ps${pid})`} />
          <image
            href={src}
            x={at.x}
            y={at.y}
            width={at.w}
            height={at.h}
            preserveAspectRatio="none"
            filter={`url(#pw${pid})`}
            transform={photo.flip ? `translate(${2 * PHOTO_BOX.cx} 0) scale(-1 1)` : undefined}
            opacity={state === 'ok' ? 1 : 0}
          />
        </g>
      ) : (
        <g className="pc-plant__body" style={{ transformOrigin: '60px 104px', transform: `scale(${scale})` }}>
          {body}
          <MottleDots look={look} box={[30, 30, 60, 60]} />
          <PlantSpots spots={spots} box={[34, 34, 52, 56]} />
        </g>
      )}
      {/* The pot */}
      <path d="M32 104 H88 L82 142 H38 Z" fill="#e0794a" {...S} />
      <rect x="28" y="98" width="64" height="12" rx="4" fill="#ef8b58" {...S} />
      <path d="M36 106 Q60 112 84 106" fill="none" stroke="#6b4a2e" strokeWidth="3" opacity="0.5" />
    </svg>
  );
});

/* ── One leaf for the zoom scope (viewBox 0 0 100 100) ── */
const LEAF_PATHS = {
  oval: 'M50 12 C76 20 90 40 88 54 C86 72 66 86 50 90 C34 86 14 72 12 54 C10 40 24 20 50 12 Z',
  compound: 'M50 10 C74 16 92 36 90 52 C88 70 70 84 50 92 C30 84 12 70 10 52 C8 36 26 16 50 10 Z',
  trifoliate: 'M50 14 C74 20 90 42 86 58 C82 74 64 86 50 90 C36 86 18 74 14 58 C10 42 26 20 50 14 Z',
  lance: 'M8 50 C24 30 60 26 94 50 C60 74 24 70 8 50 Z',
  blade: 'M2 50 C20 42 60 40 98 48 L98 52 C60 60 20 58 2 50 Z',
  palmate: 'M50 92 C30 88 8 74 12 56 C4 46 10 30 24 30 C22 16 40 8 50 18 C60 8 78 16 76 30 C90 30 96 46 88 56 C92 74 70 88 50 92 Z',
  banana: 'M4 50 C10 30 40 24 96 30 L96 70 C40 76 10 70 4 50 Z',
};
const BLADE_WIDE = 'M2 50 C20 38 60 36 98 46 L98 54 C60 64 20 62 2 50 Z';
const leafPathFor = (crop) => {
  const c = cropOf(crop);
  if (c.leaf === 'blade') return c.wide ? BLADE_WIDE : LEAF_PATHS.blade;
  return LEAF_PATHS[c.leaf] ?? LEAF_PATHS.oval;
};
const veinsFor = (crop) => {
  const c = cropOf(crop);
  if (c.leaf === 'blade') return ['M4 50 H97'];
  if (c.leaf === 'banana' || c.leaf === 'lance') return ['M6 50 H95', ...range(7).flatMap((i) => [`M${18 + i * 11} 50 L${24 + i * 11} 33`, `M${18 + i * 11} 50 L${24 + i * 11} 67`])];
  if (c.leaf === 'palmate') return ['M50 90 L50 22', 'M50 70 L20 40', 'M50 70 L80 40', 'M50 76 L16 62', 'M50 76 L84 62'];
  return ['M50 90 L50 14', ...range(5).flatMap((i) => [`M50 ${78 - i * 12} L${22 + i * 2} ${66 - i * 12}`, `M50 ${78 - i * 12} L${78 - i * 2} ${66 - i * 12}`])];
};

/** One spot, drawn by its look (leaf units). */
export function SpotArt({ look, r }) {
  switch (look) {
    case 'brown-spot': return <g><circle r={r * 1.45} fill="#f2d65c" opacity="0.9" /><circle r={r} fill="#8a5a2b" stroke="#5e3b1a" strokeWidth={r * 0.12} /><circle r={r * 0.35} fill="#6b4422" /></g>;
    case 'dark-lesion': return <g><path d={`M${-r} 0 C${-r} ${-r * 0.9} ${r * 0.6} ${-r * 1.1} ${r} ${-r * 0.2} C${r * 1.2} ${r * 0.7} ${-r * 0.2} ${r * 1.1} ${-r} 0 Z`} fill="#b8b45a" opacity="0.7" transform="scale(1.25)" /><path d={`M${-r} 0 C${-r} ${-r * 0.9} ${r * 0.6} ${-r * 1.1} ${r} ${-r * 0.2} C${r * 1.2} ${r * 0.7} ${-r * 0.2} ${r * 1.1} ${-r} 0 Z`} fill="#3e2b1f" stroke="#2a1c12" strokeWidth={r * 0.08} /></g>;
    case 'diamond': return <g><ellipse rx={r * 1.7} ry={r * 0.62} fill="#8a5a2b" /><ellipse rx={r * 1.2} ry={r * 0.36} fill="#d9d4c4" /></g>;
    case 'white-powder': return <g opacity="0.95">{range(7).map((i) => <circle key={i} cx={(rnd(i, 9) - 0.5) * r * 1.5} cy={(rnd(i, 10) - 0.5) * r * 1.5} r={r * (0.35 + rnd(i, 11) * 0.3)} fill="#ffffff" />)}<circle r={r * 0.6} fill="#f4f4ee" /></g>;
    case 'orange-pustule': return <g>{range(5).map((i) => <circle key={i} cx={(rnd(i, 3) - 0.5) * r * 1.6} cy={(rnd(i, 4) - 0.5) * r * 1.6} r={r * 0.32} fill="#e07b24" stroke="#7a3a10" strokeWidth={r * 0.06} />)}</g>;
    case 'water-soaked': return <ellipse rx={r * 1.5} ry={r * 0.9} fill="#5d7a5f" opacity="0.85" stroke="#7a5a35" strokeWidth={r * 0.14} />;
    case 'canker': return <g><circle r={r * 1.5} fill="#f2d65c" opacity="0.85" /><circle r={r} fill="#c49a5e" stroke="#6b4a2e" strokeWidth={r * 0.14} /><circle r={r * 0.55} fill="#a47844" /><circle r={r * 0.2} fill="#6b4a2e" /></g>;
    case 'yellow-streak': return <ellipse rx={r * 2.2} ry={r * 0.45} fill="#f3e05a" stroke="#c4a83a" strokeWidth={r * 0.06} />;
    case 'necrotic-edge': return <g><ellipse rx={r * 1.4} ry={r * 1.1} fill="#f2e07a" /><ellipse rx={r * 1.1} ry={r * 0.9} fill="#b88a4e" stroke="#7a5a2e" strokeWidth={r * 0.08} /></g>;
    case 'dusty-brown': return <g>{range(9).map((i) => <circle key={i} cx={(rnd(i, 13) - 0.5) * r * 2} cy={(rnd(i, 14) - 0.5) * r * 1.2} r={r * 0.18} fill="#8a5a2b" />)}</g>;
    case 'mosaic-patch': return <path d={`M${-r} 0 C${-r} ${-r} ${r} ${-r * 1.2} ${r * 1.1} 0 C${r * 1.2} ${r} ${-r * 0.8} ${r * 1.1} ${-r} 0 Z`} fill="#e5ec8a" opacity="0.9" />;
    case 'ooze-drop': return <g><circle r={r} fill="#f0c84a" stroke="#a8842a" strokeWidth={r * 0.12} /><circle cx={-r * 0.35} cy={-r * 0.35} r={r * 0.3} fill="#fff7d0" /></g>;
    case 'tear': return <path d={`M${-r} ${-r * 0.4} L${-r * 0.3} ${r * 0.2} L${r * 0.2} ${-r * 0.3} L${r} ${r * 0.4}`} fill="none" stroke="#d8eab8" strokeWidth={r * 0.35} strokeLinecap="round" />;
    case 'insect-bite': return <g><circle r={r} fill="#e9fbf2" stroke="#9a7a4e" strokeWidth={r * 0.2} /></g>;
    case 'dust': return <g>{range(4).map((i) => <circle key={i} cx={(rnd(i, 21) - 0.5) * r * 2} cy={(rnd(i, 22) - 0.5) * r * 2} r={r * 0.2} fill="#9a9a8a" />)}</g>;
    case 'water-drop': return <g><circle r={r} fill="#bfe6fb" opacity="0.8" stroke="#7cb8d8" strokeWidth={r * 0.12} /><circle cx={-r * 0.3} cy={-r * 0.3} r={r * 0.28} fill="#fff" /></g>;
    default: return <circle r={r} fill="#8a5a2b" />;
  }
}

/**
 * The leaf under the zoom scope. Spots below their magnification are hidden
 * (a symptom cannot be seen before it can be seen). With a photo, the base
 * photo shows and the reveal photo shows through circles at each visible spot.
 */
export function LeafSpecimen({ crop, look = 'healthy', spots = [], zoom = 1, photo = null, review = null }) {
  const id = useId().replace(/:/g, '');
  const col = leafColors(look);
  const visible = (s) => zoom >= s.minZoom - 0.01;
  if (photo) {
    // The photo fills the same 0–100 square as the marks (spot positions are percentages of the photo).
    const h = 100;
    return (
      <svg className="pc-leaf" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <defs>
          <clipPath id={`rv${id}`}>{spots.filter(visible).map((s) => <circle key={s.id} cx={s.x} cy={(s.y / 100) * h} r={s.r * 1.4} />)}</clipPath>
        </defs>
        <image href={photo.base} x="0" y="0" width="100" height={h} preserveAspectRatio="none" />
        <image href={photo.reveal} x="0" y="0" width="100" height={h} preserveAspectRatio="none" clipPath={`url(#rv${id})`} />
        {review}
      </svg>
    );
  }
  return (
    <svg className="pc-leaf" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id={`lf${id}`}><path d={leafPathFor(crop)} /></clipPath>
        {look === 'mottled' && (
          <pattern id={`mt${id}`} width="18" height="18" patternUnits="userSpaceOnUse">
            <rect width="18" height="18" fill={col.fill} />
            <circle cx="5" cy="5" r="5" fill="#d9e67a" />
            <circle cx="14" cy="13" r="4" fill="#4fa23a" />
          </pattern>
        )}
      </defs>
      <path d={leafPathFor(crop)} fill={look === 'mottled' ? `url(#mt${id})` : col.fill} />
      <g clipPath={`url(#lf${id})`}>
        {veinsFor(crop).map((d, i) => <path key={i} d={d} fill="none" stroke={col.vein} strokeWidth={i === 0 ? 1.3 : 0.6} strokeLinecap="round" opacity="0.9" />)}
        {/* Fine leaf texture, which only shows up close */}
        {range(40).map((i) => <circle key={i} cx={4 + rnd(i, 31) * 92} cy={8 + rnd(i, 32) * 84} r="0.25" fill={col.dark} opacity="0.6" />)}
        {spots.map((s) => (
          <g key={s.id} className={`pc-spot ${visible(s) ? 'is-seen' : ''}`} transform={`translate(${s.x} ${s.y})`}>
            <SpotArt look={s.look} r={s.r} />
          </g>
        ))}
      </g>
      <path d={leafPathFor(crop)} fill="none" stroke={INK} strokeWidth="1.4" strokeLinejoin="round" />
      {review}
    </svg>
  );
}

/**
 * A close-up photo from a tool (stem or roots). Neutral placeholder while it
 * loads; the drawing (fallback) if it cannot load.
 */
export function ViewPhoto({ photo, alt, fallback = null }) {
  const [shot, setShot] = useState({ src: null, state: 'loading' });
  const state = shot.src === photo?.src ? shot.state : 'loading';
  if (!photo?.src || state === 'failed') return fallback;
  return (
    <div className={`pc-viewphoto ${state === 'ok' ? 'is-ready' : ''}`}>
      <img src={photo.src} width={photo.w || undefined} height={photo.h || undefined} alt={alt} decoding="async" onLoad={() => setShot({ src: photo.src, state: 'ok' })} onError={() => setShot({ src: photo.src, state: 'failed' })} />
    </div>
  );
}

const VIEW_NAME = { plant: 'Plant', leaf: 'Leaf', stem: 'Stem and roots' };
/** Who took the real photos of a plant (shown only after the level). */
export function PhotoCredits({ credits, className = '' }) {
  if (!credits?.length) return null;
  return (
    <p className={`pc-credits ${className}`}>
      <strong>Photos:</strong>{' '}
      {credits.map((c, i) => (
        <span key={i}>
          {i > 0 ? '; ' : ''}
          {VIEW_NAME[c.view] ?? 'Photo'} by {c.author || 'unknown'},{' '}
          {c.licenceUrl ? <a href={c.licenceUrl} target="_blank" rel="noreferrer">{c.licence}</a> : c.licence}
          {c.source ? <>, <a href={c.source} target="_blank" rel="noreferrer">source</a></> : null}
        </span>
      ))}
    </p>
  );
}

/* ── What the tools show ── */
export function UndersideView({ crop, visual = 'clean' }) {
  const path = leafPathFor(crop);
  const id = useId().replace(/:/g, '');
  const dots = (n, color, size, salt) => range(n).map((i) => <circle key={i} cx={14 + rnd(i, salt) * 72} cy={22 + rnd(i, salt + 1) * 56} r={size * (0.6 + rnd(i, salt + 2) * 0.6)} fill={color} stroke={INK} strokeWidth="0.3" />);
  return (
    <svg className="pc-view pc-view--underside" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <defs><clipPath id={`u${id}`}><path d={path} /></clipPath></defs>
      <path d={path} fill="#9fd47e" />
      <g clipPath={`url(#u${id})`}>
        {veinsFor(crop).map((d, i) => <path key={i} d={d} fill="none" stroke="#e9f8d8" strokeWidth={i === 0 ? 2.2 : 1.1} />)}
        {visual === 'white-fuzz' && range(10).map((i) => <circle key={i} cx={30 + rnd(i, 41) * 40} cy={30 + rnd(i, 42) * 40} r={3 + rnd(i, 43) * 3} fill="#fff" opacity="0.9" />)}
        {visual === 'rust' && dots(26, '#d8742a', 1.6, 51)}
        {visual === 'powder' && range(8).map((i) => <circle key={i} cx={20 + rnd(i, 61) * 60} cy={24 + rnd(i, 62) * 52} r="6" fill="#fff" opacity="0.85" />)}
        {visual === 'spots-through' && dots(6, '#7a4b25', 3, 71)}
        {visual === 'ooze' && dots(5, '#f0c84a', 2.2, 81)}
      </g>
      <path d={path} fill="none" stroke={INK} strokeWidth="1.4" />
    </svg>
  );
}

export function RootsView({ visual = 'healthy' }) {
  const roots = (galls) => (
    <g>
      {range(9).map((i) => {
        const a = -70 + i * 17;
        const x2 = 50 + Math.sin((a * Math.PI) / 180) * 34;
        const y2 = 56 + Math.cos((a * Math.PI) / 180) * 30;
        return (
          <g key={i}>
            <path d={`M50 50 Q${(50 + x2) / 2 + (i % 2 ? 6 : -6)} ${(50 + y2) / 2} ${x2} ${y2}`} fill="none" stroke="#f2ead6" strokeWidth="2.4" strokeLinecap="round" />
            {galls && <circle cx={(50 + x2) / 2 + (i % 2 ? 4 : -4)} cy={(50 + y2) / 2 + 4} r={2.6 + (i % 3)} fill="#efe2c2" stroke={INK} strokeWidth="0.6" />}
            {galls && i % 2 === 0 && <circle cx={x2 - 2} cy={y2 - 4} r="2.2" fill="#efe2c2" stroke={INK} strokeWidth="0.6" />}
          </g>
        );
      })}
    </g>
  );
  let body;
  if (visual === 'ooze') {
    body = (
      <g>
        <path d="M30 30 H70 V88 Q70 94 64 94 H36 Q30 94 30 88 Z" fill="#dff1fb" stroke={INK} strokeWidth="1.6" />
        <rect x="46" y="8" width="8" height="40" rx="2" fill="#7fbf4f" stroke={INK} strokeWidth="1.2" />
        <path className="pc-ooze" d="M50 48 Q47 60 51 70 Q55 80 49 90" fill="none" stroke="#fffdf2" strokeWidth="3" strokeLinecap="round" />
        <path className="pc-ooze" style={{ '--d': '0.4s' }} d="M52 48 Q56 58 52 68 Q48 78 53 88" fill="none" stroke="#fffdf2" strokeWidth="2" strokeLinecap="round" />
      </g>
    );
  } else if (visual === 'brown-inside') {
    body = (
      <g>
        <ellipse cx="50" cy="52" rx="34" ry="30" fill="#f2f0d8" stroke={INK} strokeWidth="1.6" />
        {range(14).map((i) => <circle key={i} cx={50 + Math.cos(i) * (8 + (i % 4) * 6)} cy={52 + Math.sin(i * 1.3) * (6 + (i % 3) * 6)} r="2.2" fill={i % 3 ? '#a8462a' : '#c8b88a'} />)}
        <ellipse cx="50" cy="52" rx="34" ry="30" fill="none" stroke="#9fc172" strokeWidth="3" />
      </g>
    );
  } else {
    body = (
      <g>
        <path d="M50 50 V14" stroke="#4f8f2e" strokeWidth="4" strokeLinecap="round" />
        <ellipse cx="50" cy="52" rx="30" ry="12" fill={visual === 'dry' ? '#c9a77a' : '#7a5a3e'} stroke={INK} strokeWidth="1.4" />
        {visual === 'dry' && <path d="M30 50 l8 3 l-2 4 M58 48 l6 5 l6 -2" fill="none" stroke="#8a6a44" strokeWidth="1" />}
        {visual === 'rotten' ? <g opacity="0.9">{range(6).map((i) => <path key={i} d={`M${36 + i * 6} 58 q-2 12 2 20`} fill="none" stroke="#5a3a24" strokeWidth="2.4" strokeLinecap="round" />)}</g> : roots(visual === 'galls')}
      </g>
    );
  }
  return <svg className="pc-view pc-view--roots" viewBox="0 0 100 100" aria-hidden="true" focusable="false">{body}</svg>;
}

/** What the microscope shows (a round field of view). */
export function MicroscopeView({ visual = 'empty', image = null }) {
  const id = useId().replace(/:/g, '');
  const cells = (
    <g opacity="0.55">
      {range(6).flatMap((r) => range(6).map((c) => <rect key={`${r}-${c}`} x={6 + c * 15 + (r % 2) * 7} y={6 + r * 15} width="14" height="14" rx="4" fill="#e8f5d8" stroke="#a8c88a" strokeWidth="0.8" />))}
    </g>
  );
  const thread = (d, k) => <path key={k} d={d} fill="none" stroke="#b9c7d6" strokeWidth="1.6" strokeLinecap="round" />;
  const ink = { stroke: '#4a5a6a', strokeWidth: 0.8 };
  let things = null;
  switch (visual) {
    case 'sporangia':
      things = <g>{thread('M20 90 Q30 60 40 40 Q46 30 44 18', 1)}{thread('M40 40 Q56 34 66 22', 2)}{thread('M60 90 Q64 66 76 50', 3)}{[[44, 14], [68, 18], [78, 46], [30, 48]].map(([x, y], i) => <path key={i} transform={`translate(${x} ${y}) rotate(${i * 30})`} d="M0 -6 Q5 -2 0 6 Q-5 -2 0 -6 Z" fill="#dfe8f4" {...ink} />)}</g>;
      break;
    case 'conidia-chain':
      things = <g>{thread('M10 88 H90', 1)}{[24, 52, 76].map((x, k) => <g key={k}>{range(5).map((i) => <rect key={i} x={x - 4} y={80 - i * 11} width="8" height="10" rx="3" fill="#eef2f6" {...ink} />)}</g>)}</g>;
      break;
    case 'conidia-pear':
      things = <g>{[[30, 30], [62, 40], [44, 64], [72, 70]].map(([x, y], i) => <g key={i} transform={`translate(${x} ${y}) rotate(${i * 40})`}><path d="M0 -9 Q7 2 0 9 Q-7 2 0 -9 Z" fill="#e6e0d4" {...ink} /><line x1="-4" y1="-1" x2="4" y2="-1" {...ink} /><line x1="-5" y1="4" x2="5" y2="4" {...ink} /></g>)}</g>;
      break;
    case 'conidia-sickle':
      things = <g>{[[30, 32], [64, 40], [40, 66], [72, 70]].map(([x, y], i) => <g key={i} transform={`translate(${x} ${y}) rotate(${i * 50})`}><path d="M-14 4 Q0 -10 14 4 Q0 -4 -14 4 Z" fill="#efe6f4" {...ink} />{[-6, 0, 6].map((t) => <line key={t} x1={t} y1={-3} x2={t} y2={2} {...ink} />)}</g>)}</g>;
      break;
    case 'conidia-needle':
      things = <g>{[[50, 30, 20], [40, 60, -30], [66, 64, 70]].map(([x, y, r], i) => <g key={i} transform={`translate(${x} ${y}) rotate(${r})`}><rect x="-20" y="-1.6" width="40" height="3.2" rx="1.6" fill="#ecebe0" {...ink} />{[-10, 0, 10].map((t) => <line key={t} x1={t} y1={-1.6} x2={t} y2={1.6} {...ink} />)}</g>)}</g>;
      break;
    case 'rust-spores':
      things = <g>{range(9).map((i) => <g key={i} transform={`translate(${22 + (i % 3) * 26 + rnd(i, 5) * 6} ${24 + Math.floor(i / 3) * 26})`}><circle r="7" fill="#d9a04a" stroke="#7a4a1a" strokeWidth="0.8" />{range(8).map((k) => <circle key={k} cx={Math.cos(k) * 5} cy={Math.sin(k) * 5} r="0.7" fill="#7a4a1a" />)}</g>)}</g>;
      break;
    case 'bacteria':
      things = <g className="pc-bact">{range(60).map((i) => <rect key={i} x={30 + rnd(i, 7) * 40 + (i % 5) * 3} y={20 + (i / 60) * 66 + rnd(i, 8) * 6} width="3.4" height="1.4" rx="0.7" fill="#7a6aa8" transform={`rotate(${rnd(i, 9) * 180} ${32 + rnd(i, 7) * 40} ${24 + (i / 60) * 66})`} />)}</g>;
      break;
    case 'nematode':
      things = <g><path d="M30 40 C30 22 54 22 54 40 C54 58 38 66 34 54 C32 48 30 46 30 40 Z" fill="#f4ecdc" {...ink} /><path d="M54 64 Q64 54 72 66 T88 64" fill="none" stroke="#c9b48a" strokeWidth="2.6" strokeLinecap="round" /><path d="M14 76 Q24 66 32 78 T48 76" fill="none" stroke="#c9b48a" strokeWidth="2.2" strokeLinecap="round" /></g>;
      break;
    case 'acervulus':
      things = <g><path d="M18 74 Q50 52 82 74 Z" fill="#c9a77a" {...ink} />{range(6).map((i) => <line key={i} x1={26 + i * 10} y1="68" x2={22 + i * 11} y2="44" stroke="#3a2a1a" strokeWidth="1.4" />)}{range(10).map((i) => <ellipse key={`s${i}`} cx={30 + rnd(i, 3) * 40} cy={26 + rnd(i, 4) * 26} rx="3" ry="1.6" fill="#f4dccc" {...ink} />)}</g>;
      break;
    case 'sclerotia':
      things = <g>{thread('M10 60 H60 V20', 1)}{thread('M30 60 V86', 2)}{thread('M60 40 H90', 3)}<circle cx="70" cy="66" r="12" fill="#6b4422" stroke="#3a2412" strokeWidth="1" /></g>;
      break;
    default:
      things = null;
  }
  return (
    <svg className="pc-view pc-view--micro" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <defs><clipPath id={`m${id}`}><circle cx="50" cy="50" r="46" /></clipPath></defs>
      <circle cx="50" cy="50" r="48" fill="#26303a" />
      <g clipPath={`url(#m${id})`}>
        <rect width="100" height="100" fill="#fbfdf6" />
        {image ? <image href={image} width="100" height="100" preserveAspectRatio="xMidYMid slice" /> : <>{cells}{things}</>}
      </g>
      <circle cx="50" cy="50" r="46" fill="none" stroke="#26303a" strokeWidth="4" />
    </svg>
  );
}
