/**
 * The home page hero's three devices, each showing one real part of AgriCore,
 * built from HTML, CSS and SVG (no screenshots):
 *
 *   laptop  the student dashboard: total XP counts up once, the module ring
 *           fills once, the notification dot pulses gently;
 *   phone   the Bug Lab (Module 3) game area: the lens slides to the head, a
 *           hotspot pulses, the Field Card slot lights up, the key question
 *           unlocks and "Keyed out!" lands (a 9 s loop);
 *   tablet  the rewards moment after a mission: +25 XP floats up, the XP bar
 *           fills, the Sharp Eye badge pops in, the class rank moves up one
 *           (a 9 s loop).
 *
 * All data is made up for the demo. Motion uses transform and opacity only,
 * at most three things move at once per device, and everything stops while
 * the hero is off screen or the tab is hidden. With reduced motion each
 * device shows its final frame, still. The devices are hidden from screen
 * readers; the page gives one text alternative next to them.
 */
import { useEffect, useRef, useState } from 'react';
import Icon from '../common/Icon.jsx';
import BadgeEmblem from '../illustrations/BadgeEmblem.jsx';
import DeviceFrames from './DeviceFrames.jsx';
import './heroDevices.css';

/** Reduced motion, read straight away on the client (on the server: still). */
function prefersReducedMotion() {
  if (typeof window === 'undefined' || !window.matchMedia) return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Whether the element is on screen and the tab is visible, and the reduced-motion setting. */
function useMotion(ref) {
  const [reduced, setReduced] = useState(prefersReducedMotion);
  const [inView, setInView] = useState(false);
  const [seen, setSeen] = useState(false);
  const [pageVisible, setPageVisible] = useState(() => typeof document === 'undefined' || document.visibilityState !== 'hidden');

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const onMq = () => setReduced(mq.matches);
    mq?.addEventListener?.('change', onMq);
    const onVis = () => setPageVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', onVis);
    let io;
    if (ref.current && 'IntersectionObserver' in window) {
      io = new IntersectionObserver(([e]) => {
        setInView(e.isIntersecting);
        if (e.isIntersecting) setSeen(true);
      }, { threshold: 0.15 });
      io.observe(ref.current);
    } else {
      setInView(true);
      setSeen(true);
    }
    return () => {
      mq?.removeEventListener?.('change', onMq);
      document.removeEventListener('visibilitychange', onVis);
      io?.disconnect();
    };
  }, [ref]);

  return { active: inView && pageVisible && !reduced, reduced, seen };
}

/**
 * A looping storyboard. `durations[i]` is how long step i lasts; step 0 is
 * the quiet reset and the last step fades the scene out. Holds its place
 * while inactive. With reduced motion it stays on `still`.
 */
function useStoryboard(durations, active, reduced, still) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (reduced || !active) return undefined;
    const t = setTimeout(() => setStep((s) => (s + 1) % durations.length), durations[step]);
    return () => clearTimeout(t);
  }, [active, reduced, step, durations]);
  return reduced ? still : step;
}

/** "is-s1 is-s2 …" up to the current step, plus is-reset / is-out at the ends. */
function stepClasses(step, last) {
  if (step === 0) return 'is-reset';
  const out = [];
  for (let i = 1; i <= Math.min(step, last - 1); i++) out.push(`is-s${i}`);
  if (step === last) out.push('is-out');
  return out.join(' ');
}

// ───────── Laptop: the dashboard ─────────

const XP_STEPS = ['0', '160', '340', '530', '720', '910', '1,100', '1,280', '1,450', '1,600', '1,720', '1,810'];

