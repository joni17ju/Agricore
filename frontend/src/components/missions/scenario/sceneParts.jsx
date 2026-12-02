/*
 * Original flat-colour cartoon parts for the Module 1 scenes, drawn in a
 * 1600 × 900 frame (horizon near y = 560). Each part is one layer of a scene
 * (see scenes.js). Moving parts carry a class (sc-drift, sc-sway, sc-fly,
 * sc-buzz, sc-spin, sc-bob, sc-ripple, sc-fall, sc-glow) animated in CSS with
 * transform and opacity only; prefers-reduced-motion stops them all.
 * Leaves use the class sc-leaf, so an outcome can tint the crops (golden when
 * it goes well, dry when it does not); pests sit in sc-pests groups.
 */
const OUT = '#2f2a22';
const S = { stroke: OUT, strokeWidth: 4, strokeLinejoin: 'round', strokeLinecap: 'round' };
const range = (n) => Array.from({ length: n }, (_, i) => i);
const r = (i, salt = 1) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

const SKIES = {
  day: ['#7ec8ef', '#cdeefc', '#ffe58a'],
  sunset: ['#f08a5d', '#ffd59a', '#ffcf5a'],
  cloudy: ['#9fb4c2', '#dfe7ea', '#f4f1e6'],
  dusk: ['#3b4a7a', '#c98aa0', '#ffe9b0'],
};

export function Sky({ variant = 'day' }) {
  const [top, bottom, sun] = SKIES[variant] ?? SKIES.day;
  const id = `sky-${variant}`;
  return (
    <g>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={top} />
          <stop offset="1" stopColor={bottom} />
        </linearGradient>
      </defs>
      <rect width="1600" height="900" fill={`url(#${id})`} />
      {variant !== 'cloudy' && (
        <g className="sc-sun">
          <circle cx={variant === 'sunset' || variant === 'dusk' ? 1180 : 1320} cy={variant === 'sunset' || variant === 'dusk' ? 470 : 150} r="80" fill={sun} opacity="0.35" />
          <circle cx={variant === 'sunset' || variant === 'dusk' ? 1180 : 1320} cy={variant === 'sunset' || variant === 'dusk' ? 470 : 150} r="58" fill={sun} />
        </g>
      )}
      <rect className="sc-mood-sky" width="1600" height="900" fill="#fff" opacity="0" />
    </g>
  );
}

function Cloud({ x, y, s = 1, fill }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill={fill}>
      <ellipse cx="0" cy="0" rx="90" ry="34" />
      <ellipse cx="-50" cy="8" rx="56" ry="26" />
      <ellipse cx="46" cy="-18" rx="58" ry="38" />
    </g>
  );
}
export function Clouds({ variant = 'day' }) {
  const fill = variant === 'cloudy' ? '#eef1f2' : variant === 'sunset' ? '#ffe6cf' : '#ffffff';
  return (
    <g opacity={variant === 'cloudy' ? 1 : 0.95}>
      <g className="sc-drift" style={{ '--dur': '70s' }}><Cloud x={260} y={130} s={1.1} fill={fill} /></g>
      <g className="sc-drift" style={{ '--dur': '95s', '--delay': '-30s' }}><Cloud x={820} y={90} s={0.8} fill={fill} /></g>
      <g className="sc-drift" style={{ '--dur': '120s', '--delay': '-60s' }}><Cloud x={1180} y={210} s={0.9} fill={fill} /></g>
      {variant === 'cloudy' && <g className="sc-drift" style={{ '--dur': '85s', '--delay': '-10s' }}><Cloud x={560} y={200} s={1.3} fill="#d7dee1" /></g>}
    </g>
  );
}

