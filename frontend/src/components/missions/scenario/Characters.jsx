import { memo, useEffect } from 'react';
import { useImageOverride } from './useImageOverride.js';

/*
 * The Module 1 cast: original characters in a Filipino farming village, drawn
 * as layered SVG so their faces follow the story (neutral, happy, worried,
 * thinking, shocked) and their mouths move while they talk.
 *
 * A drawn portrait can be replaced by an image file:
 *   frontend/public/images/characters/{id}-{expression}.webp (or .png),
 * falling back to {id}.webp/.png, then to the drawing.
 */
export const CHARACTERS = {
  mila: {
    name: "Ma'am Mila",
    role: 'Agriculture technician',
    skin: '#c78b5c', skinShade: '#b07547', hair: '#2a1b12', shirt: '#2f8f4e', shirtDark: '#226b3a', hat: 'cap', capColor: '#f3c84b',
    extra: 'badge',
    voice: { freq: 520, wave: 'triangle' },
    speech: { pitch: 1.25, rate: 1 },
  },
  ramon: {
    name: 'Mang Ramon',
    role: 'Rice farmer',
    skin: '#9c6a44', skinShade: '#86573a', hair: '#4a4a4a', shirt: '#d9a441', shirtDark: '#b8862f', hat: 'salakot',
    extra: 'mustache',
    voice: { freq: 170, wave: 'triangle', lowpass: 1400 },
    speech: { pitch: 0.75, rate: 0.92 },
  },
  nena: {
    name: 'Aling Nena',
    role: 'Market vendor',
    skin: '#b97a50', skinShade: '#a26741', hair: '#1f1510', shirt: '#c2477a', shirtDark: '#9c345f', hat: 'bun',
    extra: 'earrings',
    voice: { freq: 400, wave: 'sine' },
    speech: { pitch: 1.1, rate: 1.05 },
  },
  jun: {
    name: 'Jun',
    role: 'Young farmer',
    skin: '#a8714a', skinShade: '#915f3c', hair: '#1c120c', shirt: '#3b7fc4', shirtDark: '#2d649c', hat: 'towel',
    extra: null,
    voice: { freq: 300, wave: 'square', lowpass: 1600 },
    speech: { pitch: 1, rate: 1.1 },
  },
};
export const EXPRESSIONS = ['neutral', 'happy', 'worried', 'thinking', 'shocked'];

const OUT = '#2a1f17';

function Eyes({ expression }) {
  if (expression === 'happy') {
    return (
      <g className="ch__eyes" fill="none" stroke={OUT} strokeWidth="4" strokeLinecap="round">
        <rect x="74" y="86" width="52" height="20" fill="none" stroke="none" />
        <path d="M76 94 q8 -9 16 0" />
        <path d="M108 94 q8 -9 16 0" />
      </g>
    );
  }
  const r = expression === 'shocked' ? 6 : 4.6;
  const dx = expression === 'thinking' ? 3 : 0;
  const dy = expression === 'thinking' ? -3 : 0;
  return (
    <g className="ch__eyes">
      <rect x="74" y="86" width="52" height="20" fill="none" stroke="none" />
      <ellipse cx="84" cy="95" rx={r + 3} ry={r + 3.5} fill="#fff" />
      <ellipse cx="116" cy="95" rx={r + 3} ry={r + 3.5} fill="#fff" />
      <circle cx={84 + dx} cy={96 + dy} r={r} fill={OUT} />
      <circle cx={116 + dx} cy={96 + dy} r={r} fill={OUT} />
      <circle cx={85.5 + dx} cy={94 + dy} r="1.6" fill="#fff" />
      <circle cx={117.5 + dx} cy={94 + dy} r="1.6" fill="#fff" />
    </g>
  );
}

function Brows({ expression, color }) {
  const d = {
    neutral: ['M74 80 q10 -5 20 0', 'M106 80 q10 -5 20 0'],
    happy: ['M74 78 q10 -7 20 0', 'M106 78 q10 -7 20 0'],
    worried: ['M74 78 q12 -2 20 6', 'M106 84 q8 -8 20 -6'],
    thinking: ['M74 82 q10 -2 20 2', 'M106 74 q10 -8 20 -2'],
    shocked: ['M74 72 q10 -8 20 0', 'M106 72 q10 -8 20 0'],
  }[expression] ?? ['M74 80 q10 -5 20 0', 'M106 80 q10 -5 20 0'];
  return (
    <g fill="none" stroke={color} strokeWidth="5" strokeLinecap="round">
      <path d={d[0]} />
      <path d={d[1]} />
    </g>
  );
}

