import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import ErrorBoundary from '../components/common/ErrorBoundary.jsx';
import { PageLoader } from '../components/common/Display.jsx';
import { ROLES } from '../constants/roles.js';
import RequireRole, { RedirectIfSignedIn } from './RequireRole.jsx';
import { warmUpServer } from '../services/apiClient.js';

/** Pages where a visitor usually reads for a while before signing in: start the server early. */
const WARM_UP_PATHS = new Set(['/', '/login', '/register']);

/*
 * The landing and sign-in pages are part of the first download, because they
 * are where almost every visit starts. Everything else is split by route and
 * fetched when first opened, so a visitor on a phone no longer downloads the
 * instructor's editor and all five mission games just to see the landing page.
 * The layouts stay with their pages' chunks and show their own sidebar while a
 * page inside them loads (see AppShell's Suspense).
 */
import AuthPage from '../pages/auth/AuthPage.jsx';
import LandingPage from '../pages/LandingPage.jsx';

const LegalPage = lazy(() => import('../pages/legal/LegalPage.jsx'));
const NotificationsPage = lazy(() => import('../pages/NotificationsPage.jsx'));
const NotFoundPage = lazy(() => import('../pages/NotFoundPage.jsx'));

const StudentLayout = lazy(() => import('../layouts/StudentLayout.jsx'));
const StudentDashboard = lazy(() => import('../pages/student/StudentDashboard.jsx'));
const ModulesPage = lazy(() => import('../pages/student/ModulesPage.jsx'));
const ModuleDetailPage = lazy(() => import('../pages/student/ModuleDetailPage.jsx'));
const ModuleMissionPage = lazy(() => import('../pages/student/ModuleMissionPage.jsx'));
const LessonViewerPage = lazy(() => import('../pages/student/LessonViewerPage.jsx'));
const MissionsPage = lazy(() => import('../pages/student/MissionsPage.jsx'));
const MissionPlayPage = lazy(() => import('../pages/student/MissionPlayPage.jsx'));
const LeaderboardPage = lazy(() => import('../pages/student/LeaderboardPage.jsx'));
const ProfilePage = lazy(() => import('../pages/student/ProfilePage.jsx'));
const AchievementsPage = lazy(() => import('../pages/student/AchievementsPage.jsx'));
const PestDexPage = lazy(() => import('../pages/student/PestDexPage.jsx'));

const InstructorLayout = lazy(() => import('../layouts/InstructorLayout.jsx'));
const InstructorDashboard = lazy(() => import('../pages/instructor/InstructorDashboard.jsx'));
const ModulesOverviewPage = lazy(() => import('../pages/instructor/ModulesOverviewPage.jsx'));
const ModuleLessonsPage = lazy(() => import('../pages/instructor/ModuleLessonsPage.jsx'));
const LessonEditorPage = lazy(() => import('../pages/instructor/LessonEditorPage.jsx'));
// Photo-labelling calibrate tool: open in development, instructors only in production (the page checks).
const LabellingCalibratePage = lazy(() => import('../pages/LabellingCalibratePage.jsx'));
// Bug Lab hotspot calibration: development, or instructors (the page checks).
const PestLabCalibratePage = lazy(() => import('../pages/PestLabCalibratePage.jsx'));
const RosterPage = lazy(() => import('../pages/instructor/RosterPage.jsx'));
const AccountRequestsPage = lazy(() => import('../pages/instructor/AccountRequestsPage.jsx'));
const GameSettingsPage = lazy(() => import('../pages/instructor/GameSettingsPage.jsx'));
const SchoolYearsPage = lazy(() => import('../pages/instructor/SchoolYearsPage.jsx'));
const CourseAccessPage = lazy(() => import('../pages/instructor/CourseAccessPage.jsx'));
const SectionsPage = lazy(() => import('../pages/instructor/SectionsPage.jsx'));
const StudentPerformancePage = lazy(() => import('../pages/instructor/StudentPerformancePage.jsx'));
const InstructorLeaderboardPage = lazy(() => import('../pages/instructor/InstructorLeaderboardPage.jsx'));
const InstructorProfilePage = lazy(() => import('../pages/instructor/InstructorProfilePage.jsx'));
const SyllabusManagerPage = lazy(() => import('../pages/instructor/SyllabusManagerPage.jsx'));
const StudentSyllabusPage = lazy(() => import('../pages/student/StudentSyllabusPage.jsx'));

