import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate, useLocation, useSearchParams, Link } from 'react-router-dom';
import axios from 'axios';
import {
  ArrowLeft,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  X,
  Loader2,
  User,
  Briefcase,
  FileSignature,
  History,
  BarChart3,
  ExternalLink,
  Mail,
  Phone,
  MapPin,
  ShieldCheck,
  Eye,
  ChevronLeft,
  ChevronRight,
  Filter,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAdminManagement } from '../../context/admin-management-context';
import { adminPermissions } from '../../types/admin-management';
import { adminAssessorsService } from '../../services/admin-assessors.service';
import { assessorOnboardingService } from '../../services/assessor-onboarding.service';
import { adminAssignmentsService } from '../../services/admin-assignments.service';
import { getApiErrorMessage } from '../../services/api';
import {
  accountStatusLabels,
  accountStatusStyles,
  formatAssessorDateTime,
  isSafeHttpUrl,
  type AdminAssessorDetail,
  type AccountStatus,
} from '../../types/admin-assessors';
import type { AssessorOnboardingReviewResponse } from '../../types/assessor-onboarding';
import {
  VerificationAssignmentStatus,
  verificationAssignmentStatusLabels,
  verificationAssignmentStatusStyles,
  ProjectVerificationStatus,
  projectVerificationStatusLabels,
  projectVerificationStatusStyles,
  type AssignmentsResponse,
  type AssignmentResponse,
  type AssignmentDetailResponse,
} from '../../types/admin-project-verifications';
import { AccountAvatar } from '../../components/management/ManagementUI';
import { AssessorSpecializationsPanel } from '../../components/admin/AssessorSpecializationsPanel';
import { AssessorOnboardingDetailView } from '../../components/admin/AssessorOnboardingDetailView';
import { AssessorStatisticsPanel } from '../../components/admin/AssessorStatisticsPanel';
import { getCriterionLabelVi, getConditionLabelVi } from '../../utils/assessment-labels';
import { formatProjectVersion } from '../../utils/project-version';

type DetailTabKey = 'profile' | 'onboarding' | 'history' | 'statistics';

const outcomeLabel = (outcome?: ProjectVerificationStatus | null): string => {
  if (outcome === null || outcome === undefined) return 'Chưa có kết quả';
  return projectVerificationStatusLabels[outcome] ?? 'Chưa có kết quả';
};

