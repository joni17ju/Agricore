/*
 * The decision effects drawn over the scene (1600 × 900 frame, like the
 * scenes). Every prop is drawn in its END state; its CSS animation plays
 * FROM the start (fill-mode both), so skipping the animation, or reduced
 * motion (no animation), simply shows the end state. Transform and opacity
 * only. Classes: fx-pop (scale in), fx-grow (grow up), fx-drive (drive in
 * from the left), fx-sail (from the right), fx-drop (fall in), fx-fade,
 * fx-away (ends hidden), fx-spin, fx-tilt (falls over), fx-scan, fx-flyin,
 * fx-flee (ends flown away), fx-swing.
 */
const OUT = '#2f2a22';
const S = { stroke: OUT, strokeWidth: 4, strokeLinejoin: 'round', strokeLinecap: 'round' };
const range = (n) => Array.from({ length: n }, (_, i) => i);
const r = (i, salt = 1) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};
const d = (ms) => ({ '--d': `${ms}ms` });

function Sprout({ x, y, s = 1, gold, delay }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g className="fx-grow" style={d(delay)}>
        <path d="M0 0 V-34" stroke="#3d7a2a" strokeWidth="6" />
        <path d="M0 -20 q-22 -6 -26 -24 q20 0 26 24 z M0 -26 q20 -8 26 -26 q-22 2 -26 26 z" fill={gold ? '#e8c44a' : '#5fbf4a'} {...S} strokeWidth="3" />
      </g>
    </g>
  );
}