export function Hills({ variant = 'day', tone = 'green' }) {
  const far = tone === 'gold' ? '#c9c06a' : variant === 'sunset' ? '#8fae6a' : variant === 'cloudy' ? '#7f9e7f' : '#8cc77a';
  const near = tone === 'gold' ? '#b7a94d' : variant === 'sunset' ? '#6f9a52' : variant === 'cloudy' ? '#6c8d69' : '#6db45c';
  return (
    <g>
      <path d="M0 520 Q220 380 470 470 T940 450 T1400 420 T1600 470 V620 H0 Z" fill={far} />
      <path d="M0 560 Q300 470 620 540 T1220 520 T1600 540 V640 H0 Z" fill={near} />
    </g>
  );
}

export function Ground({ color = '#7cc062', y = 560 }) {
  return <rect y={y} width="1600" height={900 - y} fill={color} />;
}

/* ── Crops ── */
function Tuft({ x, y, s = 1 }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} className="sc-leaf-g">
      <path className="sc-leaf-line" d="M0 0 C-6 -30 -18 -50 -24 -62 M0 0 C0 -34 2 -56 4 -74 M0 0 C8 -30 20 -48 26 -58" fill="none" strokeWidth="6" strokeLinecap="round" />
    </g>
  );
}
export function RiceField({ flooded = false, rows = 5 }) {
  return (
    <g>
      {flooded && <rect y="560" width="1600" height="340" fill="#7fb6c9" />}
      {flooded && range(5).map((i) => <ellipse key={`w${i}`} className="sc-ripple" style={{ '--delay': `${-i * 0.9}s` }} cx={180 + i * 320} cy={640 + (i % 2) * 120} rx="60" ry="10" fill="none" stroke="#d9f0f7" strokeWidth="4" />)}
      {range(rows).map((row) => (
        <g key={row} className="sc-sway" style={{ '--delay': `${-row * 0.6}s`, transformOrigin: `800px ${600 + row * 70}px` }}>
          {range(14).map((i) => <Tuft key={i} x={40 + i * 118 + (row % 2) * 58} y={600 + row * 70} s={0.7 + row * 0.12} />)}
        </g>
      ))}
    </g>
  );
}

function CornStalk({ x, y, s = 1 }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M0 0 V-170" stroke="#5c8f2f" strokeWidth="9" />
      <path className="sc-leaf-line" d="M0 -40 q-50 -20 -70 10 M0 -80 q50 -30 74 -2 M0 -120 q-46 -26 -64 0 M0 -150 q34 -30 52 -10" fill="none" strokeWidth="8" strokeLinecap="round" />
      <path d="M6 -100 q16 -10 14 -40 q-14 4 -14 40 z" fill="#f2d06b" stroke={OUT} strokeWidth="3" />
      <path d="M0 -170 l-8 -22 M0 -170 l8 -22 M0 -170 v-24" stroke="#d9b45a" strokeWidth="4" />
    </g>
  );
}
export function CornField({ weeds = false }) {
  return (
    <g>
      {range(3).map((row) => (
        <g key={row} className="sc-sway" style={{ '--delay': `${-row * 0.8}s`, transformOrigin: `800px ${640 + row * 90}px` }}>
          {range(9).map((i) => <CornStalk key={i} x={60 + i * 185 + (row % 2) * 90} y={640 + row * 90} s={0.8 + row * 0.18} />)}
        </g>
      ))}
      {weeds && range(10).map((i) => <path key={i} d={`M${80 + i * 160} 880 q-20 -60 10 -90 q10 40 -10 90 M${90 + i * 160} 880 q30 -50 60 -50`} fill="#4f8a2b" stroke={OUT} strokeWidth="3" />)}
    </g>
  );
}

