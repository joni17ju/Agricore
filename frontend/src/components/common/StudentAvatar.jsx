import { useEffect, useRef, useState } from 'react';
import { Avatar } from './Display.jsx';
import { loadStudentPicture } from '../../services/studentDetailService.js';

/**
 * A student's profile circle: the picture when there is one (loaded only when it scrolls into
 * view), otherwise, or when it fails, the colored initials. `student` is a table row or the
 * panel's student: { name, initials, avatarColor, avatar }.
 */
export default function StudentAvatar({ student, size = 32, className = '' }) {
  const [src, setSrc] = useState(null);
  const ref = useRef(null);
  const path = student?.avatar ?? null;

  useEffect(() => {
    setSrc(null);
    if (!path) return undefined;
    let alive = true;
    const load = () => loadStudentPicture(path).then((url) => { if (alive) setSrc(url); });
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      load();
      return () => { alive = false; };
    }
    const seen = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        seen.disconnect();
        load();
      }
    }, { rootMargin: '200px' });
    seen.observe(node);
    return () => { alive = false; seen.disconnect(); };
  }, [path]);

  const [first = '', last = ''] = (student?.name ?? '').split(' ');
  return (
    <span ref={ref} className={`student-avatar ${className}`} style={{ width: size, height: size }}>
      <Avatar
        size={size}
        src={src}
        initials={student?.initials ?? null}
        tone={student?.avatarColor ?? null}
        firstName={first}
        lastName={last}
        onError={() => setSrc(null)}
      />
    </span>
  );
}
