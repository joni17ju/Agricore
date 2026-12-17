import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import AppShell from '../components/layout/AppShell.jsx';
import { listInstructorAccounts } from '../services/adminService.js';
import { StatusPill } from '../components/common/Display.jsx';

/**
 * Administrator (program head) navigation.
 *
 * The same shell as the instructor side (sidebar, header, mobile menu). Only
 * the menu items differ. Section approval of students stays with instructors.
 */
export const buildAdminNav = (pendingCount = 0) => [
  { label: 'Overview', items: [{ to: '/admin', label: 'Overview', icon: 'dashboard', end: true }] },
  {
    label: 'Course',
    items: [
      { to: '/admin/course-content', label: 'Course Content', icon: 'folder' },
      { to: '/admin/game-settings', label: 'Game settings', icon: 'settings' },
      { to: '/admin/school-years', label: 'School years', icon: 'layers' },
    ],
  },
  {
    label: 'People',
    items: [
      { to: '/admin/instructors', label: 'Manage instructors', icon: 'user-check', badge: pendingCount },
      { to: '/admin/sections', label: 'All sections', icon: 'users' },
    ],
  },
  {
    label: 'Reports',
    items: [
      { to: '/admin/performance', label: 'Student Performance', icon: 'trend-up' },
      { to: '/admin/reports', label: 'Reports', icon: 'chart' },
      { to: '/admin/activity', label: 'Activity log', icon: 'clock' },
    ],
  },
  {
    label: 'System',
    items: [
      { to: '/admin/settings', label: 'System settings', icon: 'settings' },
      { to: '/admin/profile', label: 'Profile', icon: 'user' },
    ],
  },
];

export const adminNavGroups = buildAdminNav(0);

export default function AdminLayout() {
  const [pending, setPending] = useState(0);
  const { pathname } = useLocation();
  // The number of instructor accounts waiting for approval; refreshed when the page changes.
  useEffect(() => {
    let live = true;
    listInstructorAccounts()
      .then((rows) => { if (live) setPending(rows.filter((p) => p.role === 'instructor' && p.status === 'pending').length); })
      .catch(() => {});
    return () => { live = false; };
  }, [pathname]);
  return (
    <AppShell
      navGroups={buildAdminNav(pending)}
      homePath="/admin"
      topbarRight={<StatusPill tone="green" icon="user-check">Administrator</StatusPill>}
    />
  );
}
