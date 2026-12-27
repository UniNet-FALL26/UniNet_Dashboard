import React, { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation, useParams, Link } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { DashboardLayout } from './components/layout/DashboardLayout';
import { isPathAllowedForRole, roleDefaultRoutes } from './data/navigation';

// Pages
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { UnauthorizedPage } from './pages/UnauthorizedPage';
import { StaffProfilePage } from './pages/StaffProfilePage';

// Admin Pages
import { FinancePage } from './pages/admin/FinancePage';
import { StaffPage } from './pages/admin/StaffPage';
import { ServicePackagesPage } from './pages/admin/ServicePackagesPage';
import { SkillsPage } from './pages/admin/SkillsPage';
import { SpecializationsPage } from './pages/admin/SpecializationsPage';
import { AdminProjectsPage } from './pages/admin/ProjectsPage';
import { ProjectVerificationsPage } from './pages/admin/ProjectVerificationsPage';
import { ProjectVerificationDetailPage } from './pages/admin/ProjectVerificationDetailPage';
import { AssessorsPage } from './pages/admin/AssessorsPage';
import { AssessorDetailPage } from './pages/admin/AssessorDetailPage';
import { AssessorOnboardingDetailPage } from './pages/admin/AssessorOnboardingDetailPage';

// Moderator Pages
import { JobPostingsPage } from './pages/moderator/JobPostingsPage';
import { CareerProfilesPage } from './pages/moderator/CareerProfilesPage';
import { CommunityPostsPage } from './pages/moderator/CommunityPostsPage';
import { AdvertisementsPage } from './pages/moderator/AdvertisementsPage';
import { ComplaintsPage } from './pages/moderator/ComplaintsPage';
import { ComplaintDetailPage } from './pages/moderator/ComplaintDetailPage';

// Shared / Management Pages
import { NotificationsPage } from './pages/NotificationsPage';
import { NotificationBroadcastsPage } from './pages/admin/NotificationBroadcastsPage';
import { ActivityLogsPage } from './pages/ActivityLogsPage';
import { UsersPage } from './pages/admin/UsersPage';
import { UserDetailPage } from './pages/admin/UserDetailPage';
import { AccountVerificationsPage } from './pages/admin/AccountVerificationsPage';
import { AccountVerificationDetailPage } from './pages/admin/AccountVerificationDetailPage';

// Accountant Pages
import { AccountantStatisticsPage } from './pages/accountant/AccountantStatisticsPage';
import { AccountantWithdrawalsPage } from './pages/accountant/AccountantWithdrawalsPage';
import { AccountantSettingsPage } from './pages/accountant/AccountantSettingsPage';
import { AccountantRefundsPage } from './pages/accountant/AccountantRefundsPage';
import { getLastActivePath, setLastActivePath } from './utils/navigation-history';

// Component tự động theo dõi và lưu lại route đang truy cập
const LocationTracker: React.FC = () => {
  const location = useLocation();
  const { currentUser } = useAuth();

  useEffect(() => {
    if (currentUser && isPathAllowedForRole(location.pathname, currentUser.role)) {
      const fullPath = location.pathname + location.search + location.hash;
      setLastActivePath(fullPath);
    }
  }, [location, currentUser]);

  return null;
};

// Component điều hướng thông minh tại trang gốc "/"
const RootRedirect: React.FC = () => {
  const { currentUser, isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-slate-50 text-slate-600">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-medium text-slate-500">Đang khởi tạo...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated || !currentUser) {
    return <Navigate to="/login" replace />;
  }

  return <Navigate to={getLastActivePath(currentUser.role)} replace />;
};

