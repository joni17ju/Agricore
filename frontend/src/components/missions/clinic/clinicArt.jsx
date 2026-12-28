/*
 * Plant Clinic pictures. Every plant and leaf the student sees is a real
 * photograph (Unit 2, docs/plant-clinic-photos.md): nothing here draws a
 * plant or a leaf. Drawn parts are UI only: the greenhouse glass, the pots
 * and the microscope's round field. When a photo is missing or cannot load,
 * a neutral gray box says "Photo not available" (and the console warns).
 *
 *   Greenhouse        the sunny glasshouse behind the shelves (UI, no plants)
 *   PottedPlant       a real plant cut-out photo standing in a pot
 *   PlantThumb        the small square journal photo of a plant
 *   LeafPhoto         a leaf photo, with optional review marks over it
 *   ViewPhoto         a tool's photo (Stem and roots)
 *   PhotoMissing      the gray "Photo not available" box
 *   MicroscopeView    what the microscope shows (microbes, not plants)
 */
import { memo, useEffect, useId, useState } from 'react';
import PhotoInfo from '../../common/PhotoInfo.jsx';
import { needsCredit } from '../../../utils/photoCredit.js';

export const INK = '#2f3a2a';
const range = (n) => Array.from({ length: n }, (_, i) => i);
const rnd = (i, salt = 1) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};
const S = { stroke: INK, strokeWidth: 3, strokeLinejoin: 'round', strokeLinecap: 'round' };

/** Say once per file in the console that a photo could not be shown. */
const warned = new Set();
export function warnPhoto(src, why = 'could not load') {
  const key = `${src}|${why}`;
  if (warned.has(key)) return;
  warned.add(key);
  console.warn(`Plant Clinic: photo ${src || '(none)'} ${why}; showing "Photo not available".`);
}

/** Load an image and report 'loading' | 'ok' | 'failed' for that source. */
export function usePhotoState(src) {
  const [shot, setShot] = useState({ src: null, state: 'loading' });
  useEffect(() => {
    if (!src) return undefined;
    let live = true;
    const img = new Image();
    img.onload = () => live && setShot({ src, state: 'ok' });
    img.onerror = () => {
      if (!live) return;
      warnPhoto(src);
      setShot({ src, state: 'failed' });
    };
    img.src = src;
    return () => {
      live = false;
    };
  }, [src]);
  if (!src) return 'missing';
  return shot.src === src ? shot.state : 'loading';
}

/* ── The greenhouse (UI only: sky, hills through the glass, light, frame, dust) ── */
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
      <path d="M0 300 Q200 230 420 290 T820 270 T1200 280 V420 H0 Z" fill="#a9df8f" />
      <path d="M0 330 Q260 290 520 325 T1200 315 V420 H0 Z" fill="#8fd174" />
      {range(4).map((i) => <path key={i} className="pc-beam" style={{ '--d': `${i * 1.3}s` }} d={`M${180 + i * 260} 0 L${260 + i * 260} 0 L${120 + i * 260} 420 L${40 + i * 260} 420 Z`} fill="#fffbd6" opacity="0.35" />)}
      {range(7).map((i) => <line key={`v${i}`} x1={i * 200} y1="0" x2={i * 200} y2="420" stroke="#f7fffb" strokeWidth="10" />)}
      <line x1="0" y1="140" x2="1200" y2="140" stroke="#f7fffb" strokeWidth="8" />
      <path d="M0 0 H1200" stroke="#f7fffb" strokeWidth="16" />
      {range(7).map((i) => <line key={`vv${i}`} x1={i * 200} y1="0" x2={i * 200} y2="420" stroke="#cfe8de" strokeWidth="3" />)}
      {range(14).map((i) => <circle key={`m${i}`} className="pc-mote" style={{ '--d': `${(i % 7) * 1.1}s`, '--x': `${(rnd(i) - 0.5) * 60}px` }} cx={100 + rnd(i, 2) * 1000} cy={80 + rnd(i, 3) * 260} r={2 + rnd(i, 4) * 2.5} fill="#fff8d0" opacity="0.8" />)}
    </svg>
  );
});

/** The gray box shown instead of any plant picture that is missing or cannot load. */
export function PhotoMissing({ className = '' }) {
  return (
    <div className={`pc-photo-missing ${className}`} role="img" aria-label="Photo not available">
      <span>Photo not available</span>
    </div>
  );
}

/** A leaf photo (from the hand lens clue) as { src }: the clue's photo, or null. */
export const leafShot = (ph) => (ph?.src ? ph : null);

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
 * A real plant (cut-out photo) in its pot (viewBox 0 0 120 150). While the
 * photo loads the pot stands empty; with no photo, or one that cannot load,
 * a gray "Photo not available" box stands in the pot. Never a drawing.
 */