function Bush({ x, y, s = 1, fruit, spots = false, i = 0 }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M0 0 V-70" stroke="#5c8f2f" strokeWidth="7" />
      <g className="sc-leaf" stroke={OUT} strokeWidth="3.5">
        <ellipse cx="-34" cy="-70" rx="40" ry="26" />
        <ellipse cx="34" cy="-80" rx="40" ry="26" />
        <ellipse cx="0" cy="-112" rx="44" ry="30" />
      </g>
      {spots && [[-40, -72], [26, -86], [6, -116], [-12, -100]].map(([sx, sy], k) => <circle key={k} className="sc-spot" cx={sx} cy={sy} r={6 + (k % 2) * 2} fill="#7a4a22" stroke="#e6d36a" strokeWidth="2" />)}
      {fruit === 'tomato' && [[-20, -50], [24, -58], [-4, -84]].map(([fx, fy], k) => <circle key={k} cx={fx} cy={fy} r="13" fill={k === 1 && i % 2 ? '#f2b34a' : '#e04a3a'} stroke={OUT} strokeWidth="3" />)}
      {fruit === 'eggplant' && [[-22, -44], [22, -50]].map(([fx, fy], k) => <ellipse key={k} cx={fx} cy={fy} rx="12" ry="24" fill="#6b3f8f" stroke={OUT} strokeWidth="3" transform={`rotate(${k ? 12 : -12} ${fx} ${fy})`} />)}
    </g>
  );
}
export function GardenRows({ fruit = 'tomato', spots = false, rows = 2 }) {
  return (
    <g>
      {range(rows).map((row) => (
        <g key={row} className="sc-sway" style={{ '--delay': `${-row * 0.7}s`, transformOrigin: `800px ${700 + row * 120}px` }}>
          <path d={`M0 ${705 + row * 120} H1600`} stroke="#8a6a3e" strokeWidth="18" opacity="0.5" />
          {range(8).map((i) => <Bush key={i} i={i} x={90 + i * 200 + (row % 2) * 100} y={700 + row * 120} s={0.9 + row * 0.25} fruit={fruit} spots={spots && (i + row) % 2 === 0} />)}
        </g>
      ))}
    </g>
  );
}

function Banana({ x, y, s = 1, wilt = false }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-10 0 q-4 -120 10 -200 q14 80 10 200 z" fill="#7c9a3a" stroke={OUT} strokeWidth="4" />
      {wilt && <path d="M-4 -40 v-120 M4 -40 v-100" stroke="#7a4a22" strokeWidth="3" />}
      <g className="sc-leaf" stroke={OUT} strokeWidth="4">
        <path d="M0 -190 q-120 -40 -170 30 q90 -10 170 -30 z" />
        <path d="M0 -190 q120 -50 170 20 q-90 -6 -170 -20 z" />
        <path d="M0 -196 q-40 -110 -110 -120 q40 60 110 120 z" />
      </g>
      {wilt && <path d="M0 -150 q-100 30 -120 110 q30 -80 120 -110 z" fill="#d9c25a" stroke={OUT} strokeWidth="4" />}
    </g>
  );
}
export function BananaGrove({ wilt = false }) {
  return (
    <g className="sc-sway" style={{ transformOrigin: '800px 760px' }}>
      {[[140, 720, 1], [480, 690, 0.85], [1180, 700, 0.9], [1470, 740, 1.05]].map(([x, y, s], i) => <Banana key={i} x={x} y={y} s={s} wilt={wilt && i % 2 === 1} />)}
    </g>
  );
}

/* ── Buildings and props ── */
function Hut({ x, y, s = 1, wall = '#d8b07a', roof = '#b88a4a' }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} {...S}>
      <path d="M-70 0 v-80 h140 v80 z" fill={wall} />
      <path d="M-100 -76 L0 -150 L100 -76 z" fill={roof} />
      <path d="M-20 0 v-46 h40 v46" fill="#7a5532" />
      <rect x="34" y="-60" width="26" height="22" fill="#8fd0f2" />
      <path d="M-70 0 v20 M70 0 v20" />
    </g>
  );
}
export function Village({ huts = 3, palms = true }) {
  const spots = [[180, 560], [560, 545], [1360, 560], [980, 540]].slice(0, huts);
  return (
    <g>
      {palms && [[90, 560], [760, 540], [1530, 560]].map(([x, y], i) => (
        <g key={i} className="sc-sway" style={{ '--delay': `${-i}s`, transformOrigin: `${x}px ${y}px` }}>
          <path d={`M${x} ${y} q-14 -120 6 -230`} fill="none" stroke="#8a6a3e" strokeWidth="14" />
          <g className="sc-leaf" stroke={OUT} strokeWidth="3">
            {[-60, -20, 20, 60].map((a) => <path key={a} d={`M${x + 6} ${y - 230} q${a} -40 ${a * 2} 20 q${-a} -10 ${-a * 2} -20 z`} />)}
          </g>
        </g>
      ))}
      {spots.map(([x, y], i) => <Hut key={i} x={x} y={y} s={0.8 + (i % 2) * 0.15} />)}
    </g>
  );
}