export default function AppRouter() {
  const location = useLocation();
  // One silent health ping per page load (warmUpServer ignores later calls), never awaited.
  useEffect(() => {
    if (WARM_UP_PATHS.has(location.pathname)) warmUpServer();
  }, [location.pathname]);
  return (
    <ErrorBoundary resetKey={location.pathname}>
      <Suspense fallback={<PageLoader />}>
        <Routes>
          {/* Public marketing page. Deliberately not behind RedirectIfSignedIn:
              it stays readable when signed in, and its navbar links to the
              dashboard instead of offering a login button. */}
          <Route path="/" element={<LandingPage />} />
          <Route path="/terms" element={<LegalPage doc="terms" />} />
          <Route path="/privacy" element={<LegalPage doc="privacy" />} />

          {/* The landing page shows these as a dialog, but they stay addressable
              as pages too: a bookmark, a shared link or a route guard's redirect
              to /login all render the same split panel, just without a dialog
              around it. */}
          <Route element={<RedirectIfSignedIn />}>
            <Route path="/login" element={<AuthPage initialView="login" />} />
            <Route path="/register" element={<AuthPage initialView="register" />} />
          </Route>

          <Route element={<RequireRole role={ROLES.STUDENT} />}>
            {/* Missions run full-screen without the sidebar. */}
            <Route path="/student/missions/:missionId/play" element={<MissionPlayPage />} />
            <Route path="/student" element={<StudentLayout />}>
              <Route index element={<StudentDashboard />} />
              <Route path="modules" element={<ModulesPage />} />
              <Route path="modules/:moduleId" element={<ModuleDetailPage />} />
              <Route path="modules/:moduleId/mission" element={<ModuleMissionPage />} />
              <Route path="pest-dex" element={<PestDexPage />} />
              <Route path="lessons/:lessonId" element={<LessonViewerPage />} />
              <Route path="missions" element={<MissionsPage />} />
              <Route path="leaderboard" element={<LeaderboardPage />} />
              <Route path="profile" element={<ProfilePage />} />
              <Route path="achievements" element={<AchievementsPage />} />
              <Route path="syllabus" element={<StudentSyllabusPage />} />
              <Route path="notifications" element={<NotificationsPage />} />
            </Route>
          </Route>

          <Route element={<RequireRole role={ROLES.INSTRUCTOR} />}>
            <Route path="/instructor" element={<InstructorLayout />}>
              <Route index element={<InstructorDashboard />} />
              <Route path="modules" element={<ModulesOverviewPage />} />
              <Route path="modules/:moduleId" element={<ModuleLessonsPage />} />
              <Route path="modules/:moduleId/lessons/:lessonId" element={<LessonEditorPage />} />
              <Route path="roster" element={<RosterPage />} />
              <Route path="requests" element={<AccountRequestsPage />} />
              {/* The activity log now lives in each module's History button. */}
              <Route path="activity" element={<Navigate to="/instructor/modules" replace />} />
              <Route path="game-settings" element={<GameSettingsPage />} />
              {/* School years: the page sends instructors without Course access to their dashboard. */}
              <Route path="school-years" element={<SchoolYearsPage />} />
              <Route path="syllabus" element={<SyllabusManagerPage />} />
              <Route path="course-access" element={<CourseAccessPage />} />
              <Route path="terms" element={<Navigate to="/instructor/school-years" replace />} />
              <Route path="sections" element={<SectionsPage />} />
              <Route path="performance" element={<StudentPerformancePage />} />
              <Route path="leaderboard" element={<InstructorLeaderboardPage />} />
              <Route path="profile" element={<InstructorProfilePage />} />
              <Route path="notifications" element={<NotificationsPage />} />
            </Route>
          </Route>

          <Route path="/labelling/calibrate" element={<LabellingCalibratePage />} />
          <Route path="/pest-lab/calibrate" element={<PestLabCalibratePage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}