export const AssessorDetailPage: React.FC = () => {
  const { profileId } = useParams<{ profileId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { currentUser } = useAuth();
  const access = useAdminManagement();
  const isAdmin = currentUser?.role === 'admin';

  const navState = (location.state as { returnTo?: string } | null) ?? null;
  const backTarget = navState?.returnTo || '/admin/assessors?tab=assessors';

  const rawTab = searchParams.get('tab');
  const activeTab: DetailTabKey =
    rawTab === 'onboarding' || rawTab === 'history' || rawTab === 'statistics' ? rawTab : 'profile';

  // Toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMessage(null), 4000);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Basic Profile State
  const [detail, setDetail] = useState<AdminAssessorDetail | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(true);
  const [detailError, setDetailError] = useState<string | null>(null);

  // Onboarding Tab State (lazy loaded)
  const [onboardingDetail, setOnboardingDetail] = useState<AssessorOnboardingReviewResponse | null>(null);
  const [isLoadingOnboarding, setIsLoadingOnboarding] = useState(false);
  const [onboardingError, setOnboardingError] = useState<string | null>(null);
  const [loadedOnboardingId, setLoadedOnboardingId] = useState<string | null>(null);

  // History Tab State (lazy loaded)
  const [historyData, setHistoryData] = useState<AssignmentsResponse | null>(null);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyPageSize] = useState(10);
  const [historyStatus, setHistoryStatus] = useState<string>('');
  const [historyReloadKey, setHistoryReloadKey] = useState(0);
  const [statisticsReloadKey, setStatisticsReloadKey] = useState(0);

  // Assignment Detail Modal
  const [selectedAssignment, setSelectedAssignment] = useState<AssignmentResponse | null>(null);
  const [assignmentDetail, setAssignmentDetail] = useState<AssignmentDetailResponse | null>(null);
  const [isLoadingAssignmentDetail, setIsLoadingAssignmentDetail] = useState(false);
  const [assignmentDetailError, setAssignmentDetailError] = useState<string | null>(null);
  const assignmentAbortRef = useRef<AbortController | null>(null);
  const reportRubric = assignmentDetail?.report?.assessment?.rubric ?? assignmentDetail?.assessmentRubric;

  // Fetch basic assessor detail
  const fetchDetail = useCallback(
    async (showSpinner = true, signal?: AbortSignal) => {
      if (!profileId) return;
      if (showSpinner) setIsLoadingDetail(true);
      setDetailError(null);
      try {
        const res = await adminAssessorsService.detail(profileId, signal);
        if (!signal?.aborted) {
          setDetail(res);
          setIsLoadingDetail(false);
        }
      } catch (err: unknown) {
        if (!signal?.aborted) {
          if (axios.isAxiosError(err)) {
            const status = err.response?.status;
            const data = err.response?.data as { code?: string; message?: string } | undefined;
            if (status === 404 || data?.code === 'ASSESSOR_NOT_FOUND') {
              setDetailError('Không tìm thấy hồ sơ thẩm định viên.');
            } else if (status === 401) {
              setDetailError('Phiên đăng nhập không hợp lệ hoặc đã hết hạn.');
            } else if (status === 403 || data?.code === 'FORBIDDEN') {
              setDetailError('Bạn không có quyền thực hiện thao tác này.');
            } else {
              setDetailError(getApiErrorMessage(err, 'Không thể tải thông tin thẩm định viên.'));
            }
          } else {
            setDetailError('Không thể kết nối, vui lòng kiểm tra trạng thái hoặc thử lại.');
          }
          setIsLoadingDetail(false);
        }
      }
    },
    [profileId]
  );

  useEffect(() => {
    if (!isAdmin) return;
    const controller = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchDetail(true, controller.signal);
    return () => controller.abort();
  }, [isAdmin, fetchDetail]);

  // Lazy load onboarding detail ONLY when tab=onboarding and onboardingId exists
  const fetchOnboarding = useCallback(
    async (showSpinner = true, signal?: AbortSignal): Promise<AssessorOnboardingReviewResponse | null> => {
      const onboardingId = detail?.onboardingId;
      if (!onboardingId) return null;
      if (showSpinner) setIsLoadingOnboarding(true);
      setOnboardingError(null);
      try {
        const res = await assessorOnboardingService.getDetail(onboardingId, signal);
        if (!signal?.aborted) {
          setOnboardingDetail(res);
          setLoadedOnboardingId(onboardingId);
          setIsLoadingOnboarding(false);
          return res;
        }
        return null;
      } catch (err: unknown) {
        if (!signal?.aborted) {
          if (axios.isAxiosError(err)) {
            const status = err.response?.status;
            const data = err.response?.data as { code?: string; message?: string } | undefined;
            if (status === 404 || data?.code === 'ONBOARDING_NOT_FOUND') {
              setOnboardingError('Không tìm thấy hồ sơ tham gia nền tảng.');
            } else if (status === 403 || data?.code === 'FORBIDDEN') {
              setOnboardingError('Bạn không có quyền xem hồ sơ tham gia nền tảng.');
            } else if (status === 503 || data?.code === 'CONTRACTS_DISABLED') {
              setOnboardingError('Chức năng hợp đồng/tham gia nền tảng chưa được cấu hình.');
            } else {
              setOnboardingError(getApiErrorMessage(err, 'Không thể tải hồ sơ tham gia nền tảng.'));
            }
          } else {
            setOnboardingError('Không thể kết nối, vui lòng kiểm tra trạng thái hoặc thử lại.');
          }
          setIsLoadingOnboarding(false);
        }
        return null;
      }
    },
    [detail?.onboardingId]
  );

  useEffect(() => {
    if (!isAdmin || activeTab !== 'onboarding') return;
    if (!detail?.onboardingId) return;
    if (loadedOnboardingId === detail.onboardingId && onboardingDetail) return;

    const controller = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchOnboarding(true, controller.signal);
    return () => controller.abort();
  }, [isAdmin, activeTab, detail?.onboardingId, loadedOnboardingId, onboardingDetail, fetchOnboarding]);

  // Lazy load assignment history ONLY when tab=history
  useEffect(() => {
    if (!isAdmin || activeTab !== 'history' || !profileId) return;
    const controller = new AbortController();

    const statusParam =
      historyStatus === '0' ||
      historyStatus === '1' ||
      historyStatus === '2' ||
      historyStatus === '3'
        ? (Number(historyStatus) as VerificationAssignmentStatus)
        : undefined;

    async function fetchHistory() {
      setIsLoadingHistory(true);
      setHistoryError(null);
      try {
        const res = await adminAssignmentsService.getAssessorHistory(
          profileId!,
          historyPage,
          historyPageSize,
          statusParam,
          controller.signal
        );
        if (!controller.signal.aborted) {
          if (res.assignments.length === 0 && res.totalPages > 0 && historyPage > res.totalPages) {
            setHistoryPage(res.totalPages);
            return;
          }
          setHistoryData(res);
          setIsLoadingHistory(false);
        }
      } catch (err: unknown) {
        if (!controller.signal.aborted) {
          if (axios.isAxiosError(err)) {
            const status = err.response?.status;
            const data = err.response?.data as { code?: string; message?: string } | undefined;
            if (status === 400 && data?.code === 'INVALID_ASSIGNMENT_STATUS') {
              setHistoryError('Trạng thái ca thẩm định không hợp lệ.');
            } else if (status === 404 || data?.code === 'ASSESSOR_NOT_FOUND') {
              setHistoryError('Không tìm thấy hồ sơ thẩm định viên.');
            } else if (status === 403 || data?.code === 'FORBIDDEN') {
              setHistoryError('Bạn không có quyền xem lịch sử thẩm định.');
            } else {
              setHistoryError(getApiErrorMessage(err, 'Không thể tải lịch sử thẩm định.'));
            }
          } else {
            setHistoryError('Không thể kết nối, vui lòng kiểm tra trạng thái hoặc thử lại.');
          }
          setIsLoadingHistory(false);
        }
      }
    }

    void fetchHistory();
    return () => controller.abort();
  }, [isAdmin, activeTab, profileId, historyPage, historyPageSize, historyStatus, historyReloadKey]);

  const handleTabChange = (tab: DetailTabKey) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (tab === 'profile') next.delete('tab');
        else next.set('tab', tab);
        return next;
      },
      { replace: true }
    );
  };

  const handleOpenAssignmentDetail = async (assignment: AssignmentResponse) => {
    assignmentAbortRef.current?.abort();
    const controller = new AbortController();
    assignmentAbortRef.current = controller;

    setSelectedAssignment(assignment);
    setAssignmentDetail(null);
    setAssignmentDetailError(null);
    setIsLoadingAssignmentDetail(true);

    try {
      const res = await adminAssignmentsService.getAssignmentDetail(assignment.id, controller.signal);
      if (!controller.signal.aborted) {
        setAssignmentDetail(res);
        setIsLoadingAssignmentDetail(false);
      }
    } catch (err: unknown) {
      if (!controller.signal.aborted) {
        setAssignmentDetailError(
          axios.isAxiosError(err) && err.response?.status === 404
            ? 'Không tìm thấy ca thẩm định.'
            : axios.isAxiosError(err) && err.response?.status === 403
              ? 'Bạn không có quyền xem thông tin này.'
              : getApiErrorMessage(err, 'Không thể tải chi tiết ca thẩm định. Vui lòng thử lại.')
        );
        setIsLoadingAssignmentDetail(false);
      }
    }
  };

  const handleCloseAssignmentDetail = () => {
    assignmentAbortRef.current?.abort();
    setSelectedAssignment(null);
    setAssignmentDetail(null);
    setAssignmentDetailError(null);
  };

  if (!isAdmin) {
    return (
      <div className="p-6 max-w-2xl mx-auto text-center py-20 space-y-3">
        <AlertCircle className="w-8 h-8 text-red-500 mx-auto" />
        <h2 className="text-base font-bold text-slate-900">Không có quyền truy cập</h2>
        <p className="text-xs text-slate-600">Chỉ Quản trị viên mới có thể xem chi tiết thẩm định viên.</p>
      </div>
    );
  }

  if (isLoadingDetail) {
    return (
      <div className="py-24 text-center text-slate-500">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600 mx-auto mb-3" />
        <p className="text-xs font-medium">Đang tải thông tin thẩm định viên...</p>
      </div>
    );
  }

  if (detailError || !detail) {
    return (
      <div className="p-6 max-w-2xl mx-auto space-y-4 text-center py-20 animate-fade-in">
        <div className="w-12 h-12 bg-red-50 text-red-600 rounded-full flex items-center justify-center mx-auto">
          <AlertCircle className="w-6 h-6" />
        </div>
        <h2 className="text-base font-bold text-slate-900">Không thể hiển thị hồ sơ</h2>
        <p className="text-xs text-slate-600">{detailError || 'Không tìm thấy hồ sơ thẩm định viên.'}</p>
        <div className="flex items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => navigate(backTarget)}
            className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition"
          >
            Quay lại danh sách
          </button>
          <button
            type="button"
            onClick={() => void fetchDetail(true)}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-xl hover:bg-blue-700 transition"
          >
            Thử lại
          </button>
        </div>
      </div>
    );
  }

  const statusStyle = accountStatusStyles[detail.status as AccountStatus] || accountStatusStyles[0];
  const statusLabel = accountStatusLabels[detail.status as AccountStatus] || 'Không xác định';
  const canManageSpecs = isAdmin && access.has(adminPermissions.staffManage);
  const currentDetailUrl = `${location.pathname}${location.search}`;

  const specNameSet = new Set(detail.specializations.map((s) => s.name.trim().toLowerCase()));
  const extraExpertise = (detail.assessorJson?.expertise ?? []).filter(
    (item) => item && !specNameSet.has(item.trim().toLowerCase())
  );

  const infoLinks = [
    { label: 'LinkedIn', url: detail.assessorJson?.linkedInUrl },
    { label: 'GitHub', url: detail.assessorJson?.gitHubUrl },
    { label: 'Portfolio', url: detail.assessorJson?.portfolioUrl },
  ].filter((item) => isSafeHttpUrl(item.url));

  return (
    <div className="space-y-6 animate-fade-in max-w-7xl mx-auto">
      {/* Toast Alert */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-xl shadow-lg animate-in fade-in slide-in-from-top-3">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="text-xs font-semibold">{toastMessage}</span>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="ml-2 text-emerald-600 hover:text-emerald-800"
            aria-label="Đóng thông báo"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Top Navigation */}
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => navigate(backTarget)}
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors bg-white px-3.5 py-2 rounded-xl border border-slate-200 shadow-xs"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Quay lại danh sách thẩm định viên</span>
        </button>

        <button
          type="button"
          onClick={() => {
            void fetchDetail(false);
            if (activeTab === 'onboarding' && detail.onboardingId) {
              void fetchOnboarding(false);
            }
            if (activeTab === 'history') {
              setHistoryReloadKey((k) => k + 1);
            }
            if (activeTab === 'statistics') {
              setStatisticsReloadKey((k) => k + 1);
            }
          }}
          className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl shadow-xs transition flex items-center gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Làm mới</span>
        </button>
      </div>

      {/* Profile Header Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="shrink-0">
            <AccountAvatar name={detail.fullName} url={detail.avatarUrl} />
          </div>
          <div className="flex-1 min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900 tracking-tight truncate">
                {detail.fullName}
              </h1>
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${statusStyle.bg} ${statusStyle.text} ${statusStyle.border}`}
              >
                {statusLabel}
              </span>
              {detail.isVerified && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                  <ShieldCheck className="w-3 h-3" />
                  <span>Đã xác minh hồ sơ</span>
                </span>
              )}
              {detail.emailVerified && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Email đã xác thực
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              {detail.assessorJson?.jobTitle || 'Thẩm định viên'}
              {detail.assessorJson?.companyName ? ` · ${detail.assessorJson.companyName}` : ''}
              {detail.email ? ` · ${detail.email}` : ''}
            </p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-slate-200">
        <nav className="flex flex-wrap gap-2" aria-label="Tab chi tiết thẩm định viên">
          <button
            type="button"
            onClick={() => handleTabChange('profile')}
            aria-selected={activeTab === 'profile'}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
              activeTab === 'profile'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300'
            }`}
          >
            <User className="w-4 h-4" />
            <span>Thông tin cá nhân</span>
          </button>

          <button
            type="button"
            onClick={() => handleTabChange('onboarding')}
            aria-selected={activeTab === 'onboarding'}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
              activeTab === 'onboarding'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300'
            }`}
          >
            <FileSignature className="w-4 h-4" />
            <span>Hồ sơ tham gia nền tảng</span>
          </button>

          <button
            type="button"
            onClick={() => handleTabChange('history')}
            aria-selected={activeTab === 'history'}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
              activeTab === 'history'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300'
            }`}
          >
            <History className="w-4 h-4" />
            <span>Lịch sử thẩm định</span>
          </button>

          <button
            type="button"
            onClick={() => handleTabChange('statistics')}
            aria-selected={activeTab === 'statistics'}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
              activeTab === 'statistics'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            <span>Thống kê thẩm định</span>
          </button>
        </nav>
      </div>

      {/* Tab 1: Profile */}
      {activeTab === 'profile' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Personal Information */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
              <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2 border-b border-slate-100 pb-2.5">
                <User className="w-4 h-4 text-blue-600" />
                Thông tin cá nhân
              </h2>
              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between gap-4 py-1 border-b border-slate-50">
                  <span className="text-slate-500 shrink-0">Họ và tên:</span>
                  <span className="font-semibold text-slate-900 text-right">{detail.fullName}</span>
                </div>
                <div className="flex justify-between gap-4 py-1 border-b border-slate-50">
                  <span className="text-slate-500 shrink-0">Nickname:</span>
                  <span className="font-medium text-slate-700 text-right">{detail.nickname || '—'}</span>
                </div>
                <div className="flex justify-between gap-4 py-1 border-b border-slate-50">
                  <span className="text-slate-500 shrink-0 flex items-center gap-1">
                    <Mail className="w-3.5 h-3.5" />
                    Email đăng nhập:
                  </span>
                  <span className="font-semibold text-slate-800 text-right break-all">
                    {detail.email}
                  </span>
                </div>
                <div className="flex justify-between gap-4 py-1 border-b border-slate-50">
                  <span className="text-slate-500 shrink-0">Email liên hệ:</span>
                  <span className="font-medium text-slate-700 text-right break-all">
                    {detail.contactEmail || '—'}
                  </span>
                </div>
                <div className="flex justify-between gap-4 py-1 border-b border-slate-50">
                  <span className="text-slate-500 shrink-0 flex items-center gap-1">
                    <Phone className="w-3.5 h-3.5" />
                    Số điện thoại:
                  </span>
                  <span className="font-medium text-slate-700 text-right">{detail.phone || '—'}</span>
                </div>
                <div className="flex justify-between gap-4 py-1 border-b border-slate-50">
                  <span className="text-slate-500 shrink-0 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5" />
                    Địa chỉ:
                  </span>
                  <span className="font-medium text-slate-700 text-right">{detail.address || '—'}</span>
                </div>
                <div className="flex justify-between gap-4 py-1 border-b border-slate-50">
                  <span className="text-slate-500 shrink-0">Ngày tạo tài khoản:</span>
                  <span className="font-medium text-slate-700 text-right">
                    {formatAssessorDateTime(detail.createdAt)}
                  </span>
                </div>
                <div className="flex justify-between gap-4 py-1 border-b border-slate-50">
                  <span className="text-slate-500 shrink-0">Ngày kích hoạt:</span>
                  <span className="font-medium text-slate-700 text-right">
                    {formatAssessorDateTime(detail.activatedAt)}
                  </span>
                </div>
                <div className="flex justify-between gap-4 py-1">
                  <span className="text-slate-500 shrink-0">Cập nhật hồ sơ:</span>
                  <span className="font-medium text-slate-700 text-right">
                    {formatAssessorDateTime(detail.updatedAt)}
                  </span>
                </div>
                {detail.bio && (
                  <div className="pt-2 border-t border-slate-100 space-y-1">
                    <span className="text-slate-500 block">Giới thiệu:</span>
                    <p className="text-slate-700 whitespace-pre-wrap leading-relaxed">{detail.bio}</p>
                  </div>
                )}
              </div>
            </div>

            {/* Professional Information */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
              <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2 border-b border-slate-100 pb-2.5">
                <Briefcase className="w-4 h-4 text-indigo-600" />
                Thông tin chuyên môn
              </h2>
              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between gap-4 py-1 border-b border-slate-50">
                  <span className="text-slate-500 shrink-0">Chức danh:</span>
                  <span className="font-semibold text-slate-900 text-right">
                    {detail.assessorJson?.jobTitle || '—'}
                  </span>
                </div>
                <div className="flex justify-between gap-4 py-1 border-b border-slate-50">
                  <span className="text-slate-500 shrink-0">Đơn vị / Công ty:</span>
                  <span className="font-medium text-slate-700 text-right">
                    {detail.assessorJson?.companyName || '—'}
                  </span>
                </div>
                <div className="flex justify-between gap-4 py-1 border-b border-slate-50">
                  <span className="text-slate-500 shrink-0">Năm kinh nghiệm:</span>
                  <span className="font-medium text-slate-700 text-right">
                    {detail.assessorJson?.yearsOfExperience !== null &&
                    detail.assessorJson?.yearsOfExperience !== undefined
                      ? `${detail.assessorJson.yearsOfExperience} năm`
                      : '—'}
                  </span>
                </div>
                <div className="flex justify-between gap-4 py-1 border-b border-slate-50">
                  <span className="text-slate-500 shrink-0">Học vấn:</span>
                  <span className="font-medium text-slate-700 text-right">
                    {detail.assessorJson?.education || '—'}
                  </span>
                </div>
                <div className="flex justify-between gap-4 py-1 border-b border-slate-50">
                  <span className="text-slate-500 shrink-0">Trường đại học:</span>
                  <span className="font-medium text-slate-700 text-right">
                    {detail.assessorJson?.university || '—'}
                  </span>
                </div>
                {extraExpertise.length > 0 && (
                  <div className="py-1 border-b border-slate-50 space-y-1.5">
                    <span className="text-slate-500 block">Lĩnh vực chuyên môn bổ sung:</span>
                    <div className="flex flex-wrap gap-1.5">
                      {extraExpertise.map((item) => (
                        <span
                          key={item}
                          className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] bg-slate-100 text-slate-700"
                        >
                          {item}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {infoLinks.length > 0 && (
                  <div className="pt-1 space-y-1.5">
                    <span className="text-slate-500 block">Liên kết hồ sơ:</span>
                    <div className="flex flex-wrap gap-2">
                      {infoLinks.map((link) => (
                        <a
                          key={link.label}
                          href={link.url!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-blue-50 text-blue-700 border border-slate-200 text-[11px] font-semibold transition"
                        >
                          <span>{link.label}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Specializations Panel (single place, uses detail.specializations as initial value) */}
          <AssessorSpecializationsPanel
            key={detail.profileId}
            userId={detail.profileId}
            initialSpecializations={detail.specializations}
            canManage={canManageSpecs}
            onUpdated={(updatedSpecs) => {
              setDetail((prev) => (prev ? { ...prev, specializations: updatedSpecs } : prev));
              showToast('Đã cập nhật chuyên ngành.');
            }}
          />
        </div>
      )}

      {/* Tab 2: Onboarding (lazy loaded) */}
      {activeTab === 'onboarding' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6">
          {!detail.onboardingId ? (
            <div className="py-16 text-center text-slate-500 space-y-2">
              <FileSignature className="w-10 h-10 mx-auto text-slate-300" />
              <p className="text-sm font-semibold text-slate-700">
                Không có hồ sơ tham gia nền tảng liên kết với tài khoản này
              </p>
            </div>
          ) : isLoadingOnboarding ? (
            <div className="py-16 text-center text-slate-500">
              <Loader2 className="w-7 h-7 animate-spin text-blue-600 mx-auto mb-2" />
              <p className="text-xs font-medium">Đang tải hồ sơ tham gia nền tảng...</p>
            </div>
          ) : onboardingError ? (
            <div className="py-12 text-center space-y-3">
              <AlertCircle className="w-8 h-8 text-red-500 mx-auto" />
              <p className="text-xs text-slate-700 font-medium">{onboardingError}</p>
              <button
                type="button"
                onClick={() => void fetchOnboarding(true)}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition"
              >
                Thử lại
              </button>
            </div>
          ) : onboardingDetail ? (
            <AssessorOnboardingDetailView
              detail={onboardingDetail}
              isAdmin={isAdmin}
              profileId={detail.profileId}
              hideSpecializations
              variant="page"
              onRefreshDetail={async () => {
                const updated = await fetchOnboarding(false);
                void fetchDetail(false);
                return updated;
              }}
              onNotFound={(msg) => setOnboardingError(msg)}
              onToast={showToast}
            />
          ) : null}
        </div>
      )}

      {/* Tab 3: Assessment History (lazy loaded) */}
      {activeTab === 'history' && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-slate-500 font-medium">Trạng thái ca:</span>
              <select
                value={historyStatus}
                onChange={(e) => {
                  setHistoryStatus(e.target.value);
                  setHistoryPage(1);
                }}
                aria-label="Lọc trạng thái ca thẩm định"
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition"
              >
                <option value="">Tất cả trạng thái</option>
                <option value={String(VerificationAssignmentStatus.Assigned)}>Đã phân công</option>
                <option value={String(VerificationAssignmentStatus.Completed)}>Hoàn thành</option>
                <option value={String(VerificationAssignmentStatus.Overdue)}>Quá hạn</option>
                <option value={String(VerificationAssignmentStatus.Cancelled)}>Đã hủy</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => setHistoryReloadKey((k) => k + 1)}
              disabled={isLoadingHistory}
              className="px-3 py-2 text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg shadow-xs transition flex items-center gap-1.5 self-end sm:self-auto disabled:opacity-50"
            >
              <RotateCcw className={`w-3.5 h-3.5 ${isLoadingHistory ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            {historyError ? (
              <div className="p-8 text-center space-y-3">
                <AlertCircle className="w-8 h-8 text-red-500 mx-auto" />
                <p className="text-xs text-slate-700 font-medium">{historyError}</p>
                <button
                  type="button"
                  onClick={() => setHistoryReloadKey((k) => k + 1)}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition"
                >
                  Thử lại
                </button>
              </div>
            ) : isLoadingHistory ? (
              <div className="p-6 space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-12 bg-slate-100 animate-pulse rounded-lg" />
                ))}
              </div>
            ) : !historyData || historyData.assignments.length === 0 ? (
              <div className="py-16 text-center text-slate-500">
                <History className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                <p className="text-sm font-semibold text-slate-700">Chưa có ca thẩm định nào</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50/80 text-slate-600 border-b border-slate-200 font-semibold">
                      <th className="py-3.5 px-4">Dự án</th>
                      <th className="py-3.5 px-4 whitespace-nowrap">Ngày phân công</th>
                      <th className="py-3.5 px-4 whitespace-nowrap hidden lg:table-cell">Lịch dự kiến</th>
                      <th className="py-3.5 px-3 whitespace-nowrap">Trạng thái ca</th>
                      <th className="py-3.5 px-4 whitespace-nowrap hidden md:table-cell">Ngày hoàn thành</th>
                      <th className="py-3.5 px-3 whitespace-nowrap">Kết quả</th>
                      <th className="py-3.5 px-3 whitespace-nowrap text-right">Tổng điểm</th>
                      <th className="py-3.5 px-4 text-right whitespace-nowrap">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {historyData.assignments.map((row) => {
                      const aStyle =
                        verificationAssignmentStatusStyles[row.status] ||
                        verificationAssignmentStatusStyles[VerificationAssignmentStatus.Assigned];
                      const aLabel =
                        verificationAssignmentStatusLabels[row.status] || '—';

                      const hasOutcome = row.outcome !== null && row.outcome !== undefined;
                      const oStyle = hasOutcome
                        ? projectVerificationStatusStyles[row.outcome!]
                        : { bg: 'bg-slate-100', text: 'text-slate-600', border: 'border-slate-200' };

                      return (
                        <tr key={row.id} className="hover:bg-slate-50/80 transition">
                          <td className="py-3.5 px-4 font-semibold text-slate-900 max-w-xs truncate">
                            {row.projectTitle || <span className="text-slate-400 font-normal">—</span>}
                          </td>
                          <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                            {formatAssessorDateTime(row.assignedAt)}
                          </td>
                          <td className="py-3.5 px-4 text-slate-500 whitespace-nowrap hidden lg:table-cell">
                            {row.scheduledStartAt
                              ? `${formatAssessorDateTime(row.scheduledStartAt)}${
                                  row.scheduledEndAt ? ` – ${formatAssessorDateTime(row.scheduledEndAt)}` : ''
                                }`
                              : '—'}
                          </td>
                          <td className="py-3.5 px-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${aStyle.bg} ${aStyle.text} ${aStyle.border}`}
                            >
                              {aLabel}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-slate-500 whitespace-nowrap hidden md:table-cell">
                            {formatAssessorDateTime(row.completedAt)}
                          </td>
                          <td className="py-3.5 px-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${oStyle.bg} ${oStyle.text} ${oStyle.border}`}
                            >
                              {outcomeLabel(row.outcome)}
                            </span>
                          </td>
                          <td className="py-3.5 px-3 text-right font-semibold text-slate-800 whitespace-nowrap">
                            {row.totalScore !== null && row.totalScore !== undefined
                              ? row.totalScore
                              : '—'}
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => void handleOpenAssignmentDetail(row)}
                              aria-label="Xem chi tiết ca thẩm định"
                              title="Xem chi tiết"
                              className="px-3 py-1.5 text-xs font-semibold text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition inline-flex items-center gap-1.5"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Xem chi tiết</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination */}
            {historyData && historyData.totalPages > 0 && (
              <div className="px-6 py-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
                <div>
                  Tổng số ca: <span className="font-semibold text-slate-900">{historyData.totalItems}</span>{' '}
                  (Trang <span className="font-semibold text-slate-800">{historyData.page}</span> /{' '}
                  <span className="font-semibold text-slate-800">{historyData.totalPages}</span>)
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                    disabled={historyPage <= 1 || isLoadingHistory}
                    className="px-2.5 py-1.5 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition flex items-center gap-1"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Trước</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setHistoryPage((p) => Math.min(historyData.totalPages, p + 1))}
                    disabled={historyPage >= historyData.totalPages || isLoadingHistory}
                    className="px-2.5 py-1.5 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition flex items-center gap-1"
                  >
                    <span>Sau</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'statistics' && profileId && (
        <AssessorStatisticsPanel key={`${profileId}:${statisticsReloadKey}`} assessorId={profileId} />
      )}

      {/* Modal: Assignment Detail */}
      {selectedAssignment && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) handleCloseAssignmentDetail();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-label="Chi tiết ca thẩm định"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-3xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-4 shrink-0">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Chi tiết ca thẩm định
                </h3>
                <p className="text-xs text-slate-500">
                  {assignmentDetail?.project?.title || selectedAssignment.projectTitle || selectedAssignment.id}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCloseAssignmentDetail}
                aria-label="Đóng chi tiết ca thẩm định"
                className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
              {isLoadingAssignmentDetail ? (
                <div className="py-16 text-center text-slate-500">
                  <Loader2 className="w-7 h-7 animate-spin text-blue-600 mx-auto mb-2" />
                  <p className="text-xs font-medium">Đang tải chi tiết ca thẩm định...</p>
                </div>
              ) : assignmentDetailError ? (
                <div className="p-6 text-center space-y-3 bg-red-50 border border-red-200 rounded-xl">
                  <AlertCircle className="w-7 h-7 text-red-500 mx-auto" />
                  <p className="text-red-700 font-medium">{assignmentDetailError}</p>
                </div>
              ) : assignmentDetail ? (
                <>
                  {/* Assignment Meta */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
                    <div>
                      <span className="text-slate-500 block">Dự án</span>
                      <span className="font-semibold text-slate-900">
                        {assignmentDetail.project?.title || '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Phiên bản thẩm định</span>
                      <span className="font-semibold text-slate-900">{formatProjectVersion(assignmentDetail.projectVersion)}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Trạng thái ca</span>
                      <span className="font-semibold text-slate-900">
                        {verificationAssignmentStatusLabels[assignmentDetail.assignment.status] || '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Ngày phân công</span>
                      <span className="text-slate-700">
                        {formatAssessorDateTime(assignmentDetail.assignment.assignedAt)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Ngày hoàn thành</span>
                      <span className="text-slate-700">
                        {formatAssessorDateTime(assignmentDetail.assignment.completedAt)}
                      </span>
                    </div>
                    {assignmentDetail.projectSnapshotCapturedAt && (
                      <div className="sm:col-span-2">
                        <span className="text-slate-500 block">Thời điểm lưu hồ sơ</span>
                        <span className="text-slate-700">
                          {formatAssessorDateTime(assignmentDetail.projectSnapshotCapturedAt)}
                        </span>
                      </div>
                    )}
                    {assignmentDetail.assignment.cancelledReason && (
                      <div className="sm:col-span-2 p-2.5 bg-red-50 border border-red-200 rounded-lg text-red-800">
                        <span className="font-semibold">Lý do hủy: </span>
                        {assignmentDetail.assignment.cancelledReason}
                      </div>
                    )}
                    {assignmentDetail.assignment.replacementReason && (
                      <div className="sm:col-span-2 p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-amber-800">
                        <span className="font-semibold">Lý do thay thế: </span>
                        {assignmentDetail.assignment.replacementReason}
                      </div>
                    )}
                  </div>

                  {/* Report Section */}
                  <div className="space-y-3">
                    <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px]">
                      Báo cáo thẩm định
                    </h4>
                    {!assignmentDetail.report ? (
                      <div className="p-4 rounded-xl border border-slate-200 text-slate-500 italic">
                        Chưa có báo cáo thẩm định cho ca này.
                      </div>
                    ) : (
                      <div className="space-y-4 p-4 rounded-xl border border-slate-200 bg-white">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                          <span className="text-slate-500">
                            Nộp lúc: <strong className="text-slate-800">{formatAssessorDateTime(assignmentDetail.report.submittedAt)}</strong>
                          </span>
                          <div className="flex items-center gap-3">
                            <span>
                              Kết quả:{' '}
                              <strong className="text-slate-900">
                                {outcomeLabel(assignmentDetail.report.outcome)}
                              </strong>
                            </span>
                            {assignmentDetail.report.assessment?.totalScore !== null &&
                              assignmentDetail.report.assessment?.totalScore !== undefined && (
                                <span>
                                  Tổng điểm:{' '}
                                  <strong className="text-blue-700">
                                    {assignmentDetail.report.assessment.totalScore}
                                  </strong>
                                </span>
                              )}
                          </div>
                        </div>

                        {assignmentDetail.report.findings && (
                          <div className="space-y-1">
                            <span className="font-semibold text-slate-700 block">Nhận xét / Phát hiện:</span>
                            <p className="text-slate-700 whitespace-pre-wrap leading-relaxed">
                              {assignmentDetail.report.findings}
                            </p>
                          </div>
                        )}

                        {assignmentDetail.report.recommendations && (
                          <div className="space-y-1">
                            <span className="font-semibold text-slate-700 block">Khuyến nghị:</span>
                            <p className="text-slate-700 whitespace-pre-wrap leading-relaxed">
                              {assignmentDetail.report.recommendations}
                            </p>
                          </div>
                        )}

                        {assignmentDetail.report.assessment && (
                          <div className="space-y-3 pt-2 border-t border-slate-100">
                            {assignmentDetail.report.assessment.scores?.length > 0 && (
                              <div className="space-y-1.5">
                                <span className="font-semibold text-slate-700 block">Điểm tiêu chí:</span>
                                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                                  {assignmentDetail.report.assessment.scores.map((s) => (
                                    <div key={s.code} className="p-2.5 flex justify-between gap-4">
                                      <div className="space-y-0.5">
                                        <p className="font-semibold text-slate-800">
                                          {getCriterionLabelVi(s.code, reportRubric?.criteria?.find((criterion) => criterion.code === s.code)?.name)}
                                        </p>
                                        <p className="text-slate-600">{s.reason}</p>
                                      </div>
                                      <span className="font-bold text-slate-900 shrink-0">
                                        {s.score !== null && s.score !== undefined ? s.score : '—'}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {assignmentDetail.report.assessment.conditions?.length > 0 && (
                              <div className="space-y-1.5">
                                <span className="font-semibold text-slate-700 block">Điều kiện bắt buộc:</span>
                                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                                  {assignmentDetail.report.assessment.conditions.map((c) => (
                                    <div key={c.code} className="p-2.5 flex justify-between gap-4">
                                      <div className="space-y-0.5">
                                        <p className="font-semibold text-slate-800">
                                          {getConditionLabelVi(c.code, reportRubric?.conditions?.find((condition) => condition.code === c.code)?.description)}
                                        </p>
                                        <p className="text-slate-600">{c.reason}</p>
                                      </div>
                                      <span
                                        className={`font-semibold shrink-0 ${
                                          c.passed === true
                                            ? 'text-emerald-700'
                                            : c.passed === false
                                            ? 'text-red-700'
                                            : 'text-slate-500'
                                        }`}
                                      >
                                        {c.passed === true
                                          ? 'Đạt'
                                          : c.passed === false
                                          ? 'Không đạt'
                                          : '—'}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </>
              ) : null}
            </div>

            <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3 shrink-0">
              <Link
                to={`/admin/project-verifications/${encodeURIComponent(selectedAssignment.projectVerificationId)}`}
                state={{ returnTo: currentDetailUrl }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition"
              >
                <span>Mở yêu cầu thẩm định</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
              <button
                type="button"
                onClick={handleCloseAssignmentDetail}
                className="px-4 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold transition"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AssessorDetailPage;

