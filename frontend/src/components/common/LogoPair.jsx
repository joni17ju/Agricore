/**
 * The two school logos — Davao Oriental State University and the
 * BS Agriculture program — side by side, at the same height.
 *
 * The files live in frontend/public/images/logos/ (square, transparent PNGs;
 * the untouched originals are kept next to them as *-source.png). They sit
 * directly on the page background; on dark green (tone="dark") each one sits
 * on a small white disc, because the Agriculture logo's black artwork
 * disappears on dark green.
 *
 * Fixed width and height attributes keep the layout still while they load;
 * they are part of the navbar and the first screen, so they load eagerly.
 */
const LOGOS = [
  { key: 'dorsu', src: '/images/logos/dorsu-logo.png', alt: 'Davao Oriental State University logo', size: 505 },
  { key: 'agri', src: '/images/logos/agri-logo.png', alt: 'Agriculture program logo', size: 512 },
];

/** @param {{ className?: string, size?: 'md'|'sm', tone?: 'paper'|'dark' }} props */
export default function LogoPair({ className = '', size = 'md', tone = 'paper' }) {
  return (
    <span className={`logo-pair logo-pair--${size} logo-pair--${tone} ${className}`}>
      {LOGOS.map((logo) => (
        <img
          key={logo.key}
          className="logo-pair__img"
          src={logo.src}
          alt={logo.alt}
          width={logo.size}
          height={logo.size}
          loading="eager"
          decoding="async"
        />
      ))}
    </span>
  );
}
