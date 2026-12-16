/**
 * Original vector shapes for the lesson animations: rounded, simple outlines,
 * few colors. Every shape is drawn around the point 0,0.
 */
const INK = '#14321f';
export const COLORS = Object.freeze({
  green: '#4caf50', dark: '#1f7a3d', light: '#bfe3b4', yellow: '#f2c94c', brown: '#8d5a34', soil: '#a9744f',
  red: '#e05a47', blue: '#4a90d9', sky: '#dff1fb', white: '#ffffff', gray: '#9aa5a0', purple: '#8e6bbf', orange: '#f08a3c', cream: '#fff6df',
});
const color = (name, fallback) => COLORS[name] ?? COLORS[fallback];
const line = { stroke: INK, strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' };
const open = { ...line, fill: 'none' };
const leafPath = 'M0 0C6 -12 20 -12 26 -4C18 4 6 6 0 0Z';

function Leaf({ c, spots, holes }) {
  return (
    <g {...line}>
      <path d={leafPath} fill={color(c, 'green')} transform="translate(-13 4)" />
      <path d="M-13 4Q0 -2 11 0" fill="none" />
      {spots && <g fill={COLORS.brown} stroke="none"><circle cx="-3" cy="-2" r="2.6" /><circle cx="5" cy="1" r="2" /></g>}
      {holes && <g fill={COLORS.cream}><circle cx="-2" cy="-3" r="3" /><circle cx="6" cy="0" r="2.2" /></g>}
    </g>
  );
}

function Plant({ c, spots, holes, fruit }) {
  const fill = color(c, 'green');
  return (
    <g {...line}>
      <path d="M0 22V-12" stroke={COLORS.dark} strokeWidth="3" />
      <path d={leafPath} fill={fill} transform="translate(1 6)" />
      <path d={leafPath} fill={fill} transform="translate(-1 -2) scale(-1 1)" />
      <path d={leafPath} fill={fill} transform="translate(0 -11) rotate(-60)" />
      {fruit && <g fill={COLORS.yellow}><circle cx="-7" cy="10" r="4" /><circle cx="6" cy="-4" r="4" /></g>}
      {spots && <g fill={COLORS.brown} stroke="none"><circle cx="12" cy="2" r="2.5" /><circle cx="-12" cy="-6" r="2.5" /><circle cx="6" cy="-20" r="2" /></g>}
      {holes && <g fill={COLORS.cream}><circle cx="14" cy="1" r="3" /><circle cx="-13" cy="-6" r="3" /></g>}
    </g>
  );
}

function Weed({ kind = 'broad', c }) {
  const fill = color(c, 'dark');
  if (kind === 'grass') return <g {...open} stroke={fill} strokeWidth="3"><path d="M0 18Q-4 -2 -16 -12M0 18Q0 -6 2 -20M0 18Q5 0 17 -10M0 18Q-2 6 -8 2" /></g>;
  if (kind === 'sedge') {
    return (
      <g>
        <path d="M0 18V-8" {...open} stroke={fill} strokeWidth="3.5" />
        <path d="M0 18Q-10 6 -16 6M0 18Q10 4 16 6" {...open} stroke={fill} strokeWidth="2.5" />
        <path d="M0 -8L-12 -16M0 -8L0 -22M0 -8L12 -16M0 -8L-8 -4M0 -8L9 -4" {...open} stroke={COLORS.brown} strokeWidth="2.5" />
      </g>
    );
  }
  return (
    <g {...line} fill={fill}>
      <path d="M0 18V-6" fill="none" stroke={fill} strokeWidth="3" />
      <ellipse cx="-10" cy="6" rx="10" ry="6" transform="rotate(20 -10 6)" />
      <ellipse cx="10" cy="0" rx="10" ry="6" transform="rotate(-25 10 0)" />
      <ellipse cx="0" cy="-11" rx="7" ry="9" />
    </g>
  );
}

const legs = <path d="M-8 -4L-16 -10M-9 3L-18 3M-7 9L-14 16M8 -4L16 -10M9 3L18 3M7 9L14 16" {...open} />;

const SHAPES = {
  leaf: Leaf,
  plant: Plant,
  weed: Weed,
  soil: ({ w = 320, h = 34 }) => <rect x={-w / 2} y={-h / 2} width={w} height={h} rx="8" fill={COLORS.soil} {...line} />,
  water: ({ w = 320, h = 24 }) => <g><rect x={-w / 2} y={-h / 2} width={w} height={h} rx="8" fill={COLORS.blue} opacity="0.75" /><path d={`M${-w / 2 + 10} ${-h / 4}q8 -5 16 0t16 0t16 0`} {...open} stroke={COLORS.white} /></g>,
  root: () => <path d="M0 -12V12M0 -4Q-8 2 -12 12M0 2Q8 6 12 14" {...open} stroke={COLORS.brown} strokeWidth="3" />,
  sun: () => <g {...line}><circle r="12" fill={COLORS.yellow} /><path d="M0 -19V-15M0 15V19M-19 0H-15M15 0H19M-13 -13L-10 -10M10 10L13 13M13 -13L10 -10M-10 10L-13 13" /></g>,
  cloud: () => <path d="M-20 8C-30 8 -30 -6 -18 -6C-16 -18 4 -20 8 -8C20 -12 30 8 16 8Z" fill={COLORS.sky} {...line} />,
  drop: () => <path d="M0 -10C6 -2 7 2 7 4A7 7 0 0 1 -7 4C-7 2 -6 -2 0 -10Z" fill={COLORS.blue} {...line} />,
  wind: () => <path d="M-22 -8H10C18 -8 18 -18 10 -17M-18 0H20C28 0 28 10 20 9M-22 8H4" {...open} stroke={COLORS.blue} strokeWidth="2.5" />,
  thermometer: () => <g {...line}><rect x="-5" y="-22" width="10" height="32" rx="5" fill={COLORS.white} /><circle cy="12" r="9" fill={COLORS.red} /><path d="M0 10V-10" stroke={COLORS.red} strokeWidth="4" /></g>,
  seed: ({ c }) => <ellipse rx="5" ry="3.5" fill={color(c, 'brown')} {...line} />,
  spore: ({ c }) => <circle r="4" fill={color(c, 'purple')} {...line} />,
  egg: () => <g {...line} fill={COLORS.cream}><ellipse cx="-6" cy="2" rx="5" ry="6" /><ellipse cx="5" cy="3" rx="5" ry="6" /><ellipse cx="0" cy="-6" rx="5" ry="6" /></g>,
  caterpillar: ({ c }) => <g {...line} fill={color(c, 'green')}><circle cx="-14" cy="2" r="6" /><circle cx="-5" r="7" /><circle cx="5" cy="1" r="7" /><circle cx="15" cy="-3" r="8" /><circle cx="17" cy="-5" r="1.6" fill={INK} /><path d="M17 -10L20 -17M12 -10L11 -17" /></g>,
  pupa: () => <g {...line}><ellipse rx="8" ry="15" fill={COLORS.brown} transform="rotate(35)" /><path d="M-7 -2L4 -9M-4 4L8 -3M-1 10L9 5" fill="none" /></g>,
  moth: ({ c }) => <g {...line} fill={color(c, 'gray')}><path d="M0 -4C-14 -20 -28 -8 -18 2C-24 10 -10 18 0 6Z" /><path d="M0 -4C14 -20 28 -8 18 2C24 10 10 18 0 6Z" /><ellipse cy="2" rx="3.5" ry="11" fill={COLORS.brown} /><path d="M-1 -9L-7 -17M1 -9L7 -17" fill="none" /></g>,
  hopper: ({ c, wings }) => <g {...line} fill={color(c, 'green')}><ellipse rx="15" ry="8" /><circle cx="15" cy="-3" r="6" /><circle cx="17" cy="-4" r="1.5" fill={INK} /><path d="M-6 6L-14 -4L-20 14M4 7L8 15M11 5L16 14M18 -8L26 -17" fill="none" />{wings && <path d="M-16 -4Q-4 -17 10 -7Q-4 -3 -16 -4Z" fill={COLORS.sky} />}</g>,
  beetle: ({ c }) => <g {...line}>{legs}<circle cy="-11" r="6" fill={INK} /><ellipse cy="3" rx="10" ry="12" fill={color(c, 'brown')} /><path d="M0 -9V15M-3 -16L-8 -21M3 -16L8 -21" fill="none" /></g>,
  ladybug: () => <g {...line}>{legs}<circle cy="-10" r="6" fill={INK} /><ellipse cy="3" rx="11" ry="12" fill={COLORS.red} /><path d="M0 -9V15" fill="none" /><g fill={INK}><circle cx="-5" cy="0" r="2" /><circle cx="5" cy="0" r="2" /><circle cx="-4" cy="8" r="2" /><circle cx="4" cy="8" r="2" /></g></g>,
  wasp: () => <g {...line}><ellipse cx="-4" cy="-10" rx="9" ry="6" fill={COLORS.sky} transform="rotate(-25 -4 -10)" /><ellipse cx="6" cy="-10" rx="9" ry="6" fill={COLORS.sky} transform="rotate(25 6 -10)" /><ellipse cx="-9" cy="-6" rx="6" ry="3.5" fill={COLORS.sky} /><ellipse cx="11" cy="-6" rx="6" ry="3.5" fill={COLORS.sky} /><ellipse cx="-8" cy="2" rx="10" ry="6" fill={COLORS.yellow} /><circle cx="6" cy="0" r="5" fill={INK} /><circle cx="14" cy="-2" r="5" fill={COLORS.yellow} /><path d="M-18 3L-24 5M-9 -4V8M-3 -3V7" fill="none" /></g>,
  // An insect seen from above: head (antennae), thorax (6 legs), abdomen.
  insect: () => <g {...line}><path d="M-4 -26L-12 -36M4 -26L12 -36M-7 -8L-20 -16L-25 -12M-8 -2L-22 -1L-27 5M-7 4L-19 14L-21 21M7 -8L20 -16L25 -12M8 -2L22 -1L27 5M7 4L19 14L21 21" fill="none" /><ellipse cy="20" rx="10" ry="15" fill={COLORS.brown} /><ellipse cy="-4" rx="8" ry="10" fill={COLORS.orange} /><circle cy="-21" r="7" fill={COLORS.brown} /></g>,
  // A mite: one oval body, 8 legs, no antennae.
  mite: () => <g {...line}><path d="M-9 -7L-20 -16M-11 -1L-24 -4M-11 5L-23 10M-8 11L-16 22M9 -7L20 -16M11 -1L24 -4M11 5L23 10M8 11L16 22" fill="none" /><ellipse cy="2" rx="12" ry="15" fill={COLORS.red} /></g>,
  // An earwig: long body with pincers at the tail.
  earwig: () => <g {...line}><path d="M-4 -18L-12 -26M4 -18L12 -26M-5 -6L-15 -10M-5 0L-16 0M-5 6L-14 11M5 -6L15 -10M5 0L16 0M5 6L14 11" fill="none" /><ellipse cy="4" rx="6" ry="16" fill={COLORS.brown} /><circle cy="-15" r="5" fill={COLORS.brown} /><path d="M-3 19Q-11 26 -3 32M3 19Q11 26 3 32" fill="none" strokeWidth="2.6" /></g>,
  // Stem cross sections: hollow and round, or solid with three sides.
  hollow: () => <g {...line}><circle r="14" fill={COLORS.light} /><circle r="7" fill={COLORS.white} /></g>,
  triangle: () => <path d="M0 -16L15 11H-15Z" fill={COLORS.green} {...line} />,
  // A true fly: one pair of wings.
  fly: () => <g {...line}><ellipse cx="-13" cy="-3" rx="13" ry="6" fill={COLORS.sky} transform="rotate(25 -13 -3)" /><ellipse cx="13" cy="-3" rx="13" ry="6" fill={COLORS.sky} transform="rotate(-25 13 -3)" /><ellipse cy="4" rx="6" ry="11" fill={COLORS.gray} /><circle cy="-10" r="5" fill={COLORS.red} /></g>,
  spider: () => <g {...line}><path d="M-5 -4L-17 -14M-6 0L-20 -2M-6 4L-19 12M-4 6L-11 18M5 -4L17 -14M6 0L20 -2M6 4L19 12M4 6L11 18" fill="none" /><ellipse cy="5" rx="8" ry="9" fill={COLORS.gray} /><circle cy="-6" r="5" fill={COLORS.gray} /></g>,
  snail: () => <g {...line}><path d="M-20 12H16C22 12 22 -2 18 -4L14 6H-12Z" fill={COLORS.cream} /><circle cx="-4" cy="0" r="12" fill={COLORS.orange} /><path d="M-4 0a3 3 0 1 1 4 3a7 7 0 1 1 -8 -8M16 -3L14 -12M19 -3L23 -11" fill="none" /></g>,
  rat: () => <g {...line}><path d="M-16 8Q-30 8 -28 -4" fill="none" /><ellipse cx="-2" cy="4" rx="16" ry="10" fill={COLORS.gray} /><path d="M10 -3Q24 0 24 8L12 11Z" fill={COLORS.gray} /><circle cx="11" cy="-4" r="4" fill={COLORS.cream} /><circle cx="17" cy="3" r="1.5" fill={INK} /></g>,
  bird: ({ c }) => <g {...line}><ellipse rx="13" ry="9" fill={color(c, 'orange')} /><circle cx="12" cy="-7" r="6.5" fill={color(c, 'orange')} /><path d="M17 -8L25 -5L17 -3Z" fill={COLORS.yellow} /><path d="M-4 -3Q4 -2 -2 6Q-10 4 -12 -3Z" fill={COLORS.brown} /><path d="M-12 -2L-22 -8L-20 3Z" fill={color(c, 'orange')} /><circle cx="13" cy="-8" r="1.4" fill={INK} /></g>,
  fungus: () => <g {...line}><path d="M-3 12V0H3V12Z" fill={COLORS.cream} /><path d="M-12 1C-12 -14 12 -14 12 1Z" fill={COLORS.purple} /></g>,
  bacteria: () => <g {...line} fill={COLORS.orange}><rect x="-12" y="-6" width="20" height="11" rx="5.5" transform="rotate(-18)" /><path d="M8 -6q6 -6 12 0" fill="none" /></g>,
  virus: () => <g {...line}><path d="M0 -13V13M-13 0H13M-9 -9L9 9M9 -9L-9 9" fill="none" /><circle r="8" fill={COLORS.red} /></g>,
  nematode: () => <path d="M-18 6C-10 -10 -2 16 6 0S16 -6 18 -2" {...open} stroke={COLORS.brown} strokeWidth="4.5" />,
  person: ({ c }) => <g {...line}><circle cy="-13" r="8" fill={COLORS.cream} /><path d="M-13 -17Q0 -30 13 -17Z" fill={COLORS.yellow} /><path d="M-11 20V4C-11 -8 11 -8 11 4V20Z" fill={color(c, 'blue')} /></g>,
  house: () => <g {...line}><rect x="-14" y="-4" width="28" height="20" fill={COLORS.cream} /><path d="M-19 -3L0 -19L19 -3Z" fill={COLORS.red} /><rect x="-4" y="5" width="8" height="11" fill={COLORS.brown} /></g>,
  tractor: () => <g {...line}><path d="M-18 4V-8H-2V-18H10L14 -8H20V6H-18Z" fill={COLORS.green} /><circle cx="-10" cy="9" r="10" fill={COLORS.gray} /><circle cx="14" cy="11" r="7" fill={COLORS.gray} /></g>,
  sack: ({ c }) => <path d="M-12 16C-18 0 -10 -8 -5 -9L-8 -16H8L5 -9C10 -8 18 0 12 16Z" fill={color(c, 'cream')} {...line} />,
  bowl: () => <g {...line}><path d="M-18 -2C-12 -16 12 -16 18 -2Z" fill={COLORS.white} /><path d="M-20 -2H20C18 10 8 15 0 15S-18 10 -20 -2Z" fill={COLORS.orange} /></g>,
  coin: () => <g {...line}><circle r="10" fill={COLORS.yellow} /><circle r="5.5" fill="none" /></g>,
  sprayer: () => <g {...line}><rect x="-10" y="-6" width="14" height="22" rx="4" fill={COLORS.blue} /><path d="M-3 -6V-14H8" fill="none" /><g fill={COLORS.blue} stroke="none"><circle cx="13" cy="-17" r="2" /><circle cx="17" cy="-12" r="2" /><circle cx="20" cy="-19" r="2" /></g></g>,
  glass: () => <g {...line}><circle cx="-3" cy="-3" r="12" fill={COLORS.sky} opacity="0.85" /><path d="M6 6L17 17" strokeWidth="5" /></g>,
  book: () => <g {...line}><path d="M0 -10C-6 -15 -16 -14 -18 -11V12C-12 9 -5 10 0 14C5 10 12 9 18 12V-11C16 -14 6 -15 0 -10Z" fill={COLORS.cream} /><path d="M0 -10V14" /></g>,
  calendar: () => <g {...line}><rect x="-16" y="-14" width="32" height="30" rx="4" fill={COLORS.white} /><path d="M-16 -5H16M-8 -18V-10M8 -18V-10" /><g fill={COLORS.green} stroke="none"><rect x="-10" y="0" width="6" height="5" /><rect x="3" y="7" width="6" height="5" /></g></g>,
  shield: ({ c }) => <path d="M0 -18L16 -11C16 4 10 13 0 19C-10 13 -16 4 -16 -11Z" fill={color(c, 'light')} {...line} />,
  check: () => <g><circle r="10" fill={COLORS.dark} /><path d="M-5 0L-1.5 4L5.5 -3.5" {...open} stroke={COLORS.white} strokeWidth="3" /></g>,
  cross: () => <g><circle r="10" fill={COLORS.red} /><path d="M-4 -4L4 4M4 -4L-4 4" {...open} stroke={COLORS.white} strokeWidth="3" /></g>,
  alert: () => <g {...line}><path d="M0 -13L13 10H-13Z" fill={COLORS.yellow} /><path d="M0 -5V2M0 6V6.5" strokeWidth="2.6" /></g>,
  globe: () => <g {...line}><circle r="18" fill={COLORS.blue} /><path d="M-10 -12C-2 -14 2 -6 -4 -3S-12 4 -16 -1ZM4 2C10 -2 17 2 14 8S4 16 2 10Z" fill={COLORS.green} /></g>,
  arrow: ({ len = 40, a = 0, c }) => <g transform={`rotate(${a})`} {...open} stroke={color(c, 'dark')} strokeWidth="3"><path d={`M${-len / 2} 0H${len / 2}M${len / 2 - 7} -6L${len / 2} 0L${len / 2 - 7} 6`} /></g>,
  cycle: ({ r = 60 }) => <g {...open} stroke={COLORS.gray} strokeDasharray="6 7"><circle r={r} /></g>,
  box: ({ w = 80, h = 34, c }) => <rect x={-w / 2} y={-h / 2} width={w} height={h} rx="10" fill={color(c, 'white')} {...line} />,
  bar: ({ w = 26, h = 40, c }) => <rect x={-w / 2} y={-h} width={w} height={h} rx="4" fill={color(c, 'green')} {...line} />,
  // Words: t may hold "|" to start a new line.
  text: ({ t = '', size = 13, c, bold }) => (
    <text textAnchor="middle" fontSize={size} fontWeight={bold ? 700 : 600} fill={c ? color(c, 'dark') : INK}>
      {t.split('|').map((part, i) => <tspan key={i} x="0" dy={i ? size + 2 : 0}>{part}</tspan>)}
    </text>
  ),
};

export const SHAPE_NAMES = Object.freeze(Object.keys(SHAPES));

export function Shape({ name, ...props }) {
  const Draw = SHAPES[name];
  return Draw ? <Draw {...props} /> : null;
}
