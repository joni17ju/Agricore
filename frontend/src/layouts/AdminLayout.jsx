import AppShell from '../components/layout/AppShell.jsx';
import { StatusPill } from '../components/common/Display.jsx';

/**
 * Administrator (program head) navigation.
 *
 * The same shell as the instructor side (sidebar, header, mobile menu). Only
 * the menu items differ. Section approval of students stays with instructors.
 */
export const adminNavGroups = [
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
      { to: '/admin/instructors', label: 'Manage instructors', icon: 'user-check' },
      { to: '/admin/sections', label: 'All sections', icon: 'users' },
    ],
  },
  {
    label: 'Reports',
    items: [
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

export default function AdminLayout() {
  return (
    <AppShell
      navGroups={adminNavGroups}
      homePath="/admin"
      topbarRight={<StatusPill tone="green" icon="user-check">Administrator</StatusPill>}
    />
  );
}