export const PottedPlant = memo(function PottedPlant({ className = '', title, photo = null, big = false }) {
  const pid = useId().replace(/:/g, '');
  const src = photo ? (big ? photo.src : photo.small || photo.src) : null;
  const state = usePhotoState(src);
  useEffect(() => {
    if (!src) warnPhoto(null, 'is missing for a plant');
  }, [src]);
  const at = src ? photoPlacement(photo) : null;
  const missing = state === 'missing' || state === 'failed';
  return (
    <svg className={`pc-plant is-photo ${missing ? 'is-missing' : ''} ${className}`} viewBox="0 0 120 150" role={title || missing ? 'img' : undefined} aria-label={missing ? `${title ? `${title}: ` : ''}Photo not available` : title} aria-hidden={title || missing ? undefined : 'true'} focusable="false">
      <ellipse cx="60" cy="144" rx="36" ry="5" fill="#000" opacity="0.12" />
      {missing ? (
        <g className="pc-plant__missing">
          <rect x="16" y="14" width="88" height="86" rx="8" fill="#d9dcd6" stroke="#b9beb4" strokeWidth="1.5" />
          <text x="60" y="52" textAnchor="middle" fontSize="12" fontWeight="700" fill="#4a5048">Photo not</text>
          <text x="60" y="67" textAnchor="middle" fontSize="12" fontWeight="700" fill="#4a5048">available</text>
        </g>
      ) : (
        <g className="pc-plant__photo">
          <defs>
            {/* A very light warm grade and a thin soft light edge, so the photo sits in the scene */}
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
      )}
      {/* The pot (UI) */}
      <path d="M32 104 H88 L82 142 H38 Z" fill="#e0794a" {...S} />
      <rect x="28" y="98" width="64" height="12" rx="4" fill="#ef8b58" {...S} />
      <path d="M36 106 Q60 112 84 106" fill="none" stroke="#6b4a2e" strokeWidth="3" opacity="0.5" />
    </svg>
  );
});

/**
 * A plant on the shelf: its real cut-out photo in a square frame, fitted whole
 * and centred, so every plant on a shelf has the same size and crop. No photo,
 * or one that cannot load: the gray box. Never a drawing.
 */
export function ShelfPhoto({ photo, alt = '', className = '' }) {
  const src = photo ? photo.small || photo.src : null;
  const state = usePhotoState(src);
  useEffect(() => {
    if (!src) warnPhoto(null, 'is missing for a plant');
  }, [src]);
  if (state === 'missing' || state === 'failed') return <PhotoMissing className={`pc-shelfphoto ${className}`} />;
  return (
    <span className={`pc-shelfphoto ${state === 'ok' ? 'is-ready' : ''} ${className}`}>
      <img src={src} width={photo.w || undefined} height={photo.h || undefined} alt={alt} loading="lazy" decoding="async" draggable="false" style={photo.flip ? { transform: 'scaleX(-1)' } : undefined} />
    </span>
  );
}

/** The small square journal photo of a plant (a crop of its own real photo). */
export function PlantThumb({ thumb, alt = '', className = '' }) {
  const state = usePhotoState(thumb?.src ?? null);
  useEffect(() => {
    if (!thumb?.src) warnPhoto(null, 'is missing for a journal thumbnail');
  }, [thumb?.src]);
  if (state === 'missing' || state === 'failed') return <PhotoMissing className={`pc-plantthumb ${className}`} />;
  return <img className={`pc-plantthumb ${state === 'ok' ? 'is-ready' : ''} ${className}`} src={thumb.src} width={thumb.w || 96} height={thumb.h || 96} alt={alt} loading="lazy" decoding="async" />;
}

/**
 * A leaf photo filling its box. review: SVG marks (viewBox 0 0 100 100) drawn
 * over the photo, for the result and review pages. No photo: the gray box.
 */
export function LeafPhoto({ photo, alt = '', review = null, className = '' }) {
  const src = photo?.src ?? null;
  const state = usePhotoState(src);
  if (state === 'missing' || state === 'failed') return <PhotoMissing className={`pc-leafphoto ${className}`} />;
  return (
    <div className={`pc-leafphoto ${state === 'ok' ? 'is-ready' : ''} ${className}`}>
      <img src={src} width={photo.w || undefined} height={photo.h || undefined} alt={alt} loading="lazy" decoding="async" />
      {review && <svg className="pc-leafphoto__marks" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">{review}</svg>}
    </div>
  );
}

/** A close-up photo from a tool (Stem and roots). Neutral box while it loads; the gray box if it cannot load. */
export function ViewPhoto({ photo, alt }) {
  const state = usePhotoState(photo?.src ?? null);
  if (state === 'missing' || state === 'failed') return <PhotoMissing className="pc-viewphoto" />;
  return (
    <div className={`pc-viewphoto ${state === 'ok' ? 'is-ready' : ''}`}>
      <img src={photo.src} width={photo.w || undefined} height={photo.h || undefined} alt={alt} decoding="async" />
    </div>
  );
}

const VIEW_NAME = { plant: 'Plant', leaf: 'Leaf', stem: 'Stem and roots', thumb: 'Journal' };
/**
 * A small (i) button for each real photo of a plant whose license asks for a
 * credit (shown only after the level, because a file title can name the
 * answer). Photos that need no credit get none.
 */
export function PhotoCredits({ credits, className = '' }) {
  const list = (credits ?? []).filter((c) => needsCredit(c.licence));
  if (!list.length) return null;
  return (
    <p className={`pc-credits ${className}`}>
      {list.map((c, i) => (
        <span key={i} className="pc-credits__item">
          <PhotoInfo author={c.author || 'unknown'} licence={c.licence} licenceUrl={c.licenceUrl} source={c.source} label={`About the ${(VIEW_NAME[c.view] ?? 'plant').toLowerCase()} photo`} />
          <span aria-hidden="true">{VIEW_NAME[c.view] ?? 'Photo'} photo</span>
        </span>
      ))}
    </p>
  );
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
