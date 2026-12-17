/**
 * The address prefix of the side the person is on: "/admin" for the administrator,
 * "/instructor" otherwise. The admin uses the same pages as the instructor side
 * (modules, lessons, school years), so their links must stay inside /admin.
 * Read when a page draws, so it needs no hook.
 */
export function portalBase() {
  const path = typeof window === 'undefined' ? '' : window.location.pathname;
  return path === '/admin' || path.startsWith('/admin/') ? '/admin' : '/instructor';
}
