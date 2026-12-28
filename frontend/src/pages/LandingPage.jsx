import { lazy, Suspense, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AuthModal, { AUTH_VIEWS } from '../components/auth/AuthModal.jsx';
import Button from '../components/common/Button.jsx';
import Icon from '../components/common/Icon.jsx';
import BrandLockup from '../components/common/BrandLockup.jsx';
import ScrollToTopButton from '../components/common/ScrollToTopButton.jsx';
import DeviceFrames from '../components/landing/DeviceFrames.jsx';
import { ROLE_HOME } from '../constants/roles.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';
import { useActiveSection } from '../hooks/useActiveSection.js';
import { useCountUp } from '../hooks/useCountUp.js';
import { useInView } from '../hooks/useInView.js';
import { usePageVisible } from '../hooks/usePageVisible.js';
import { getPublicStats } from '../services/publicStatsService.js';

/**
 * Public landing page at "/".
 *
 * Signing in and registering open as a dialog over this page. The same split
 * panel is also served at /login and /register as standalone pages, so direct
 * links and the route guards' redirects still work.
 *
 * This page is not behind RedirectIfSignedIn, because a marketing page should stay
 * readable when you happen to be signed in, so the navbar offers the dashboard
 * instead of a login button in that case.
 */

const NAV_LINKS = [
  { id: 'home', label: 'Home' },
  { id: 'about', label: 'About' },
  { id: 'features', label: 'Features' },
];

const FEATURES = [
  {
    icon: 'book',
    title: 'Lessons with practice built in',
    body: 'Every lesson comes with activities that let you try the idea right away, instead of only reading about it.',
  },
  {
    icon: 'sparkles',
    title: 'Earn XP as you go',
    body: 'Finish an activity and earn XP. Do better than your last try and earn the difference, so going back is always worth it.',
  },
  {
    icon: 'medal',
    title: 'Badges worth chasing',
    body: 'Badges for keeping at it, getting answers right and being curious. You unlock them as you go through the course.',
  },
  {
    icon: 'trend-up',
    title: 'See your progress clearly',
    body: 'See how much you finished in every module, and which topics you know well and which need another look.',
  },
  {
    icon: 'trophy',
    title: 'Friendly competition',
    body: 'Section leaderboards show where you stand among your classmates. It keeps you motivated and is never scary.',
  },
  {
    icon: 'leaf',
    title: 'Made for this course',
    body: 'Five modules based on your course syllabus, managed by your instructor.',
  },
];

/**
 * Wraps a section so its contents animate in the first time it is reached.
 * Children may be a function of whether the section has been seen yet.
 */
function Section({ id, className = '', children }) {
  const [ref, isInView] = useInView();
  return (
    <section id={id} ref={ref} className={`landing-section ${className} ${isInView ? 'is-visible' : ''}`}>
      {typeof children === 'function' ? children(isInView) : children}
    </section>
  );
}

/**
 * A headline number that counts up the first time its section is seen.
 * The moving digits are hidden from assistive tech, which gets the final value.
 */
/** A grey bar in place of a count that is still loading. */
function LandingStatSkeleton({ label }) {
  return (
    <div className="landing-stat landing-stat--loading" aria-hidden="true">
      <strong><span className="landing-stat__bar" /></strong>
      <span>{label}</span>
    </div>
  );
}

/** The counts from the server; null while loading, and a stat whose count is missing is hidden. */
const STAT_LABELS = [
  ['modules', 'modules'],
  ['missionLevels', 'mission levels'],
  ['badges', 'badges'],
];

function useLandingStats() {
  const [stats, setStats] = useState(null);
  useEffect(() => {
    let live = true;
    getPublicStats()
      .then((data) => { if (live) setStats(data); })
      .catch(() => { if (live) setStats({ modules: null, missionLevels: null, badges: null }); });
    return () => { live = false; };
  }, []);
  return stats;
}

function LandingStat({ value, label, isActive }) {
  const shown = useCountUp(isActive ? value : 0, { duration: 1400 });
  return (
    <div className="landing-stat">
      <strong>
        <span aria-hidden="true">{shown}</span>
        <span className="visually-hidden">{value}</span>
      </strong>
      <span>{label}</span>
    </div>
  );
}

/** Soft, slow-moving shapes behind the hero text. Purely decorative. */
function HeroBackdrop() {
  return (
    <div className="landing-hero__backdrop" aria-hidden="true">
      <span className="landing-blob landing-blob--1" />
      <span className="landing-blob landing-blob--2" />
      <span className="landing-blob landing-blob--3" />
      <span className="landing-leaf landing-leaf--1"><Icon name="leaf" size={34} /></span>
      <span className="landing-leaf landing-leaf--2"><Icon name="leaf" size={24} /></span>
      <span className="landing-leaf landing-leaf--3"><Icon name="sprout" size={28} /></span>
    </div>
  );
}

function LandingNav() {
  const { user } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const activeSection = useActiveSection(NAV_LINKS.map((link) => link.id));

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  /*
   * Anchors do the scrolling, not JavaScript: CSS scroll-behavior handles the
   * animation and scroll-margin-top on each section keeps the fixed bar from
   * covering the heading. Clicking one only needs to shut the mobile panel.
   */
  const close = () => setIsOpen(false);

  return (
    <header className={`landing-nav ${isScrolled ? 'is-scrolled' : ''}`}>
      <div className="landing-nav__inner">
        <BrandLockup href="#home" onNavigate={close} className="landing-nav__brandgroup" />

        <nav className={`landing-nav__links ${isOpen ? 'is-open' : ''}`} aria-label="Page sections">
          {NAV_LINKS.map((link) => (
            <a
              key={link.id}
              href={`#${link.id}`}
              className={`landing-nav__link ${activeSection === link.id ? 'is-active' : ''}`}
              aria-current={activeSection === link.id ? 'location' : undefined}
              onClick={close}
            >
              {link.label}
            </a>
          ))}
        </nav>

        {/* Register and Login live in the hero and the closing call to action;
            a signed-in visitor still gets a way back to their dashboard here. */}
        <div className="landing-nav__actions">
          {user && <Button to={ROLE_HOME[user.role]} size="sm" iconRight="arrow-right">Go to dashboard</Button>}
          <button
            type="button"
            className="landing-nav__toggle"
            aria-expanded={isOpen}
            aria-label={isOpen ? 'Close menu' : 'Open menu'}
            onClick={() => setIsOpen((open) => !open)}
          >
            <Icon name={isOpen ? 'x' : 'menu'} size={22} />
          </button>
        </div>
      </div>
    </header>
  );
}

/**
 * Laptop, tablet and phone, each showing one real part of AgriCore, animated
 * (components/landing/HeroDevices.jsx). It loads in its own chunk after the
 * hero text; until then the same frames stand empty, so nothing moves.
 */
const HeroDevices = lazy(() => import('../components/landing/HeroDevices.jsx'));

function DeviceMockup() {
  return (
    <>
      <p className="sr-only">Preview of the AgriCore dashboard, a Bug Lab game screen and the rewards screen</p>
      <Suspense fallback={<DeviceFrames />}>
        <HeroDevices />
      </Suspense>
    </>
  );
}

export default function LandingPage() {
  const { user } = useAuth();
  useDocumentTitle('AgriCore: Learn it. Play it. Master it.');
  const stats = useLandingStats();
  /*
   * Which auth view is showing, or null for none. Plain state rather than the
   * URL: /login and /register are real pages of their own, so there is nothing
   * this dialog needs to be addressable for.
   */
  const [authView, setAuthView] = useState(null);
  // Looping background motion stops while the tab is hidden.
  const isPageVisible = usePageVisible();

  const openAuth = (view) => setAuthView(view);

  return (
    <div className={`landing ${isPageVisible ? '' : 'is-paused'}`}>
      <LandingNav />

      <main>
        {/* ── Hero ── */}
        <Section id="home" className="landing-hero">
          <HeroBackdrop />
          <div className="landing-hero__text">
            <span className="landing-eyebrow anim-fade-up" style={{ '--i': 0 }}>
              <Icon name="sprout" size={15} /> Principles of Crop Protection I
            </span>
            <h1 className="anim-fade-up" style={{ '--i': 1 }}>
              <span className="landing-hero__line">Learn it.</span> <span className="landing-hero__line">Play it.</span> <span className="landing-hero__line"><span>Master it.</span></span>
            </h1>
            <p className="anim-fade-up" style={{ '--i': 2 }}>
              Lessons and fun missions that help you understand pests, diseases and weeds.
            </p>
            {!user && (
              <div className="landing-hero__actions anim-fade-up" style={{ '--i': 3 }}>
                <Button size="lg" iconRight="arrow-right" onClick={() => openAuth(AUTH_VIEWS.REGISTER)}>Register</Button>
                <Button variant="secondary" size="lg" onClick={() => openAuth(AUTH_VIEWS.LOGIN)}>Login</Button>
              </div>
            )}
          </div>

          <div className="landing-hero__visual anim-fade-up" style={{ '--i': 4 }}>
            <DeviceMockup />
          </div>
        </Section>

        {/* ── About ── */}
        <Section id="about" className="landing-about">
          {(isInView) => (
          <div className="landing-about__card">
            <span className="landing-about__glow" aria-hidden="true" />
            <div className="landing-about__text">
              <h2 className="anim-fade-up" style={{ '--i': 0 }}>Learn at your own pace.</h2>
              <p className="anim-fade-up" style={{ '--i': 1 }}>
                Lessons, missions and badges that help you understand Principles of Crop Protection I.
              </p>
            </div>
            {(!stats || STAT_LABELS.some(([key]) => stats[key] !== null)) && (
              <div className="landing-about__stats anim-fade-up" style={{ '--i': 2 }} aria-busy={!stats}>
                {STAT_LABELS.map(([key, label]) => {
                  if (!stats) return <LandingStatSkeleton key={key} label={label} />;
                  if (stats[key] === null) return null;
                  return <LandingStat key={key} value={stats[key]} label={label} isActive={isInView} />;
                })}
              </div>
            )}
          </div>
          )}
        </Section>

        {/* ── Features ── */}
        <Section id="features" className="landing-features">
          <header className="landing-section__head">
            <span className="landing-eyebrow anim-fade-up" style={{ '--i': 0 }}>
              <Icon name="target" size={15} /> What you get
            </span>
            <h2 className="anim-fade-up" style={{ '--i': 1 }}>Built to keep you coming back</h2>
            <p className="anim-fade-up" style={{ '--i': 2 }}>
              Reading is only the start. AgriCore lets you practice what you read and shows how far you have come.
            </p>
          </header>

          <div className="landing-feature-grid">
            {FEATURES.map((feature, index) => (
              <article key={feature.title} className="landing-feature anim-fade-up" style={{ '--i': index + 3 }}>
                <span className="landing-feature__icon">
                  <Icon name={feature.icon} size={22} />
                </span>
                <h3>{feature.title}</h3>
                <p>{feature.body}</p>
              </article>
            ))}
          </div>
        </Section>

        {/* ── Get started ── */}
        <Section id="get-started" className="landing-cta">
          <div className="landing-cta__card">
            {/* The site icon itself (public/favicon.svg), so the two never differ. */}
            <img className="landing-cta__icon" src="/favicon.svg" alt="" aria-hidden="true" width="72" height="72" decoding="async" />
            <h2 className="anim-fade-up" style={{ '--i': 0 }}>Ready to get started?</h2>
            <p className="anim-fade-up" style={{ '--i': 1 }}>
              Sign in with your student account, or create one in about a minute.
            </p>
            <div className="landing-cta__actions anim-fade-up" style={{ '--i': 2 }}>
              <Button size="lg" iconRight="arrow-right" className="btn--shine" onClick={() => openAuth(AUTH_VIEWS.REGISTER)}>
                Register
              </Button>
              <Button variant="secondary" size="lg" onClick={() => openAuth(AUTH_VIEWS.LOGIN)}>Login</Button>
            </div>
          </div>
        </Section>
      </main>

      <footer className="landing-footer">
        <div className="landing-footer__inner">
          <BrandLockup className="landing-footer__brand" />
          <p>
            Davao Oriental State University · Principles of Crop Protection I
          </p>
          <nav className="landing-footer__legal" aria-label="Legal">
            <Link to="/terms">Terms and Conditions</Link>
            <span aria-hidden="true">·</span>
            <Link to="/privacy">Privacy Notice</Link>
          </nav>
          <p className="landing-footer__meta">© {new Date().getFullYear()} AgriCore</p>
        </div>
      </footer>

      <ScrollToTopButton />

      <AuthModal view={authView} onChangeView={setAuthView} onClose={() => setAuthView(null)} />
    </div>
  );
}