/** Mouth shapes: the closed one for the expression, and an open one shown while talking. */
function Mouth({ expression }) {
  const closed = {
    neutral: <path d="M88 122 q12 8 24 0" fill="none" stroke={OUT} strokeWidth="4" strokeLinecap="round" />,
    happy: <path d="M84 118 q16 20 32 0 z" fill="#7a2a22" stroke={OUT} strokeWidth="3.5" strokeLinejoin="round" />,
    worried: <path d="M88 126 q6 -6 12 0 t12 0" fill="none" stroke={OUT} strokeWidth="4" strokeLinecap="round" />,
    thinking: <path d="M96 124 q10 -3 16 -6" fill="none" stroke={OUT} strokeWidth="4" strokeLinecap="round" />,
    shocked: <ellipse cx="100" cy="125" rx="8" ry="10" fill="#7a2a22" stroke={OUT} strokeWidth="3.5" />,
  }[expression];
  return (
    <g className="ch__mouth">
      <g className="ch__mouth-closed">{closed}</g>
      <g className="ch__mouth-open">
        <ellipse cx="100" cy="124" rx="11" ry="8" fill="#7a2a22" stroke={OUT} strokeWidth="3.5" />
        <ellipse cx="100" cy="128" rx="6" ry="3" fill="#e07a6e" />
      </g>
    </g>
  );
}

function Hair({ c }) {
  if (c.hat === 'bun') {
    return (
      <g fill={c.hair} stroke={OUT} strokeWidth="3.5">
        <circle cx="100" cy="40" r="18" />
        <path d="M54 92 q-2 -48 46 -50 q48 2 46 50 q-10 -26 -46 -28 q-36 2 -46 28 z" />
      </g>
    );
  }
  return <path d="M56 86 q0 -42 44 -44 q44 2 44 44 q-12 -22 -44 -22 q-32 0 -44 22 z" fill={c.hair} stroke={OUT} strokeWidth="3.5" />;
}

function Hat({ c }) {
  if (c.hat === 'salakot') {
    return (
      <g stroke={OUT} strokeWidth="3.5" strokeLinejoin="round">
        <path d="M30 66 L100 22 L170 66 q-70 14 -140 0 z" fill="#d8b66a" />
        <path d="M58 52 L100 26 L142 52" fill="none" stroke="#a5843f" strokeWidth="3" />
        <circle cx="100" cy="24" r="5" fill="#a5843f" />
      </g>
    );
  }
  if (c.hat === 'cap') {
    return (
      <g stroke={OUT} strokeWidth="3.5" strokeLinejoin="round">
        <path d="M58 66 q0 -30 42 -32 q42 2 42 32 z" fill={c.capColor} />
        <path d="M58 64 q-14 2 -22 10 q30 -4 46 -8 z" fill={c.capColor} />
        <circle cx="100" cy="48" r="7" fill="#2f8f4e" />
        <path d="M97 48 q3 -6 6 0" stroke="#fff" strokeWidth="2" fill="none" />
      </g>
    );
  }
  if (c.hat === 'towel') {
    return <path d="M56 70 q0 -34 44 -36 q44 2 44 36 q-44 -10 -88 0 z" fill="#f2efe6" stroke={OUT} strokeWidth="3.5" />;
  }
  return null;
}

function Body({ c }) {
  return (
    <g stroke={OUT} strokeWidth="4" strokeLinejoin="round">
      <path d="M40 280 q0 -92 60 -100 q60 8 60 100 z" fill={c.shirt} />
      <path d="M78 182 q22 18 44 0 l-4 -14 h-36 z" fill={c.skin} />
      {c.extra === 'badge' && (
        <g>
          <rect x="112" y="214" width="26" height="18" rx="4" fill="#fff" />
          <path d="M118 223 h14" stroke="#2f8f4e" strokeWidth="3" />
        </g>
      )}
      <path d="M72 280 v-56" stroke={c.shirtDark} strokeWidth="4" fill="none" />
      <path d="M128 280 v-56" stroke={c.shirtDark} strokeWidth="4" fill="none" />
    </g>
  );
}

