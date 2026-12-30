import { useEffect, useId, useState } from 'react';
import Icon from '../../common/Icon.jsx';
import { SpeakerIcon } from '../sound/MissionSound.jsx';
import { useCompactLayout, useShortLandscape } from './labelHooks.js';

/**
 * Shared pieces of the labelling activities (the photo labelling engine and
 * the Module 4 drag-and-drop missions): the cartoon backdrop, the icon strip
 * (sound, full screen), the round-end celebration and the stage dialog.
 */

/** A flat cartoon field behind the stage (sky, sun, clouds, hills); original art. */
export function CartoonBackdrop() {
  return (
    <svg className="lab-backdrop" viewBox="0 0 1200 800" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
      <rect width="1200" height="800" fill="#dff2fb" />
      <circle cx="1040" cy="120" r="58" fill="#ffe38a" />
      <circle cx="1040" cy="120" r="80" fill="#ffe38a" opacity="0.25" />
      <g fill="#fff" opacity="0.95">
        <ellipse cx="190" cy="130" rx="70" ry="26" />
        <ellipse cx="240" cy="112" rx="46" ry="30" />
        <ellipse cx="150" cy="118" rx="38" ry="22" />
        <ellipse cx="700" cy="90" rx="58" ry="20" />
        <ellipse cx="742" cy="76" rx="36" ry="24" />
      </g>
      <path d="M0 610 Q200 520 420 590 T860 570 T1200 560 V800 H0 Z" fill="#c8e7b0" />
      <path d="M0 680 Q260 610 520 670 T1000 650 T1200 660 V800 H0 Z" fill="#a9d88d" />
      <path d="M0 740 Q300 700 640 735 T1200 728 V800 H0 Z" fill="#8cc873" />
      <g stroke="#6fae58" strokeWidth="5" strokeLinecap="round" fill="none">
        <path d="M120 742 l-8 -22 M120 742 l0 -26 M120 742 l9 -21" />
        <path d="M470 730 l-8 -20 M470 730 l0 -24 M470 730 l9 -19" />
        <path d="M900 738 l-8 -22 M900 738 l0 -26 M900 738 l9 -21" />
        <path d="M1110 724 l-7 -18 M1110 724 l0 -22 M1110 724 l8 -17" />
      </g>
    </svg>
  );
}

/** The narrow green strip at the bottom right: sound on/off and full screen. */
export function IconStrip({ sound, full }) {
  return (
    <div className="lab-strip" role="group" aria-label="Game settings">
      <button type="button" className="lab-strip__btn" onClick={() => sound.setMuted?.(!sound.muted)} aria-pressed={!sound.muted} aria-label={sound.muted ? 'Turn sound on' : 'Turn sound off'} title={sound.muted ? 'Sound off' : 'Sound on'}>
        <SpeakerIcon muted={sound.muted} />
      </button>
      <button type="button" className="lab-strip__btn" onClick={full.toggle} aria-pressed={full.active} aria-label={full.active ? 'Exit full screen' : 'Full screen'} title="Full screen">
        <Icon name={full.active ? 'collapse' : 'expand'} size={18} />
      </button>
    </div>
  );
}

export function StarRow({ stars, label }) {
  return (
    <span className="lab-stars" role="img" aria-label={label ?? `${stars} of 3 stars`}>
      {[0, 1, 2].map((i) => <Icon key={i} name="star" size={18} className={i < stars ? 'is-on' : ''} />)}
    </span>
  );
}

/** A happy burst over the stage after a perfect round: confetti and a smiling sun. Fades by itself. */
export function Celebration({ text = 'Well done!' }) {
  return (
    <div className="lab-celebrate" aria-hidden="true">
      <div className="lab-confetti">
        {Array.from({ length: 22 }, (_, i) => <span key={i} style={{ '--x': `${(i * 47) % 100}%`, '--d': `${(i % 7) * 60}ms`, '--r': `${(i % 5) * 70 - 140}deg` }} />)}
      </div>
      <div className="lab-celebrate__bubble">
        <svg viewBox="0 0 64 64" width="56" height="56">
          <g stroke="#f2a81d" strokeWidth="4" strokeLinecap="round">
            {Array.from({ length: 8 }, (_, i) => {
              const a = (i * Math.PI) / 4;
              return <line key={i} x1={32 + Math.cos(a) * 24} y1={32 + Math.sin(a) * 24} x2={32 + Math.cos(a) * 30} y2={32 + Math.sin(a) * 30} />;
            })}
          </g>
          <circle cx="32" cy="32" r="19" fill="#ffd54a" stroke="#f2a81d" strokeWidth="2" />
          <circle cx="25" cy="29" r="2.6" fill="#3b2a10" />
          <circle cx="39" cy="29" r="2.6" fill="#3b2a10" />
          <path d="M23 36 Q32 45 41 36" fill="none" stroke="#3b2a10" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="21" cy="36" r="2.4" fill="#ff9d7a" opacity="0.7" />
          <circle cx="43" cy="36" r="2.4" fill="#ff9d7a" opacity="0.7" />
        </svg>
        <strong>{text}</strong>
      </div>
    </div>
  );
}

/**
 * The level description, always readable in full: a card under the title on
 * laptops and tablets; on phones a "Read more" button that opens the same card
 * over the stage, so the picture keeps its place. Escape or "Show less" closes it.
 */
export function RoundIntro({ text, startOpen = false, mark }) {
  const compact = useCompactLayout();
  const short = useShortLandscape();
  const id = useId();
  const [open, setOpen] = useState(startOpen);
  const folded = compact || short;
  useEffect(() => {
    if (!open) return undefined;
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [open]);
  if (!folded) return <p className="lab-top__intro"><Icon name="info" size={16} /> <span {...mark}>{text}</span></p>;
  return (
    <>
      <button type="button" className="lab-top__more" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>{open ? 'Show less' : 'Read more'}</button>
      {open && <p id={id} className="lab-top__intro is-over"><Icon name="info" size={18} /> <span {...mark}>{text}</span></p>}
    </>
  );
}

/** A small card over the stage (facts, clues); Escape or the close button closes it. */
export function StageDialog({ title, icon = 'lightbulb', onClose, children }) {
  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);
  return (
    <div className="lab-dialog" role="dialog" aria-modal="true" aria-label={title} onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="lab-dialog__card">
        <header>
          <h4><Icon name={icon} size={18} /> {title}</h4>
          <button type="button" className="lab-dialog__close" onClick={onClose} aria-label="Close" autoFocus><Icon name="x" size={18} /></button>
        </header>
        <div className="lab-dialog__body">{children}</div>
      </div>
    </div>
  );
}