function Stall({ x, y, color, goods }) {
  return (
    <g transform={`translate(${x} ${y})`} {...S}>
      <path d="M-110 0 v-120 M110 0 v-120" fill="none" />
      <path d="M-130 -120 h260 l-20 -50 h-220 z" fill={color} />
      {range(5).map((i) => <path key={i} d={`M${-130 + i * 52} -120 q26 24 52 0`} fill="#fff" />)}
      <rect x="-110" y="-50" width="220" height="50" fill="#b88a4a" />
      {range(6).map((i) => <circle key={i} cx={-86 + i * 34} cy="-58" r="14" fill={goods[i % goods.length]} />)}
    </g>
  );
}
export function Market() {
  return (
    <g>
      <Stall x={420} y={690} color="#e06a4a" goods={['#e04a3a', '#f2b34a', '#6b3f8f']} />
      <Stall x={1080} y={700} color="#3b7fc4" goods={['#7cc062', '#f2d06b', '#e04a3a']} />
      <g {...S}>
        {range(5).map((i) => <rect key={i} x={640 + i * 64} y={760 - (i % 2) * 24} width="56" height="44" rx="6" fill="#d8b07a" />)}
        {range(5).map((i) => <ellipse key={`s${i}`} cx={668 + i * 64} cy={754 - (i % 2) * 24} rx="24" ry="10" fill={['#f2d06b', '#7cc062', '#e04a3a', '#f2b34a', '#a8d06b'][i]} />)}
      </g>
    </g>
  );
}

export function Crowd({ n = 12, y = 830, speech = true }) {
  const colors = ['#c2477a', '#3b7fc4', '#d9a441', '#2f8f4e', '#e06a4a', '#6b3f8f'];
  const skins = ['#9c6a44', '#b97a50', '#c78b5c', '#a8714a'];
  return (
    <g>
      {range(n).map((i) => {
        const x = 60 + (i * 1480) / Math.max(1, n - 1) + (r(i) - 0.5) * 40;
        const s = 0.8 + r(i, 2) * 0.4;
        return (
          <g key={i} className={i % 3 === 0 ? 'sc-bob' : ''} style={{ '--delay': `${-r(i, 3) * 2}s` }}>
            <g transform={`translate(${x} ${y}) scale(${s})`} {...S} strokeWidth="3">
              <path d="M-26 70 q0 -60 26 -64 q26 4 26 64 z" fill={colors[i % colors.length]} />
              <circle cx="0" cy="-20" r="20" fill={skins[i % skins.length]} />
              <path d="M-20 -26 q20 -24 40 0" fill="#2a1b12" />
            </g>
          </g>
        );
      })}
      {speech && [3, 8].map((i) => (
        <g key={`b${i}`} className="sc-pop" style={{ '--delay': `${-i * 0.7}s` }} transform={`translate(${120 + i * 130} ${y - 110})`} {...S} strokeWidth="3">
          <path d="M-30 -20 h60 a10 10 0 0 1 10 10 v24 a10 10 0 0 1 -10 10 h-30 l-12 12 v-12 h-18 a10 10 0 0 1 -10 -10 v-24 a10 10 0 0 1 10 -10 z" fill="#fff" />
          <text x="0" y="8" textAnchor="middle" fontSize="24" fontWeight="800" fill={OUT} stroke="none">{i === 3 ? '?' : '…'}</text>
        </g>
      ))}
    </g>
  );
}

