import Icon from '../../common/Icon.jsx';
import { useImageOverride } from './useImageOverride.js';

/*
 * Decision cards, in the style of a collectible card: a thick black outline,
 * a coloured frame per kind of action, a curved window with an illustration
 * of the action, a yellow title tab in a bold condensed font and a white
 * panel with the description. The window can show an image file instead of
 * the drawing: frontend/public/images/cards/module-1/{icon}.webp (or .png).
 */
const FRAMES = {
  grow: { frame: '#f08a3a', sky: '#ffe0b8', ground: '#f6b26b' },
  protect: { frame: '#2f9c55', sky: '#d7f2dc', ground: '#8fd08f' },
  risk: { frame: '#e0574a', sky: '#ffd9d2', ground: '#f0a493' },
  trade: { frame: '#3b8fd4', sky: '#d6ebfb', ground: '#9cc8ec' },
  people: { frame: '#8a5cc8', sky: '#e8dcfa', ground: '#c3a8ea' },
};
const KIND = {
  tractor: 'grow', basket: 'grow', sprout: 'grow',
  shield: 'protect', spray: 'protect', search: 'protect', check: 'protect', sun: 'protect', eye: 'protect',
  ban: 'risk', x: 'risk', 'eye-off': 'risk', clock: 'risk', layers: 'risk', axe: 'risk',
  coins: 'trade', ship: 'trade', calculator: 'trade',
  users: 'people', microscope: 'people', bug: 'people', flask: 'people', help: 'people', hand: 'people',
};
const ORDER = ['protect', 'grow', 'trade', 'people', 'risk'];

/** Frames for a hand of cards: by kind of action, never the same colour twice in one hand. */
export function framesFor(choices) {
  const used = new Set();
  return choices.map((c) => {
    let kind = KIND[c.icon] ?? 'people';
    if (used.has(kind)) kind = ORDER.find((k) => !used.has(k)) ?? kind;
    used.add(kind);
    return FRAMES[kind];
  });
}

/** Small decorations that make the window a tiny scene of the action. */
function Decor({ icon }) {
  if (icon === 'spray') return <g fill="#7ac6ef">{[0, 1, 2, 3].map((i) => <circle key={i} cx={130 + i * 12} cy={40 + (i % 2) * 10} r="4" />)}</g>;
  if (icon === 'coins' || icon === 'calculator') return <g fill="#f3c84b" stroke="#2a1f17" strokeWidth="2">{[0, 1, 2].map((i) => <ellipse key={i} cx="150" cy={86 - i * 8} rx="16" ry="6" />)}</g>;
  if (icon === 'ship') return <path d="M0 96 q25 -10 50 0 t50 0 t50 0 t50 0 V120 H0 z" fill="#5aa9dc" />;
  if (icon === 'sun') return <circle cx="160" cy="28" r="14" fill="#ffd24a" />;
  if (icon === 'bug' || icon === 'search') return <g><ellipse cx="156" cy="88" rx="9" ry="6" fill="#8a6a3e" stroke="#2a1f17" strokeWidth="2" /></g>;
  if (icon === 'sprout' || icon === 'tractor' || icon === 'shield' || icon === 'check') {
    return <g stroke="#3d7a2a" strokeWidth="4" strokeLinecap="round">{[30, 60, 150, 172].map((x) => <path key={x} d={`M${x} 104 q-4 -14 -10 -18 M${x} 104 q4 -16 10 -18`} fill="none" />)}</g>;
  }
  return null;
}

function Window({ icon, palette }) {
  const image = useImageOverride([`/images/cards/module-1/${icon}`]);
  return (
    <div className="dc__window" style={{ '--sky': palette.sky }}>
      {image ? (
        <img src={image} alt="" draggable={false} />
      ) : (
        <>
          <svg className="dc__scene" viewBox="0 0 200 120" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
            <ellipse cx="40" cy="26" rx="22" ry="8" fill="#fff" opacity="0.8" />
            <path d="M0 96 Q60 70 110 92 T200 84 V120 H0 Z" fill={palette.ground} />
            <Decor icon={icon} />
          </svg>
          <span className="dc__icon" style={{ background: palette.frame }}><Icon name={icon || 'sprout'} size={34} strokeWidth={2.4} /></span>
        </>
      )}
    </div>
  );
}

/** The face of a decision card. */
export function CardFace({ choice, palette, number, ed = () => undefined, at = '' }) {
  return (
    <div className="dc__face" style={{ '--frame': palette.frame }}>
      <span className="dc__num" aria-hidden="true">{number}</span>
      <Window icon={choice.icon} palette={palette} />
      <div className="dc__tab"><span {...ed(`${at}.title`)}>{choice.title}</span></div>
      <p className="dc__text"><span {...ed(`${at}.description`)}>{choice.description}</span></p>
    </div>
  );
}

/** The back of every card: the AgriCore sprout on a shield. */
export function CardBack() {
  return (
    <div className="dc__back" aria-hidden="true">
      <svg viewBox="0 0 100 120" className="dc__emblem">
        <path d="M50 6 L90 20 V58 Q90 92 50 112 Q10 92 10 58 V20 Z" fill="#2f9c55" stroke="#f3c84b" strokeWidth="6" strokeLinejoin="round" />
        <path d="M50 92 V54" stroke="#fff" strokeWidth="7" strokeLinecap="round" />
        <path d="M50 62 q-26 -2 -28 -26 q24 0 28 26 z M50 56 q24 -4 26 -28 q-22 2 -26 28 z" fill="#fff" />
      </svg>
    </div>
  );
}