// Thông báo khi người dùng mở URL cũ của chức năng Kiểm duyệt dự án đã gỡ bỏ
const RemovedProjectModerationNotice: React.FC = () => {
  const { currentUser } = useAuth();
  const fallbackRoute = currentUser ? roleDefaultRoutes[currentUser.role] : '/';

  return (
    <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs space-y-4">
      <h1 className="text-lg font-bold text-slate-900">
        Chức năng kiểm duyệt dự án đã được gỡ bỏ.
      </h1>
      <p className="text-sm text-slate-500">
        Vui lòng quay lại trang tổng quan hoặc sử dụng mục Thẩm định dự án nếu cần xử lý hồ sơ thẩm định.
      </p>
      <div className="pt-2">
        <Link
          to={fallbackRoute}
          className="inline-flex items-center justify-center rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors"
        >
          Quay lại trang tổng quan
        </Link>
      </div>
    </div>
  );
};

// Redirect helpers for legacy assessor routes preserving IDs
const RedirectOnboardingDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  return <Navigate to={id ? `/admin/assessors/onboardings/${encodeURIComponent(id)}` : '/admin/assessors?tab=onboardings'} replace />;
};

const RedirectAssessorStatsDetail: React.FC = () => {
  const { assessorId } = useParams<{ assessorId: string }>();
  return <Navigate to={assessorId ? `/admin/assessors/${encodeURIComponent(assessorId)}?tab=history` : '/admin/assessors'} replace />;
};

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <AuthProvider>
        <LocationTracker />
        <Routes>
          {/* Trang chủ & Xác thực */}
          <Route path="/" element={<RootRedirect />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/unauthorized" element={<UnauthorizedPage />} />

          {/* Phân vùng Admin */}
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <DashboardLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="/admin/users" replace />} />
            <Route path="profile" element={<StaffProfilePage />} />
            <Route path="users" element={<UsersPage />} />
            <Route path="users/:id" element={<UserDetailPage />} />
            <Route path="staff" element={<StaffPage />} />
            <Route path="student-verifications" element={<AccountVerificationsPage kind="student" />} />
            <Route path="student-verifications/:id" element={<AccountVerificationDetailPage kind="student" />} />
            <Route path="partner-verifications" element={<AccountVerificationsPage kind="partner" />} />
            <Route path="partner-verifications/:id" element={<AccountVerificationDetailPage kind="partner" />} />

            {/* Kiểm duyệt */}
            <Route path="project-moderation/*" element={<RemovedProjectModerationNotice />} />
            <Route path="community-posts" element={<CommunityPostsPage />} />
            <Route path="complaints" element={<ComplaintsPage />} />
            <Route path="complaints/:reportId" element={<ComplaintDetailPage />} />
            <Route path="career-profiles" element={<CareerProfilesPage />} />
            <Route path="job-postings" element={<JobPostingsPage />} />
            <Route path="projects" element={<AdminProjectsPage />} />
            <Route path="project-verifications" element={<ProjectVerificationsPage />} />
            <Route path="project-verifications/:id" element={<ProjectVerificationDetailPage />} />

            {/* Quản lý thẩm định viên tập trung */}
            <Route path="assessors" element={<AssessorsPage />} />
            <Route path="assessors/onboardings/:onboardingId" element={<AssessorOnboardingDetailPage />} />
            <Route path="assessors/:profileId" element={<AssessorDetailPage />} />

            {/* Redirect các route cũ */}
            <Route path="assessor-statistics" element={<Navigate to="/admin/assessors" replace />} />
            <Route path="assessor-statistics/:assessorId" element={<RedirectAssessorStatsDetail />} />
            <Route path="assessor-onboardings" element={<Navigate to="/admin/assessors?tab=onboardings" replace />} />
            <Route path="assessor-onboardings/:id" element={<RedirectOnboardingDetail />} />

            {/* Tài chính & Kế toán */}
            <Route path="statistics" element={<AccountantStatisticsPage />} />
            <Route path="withdrawals" element={<AccountantWithdrawalsPage />} />
            <Route path="refunds" element={<AccountantRefundsPage />} />
            <Route path="financial-settings" element={<AccountantSettingsPage />} />
            <Route path="revenue" element={<FinancePage />} />
            <Route path="finance" element={<FinancePage />} />

            {/* Hệ thống */}
            <Route path="advertisements" element={<AdvertisementsPage />} />
            <Route path="notifications" element={<NotificationsPage />} />
            <Route path="notification-broadcasts" element={<NotificationBroadcastsPage />} />
            <Route path="activity-logs" element={<ActivityLogsPage />} />
            <Route path="skills" element={<SkillsPage />} />
            <Route path="specializations" element={<SpecializationsPage />} />
            <Route path="service-packages" element={<ServicePackagesPage />} />
          </Route>

          {/* Phân vùng Moderator */}
          <Route
            path="/moderator"
            element={
              <ProtectedRoute allowedRoles={['moderator']}>
                <DashboardLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="/moderator/advertisements" replace />} />
            <Route path="profile" element={<StaffProfilePage />} />
            <Route path="projects/*" element={<RemovedProjectModerationNotice />} />
            <Route path="community-posts" element={<CommunityPostsPage />} />
            <Route path="complaints" element={<ComplaintsPage />} />
            <Route path="complaints/:reportId" element={<ComplaintDetailPage />} />
            <Route path="notifications" element={<NotificationsPage />} />
            <Route path="activity-logs" element={<ActivityLogsPage />} />

            {/* Các route phụ trợ của Moderator */}
            <Route path="job-postings" element={<JobPostingsPage />} />
            <Route path="career-profiles" element={<CareerProfilesPage />} />
            <Route path="advertisements" element={<AdvertisementsPage />} />
            <Route path="users" element={<UsersPage />} />
            <Route path="users/:id" element={<UserDetailPage />} />
            <Route path="student-verifications" element={<AccountVerificationsPage kind="student" />} />
            <Route path="student-verifications/:id" element={<AccountVerificationDetailPage kind="student" />} />
            <Route path="partner-verifications" element={<AccountVerificationsPage kind="partner" />} />
            <Route path="partner-verifications/:id" element={<AccountVerificationDetailPage kind="partner" />} />
          </Route>

          {/* Phân vùng Accountant */}
          <Route
            path="/accountant"
            element={
              <ProtectedRoute allowedRoles={['accountant']}>
                <DashboardLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="statistics" replace />} />
            <Route path="profile" element={<StaffProfilePage />} />
            <Route path="statistics" element={<AccountantStatisticsPage />} />
            <Route path="withdrawals" element={<AccountantWithdrawalsPage />} />
            <Route path="refunds" element={<AccountantRefundsPage />} />
            <Route path="financial-settings" element={<AccountantSettingsPage />} />
            <Route path="notifications" element={<NotificationsPage />} />
            <Route path="activity-logs" element={<ActivityLogsPage />} />
            <Route path="finance" element={<AccountantStatisticsPage />} />
          </Route>

          {/* Phân vùng Verifier */}
          <Route
            path="/verifier"
            element={
              <ProtectedRoute allowedRoles={['verifier']}>
                <DashboardLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="student-verifications" replace />} />
            <Route path="profile" element={<StaffProfilePage />} />
            <Route path="student-verifications" element={<AccountVerificationsPage kind="student" />} />
            <Route path="student-verifications/:id" element={<AccountVerificationDetailPage kind="student" />} />
            <Route path="partner-verifications" element={<AccountVerificationsPage kind="partner" />} />
            <Route path="partner-verifications/:id" element={<AccountVerificationDetailPage kind="partner" />} />
            <Route path="notifications" element={<NotificationsPage />} />
            <Route path="activity-logs" element={<ActivityLogsPage />} />
            <Route path="users" element={<UsersPage />} />
            <Route path="users/:id" element={<UserDetailPage />} />
          </Route>

          {/* Fallback 404 cho mọi route không xác định */}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
};

export default App;
