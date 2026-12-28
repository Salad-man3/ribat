import { createBrowserRouter, Navigate } from 'react-router';
import { AppShell } from '../layouts/AppShell';
import { ClassSessionPage } from '../pages/ClassSessionPage';
import { HifzLogPage } from '../pages/HifzLogPage';
import { TodayPage } from '../pages/TodayPage';
import { AuditPage } from '../pages/AuditPage';
import { CourseDetailPage } from '../pages/CourseDetailPage';
import { CoursesPage } from '../pages/CoursesPage';
import { ProgramDetailPage } from '../pages/ProgramDetailPage';
import { ExcusesPage } from '../pages/ExcusesPage';
import { FailedEventsPage } from '../pages/FailedEventsPage';
import { NotificationsPage } from '../pages/NotificationsPage';
import { MaterialsPage } from '../pages/MaterialsPage';
import { GuardianHomePage } from '../pages/GuardianHomePage';
import { GuardianMemberPage } from '../pages/GuardianMemberPage';
import { LoginPage } from '../pages/LoginPage';
import { MemberDetailPage } from '../pages/MemberDetailPage';
import { MemberHomePage } from '../pages/MemberHomePage';
import { MemberProfilePage } from '../pages/MemberProfilePage';
import { MemberStudySessionPage } from '../pages/MemberStudySessionPage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { OrganizationPage } from '../pages/OrganizationPage';
import { PasswordSetupPage } from '../pages/PasswordSetupPage';
import { RolesPage } from '../pages/RolesPage';
import { SetupOrganizationPage } from '../pages/SetupOrganizationPage';
import { StaffHomePage } from '../pages/StaffHomePage';
import { StaffPlacementPage } from '../pages/StaffPlacementPage';
import { JoinApplicationPage } from '../pages/JoinApplicationPage';
import { StaffAccountManagementPage } from '../pages/StaffAccountManagementPage';
import { StaffMembersPage } from '../pages/StaffMembersPage';
import { RouteErrorPage } from '../pages/RouteErrorPage';
import { ReportsPage } from '../pages/ReportsPage';
import { DoroosPage } from '../pages/DoroosPage';
import { DoroosDetailPage } from '../pages/DoroosDetailPage';
import { StaffCalendarPage } from '../pages/StaffCalendarPage';
import { ReportCardDetailPage } from '../pages/ReportCardDetailPage';
import { StaffDecisionsPage } from '../pages/StaffDecisionsPage';
import { StaffAlertsPage } from '../pages/StaffAlertsPage';
import { StaffPlansPage } from '../pages/StaffPlansPage';
import { StaffMotivationPage } from '../pages/StaffMotivationPage';
import { StaffTeamPage } from '../pages/StaffTeamPage';
import { TvDisplayPage } from '../pages/TvDisplayPage';
import { MemberIdCardPage } from '../pages/MemberIdCardPage';
import { ClassModeRoute } from './ClassModeRoute';
import { ProtectedRoute, RoleHomeRedirect } from './ProtectedRoute';

const demo = import.meta.env.VITE_DEMO === 'true';

const staffAuditRoute = demo
  ? []
  : [{ path: 'staff/audit' as const, element: <AuditPage /> }];

export const router = createBrowserRouter([
  {
    errorElement: <RouteErrorPage />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/setup', element: <Navigate to="/setup/password" replace /> },
      { path: '/setup/password', element: <PasswordSetupPage /> },
      { path: '/setup/organization', element: <SetupOrganizationPage /> },
      { path: '/join/:slug', element: <JoinApplicationPage /> },
      { path: '/tv/:code', element: <TvDisplayPage /> },
      {
        element: <AppShell />,
        children: [
          {
            errorElement: <RouteErrorPage />,
            children: [
              {
                // Outside ProtectedRoute: class mode opens from the cached kit with no network (SYNC-14).
                path: 'teach',
                element: <ClassModeRoute />,
                children: [
                  { index: true, element: <TodayPage /> },
                  { path: ':id', element: <ClassSessionPage /> },
                  { path: ':id/attendance', element: <ClassSessionPage /> },
                  { path: ':id/hifz', element: <HifzLogPage /> },
                ],
              },
              {
                element: <ProtectedRoute />,
                children: [
                  { index: true, element: <RoleHomeRedirect /> },
                  { path: 'staff', element: <StaffHomePage /> },
                  { path: 'staff/decisions', element: <StaffDecisionsPage /> },
                  { path: 'staff/alerts', element: <StaffAlertsPage /> },
                  { path: 'staff/plans', element: <StaffPlansPage /> },
                  {
                    path: 'staff/motivation',
                    element: <StaffMotivationPage />,
                  },
                  { path: 'staff/team', element: <StaffTeamPage /> },
                  { path: 'staff/placement', element: <StaffPlacementPage /> },
                  { path: 'staff/members', element: <StaffMembersPage /> },
                  {
                    path: 'staff/members/accounts',
                    element: <StaffAccountManagementPage />,
                  },
                  { path: 'staff/members/:id', element: <MemberDetailPage /> },
                  {
                    path: 'staff/members/:id/id-card',
                    element: <MemberIdCardPage />,
                  },
                  {
                    path: 'staff/roles',
                    element: <RolesPage />,
                  },
                  { path: 'staff/courses', element: <CoursesPage /> },
                  {
                    path: 'staff/programs/:id',
                    element: <ProgramDetailPage />,
                  },
                  { path: 'staff/courses/:id', element: <CourseDetailPage /> },
                  { path: 'staff/doroos', element: <DoroosPage /> },
                  { path: 'staff/doroos/:id', element: <DoroosDetailPage /> },
                  { path: 'staff/calendar', element: <StaffCalendarPage /> },
                  { path: 'staff/materials', element: <MaterialsPage /> },
                  { path: 'member/courses/:id', element: <CourseDetailPage /> },
                  { path: 'staff/organization', element: <OrganizationPage /> },
                  ...staffAuditRoute,
                  { path: 'staff/excuses', element: <ExcusesPage /> },
                  { path: 'staff/events', element: <FailedEventsPage /> },
                  { path: 'staff/reports', element: <ReportsPage /> },
                  {
                    path: 'staff/reports/cards/:id',
                    element: <ReportCardDetailPage listPath="/staff/reports" />,
                  },
                  { path: 'teach/reports', element: <ReportsPage /> },
                  {
                    path: 'teach/reports/cards/:id',
                    element: <ReportCardDetailPage listPath="/teach/reports" />,
                  },
                  {
                    path: 'member/reports/cards/:id',
                    element: <ReportCardDetailPage listPath="/member" />,
                  },
                  {
                    path: 'guardian/reports/cards/:id',
                    element: <ReportCardDetailPage listPath="/guardian" />,
                  },
                  { path: 'notifications', element: <NotificationsPage /> },
                  { path: 'member', element: <MemberHomePage /> },
                  { path: 'member/profile', element: <MemberProfilePage /> },
                  {
                    path: 'member/sessions/:id',
                    element: <MemberStudySessionPage />,
                  },
                  { path: 'guardian', element: <GuardianHomePage /> },
                  {
                    path: 'guardian/members/:id',
                    element: <GuardianMemberPage />,
                  },
                  { path: '*', element: <NotFoundPage /> },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
]);