export function Storehouse({ mold = true, open = true }) {
  return (
    <g {...S}>
      <path d="M380 600 V330 L800 200 L1220 330 V600 z" fill="#c9a074" />
      <path d="M350 340 L800 186 L1250 340" fill="none" strokeWidth="10" stroke="#8a5a3a" />
      {open ? <path d="M640 600 V400 h320 v200" fill="#3e2c20" /> : <rect x="640" y="400" width="320" height="200" fill="#8a5a3a" />}
      {range(4).map((i) => <path key={i} d={`M${660 + i * 70} 600 q-10 -54 34 -60 q44 6 34 60 z`} fill="#e8d7a8" />)}
      {mold && range(7).map((i) => <circle key={`m${i}`} className="sc-glow" style={{ '--delay': `${-i * 0.5}s` }} cx={680 + (i % 4) * 70 + r(i) * 20} cy={556 - (i % 2) * 22} r={8 + r(i, 4) * 8} fill="#6f8f6a" opacity="0.8" stroke="none" />)}
      <path d="M420 600 h80 v-60 h-80 z" fill="#7a9cc8" opacity="0.6" stroke="none" />
      <path d="M1100 270 q-24 34 0 46 q24 -12 0 -46 z" fill="#8fd0f2" strokeWidth="3" />
      <path className="sc-fall" style={{ '--dur': '1.6s' }} d="M1150 300 q-12 18 0 24 q12 -6 0 -24 z" fill="#8fd0f2" strokeWidth="2.5" />
    </g>
  );
}

export function Granary({ full = true }) {
  return (
    <g {...S}>
      <path d="M1180 620 V420 q0 -60 110 -60 q110 0 110 60 V620 z" fill="#d8b07a" />
      <path d="M1160 420 q130 -120 260 0 z" fill="#b88a4a" />
      <rect x="1260" y="520" width="60" height="100" fill="#7a5532" />
      {full && range(6).map((i) => <path key={i} d={`M${980 + (i % 3) * 70} ${650 - Math.floor(i / 3) * 50} q-10 -50 32 -56 q42 6 32 56 z`} fill="#e8d7a8" />)}
      {full && range(7).map((i) => <path key={`f${i}`} className="sc-bob" style={{ '--delay': `${-i * 0.3}s` }} d={`M${300 + i * 150} 120 l40 0 l-20 40 z`} fill={['#e06a4a', '#f3c84b', '#3b7fc4', '#2f8f4e'][i % 4]} />)}
      {full && <path d="M260 110 Q800 170 1340 110" fill="none" strokeWidth="3" />}
    </g>
  );
}

export function Windmill({ x = 1400, y = 560 }) {
  return (
    <g {...S}>
      <path d={`M${x - 24} ${y} L${x - 8} ${y - 220} h16 L${x + 24} ${y} z`} fill="#e9e2d2" />
      <g className="sc-spin" style={{ transformOrigin: `${x}px ${y - 220}px` }}>
        {[0, 90, 180, 270].map((a) => <path key={a} transform={`rotate(${a} ${x} ${y - 220})`} d={`M${x} ${y - 220} l10 -90 h-20 z`} fill="#fff" />)}
      </g>
      <circle cx={x} cy={y - 220} r="10" fill="#b88a4a" />
    </g>
  );
}

export function LabTable() {
  return (
    <g {...S}>
      <path d="M560 760 h480 v24 h-480 z" fill="#b88a4a" />
      <path d="M590 784 v90 M1010 784 v90" strokeWidth="10" />
      <g transform="translate(700 760)">
        <path d="M-30 0 h80 v-14 h-80 z" fill="#555" />
        <path d="M0 -14 v-90 l30 -20" fill="none" strokeWidth="12" stroke="#3a3a3a" />
        <rect x="18" y="-140" width="26" height="40" rx="6" fill="#ddd" transform="rotate(-30 30 -120)" />
      </g>
      {[880, 940].map((x, i) => <g key={x}><rect x={x - 18} y="700" width="36" height="60" rx="8" fill="#d9f0f7" /><rect x={x - 18} y="730" width="36" height="30" fill={i ? '#e6d36a' : '#7cc062'} opacity="0.8" /></g>)}
      <path d="M520 700 h140 v-110 h-140 z" fill="#fff" />
      <path d="M540 620 h100 M540 650 h70 M540 680 h90" strokeWidth="5" />
    </g>
  );
}