function DashboardScreen() {
  return (
    <div className="hd-screen">
      <div className="hd-dash">
        <aside className="hd-dash__side">
          <p className="hd-dash__brand">
            <img src="/favicon.svg" alt="" width="20" height="20" /> AgriCore
          </p>
          <p className="hd-dash__label">Main</p>
          <p className="hd-dash__nav is-on"><Icon name="dashboard" /> Dashboard</p>
          <p className="hd-dash__nav"><Icon name="book" /> Modules</p>
          <p className="hd-dash__nav"><Icon name="target" /> Missions</p>
          <p className="hd-dash__label">Community</p>
          <p className="hd-dash__nav"><Icon name="trophy" /> Leaderboard</p>
          <p className="hd-dash__label">Account</p>
          <p className="hd-dash__nav"><Icon name="user" /> Profile</p>
          <p className="hd-dash__me"><span className="hd-avatar">S</span> <span><b>Student</b> Crop Protection I</span></p>
        </aside>

        <div className="hd-dash__main">
          <div className="hd-dash__top">
            <p className="hd-dash__crumbs">Principles of Crop Protection I <span>›</span> <b>Dashboard</b></p>
            <span className="hd-bell"><Icon name="bell" /><span className="hd-bell__dot" /></span>
            <span className="hd-pill hd-pill--dark">Lv 4</span>
            <span className="hd-pill"><Icon name="star" /> 1,810 XP</span>
          </div>

          <div className="hd-banner">
            <div className="hd-banner__text">
              <p className="hd-banner__hi">Good morning! <Icon name="sprout" /></p>
              <p>You are on a 5 day streak. Keep up the great work on Module 3.</p>
              <p className="hd-banner__level">
                <b>Level 4</b> <span className="hd-bar"><span style={{ transform: 'scaleX(0.62)' }} /></span> <b>310/500 XP</b>
              </p>
            </div>
            <div className="hd-stat">
              <span className="hd-reel"><span className="hd-reel__strip">{XP_STEPS.map((v) => <span key={v}>{v}</span>)}</span></span>
              <small>Total XP</small>
            </div>
            <div className="hd-stat">
              <strong><Icon name="flame" /> 5</strong>
              <small>Streak</small>
            </div>
          </div>

          <div className="hd-cards">
            <section className="hd-card">
              <h4><Icon name="book" /> Current Module</h4>
              <div className="hd-module">
                <span className="hd-ring">
                  <span className="hd-ring__half hd-ring__half--r"><span className="hd-ring__cover" /></span>
                  <span className="hd-ring__half hd-ring__half--l"><span className="hd-ring__cover" /></span>
                  <span className="hd-ring__hole">60%</span>
                </span>
                <div>
                  <span className="hd-chip">Bug Lab</span>
                  <p className="hd-module__title">Module 3: Agricultural Entomology</p>
                  <p className="hd-muted">3 of 5 missions completed</p>
                </div>
              </div>
              <span className="hd-btn">Resume Mission</span>
            </section>

            <section className="hd-card">
              <h4><Icon name="award" /> Achievements</h4>
              <div className="hd-badges">
                {[['TOP_GROWER', 'Top Grower'], ['SHARP_EYE', 'Sharp Eye'], ['STEADY_GROWER', 'Steady Grower']].map(([code, name]) => (
                  <span key={code} className="hd-badge-tile">
                    <BadgeEmblem badge={{ code, name }} size={48} showValue={false} />
                    <b>{name}</b>
                  </span>
                ))}
              </div>
            </section>

            <section className="hd-card">
              <h4><Icon name="trophy" /> Leaderboard</h4>
              <p className="hd-muted">Your class, overall</p>
              <ol className="hd-ranks">
                {[['Student A', '2,698'], ['Student B', '2,223'], ['You', '1,810'], ['Student D', '1,627']].map(([name, xp], i) => (
                  <li key={name} className={name === 'You' ? 'is-me' : ''}>
                    <span className={`hd-medal hd-medal--${i + 1}`}>{i + 1}</span> <span className="hd-ranks__name">{name}</span> <b>{xp} XP</b>
                  </li>
                ))}
              </ol>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}

// ───────── Phone: the Bug Lab game area ─────────

const PHOTO = '/images/entomology/module-3/thumbs/rice-bug.webp';

function BugLabScreen() {
  return (
    <div className="hd-screen">
      <div className="hd-lab">
        <div className="hd-lab__top">
          <Icon name="search" />
          <p><b>Bug Lab</b><span>Level 2: insect orders</span></p>
          <b className="hd-lab__count">3 / 6</b>
        </div>
        <div className="hd-lab__stage">
          <img className="hd-lab__photo" src={PHOTO} alt="" width="480" height="320" decoding="async" />
          <span className="hd-lab__hotspot" />
          <span className="hd-lens">
            <img className="hd-lens__zoom" src={PHOTO} alt="" width="480" height="320" decoding="async" />
            <span className="hd-lens__rim" />
          </span>
        </div>
        <p className="hd-lab__credit">Photo: Jeevan Jose, CC BY-SA 4.0</p>

        <section className="hd-lab__card">
          <h4><Icon name="clipboard" /> Field Card</h4>
          <div className="hd-slot">
            <span className="hd-slot__icon">
              <Icon name="search" className="hd-slot__q" />
              <span className="hd-slot__ok"><Icon name="check" /></span>
              <Icon name="sparkles" className="hd-slot__spark" />
            </span>
            <span className="hd-slot__body">
              <b>Mouthparts</b>
              <span className="hd-swap">
                <span className="hd-swap__a">Look with the lens</span>
                <span className="hd-swap__b">A piercing-sucking beak</span>
              </span>
            </span>
          </div>
        </section>

        <section className="hd-lab__card hd-key">
          <h4><Icon name="bug" /> Key, question 2</h4>
          <div className="hd-key__q">
            <p>Which order is it?</p>
            <span className="hd-keyopt is-right">Hemiptera, true bugs</span>
            <span className="hd-keyopt">Coleoptera, beetles</span>
          </div>
          <span className="hd-key__lock"><Icon name="lock" /></span>
          <span className="hd-stamp">Keyed out!<small>Rice bug</small></span>
        </section>
      </div>
    </div>
  );
}

// ───────── Tablet: the rewards moment ─────────

function RewardsScreen() {
  return (
    <div className="hd-screen">
      <div className="hd-win">
        <p className="hd-win__eyebrow">Bug Lab, level 2</p>
        <p className="hd-win__title">Mission complete!</p>
        <p className="hd-win__score"><b>100%</b> <span className="hd-chip">Perfect score</span></p>

        <div className="hd-win__xp">
          <p><b>Level 3</b>
            <span className="hd-swap hd-swap--end">
              <span className="hd-swap__a">120 / 200 XP</span>
              <span className="hd-swap__b">145 / 200 XP</span>
            </span>
          </p>
          <span className="hd-xpbar"><span className="hd-xpbar__fill" /></span>
          <span className="hd-plus">+25 XP</span>
        </div>

        <div className="hd-newbadge">
          <span className="hd-newbadge__art">
            <span className="hd-newbadge__glow" />
            <BadgeEmblem badge={{ code: 'SHARP_EYE', name: 'Sharp Eye' }} size={84} showValue={false} />
          </span>
          <p><small>New badge</small><b>Sharp Eye</b>Score a perfect 100% on any mission.</p>
        </div>

        <div className="hd-class">
          <p className="hd-class__head"><Icon name="trophy" /> Class ranking <span className="hd-rankup">Rank up! #2</span></p>
          <div className="hd-class__rows">
            <ol className="hd-class__n"><li>1</li><li>2</li><li>3</li></ol>
            <ul className="hd-class__who">
              <li><span>Student A</span><b>2,698 XP</b></li>
              <li className="hd-class__b"><span>Student B</span><b>1,905 XP</b></li>
              <li className="hd-class__me">
                <span>You</span>
                <b className="hd-swap hd-swap--end">
                  <span className="hd-swap__a">1,890 XP</span>
                  <span className="hd-swap__b">1,915 XP</span>
                </b>
              </li>
            </ul>
          </div>
        </div>
        <span className="hd-btn hd-win__next">Next level <Icon name="arrow-right" /></span>
      </div>
    </div>
  );
}

// Step lengths in ms (step 0 resets, the last fades out). Both loops last 9 s.
const PHONE_STEPS = [500, 1800, 1300, 1300, 1300, 2400, 400];
const TABLET_STEPS = [500, 1200, 1500, 1700, 800, 2900, 400];
const FINAL = 5; // the still frame: everything shown

export default function HeroDevices() {
  const ref = useRef(null);
  const { active, reduced, seen } = useMotion(ref);
  const phone = useStoryboard(PHONE_STEPS, active, reduced, FINAL);
  const tablet = useStoryboard(TABLET_STEPS, active, reduced, FINAL);

  // The dashboard plays once, the first time it is seen (held while paused).
  const laptop = reduced ? 'is-still' : `is-armed ${seen ? 'is-run' : ''}`;
  return (
    <div ref={ref} className={`hd ${reduced ? 'is-still' : ''} ${active ? '' : 'is-paused'}`}>
      <DeviceFrames
        className={active ? '' : 'is-paused'}
        laptop={<div className={`hd-laptop ${laptop}`}><DashboardScreen /></div>}
        tablet={<div className={`hd-tablet ${stepClasses(tablet, TABLET_STEPS.length - 1)}`}><RewardsScreen /></div>}
        phone={<div className={`hd-phone ${stepClasses(phone, PHONE_STEPS.length - 1)}`}><BugLabScreen /></div>}
      />
    </div>
  );
}