const PROPS = {
  tractor: () => (
    <g>
      <g className="fx-grow-x" style={d(200)}>{range(4).map((i) => <rect key={i} x="320" y={730 + i * 34} width="960" height="14" rx="7" fill="#8a5a32" opacity="0.75" />)}</g>
      <g className="fx-drive" style={d(0)} transform="translate(1120 690)" {...S}>
        <rect x="-70" y="-60" width="110" height="60" rx="10" fill="#e0574a" />
        <rect x="-20" y="-104" width="60" height="50" rx="6" fill="#8fd0f2" />
        <circle cx="-40" cy="10" r="34" fill="#3a3a3a" /><circle cx="-40" cy="10" r="12" fill="#f3c84b" />
        <circle cx="40" cy="20" r="22" fill="#3a3a3a" /><circle cx="40" cy="20" r="8" fill="#f3c84b" />
      </g>
    </g>
  ),
  sprouts: ({ gold }) => (
    <g>{range(18).map((i) => <Sprout key={i} x={360 + (i % 9) * 110} y={760 + Math.floor(i / 9) * 70} s={1 + Math.floor(i / 9) * 0.2} gold={gold} delay={700 + i * 60} />)}</g>
  ),
  seedlings: () => (
    <g>
      {range(8).map((i) => <Sprout key={i} x={480 + i * 90} y={800} s={1.3} delay={300 + i * 120} />)}
      <g className="fx-pop" style={d(1400)} transform="translate(800 640)" {...S}>
        <path d="M0 -44 L36 -32 V0 Q36 30 0 46 Q-36 30 -36 0 V-32 Z" fill="#2f9c55" stroke="#f3c84b" strokeWidth="6" />
      </g>
    </g>
  ),
  stallsFill: () => (
    <g>{[420, 1080].flatMap((x, k) => range(6).map((i) => <circle key={`${k}${i}`} className="fx-drop" style={d(900 + i * 90 + k * 200)} cx={x - 86 + i * 34} cy="618" r="15" fill={['#e04a3a', '#f2b34a', '#7cc062', '#6b3f8f'][(i + k) % 4]} stroke={OUT} strokeWidth="3" />))}</g>
  ),
  stallsEmpty: () => (
    <g>{[420, 1080].map((x, k) => <g key={k} className="fx-pop" style={d(600 + k * 200)}><rect x={x - 110} y="600" width="220" height="46" fill="#b88a4a" {...S} /><path d={`M${x - 90} 622 h180`} stroke="#8a5a32" strokeWidth="5" /></g>)}</g>
  ),
  crowdGrow: () => (
    <g>{range(9).map((i) => (
      <g key={i} className="fx-pop" style={d(500 + i * 160)} transform={`translate(${520 + i * 70} ${806 - (i % 2) * 14})`} {...S} strokeWidth="3">
        <path d="M-22 60 q0 -50 22 -54 q22 4 22 54 z" fill={['#c2477a', '#3b7fc4', '#d9a441', '#2f8f4e'][i % 4]} />
        <circle cx="0" cy="-16" r="17" fill={['#9c6a44', '#b97a50', '#c78b5c'][i % 3]} />
      </g>
    ))}</g>
  ),
  crowdHungry: () => (
    <g>{[600, 800, 1000].map((x, i) => (
      <g key={x} className="fx-pop" style={d(1200 + i * 200)} transform={`translate(${x} 700)`} {...S} strokeWidth="3">
        <path d="M-44 -26 h88 a14 14 0 0 1 14 14 v28 a14 14 0 0 1 -14 14 h-40 l-14 14 v-14 h-34 a14 14 0 0 1 -14 -14 v-28 a14 14 0 0 1 14 -14 z" fill="#fff" />
        <path d="M-22 -2 q22 22 44 0 z" fill="#e8d7a8" />
      </g>
    ))}</g>
  ),
  clock: ({ small }) => (
    <g transform={small ? 'translate(1330 250) scale(0.7)' : 'translate(800 300)'} {...S}>
      <g className="fx-pop" style={d(0)}>
        <circle r="90" fill="#fffdf4" strokeWidth="8" />
        {range(12).map((i) => <path key={i} transform={`rotate(${i * 30})`} d="M0 -76 v12" strokeWidth="5" />)}
        <path d="M0 0 v-44" strokeWidth="8" />
        <g className="fx-spin" style={d(200)}><path d="M0 0 v-66" strokeWidth="5" stroke="#e0574a" /></g>
        <circle r="8" fill={OUT} />
      </g>
    </g>
  ),
  stopSign: () => (
    <g className="fx-drop" style={d(0)} transform="translate(800 300)" {...S}>
      <path d="M0 140 v200" strokeWidth="12" stroke="#7a7a7a" />
      <path d="M-58 -140 h116 l82 82 v116 l-82 82 h-116 l-82 -82 v-116 z" fill="#e0574a" strokeWidth="8" />
      <text y="22" textAnchor="middle" fontSize="70" fontWeight="900" fill="#fff" stroke="none" fontFamily="Anton, Impact, sans-serif">STOP</text>
    </g>
  ),
  fieldShrink: () => (
    <g>
      <rect className="fx-grow-x" style={d(500)} x="0" y="640" width="380" height="260" fill="#b89a6a" opacity="0.85" />
      <rect className="fx-grow-x is-right" style={d(500)} x="1220" y="640" width="380" height="260" fill="#b89a6a" opacity="0.85" />
      {[380, 1220].map((x) => <g key={x} className="fx-drop" style={d(900)}>{range(4).map((i) => <path key={i} d={`M${x} ${660 + i * 60} v40`} stroke="#8a5a32" strokeWidth="10" />)}</g>)}
    </g>
  ),
  treesFall: () => (
    <g>
      {[[320, 600], [560, 580], [1100, 590], [1320, 600]].map(([x, y], i) => (
        <g key={x} className="fx-tilt" style={{ ...d(200 + i * 250), transformOrigin: `${x}px ${y}px`, transform: `rotate(${i % 2 ? -82 : 82}deg)` }}>
          <path d={`M${x} ${y} v-120`} stroke="#8a5a32" strokeWidth="18" />
          <circle cx={x} cy={y - 150} r="56" fill="#4f9a45" {...S} />
        </g>
      ))}
      {[[320, 600], [560, 580], [1100, 590], [1320, 600]].map(([x, y]) => <rect key={`s${x}`} x={x - 14} y={y - 16} width="28" height="18" fill="#a5764a" {...S} strokeWidth="3" />)}
    </g>
  ),
  shield: () => (
    <g className="fx-pop" style={d(100)} transform="translate(800 520)">
      <path d="M-560 300 Q-560 -180 0 -220 Q560 -180 560 300" fill="none" stroke="#7ad6f2" strokeWidth="14" strokeDasharray="30 18" opacity="0.9" />
      <path d="M0 -80 L70 -56 V0 Q70 56 0 86 Q-70 56 -70 0 V-56 Z" fill="#2f9c55" stroke="#f3c84b" strokeWidth="8" />
      <path d="M-26 0 l18 20 l36 -40" fill="none" stroke="#fff" strokeWidth="12" strokeLinecap="round" />
    </g>
  ),
  ship: () => (
    <g>
      <path d="M0 800 Q200 780 400 800 T800 800 T1200 800 T1600 800 V900 H0 Z" fill="#5aa9dc" />
      <g className="fx-sail" style={d(0)} transform="translate(780 790)" {...S}>
        <path d="M-180 0 h360 l-40 60 h-280 z" fill="#3b7fc4" />
        {range(4).map((i) => <rect key={i} x={-140 + i * 70} y="-50" width="60" height="50" fill={['#e0574a', '#f3c84b', '#2f9c55', '#f08a3a'][i]} />)}
      </g>
    </g>
  ),
  coinsAway: ({ few }) => (
    <g>{range(few ? 4 : 9).map((i) => (
      <g key={i} className="fx-away" style={{ ...d(900 + i * 110), '--ax': `${300 + r(i) * 300}px`, '--ay': `${-300 - r(i, 2) * 200}px` }} transform={`translate(${600 + (i % 5) * 60} ${700 - Math.floor(i / 5) * 40})`}>
        <circle r="22" fill="#f3c84b" stroke={OUT} strokeWidth="4" /><text y="8" textAnchor="middle" fontSize="24" fontWeight="900" fill="#8a6400">₱</text>
      </g>
    ))}</g>
  ),
  coinsIn: ({ few }) => (
    <g>{range(few ? 4 : 8).map((i) => (
      <g key={i} className="fx-drop" style={d(600 + i * 120)} transform={`translate(${640 + (i % 4) * 80} ${640 - Math.floor(i / 4) * 44})`}>
        <circle r="22" fill="#f3c84b" stroke={OUT} strokeWidth="4" /><text y="8" textAnchor="middle" fontSize="24" fontWeight="900" fill="#8a6400">₱</text>
      </g>
    ))}</g>
  ),
  mark: ({ symbol = 'check', small }) => {
    const color = symbol === 'check' ? '#2e8b3e' : symbol === 'x' ? '#c0392b' : symbol === 'help' ? '#d9a441' : '#6b6b6b';
    return (
      <g className="fx-pop" style={d(150)} transform={small ? 'translate(1150 280) scale(0.7)' : 'translate(800 270)'} {...S} strokeWidth="8">
        <circle r="96" fill="#fffdf4" />
        <circle r="78" fill={color} stroke="none" />
        {symbol === 'check' && <path d="M-36 2 l26 28 l50 -56" fill="none" stroke="#fff" strokeWidth="18" />}
        {symbol === 'x' && <path d="M-32 -32 l64 64 M32 -32 l-64 64" stroke="#fff" strokeWidth="18" />}
        {symbol === 'help' && <text y="30" textAnchor="middle" fontSize="96" fontWeight="900" fill="#fff" stroke="none">?</text>}
        {symbol === 'eye-off' && <g stroke="#fff" strokeWidth="10" fill="none"><path d="M-46 0 q46 -44 92 0 q-46 44 -92 0 z" /><circle r="14" /><path d="M-50 -46 l100 92" /></g>}
      </g>
    );
  },
  spotsSpread: () => (
    <g>{range(16).map((i) => <circle key={i} className="fx-pop" style={d(500 + i * 90)} cx={420 + r(i) * 760} cy={600 + r(i, 2) * 230} r={8 + r(i, 3) * 10} fill="#7a4a22" stroke="#e6d36a" strokeWidth="3" />)}</g>
  ),
  spotsShrink: () => (
    <g>{range(8).map((i) => <circle key={i} className="fx-away" style={{ ...d(1300 + i * 60), '--ax': '0px', '--ay': '0px' }} cx={480 + r(i) * 640} cy={620 + r(i, 2) * 200} r="14" fill="#7a4a22" stroke="#e6d36a" strokeWidth="3" />)}</g>
  ),
  magnifier: ({ bug }) => (
    <g className="fx-scan" style={d(0)} transform="translate(860 640)" {...S} strokeWidth="8">
      <circle r="70" fill="#d9f0f7" opacity="0.85" />
      {bug && <g transform="scale(2.2)"><circle r="10" fill="#e04a3a" stroke={OUT} strokeWidth="2.5" /><path d="M0 -10 v20" stroke={OUT} strokeWidth="2" /><circle cx="-4" cy="-2" r="2.4" fill={OUT} stroke="none" /><circle cx="4" cy="4" r="2.4" fill={OUT} stroke="none" /></g>}
      <path d="M50 50 l70 70" strokeWidth="22" stroke="#8a5a32" />
    </g>
  ),
  sprayMist: ({ gentle }) => (
    <g>
      <g className="fx-drive" style={d(0)} transform="translate(520 700)" {...S} strokeWidth="3">
        <path d="M-26 90 q0 -70 26 -74 q26 4 26 74 z" fill="#3b7fc4" />
        <circle cx="0" cy="-2" r="20" fill="#b97a50" />
        <rect x="-44" y="10" width="26" height="46" rx="8" fill="#f3c84b" />
        <path d="M24 40 l80 -30" strokeWidth="6" />
      </g>
      {range(gentle ? 5 : 10).map((i) => <circle key={i} className="fx-mist" style={d(500 + i * 110)} cx={640 + i * 50} cy={650 - (i % 3) * 30} r={30 + (i % 3) * 14} fill={gentle ? '#d9f0f7' : '#e7eef0'} opacity="0.75" />)}
    </g>
  ),
  ladybugsFall: () => (
    <g>{range(6).map((i) => (
      <g key={i} className="fx-tumble" style={d(900 + i * 140)} transform={`translate(${560 + i * 90} ${840})`}>
        <circle r="13" fill="#e04a3a" stroke={OUT} strokeWidth="3" /><path d="M-8 -6 l16 12 M8 -6 l-16 12" stroke={OUT} strokeWidth="3" />
      </g>
    ))}</g>
  ),
  ladybugsIn: () => (
    <g>{range(7).map((i) => (
      <g key={i} className="fx-flyin" style={{ ...d(300 + i * 140), '--fx': `${-500 + r(i) * 1000}px`, '--fy': '-520px' }} transform={`translate(${500 + i * 100} ${660 + (i % 2) * 70})`}>
        <circle r="14" fill="#e04a3a" stroke={OUT} strokeWidth="3" /><path d="M0 -14 v28" stroke={OUT} strokeWidth="2.5" /><circle cx="-5" cy="-3" r="3" fill={OUT} /><circle cx="5" cy="5" r="3" fill={OUT} />
      </g>
    ))}</g>
  ),
  swarmGrow: ({ aphids }) => (
    <g>{range(22).map((i) => <circle key={i} className="fx-pop" style={d(600 + i * 60)} cx={300 + r(i, 4) * 1000} cy={560 + r(i, 5) * 300} r={aphids ? 7 : 9} fill={aphids ? '#a8d06b' : '#8a6a3e'} stroke={OUT} strokeWidth="2.5" />)}</g>
  ),
  swarmFlee: ({ aphids }) => (
    <g>{range(16).map((i) => <circle key={i} className="fx-flee" style={{ ...d(600 + i * 50), '--ax': `${(r(i) - 0.3) * 600}px`, '--ay': `${-500 - r(i, 2) * 300}px` }} cx={320 + r(i, 6) * 960} cy={600 + r(i, 7) * 240} r={aphids ? 7 : 9} fill={aphids ? '#a8d06b' : '#8a6a3e'} stroke={OUT} strokeWidth="2.5" />)}</g>
  ),
  basket: () => (
    <g transform="translate(800 760)" {...S}>
      <g className="fx-pop" style={d(0)}><path d="M-120 -40 h240 l-30 110 h-180 z" fill="#d8a85a" /><path d="M-90 -40 q90 -90 180 0" fill="none" strokeWidth="8" /></g>
      {range(7).map((i) => <circle key={i} className="fx-drop" style={d(400 + i * 120)} cx={-80 + (i % 4) * 52} cy={-54 - Math.floor(i / 4) * 30} r="22" fill="#9ccf5a" />)}
      <g className="fx-pop" style={d(1500)} transform="translate(180 -120)"><rect x="-60" y="-30" width="120" height="60" rx="10" fill="#fff" /><path d="M-24 -10 l24 24 l24 -24" fill="none" stroke="#c0392b" strokeWidth="8" /></g>
    </g>
  ),
  heatDry: () => (
    <g>{range(5).map((i) => <path key={i} className="fx-rise" style={d(300 + i * 160)} d={`M${640 + i * 70} 560 q-14 -24 0 -48 t0 -48`} fill="none" stroke="#f2b34a" strokeWidth="7" strokeLinecap="round" />)}</g>
  ),
  fan: () => (
    <g transform="translate(1140 420)" {...S}>
      <circle r="62" fill="#e9e2d2" />
      <g className="fx-spin" style={d(0)}>{[0, 90, 180, 270].map((a) => <path key={a} transform={`rotate(${a})`} d="M0 0 q14 -44 0 -54 q-14 10 0 54 z" fill="#8fd0f2" />)}</g>
      <circle r="10" fill="#7a5532" />
    </g>
  ),
  sacksClean: () => (
    <g>{range(4).map((i) => <path key={i} className="fx-fade" style={d(1300 + i * 100)} d={`M${660 + i * 70} 600 q-10 -54 34 -60 q44 6 34 60 z`} fill="#f3e6be" {...S} />)}</g>
  ),
  truck: () => (
    <g className="fx-away" style={{ ...d(600), '--ax': '900px', '--ay': '0px' }} transform="translate(700 760)" {...S}>
      <rect x="-120" y="-80" width="180" height="80" fill="#3b7fc4" /><rect x="60" y="-60" width="70" height="60" fill="#e0574a" />
      <circle cx="-80" cy="8" r="22" fill="#3a3a3a" /><circle cx="90" cy="8" r="22" fill="#3a3a3a" />
      {range(3).map((i) => <path key={i} d={`M${-100 + i * 54} -80 q-8 -40 26 -44 q34 4 26 44 z`} fill="#c9c08a" />)}
    </g>
  ),
  moldSpread: () => (
    <g>{range(14).map((i) => <circle key={i} className="fx-pop" style={d(400 + i * 100)} cx={660 + r(i) * 300} cy={520 + r(i, 2) * 80} r={10 + r(i, 3) * 14} fill="#6f8f6a" opacity="0.85" />)}</g>
  ),
  handPick: () => (
    <g className="fx-scan" style={d(0)} transform="translate(820 680)" {...S} strokeWidth="4">
      <path d="M-30 40 v-60 q0 -12 12 -12 q12 0 12 12 v30 v-46 q0 -12 12 -12 q12 0 12 12 v46 v-36 q0 -12 12 -12 q12 0 12 12 v60 q0 40 -40 40 h-10 q-34 0 -34 -34 z" fill="#c78b5c" />
      <circle cx="10" cy="-60" r="14" fill="#e04a3a" />
    </g>
  ),
  snailsBucket: () => (
    <g>
      <g className="fx-pop" style={d(500)} transform="translate(800 790)" {...S}><path d="M-80 -60 h160 l-20 120 h-120 z" fill="#3b7fc4" /><path d="M-70 -60 q70 -70 140 0" fill="none" strokeWidth="6" /></g>
      {range(5).map((i) => <g key={i} className="fx-flyin" style={{ ...d(900 + i * 150), '--fx': `${(i - 2) * 220}px`, '--fy': '60px' }} transform={`translate(${770 + (i % 3) * 30} 740)`}><circle r="14" fill="#e8a63a" stroke={OUT} strokeWidth="3" /></g>)}
    </g>
  ),
  snailsMore: ({ few }) => (
    <g>{range(few ? 5 : 10).map((i) => (
      <g key={i} className="fx-pop" style={d(500 + i * 140)} transform={`translate(${360 + r(i, 8) * 880} ${740 + r(i, 9) * 110}) scale(1.6)`}>
        <path d="M-18 6 h34 q6 0 6 -6" fill="#e8c98a" stroke={OUT} strokeWidth="2.5" /><circle cx="0" cy="-6" r="13" fill="#e8a63a" stroke={OUT} strokeWidth="2.5" />
      </g>
    ))}</g>
  ),
  microscope: () => (
    <g transform="translate(980 420)" {...S}>
      <g className="fx-pop" style={d(100)}>
        <circle r="150" fill="#fffdf4" strokeWidth="10" />
        <circle r="130" fill="#f3e6b0" stroke="none" />
        {range(5).map((i) => <path key={i} className="fx-grow-x" style={d(800 + i * 120)} d={`M-110 ${-60 + i * 30} q110 ${i % 2 ? 20 : -20} 220 0`} fill="none" stroke="#7a4a22" strokeWidth="9" />)}
      </g>
    </g>
  ),
  bugLens: () => (
    <g transform="translate(980 420)" {...S}>
      <g className="fx-pop" style={d(100)}>
        <circle r="130" fill="#fffdf4" strokeWidth="10" />
        <g transform="scale(4)"><ellipse rx="12" ry="7" fill="#8a6a3e" stroke={OUT} strokeWidth="2" /><path d="M-6 -6 l-8 -8 M6 -6 l8 -8" stroke={OUT} strokeWidth="2" /></g>
      </g>
    </g>
  ),
  calculator: () => (
    <g className="fx-pop" style={d(100)} transform="translate(980 380)" {...S}>
      <rect x="-90" y="-120" width="180" height="240" rx="18" fill="#4a5a6a" />
      <rect x="-70" y="-100" width="140" height="50" rx="6" fill="#d9f0c8" />
      <text className="fx-fade" style={d(700)} x="60" y="-62" textAnchor="end" fontSize="34" fontWeight="900" fill={OUT} stroke="none">₱1,800</text>
      {range(9).map((i) => <rect key={i} x={-66 + (i % 3) * 46} y={-30 + Math.floor(i / 3) * 46} width="38" height="36" rx="6" fill="#e9e2d2" strokeWidth="2" />)}
    </g>
  ),
  training: () => (
    <g>
      <g className="fx-pop" style={d(100)} transform="translate(800 330)" {...S}>
        <rect x="-170" y="-110" width="340" height="200" rx="14" fill="#2f5538" />
        <path d="M-130 -60 h120 M-130 -20 h180 M-130 20 h90" stroke="#fff" strokeWidth="10" />
        <path className="fx-grow" style={d(700)} d="M60 60 v-70 M100 60 v-110 M140 60 v-40" stroke="#f3c84b" strokeWidth="22" />
      </g>
      {range(4).map((i) => (
        <g key={i} className="fx-pop" style={d(1100 + i * 180)} transform={`translate(${540 + i * 170} 600)`} {...S} strokeWidth="3">
          <circle r="24" fill="#ffe38a" /><path d="M-8 26 h16 v12 h-16 z" fill="#d9d2c0" />
        </g>
      ))}
    </g>
  ),
  birdsReturn: () => (
    <g>{range(4).map((i) => <path key={i} className="fx-flyin" style={{ ...d(600 + i * 200), '--fx': '-700px', '--fy': '-100px' }} d={`M${700 + i * 110} ${200 + (i % 2) * 40} q16 -16 30 0 q14 -16 30 0`} fill="none" stroke={OUT} strokeWidth="5" />)}</g>
  ),
  flask: () => (
    <g transform="translate(1000 420)" {...S}>
      <g className="fx-pop" style={d(100)}>
        <path d="M-30 -120 v80 l-70 130 q-10 30 20 30 h160 q30 0 20 -30 l-70 -130 v-80 z" fill="#d9f0f7" />
        <path d="M-80 70 l40 -80 h80 l40 80 q6 20 -14 20 h-132 q-20 0 -14 -20 z" fill="#b14ad0" stroke="none" opacity="0.85" />
        {range(4).map((i) => <circle key={i} className="fx-rise" style={d(500 + i * 250)} cx={-20 + i * 14} cy={-60 - i * 20} r={8 + i * 2} fill="#e8c9f2" />)}
      </g>
    </g>
  ),
};

