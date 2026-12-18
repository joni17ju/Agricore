import { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import AppShell from '../components/layout/AppShell.jsx';
import { StatusPill } from '../components/common/Display.jsx';
import { ClosedSectionsPrompt } from '../components/instructor/SectionPasswordNotice.jsx';
import { listPendingStudents } from '../services/userService.js';
import { useAuth } from '../context/AuthContext.jsx';
import { can } from '../utils/contentPermission.js';

/**
 * Instructor navigation.
 *
 * Classroom features and Course Content (modules, lessons, missions).
 * School years, game rules, instructor accounts and reports belong to the administrator (AdminLayout).
 */
const navGroups = (pendingCount, user) => [
  { label: 'Overview', items: [{ to: '/instructor', label: 'Dashboard', icon: 'dashboard', end: true }] },
  {
    label: 'Management',
    items: [
      { to: '/instructor/course-content', label: 'Course Content', icon: 'folder', hidden: !can(user, 'content.view') },
      { to: '/instructor/roster', label: 'Roster and Enrollment', icon: 'users', hidden: !can(user, 'students.view') },
      { to: '/instructor/requests', label: 'Account Requests', icon: 'user-check', badge: pendingCount, hidden: !can(user, 'students.approve') },
      { to: '/instructor/sections', label: 'My sections', icon: 'layers', hidden: !can(user, 'students.view') },
    ],
  },
  {
    label: 'Analytics',
    items: [
      { to: '/instructor/performance', label: 'Student Performance', icon: 'chart', hidden: !can(user, 'students.view') },
      { to: '/instructor/leaderboard', label: 'Leaderboard', icon: 'trophy', hidden: !can(user, 'reports.leaderboard') },
    ],
  },
  {
    label: 'Account',
    items: [{ to: '/instructor/profile', label: 'Profile', icon: 'user' }],
  },
];

/** Slow poll: a request arriving is not urgent enough to ask more often. */
const PENDING_POLL_MS = 45000;

export default function InstructorLayout() {
  const { user } = useAuth();
  const [pendingCount, setPendingCount] = useState(0);
  const location = useLocation();

  const refresh = useCallback(async () => {
    try {
      const pending = await listPendingStudents();
      setPendingCount(pending.length);
    } catch {
      // A failed poll is not worth surfacing; the next one will try again.
    }
  }, []);

  /*
   * Refetched on navigation as well as on a timer, so approving a request and
   * leaving the page updates the badge immediately rather than after the next
   * poll — that is the path this number actually changes on.
   */
  useEffect(() => {
    refresh();
  }, [refresh, location.pathname]);

  useEffect(() => {
    const timer = window.setInterval(refresh, PENDING_POLL_MS);
    return () => window.clearInterval(timer);
  }, [refresh]);

  return (
    <>
      <AppShell
        navGroups={navGroups(pendingCount, user).map((g) => ({ ...g, items: g.items.filter((i) => !i.hidden) })).filter((g) => g.items.length)}
        homePath="/instructor"
        topbarRight={<StatusPill tone="green" icon="user-check">Instructor</StatusPill>}
      />
      {/* Once after sign-in, when some of this instructor's sections have no section password. */}
      <ClosedSectionsPrompt />
    </>
  );
}
