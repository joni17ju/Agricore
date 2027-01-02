import { Fragment, Suspense, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { BreadcrumbProvider, useBreadcrumbTrail } from '../../context/BreadcrumbContext.jsx';
import { ROLE_LABELS } from '../../constants/roles.js';
import { markAppHealthy } from '../common/ErrorBoundary.jsx';
import { Avatar, Logo, SkeletonBlock } from '../common/Display.jsx';
import { IconButton } from '../common/Button.jsx';
import Icon from '../common/Icon.jsx';
import LogoPair from '../common/LogoPair.jsx';
import NotificationBell from '../common/NotificationBell.jsx';
import ScrollToTopButton from '../common/ScrollToTopButton.jsx';

/**
 * Shared shell for the three role layouts: sidebar navigation, top bar with
 * breadcrumb, and the animated content area.
 *
 * @param {{ label: string, items: { to: string, label: string, icon: string, end?: boolean, badge?: number }[] }[]} navGroups
 * @param {boolean} leafBackground the student background over the whole page area
 */
export default function AppShell(props) {
  return (
    <BreadcrumbProvider>
      <AppShellInner {...props} />
    </BreadcrumbProvider>
  );
}

/**
 * Remembers the desktop sidebar choice between visits.
 *
 * Read once during the initial state, so a collapsed sidebar is collapsed on
 * the very first paint rather than flashing open. Storage can throw in a
 * private window or with site data blocked, so every access is guarded and the
 * fallback is simply "expanded".
 */
const SIDEBAR_KEY = 'agricore.sidebar-collapsed';

function readCollapsedPreference() {
  try {
    return window.localStorage.getItem(SIDEBAR_KEY) === 'true';
  } catch {
    return false;
  }
}

function routeMatches(item, pathname) {
  return item.end ? pathname === item.to : pathname === item.to || pathname.startsWith(`${item.to}/`);
}

function AppShellInner({ navGroups, topbarRight, homePath, outletContext, leafBackground = false }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(readCollapsedPreference);
  /*
   * The width transition is suppressed until after the first paint. Without
   * this, loading a page with the sidebar already collapsed animates it in
   * from full width on every single navigation, which reads as a glitch.
   */
  const [canAnimate, setCanAnimate] = useState(false);
  const pageTrail = useBreadcrumbTrail();

  useEffect(() => {
    setIsDrawerOpen(false);
    window.scrollTo({ top: 0 });
  }, [location.pathname]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setCanAnimate(true));
    // The app is up on the current version, so a future stale-file reload is allowed again.
    markAppHealthy();
    return () => window.cancelAnimationFrame(frame);
  }, []);

  const toggleCollapsed = () => {
    setIsCollapsed((collapsed) => {
      const next = !collapsed;
      try {
        window.localStorage.setItem(SIDEBAR_KEY, String(next));
      } catch {
        // Storage unavailable: the choice still applies for this session.
      }
      return next;
    });
  };

  const items = navGroups.flatMap((group) => group.items);
  const links = items.flatMap((item) => [item, ...(item.children ?? [])]).filter((item) => item.to);
  const current = [...links].sort((a, b) => b.to.length - a.to.length).find((item) => routeMatches(item, location.pathname));
  const activeExpandable = items.find((item) => item.children?.some((child) => routeMatches(child, location.pathname)));
  const [expandedNavItems, setExpandedNavItems] = useState(() => new Set(activeExpandable ? [activeExpandable.id ?? activeExpandable.label] : []));

  useEffect(() => {
    const active = items.find((item) => item.children?.some((child) => routeMatches(child, location.pathname)));
    if (active) {
      const id = active.id ?? active.label;
      setExpandedNavItems((expanded) => expanded.has(id) ? expanded : new Set([...expanded, id]));
    }
  }, [location.pathname]);

  // A page can extend the breadcrumb (e.g. into a lesson); otherwise show the nav item.
  const crumbs = pageTrail.length > 0 ? pageTrail : current ? [{ label: current.label }] : [];

  /*
   * A deliberate sign-out lands on the public home page. The token is cleared
   * first; the user state and the route then change in one render (see
   * AuthContext.logout), so the guarded page never sees a signed-out user and
   * bounces to /login — that redirect is still what a signed-out visit or an
   * expired session gets.
   * Replace, so Back does not return to the page that was just left.
   */
  const handleLogout = () => {
    setIsDrawerOpen(false);
    const wasAdmin = user?.role === 'admin';
    logout();
    // The administrator returns to their own hidden login, not the public home page.
    navigate(wasAdmin ? '/admin/login' : '/', { replace: true });
  };

  return (
    <div
      className={[
        'app-shell',
        isDrawerOpen ? 'drawer-open' : '',
        isCollapsed ? 'sidebar-collapsed' : '',
        canAnimate ? 'sidebar-animated' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <aside className="sidebar" aria-label="Main navigation">
        <div className="sidebar__brand">
          <NavLink to={homePath} className="sidebar__logo">
            <Logo light />
          </NavLink>
          <IconButton icon="x" label="Close menu" className="sidebar__close" onClick={() => setIsDrawerOpen(false)} />
        </div>
        {/* University and department logos; hidden on the icon rail. */}
        <LogoPair size="sm" tone="dark" className="sidebar__logos" />

        {/*
          Docked on the seam rather than inside the brand row: it keeps the
          same position and size in both states, so it never moves out from
          under the cursor. Hidden by CSS below the desktop breakpoint, where
          the rail and drawer already decide the width themselves.
        */}
        <button
          type="button"
          className="sidebar__collapse"
          onClick={toggleCollapsed}
          aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!isCollapsed}
          title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          <Icon name={isCollapsed ? 'chevron-right' : 'chevron-left'} size={16} />
        </button>

        <nav className="sidebar__nav">
          {navGroups.map((group) => (
            <div key={group.label} className="sidebar__group">
              <span className="sidebar__group-label">{group.label}</span>
              {group.items.map((item) => {
                if (item.children?.length) {
                  const id = item.id ?? item.label;
                  const expanded = expandedNavItems.has(id);
                  const active = item.children.some((child) => routeMatches(child, location.pathname));
                  const submenuId = `sidebar-submenu-${id}`;
                  return (
                    <div className="sidebar__nested" key={id}>
                      <button
                        type="button"
                        className={`sidebar__link sidebar__submenu-toggle ${active ? 'is-active' : ''}`}
                        onClick={() => setExpandedNavItems((currentItems) => {
                          const next = new Set(currentItems);
                          if (next.has(id)) next.delete(id);
                          else next.add(id);
                          return next;
                        })}
                        aria-label={`${expanded ? 'Collapse' : 'Expand'} ${item.label} menu`}
                        aria-expanded={expanded}
                        aria-controls={submenuId}
                        data-label={item.label}
                      >
                        <Icon name={item.icon} size={20} />
                        <span className="sidebar__link-label">{item.label}</span>
                        <Icon name="chevron-down" size={15} className={`sidebar__submenu-indicator ${expanded ? 'is-expanded' : ''}`} />
                      </button>
                      <div id={submenuId} className="sidebar__submenu" hidden={!expanded}>
                        {item.children.map((child) => (
                          <NavLink
                            key={child.to}
                            to={child.to}
                            end={child.end}
                            className={({ isActive }) => `sidebar__link sidebar__sublink ${isActive ? 'is-active' : ''}`}
                            data-label={child.label}
                            aria-label={child.badge > 0 ? `${child.label} (${child.badge} waiting)` : child.label}
                          >
                            <Icon name={child.icon} size={18} />
                            <span className="sidebar__link-label">{child.label}</span>
                            {child.badge > 0 && <span className="sidebar__badge" aria-label={`${child.badge} waiting`}>{child.badge > 9 ? '9+' : child.badge}</span>}
                          </NavLink>
                        ))}
                      </div>
                    </div>
                  );
                }
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) => `sidebar__link ${isActive ? 'is-active' : ''}`}
                    data-label={item.label}
                    aria-label={item.badge > 0 ? `${item.label} (${item.badge} waiting)` : item.label}
                  >
                    <Icon name={item.icon} size={20} />
                    <span className="sidebar__link-label">{item.label}</span>
                    {item.badge > 0 && (
                      <span className="sidebar__badge" aria-label={`${item.badge} waiting`}>
                        {item.badge > 9 ? '9+' : item.badge}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar__footer">
          <Link
            to={`${homePath}/profile`}
            className="sidebar__user"
            data-label="Profile"
            aria-label={`Profile: ${user.firstName} ${user.lastName}`}
          >
            <Avatar firstName={user.firstName} lastName={user.lastName} size={36} src={user.avatarUrl} />
            <div className="sidebar__user-text">
              <strong>{user.role === 'instructor' ? `Prof. ${user.lastName}` : `${user.firstName} ${user.lastName}`}</strong>
              <span>{ROLE_LABELS[user.role]}</span>
            </div>
          </Link>
          <button type="button" className="sidebar__logout" onClick={handleLogout} data-label="Log out" aria-label="Log out">
            <Icon name="logout" size={20} />
            <span className="sidebar__link-label">Log out</span>
          </button>
        </div>
      </aside>

      <div className="drawer-scrim" onClick={() => setIsDrawerOpen(false)} aria-hidden="true" />

      <div className="app-main">
        <header className="topbar">
          <IconButton icon="menu" label="Open menu" className="topbar__menu" onClick={() => setIsDrawerOpen(true)} />
          <nav className="topbar__crumbs" aria-label="Breadcrumb">
            <span className="topbar__course">Principles of Crop Protection I</span>
            {crumbs.map((crumb, index) => (
              <Fragment key={crumb.label}>
                <Icon name="chevron-right" size={14} />
                {crumb.to && index < crumbs.length - 1 ? (
                  <Link to={crumb.to} className="topbar__crumb">{crumb.label}</Link>
                ) : (
                  <span className="topbar__page">{crumb.label}</span>
                )}
              </Fragment>
            ))}
          </nav>
          <div className="topbar__right">
            <NotificationBell />
            {topbarRight}
          </div>
        </header>

        {/* Everything beside the sidebar and under the header; a page background fills all of it. */}
        <div className={`app-area${leafBackground ? ' app-area--leaf' : ''}`}>
          {leafBackground && <div className="app-backdrop" aria-hidden="true" />}
          <main className="app-content">
            <div key={location.pathname} className="page-transition">
              {/* Pages load on first visit; the shell stays put and the page area shows its shape meanwhile. */}
              <Suspense fallback={<SkeletonBlock variant="page" rows={4} label="Loading page" />}>
                <Outlet context={outletContext} />
              </Suspense>
            </div>
          </main>
        </div>
      </div>

      <ScrollToTopButton />
    </div>
  );
}
