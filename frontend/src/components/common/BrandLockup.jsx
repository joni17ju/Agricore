import { Logo } from './Display.jsx';
import LogoPair from './LogoPair.jsx';

/**
 * The landing page's brand block, shared by the navbar and the footer:
 *
 *   [DOrSU logo] [BS Agriculture logo]  |  [AgriCore logo]
 *
 * The AgriCore logo is the image from Logo (Display.jsx); on phones the navbar
 * shows its symbol only (see .landing-nav__brandgroup in landing.css).
 *
 * The two school logos come from LogoPair (images in /images/logos/), so
 * changing the logos or this order happens in one place. On phones the navbar
 * shows them smaller (landing.css).
 *
 * @param {{ href?: string, onNavigate?: () => void, className?: string }} props
 *   href — when given, the AgriCore logo links there (the navbar links to #home).
 */
export default function BrandLockup({ href, onNavigate, className = '' }) {
  const name = <Logo />;
  return (
    <div className={`brand-lockup ${className}`}>
      <LogoPair className="brand-lockup__logos" />
      <span className="brand-lockup__divider" aria-hidden="true" />
      {href ? (
        <a href={href} className="brand-lockup__name" onClick={onNavigate}>
          {name}
        </a>
      ) : (
        <span className="brand-lockup__name">{name}</span>
      )}
    </div>
  );
}