function Head({ c, expression }) {
  return (
    <g>
      <g stroke={OUT} strokeWidth="3.5">
        <ellipse cx="54" cy="100" rx="9" ry="12" fill={c.skin} />
        <ellipse cx="146" cy="100" rx="9" ry="12" fill={c.skin} />
        <ellipse cx="100" cy="98" rx="46" ry="50" fill={c.skin} />
      </g>
      {c.extra === 'earrings' && (
        <g fill="#f3c84b" stroke={OUT} strokeWidth="2">
          <circle cx="52" cy="116" r="4" />
          <circle cx="148" cy="116" r="4" />
        </g>
      )}
      <Hair c={c} />
      <ellipse cx="72" cy="114" rx="8" ry="5" fill="#e98c7a" opacity="0.45" />
      <ellipse cx="128" cy="114" rx="8" ry="5" fill="#e98c7a" opacity="0.45" />
      <Brows expression={expression} color={c.hat === 'salakot' ? '#4a4a4a' : c.hair} />
      <Eyes expression={expression} />
      <path d="M100 100 q-4 10 2 12" fill="none" stroke={c.skinShade} strokeWidth="3" strokeLinecap="round" />
      {c.extra === 'mustache' && <path d="M84 114 q16 -8 32 0 q-16 6 -32 0 z" fill="#4a4a4a" stroke={OUT} strokeWidth="2.5" />}
      <Mouth expression={expression} />
      {expression === 'worried' && <path d="M140 70 q6 10 0 16 q-6 -6 0 -16 z" fill="#8fd0f2" stroke={OUT} strokeWidth="2" />}
      {expression === 'thinking' && <g fill="#fff" stroke={OUT} strokeWidth="2"><circle cx="160" cy="44" r="5" /><circle cx="172" cy="30" r="7" /></g>}
      <Hat c={c} />
    </g>
  );
}

/*
 * Calm, steady characters: each one blinks on its own rhythm (two blinks per
 * cycle at uneven gaps, about every 3 to 6 seconds), breathes very slightly
 * (1.5 px over 5 s, on its own inner group), and moves its mouth only while
 * it speaks. Reactions (a cheer or a worried wobble after a choice) play on
 * the wrapper around the character in the game, so no two animations ever
 * drive the same transform.
 */
const RHYTHM = { mila: { blink: '8.6s', delay: '-1.2s' }, ramon: { blink: '9.8s', delay: '-4.1s' }, nena: { blink: '7.4s', delay: '-2.6s' }, jun: { blink: '10.6s', delay: '-6.3s' } };

/** One character: the drawn portrait (or its image file), with an expression and a talking mouth. */
export const Character = memo(function Character({ id, expression = 'neutral', talking = false, className = '', label }) {
  const c = CHARACTERS[id] ?? CHARACTERS.mila;
  const image = useImageOverride([`/images/characters/${id}-${expression}`, `/images/characters/${id}`]);
  // Development only: counts mounts, so a check can prove the cast is not remounted by the typewriter or the cards.
  useEffect(() => {
    if (import.meta.env?.DEV) window.__chMounts = (window.__chMounts ?? 0) + 1;
  }, []);
  const cls = `ch ch--${id} is-${expression} ${talking ? 'is-talking' : ''} ${className}`;
  const rhythm = RHYTHM[id] ?? RHYTHM.mila;
  if (image) return <img className={`${cls} ch--image`} src={image} alt={label ?? `${c.name}, ${expression}`} draggable={false} />;
  return (
    <svg className={cls} viewBox="0 0 200 280" role="img" aria-label={label ?? `${c.name}, ${expression}`} style={{ '--blink': rhythm.blink, '--blink-delay': rhythm.delay }}>
      <g className="ch__breath">
        <g className="ch__body">
          <Body c={c} />
          <Head c={c} expression={expression} />
        </g>
      </g>
    </svg>
  );
});

/** A small round portrait for the speech bubble's name tag. */
export function CharacterBadge({ id, expression = 'neutral', talking = false }) {
  const c = CHARACTERS[id] ?? CHARACTERS.mila;
  return (
    <svg className={`ch-badge ${talking ? 'is-talking' : ''}`} viewBox="30 18 140 140" aria-hidden="true">
      <circle cx="100" cy="88" r="70" fill="#fdf6df" />
      <Head c={c} expression={expression} />
    </svg>
  );
}