export function NoticeBoard({ x = 1240, y = 760 }) {
  return (
    <g {...S}>
      <path d={`M${x - 90} ${y} v-200 M${x + 90} ${y} v-200`} strokeWidth="10" />
      <rect x={x - 120} y={y - 330} width="240" height="160" rx="10" fill="#2f5538" />
      <text x={x} y={y - 270} textAnchor="middle" fill="#fff" fontSize="34" fontWeight="900" stroke="none">IPM</text>
      <path d={`M${x - 80} ${y - 230} h160 M${x - 80} ${y - 200} h110`} stroke="#fff" strokeWidth="6" />
    </g>
  );
}

/* ── Animals, pests, weather ── */
export function Birds({ n = 3 }) {
  return (
    <g>
      {range(n).map((i) => (
        <g key={i} className="sc-fly" style={{ '--dur': `${18 + i * 6}s`, '--delay': `${-i * 7}s` }}>
          <path d={`M${200 + i * 90} ${160 + i * 40} q16 -16 30 0 q14 -16 30 0`} fill="none" stroke={OUT} strokeWidth="5" />
        </g>
      ))}
    </g>
  );
}

const BUG = {
  planthopper: (k) => <g key={k}><ellipse rx="9" ry="5" fill="#8a6a3e" stroke={OUT} strokeWidth="2.5" /><path d="M-6 -4 l-8 -8 M6 -4 l8 -8" stroke={OUT} strokeWidth="2" /></g>,
  moth: (k) => <g key={k}><path d="M0 0 q-16 -14 -18 4 q10 4 18 -4 q16 -14 18 4 q-10 4 -18 -4" fill="#cdb48a" stroke={OUT} strokeWidth="2.5" /></g>,
  locust: (k) => <g key={k}><ellipse rx="13" ry="5" fill="#9cae4a" stroke={OUT} strokeWidth="2.5" /><path d="M-4 0 l-10 10 M4 0 l10 10" stroke={OUT} strokeWidth="2" /></g>,
  aphid: (k) => <circle key={k} r="5" fill="#a8d06b" stroke={OUT} strokeWidth="2" />,
  ladybug: (k) => <g key={k}><circle r="10" fill="#e04a3a" stroke={OUT} strokeWidth="2.5" /><path d="M0 -10 v20" stroke={OUT} strokeWidth="2" /><circle cx="-4" cy="-2" r="2.4" fill={OUT} /><circle cx="4" cy="4" r="2.4" fill={OUT} /></g>,
  snail: (k) => <g key={k}><path d="M-18 6 h34 q6 0 6 -6" fill="#e8c98a" stroke={OUT} strokeWidth="2.5" /><circle cx="0" cy="-6" r="13" fill="#e8a63a" stroke={OUT} strokeWidth="2.5" /><path d="M0 -6 m-6 0 a6 6 0 1 1 6 6" fill="none" stroke={OUT} strokeWidth="2" /></g>,
  rat: (k) => <g key={k}><ellipse rx="22" ry="12" fill="#8a7a6a" stroke={OUT} strokeWidth="2.5" /><circle cx="20" cy="-6" r="8" fill="#8a7a6a" stroke={OUT} strokeWidth="2.5" /><path d="M-22 0 q-20 6 -30 -6" fill="none" stroke={OUT} strokeWidth="2.5" /></g>,
};
/**
 * Pests (or helpful insects) scattered over an area; `more` are shown only
 * when an outcome goes badly (sc-more), and the whole group flies away when
 * it goes well (sc-pests).
 */