const PARTICLES = {
  sparkles: () => range(12).map((i) => <path key={i} className="fx-twinkle" style={d(1700 + i * 70)} transform={`translate(${260 + r(i, 3) * 1080} ${180 + r(i, 4) * 480})`} d="M0 -18 L5 -5 L18 0 L5 5 L0 18 L-5 5 L-18 0 L-5 -5 Z" fill="#fff6b0" />),
  leaves: () => range(10).map((i) => <path key={i} className="fx-leaf" style={d(1500 + i * 130)} transform={`translate(${240 + i * 120} 330)`} d="M0 0 q14 -18 28 0 q-14 18 -28 0 z" fill="#b88a4a" stroke={OUT} strokeWidth="3" />),
  coins: () => range(8).map((i) => <circle key={i} className="fx-leaf" style={d(1400 + i * 110)} cx={360 + i * 130} cy="260" r="16" fill="#f3c84b" stroke={OUT} strokeWidth="3" />),
  dust: () => range(10).map((i) => <circle key={i} className="fx-dust" style={d(400 + i * 90)} cx={300 + r(i, 6) * 1000} cy={780 + r(i, 7) * 80} r={18 + r(i, 8) * 20} fill="#d8c8a0" opacity="0.7" />),
  swarm: () => null,
};

/**
 * The effect over the scene. mode "play": the full animation; "hint": only
 * the first action prop, faint and still (a card is selected but not confirmed);
 * "done": the end state (after it, skipped, or with reduced motion).
 */
/** Props that only show the action itself (never whether it works): the only ones a hint may show. */
export const HINT_PROPS = new Set(['tractor', 'clock', 'stopSign', 'shield', 'ship', 'magnifier', 'basket', 'heatDry', 'fan', 'truck', 'handPick', 'microscope', 'bugLens', 'calculator', 'training', 'flask', 'seedlings', 'snailsBucket']);

export function EffectScene({ effect, mode = 'play' }) {
  if (!effect) return null;
  const props = mode === 'hint' ? effect.props.filter((p) => HINT_PROPS.has(p.type)).slice(0, 1) : effect.props;
  return (
    <svg className={`fx fx--${mode}`} viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
      {props.map((p, i) => {
        const Prop = PROPS[p.type];
        return Prop ? <g key={`${p.type}-${i}`} className="fx-prop"><Prop {...p} /></g> : null;
      })}
      {mode !== 'hint' && PARTICLES[effect.particles]?.()}
    </svg>
  );
}

export const EFFECT_PROPS = Object.keys(PROPS);
