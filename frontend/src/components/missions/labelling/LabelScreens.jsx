import { useEffect } from 'react';
import Icon from '../../common/Icon.jsx';
import { SpeakerIcon } from '../sound/MissionSound.jsx';

/**
 * Shared pieces of the labelling activities (the photo labelling engine and
 * the Module 4 drag-and-drop missions): the title screen, the how-to-play
 * card, the icon strip (sound, full screen), the round-end celebration, and
 * the hooks that size the stage to the screen.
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

export function TitleScreen({ name, subtitle = 'Labelling Activity', meta, onGo }) {
  return (
    <section className="lab-screen" aria-labelledby="lab-title-name">
      <div className="lab-titlecard anim-scale-in">
        <span className="lab-titlecard__badge" aria-hidden="true"><Icon name="leaf" size={34} /></span>
        <h2 id="lab-title-name">{name}</h2>
        <p className="lab-ribbon"><span>{subtitle}</span></p>
        {meta && <p className="lab-titlecard__meta">{meta}</p>}
        <button type="button" className="lab-big-btn" onClick={onGo}>Let's go!</button>
      </div>
    </section>
  );
}

export function HowToCard({ lines = [], onPlay, skip, setSkip }) {
  return (
    <section className="lab-screen" aria-labelledby="lab-howto-title">
      <div className="lab-howto anim-scale-in" role="dialog" aria-modal="false" aria-labelledby="lab-howto-title">
        <h2 id="lab-howto-title">How to play</h2>
        <div className="lab-howto__demo" aria-hidden="true">
          <span className="lab-howto__card">Label</span>
          <svg viewBox="0 0 80 30" width="80" height="30"><path d="M4 22 Q40 -6 70 16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeDasharray="5 5" /><path d="M64 9 L72 17 L62 20" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
          <span className="lab-howto__box" />
        </div>
        <p className="lab-howto__lead">Drag and drop the labels into the correct place on the image!</p>
        {lines.length > 0 && (
          <ul>
            {lines.map((line) => <li key={line}>{line}</li>)}
          </ul>
        )}
        <button type="button" className="lab-big-btn" onClick={onPlay}><Icon name="play" size={20} /> Play</button>
        <label className="lab-howto__skip">
          <input type="checkbox" checked={skip} onChange={(e) => setSkip(e.target.checked)} />
          <span>Don't show again</span>
        </label>
      </div>
    </section>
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