export function Bugs({ kind = 'planthopper', n = 10, area = [200, 560, 1200, 260], more = 6, scale = 1.4, pests = true, crawl = false }) {
  const [ax, ay, aw, ah] = area;
  const place = (i, salt) => [ax + r(i, salt) * aw, ay + r(i, salt + 1) * ah];
  return (
    <g className={pests ? 'sc-pests' : ''}>
      {range(n).map((i) => {
        const [x, y] = place(i, 5);
        return <g key={i} transform={`translate(${x} ${y}) scale(${scale})`}><g className={crawl ? 'sc-crawl' : 'sc-buzz'} style={{ '--delay': `${-r(i, 9) * 2}s` }}>{BUG[kind]?.(i)}</g></g>;
      })}
      {pests && more > 0 && (
        <g className="sc-more">
          {range(more).map((i) => {
            const [x, y] = place(i + 40, 11);
            return <g key={i} transform={`translate(${x} ${y}) scale(${scale})`}><g className={crawl ? 'sc-crawl' : 'sc-buzz'}>{BUG[kind]?.(i)}</g></g>;
          })}
        </g>
      )}
    </g>
  );
}

export function Rain({ n = 40 }) {
  return (
    <g>
      {range(n).map((i) => <path key={i} className="sc-fall" style={{ '--delay': `${-r(i) * 1.2}s`, '--dur': `${0.8 + r(i, 2) * 0.5}s` }} d={`M${r(i, 3) * 1600} ${-40 + r(i, 4) * 200} l-10 34`} stroke="#d9f0f7" strokeWidth="4" strokeLinecap="round" opacity="0.8" />)}
    </g>
  );
}

export function Fireflies({ n = 10 }) {
  return (
    <g>
      {range(n).map((i) => <circle key={i} className="sc-glow" style={{ '--delay': `${-r(i) * 3}s` }} cx={100 + r(i, 2) * 1400} cy={420 + r(i, 3) * 300} r="5" fill="#fff3a0" />)}
    </g>
  );
}

export function Foreground({ kind = 'grass' }) {
  if (kind === 'none') return null;
  return (
    <g>
      <path d="M0 860 Q200 830 400 852 T800 846 T1200 852 T1600 842 V900 H0 Z" fill={kind === 'mud' ? '#8a6a3e' : '#5ea24b'} />
      {range(16).map((i) => <path key={i} className="sc-leaf-line" d={`M${40 + i * 100} 870 q-6 -30 -18 -40 M${40 + i * 100} 870 q4 -34 2 -48 M${40 + i * 100} 870 q10 -26 22 -34`} fill="none" strokeWidth="6" strokeLinecap="round" />)}
    </g>
  );
}

/** Outcome effects over the scene: coins and sparkles when it goes well, a few dry leaves when it does not. */
export function OutcomeFx() {
  return (
    <g>
      <g className="sc-good-fx">
        {range(8).map((i) => (
          <g key={i} className="sc-coin" style={{ '--delay': `${i * 0.12}s` }} transform={`translate(${380 + i * 120} ${520 + (i % 3) * 40})`}>
            <circle r="20" fill="#f3c84b" stroke={OUT} strokeWidth="4" />
            <text y="8" textAnchor="middle" fontSize="22" fontWeight="900" fill="#8a6400">₱</text>
          </g>
        ))}
      </g>
      <g className="sc-bad-fx">
        {range(8).map((i) => <path key={i} className="sc-fall-leaf" style={{ '--delay': `${i * 0.25}s` }} transform={`translate(${200 + i * 170} 300)`} d="M0 0 q14 -18 28 0 q-14 18 -28 0 z" fill="#b88a4a" stroke={OUT} strokeWidth="3" />)}
      </g>
    </g>
  );
}

export const PARTS = { sky: Sky, clouds: Clouds, hills: Hills, ground: Ground, rice: RiceField, corn: CornField, garden: GardenRows, banana: BananaGrove, village: Village, market: Market, crowd: Crowd, storehouse: Storehouse, granary: Granary, windmill: Windmill, lab: LabTable, board: NoticeBoard, birds: Birds, bugs: Bugs, rain: Rain, fireflies: Fireflies, foreground: Foreground, fx: OutcomeFx };
