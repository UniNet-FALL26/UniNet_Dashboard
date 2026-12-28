import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useParams, useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  RotateCcw,
  Calendar,
  AlertTriangle,
  FolderKanban,
  CreditCard,
  FileCheck2,
  Users,
  Loader2,
  Sparkles,
  ExternalLink,
  Globe,
  GitBranch,
  Info,
  RefreshCw,
  UserCheck,
  BookOpen,
} from 'lucide-react';
import { adminProjectVerificationsService } from '../../services/admin-project-verifications.service';
import { adminAssignmentsService } from '../../services/admin-assignments.service';
import type {
  ProjectVerificationDetailResponse,
  VerificationProjectResponse,
  VerificationAssignmentResponse,
  VerificationPaymentResponse,
} from '../../types/admin-project-verifications';
import {
  ProjectVerificationStatus,
  projectVerificationStatusLabels,
  projectVerificationStatusStyles,
  VerificationBookingStatus,
  verificationBookingStatusLabels,
  verificationBookingStatusStyles,
  BackendProjectStatus,
  backendProjectStatusLabels,
  backendProjectStatusStyles,
  VerificationAssignmentStatus,
  verificationAssignmentStatusLabels,
  verificationAssignmentStatusStyles,
  VerificationPaymentStatus,
  verificationPaymentStatusLabels,
  verificationPaymentStatusStyles,
} from '../../types/admin-project-verifications';
import { getApiErrorMessage } from '../../services/api';
import { AssignVerificatorDialog } from '../../components/project-verifications/AssignVerificatorDialog';
import { ReplaceVerificatorDialog } from '../../components/project-verifications/ReplaceVerificatorDialog';
import { AssignmentHistoryPanel } from '../../components/project-verifications/AssignmentHistoryPanel';
import { VerificationReportView } from '../../components/project-verifications/VerificationReportView';
import { UpdateProjectSpecializationDialog } from '../../components/project-verifications/UpdateProjectSpecializationDialog';
import { PaymentReconcileDialog } from '../../components/project-verifications/PaymentReconcileDialog';
import {
  isBookingRecoveryEligible,
  SPECIALIZATION_ERROR_MESSAGES,
  translatePaymentDiagnostic,
} from '../../utils/admin-verification-helpers';
import { formatProjectVersion, getFinalVerificationScore, getVerificationReports, safeProjectUrl } from '../../utils/project-version';

type DetailTab = 'overview' | 'assignments' | 'report' | 'payments';

export const ProjectVerificationDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const backTarget =
    (location.state as { returnTo?: string } | null)?.returnTo ||
    '/admin/project-verifications';

  // Validate initial tab from URL params (smoothly map legacy 'evidence' or invalid tabs to 'overview')
  const rawTab = searchParams.get('tab');
  const validTabs: DetailTab[] = ['overview', 'assignments', 'report', 'payments'];
  const initialTab: DetailTab = validTabs.includes(rawTab as DetailTab)
    ? (rawTab as DetailTab)
    : 'overview';

  const [detail, setDetail] = useState<ProjectVerificationDetailResponse | null>(null);
  const [packageName, setPackageName] = useState<string>('');
  const [verificatorNameMap, setVerificatorNameMap] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<DetailTab>(initialTab);
  const [reloadKey, setReloadKey] = useState<number>(0);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  // Dialog states
  const [isAssignDialogOpen, setIsAssignDialogOpen] = useState<boolean>(false);
  const [isReplaceDialogOpen, setIsReplaceDialogOpen] = useState<boolean>(false);
  const [isUpdateSpecializationOpen, setIsUpdateSpecializationOpen] = useState<boolean>(false);
  const [selectedAssignmentToReplace, setSelectedAssignmentToReplace] =
    useState<VerificationAssignmentResponse | null>(null);
  const [paymentDialogState, setPaymentDialogState] = useState<{
    payment: VerificationPaymentResponse;
    initialStep: 'reconcile' | 'recover';
  } | null>(null);

  const formatDate = (dateStr?: string | null) => {
    if (!dateStr) return '—';
    const date = new Date(dateStr);
    return Number.isNaN(date.getTime())
      ? '—'
      : new Intl.DateTimeFormat('vi-VN', {
          dateStyle: 'short',
          timeStyle: 'short',
          timeZone: 'Asia/Ho_Chi_Minh',
        }).format(date);
  };

  const handleTabChange = (tab: DetailTab) => {
    setActiveTab(tab);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (tab === 'overview') {
          next.delete('tab');
        } else {
          next.set('tab', tab);
        }
        return next;
      },
      { replace: true }
    );
  };

  useEffect(() => {
    const verificationId = id;
    if (!verificationId) return;

    let ignore = false;
    const controller = new AbortController();

    async function loadDetail(targetId: string) {
      try {
        const result = await adminProjectVerificationsService.getDetail(targetId, controller.signal);
        if (!ignore) {
          setDetail(result);
          setErrorMessage(null);
          setIsLoading(false);

          // Populate verificatorNameMap from existing assignments with names
          if (result.assignments && result.assignments.length > 0) {
            setVerificatorNameMap((prev) => {
              const next = { ...prev };
              result.assignments.forEach((a) => {
                if (a.assignedToUserId && a.assignedToFullName) {
                  next[a.assignedToUserId] = a.assignedToFullName;
                }
              });
              return next;
            });
          }

          // Fetch package info by packageId
          if (result.packageId) {
            adminProjectVerificationsService
              .getPackage(result.packageId, controller.signal)
              .then((pkg) => {
                if (!ignore && pkg) {
                  setPackageName(pkg.name);
                } else if (!ignore) {
                  setPackageName('Chưa có thông tin');
                }
              })
              .catch(() => {
                if (!ignore) setPackageName('Chưa có thông tin');
              });
          } else {
            setPackageName('Chưa có thông tin');
          }

          // Fetch suitable candidates to enrich verificator name map
          adminAssignmentsService
            .getCandidates(targetId, undefined, controller.signal)
            .then((candidates) => {
              if (!ignore && Array.isArray(candidates)) {
                setVerificatorNameMap((prev) => {
                  const next = { ...prev };
                  candidates.forEach((c) => {
                    if (c.userId && c.fullName) {
                      next[c.userId] = c.fullName;
                    }
                  });
                  return next;
                });
              }
            })
            .catch(() => {
              // Non-blocking: candidates endpoint may return empty or error on historical cases
            });

          // Enrich verificatorNameMap for assignments missing assignedToFullName
          if (result.assignments && result.assignments.length > 0) {
            const missingNameAssignments = result.assignments.filter(
              (a) => a.assignedToUserId && !a.assignedToFullName
            );
            missingNameAssignments.forEach((a) => {
              adminAssignmentsService
                .getAssignmentDetail(a.id, controller.signal)
                .then((assignmentDetail) => {
                  const fullName = assignmentDetail?.assignedToUser?.fullName;
                  if (!ignore && fullName) {
                    setVerificatorNameMap((prev) => ({
                      ...prev,
                      [a.assignedToUserId]: fullName,
                    }));
                  }
                })
                .catch(() => {
                  // Non-blocking enrichment
                });
            });
          }
        }
      } catch (err: unknown) {
        if (!ignore && !controller.signal.aborted) {
          if (axios.isAxiosError(err)) {
            const status = err.response?.status;
            const code = (err.response?.data as { code?: string } | undefined)?.code?.trim() || '';
            if (code === 'UNAUTHORIZED' || status === 401) {
              setErrorMessage(SPECIALIZATION_ERROR_MESSAGES.UNAUTHORIZED);
              setIsLoading(false);
              return;
            }
            if (code === 'FORBIDDEN' || status === 403) {
              setErrorMessage('Bạn không có quyền xem thông tin này.');
              setIsLoading(false);
              return;
            }
            if (code === 'VERIFICATION_NOT_FOUND' || status === 404) {
              setErrorMessage('Không tìm thấy yêu cầu thẩm định.');
              setIsLoading(false);
              return;
            }
            if (code === 'PROJECT_NOT_FOUND') {
              setErrorMessage(SPECIALIZATION_ERROR_MESSAGES.PROJECT_NOT_FOUND);
              setIsLoading(false);
              return;
            }
          }
          setErrorMessage(
            getApiErrorMessage(
              err,
              'Không thể tải chi tiết hồ sơ thẩm định. Hồ sơ không tồn tại hoặc bạn không có quyền.'
            )
          );
          setIsLoading(false);
        }
      }
    }

    loadDetail(verificationId);

    return () => {
      ignore = true;
      controller.abort();
    };
  }, [id, reloadKey]);

  const handleRefresh = () => {
    setIsLoading(true);
    setReloadKey((k) => k + 1);
  };

  const handleOpenReplace = (assignment: VerificationAssignmentResponse) => {
    const resolvedFullName =
      assignment.assignedToFullName ||
      verificatorNameMap[assignment.assignedToUserId] ||
      null;
    setSelectedAssignmentToReplace({
      ...assignment,
      assignedToFullName: resolvedFullName,
    });
    setIsReplaceDialogOpen(true);
  };

  // Updating the live project must not mutate the historical dossier.
  const handleSpecializationUpdated = () => handleRefresh();

  const isDifferentProject = Boolean(detail && id && detail.verification.id !== id);

  if (isLoading || (isDifferentProject && !errorMessage)) {
    return (
      <div className="py-24 flex flex-col items-center justify-center gap-3 text-slate-500 animate-fade-in">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
        <p className="text-sm font-medium">Đang tải dữ liệu hồ sơ thẩm định...</p>
      </div>
    );
  }

  if (errorMessage || !detail) {
    return (
      <div className="max-w-4xl mx-auto p-6 space-y-4 animate-fade-in">
        <button
          onClick={() => navigate(backTarget)}
          className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Quay lại danh sách thẩm định
        </button>

        <div className="p-8 bg-white rounded-xl border border-slate-200 shadow-sm text-center space-y-3">
          <div className="p-3 bg-rose-50 text-rose-600 rounded-full w-12 h-12 mx-auto flex items-center justify-center">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h3 className="text-base font-semibold text-slate-800">Không thể hiển thị hồ sơ</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">{errorMessage}</p>
          <button
            onClick={handleRefresh}
            className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Thử lại
          </button>
        </div>
      </div>
    );
  }

  const { verification, project, assignments, payments, finalResult } = detail;
  const versionLabel = formatProjectVersion(verification.projectVersion);
  const currentVersionLabel = formatProjectVersion(detail.currentProjectVersion);
  const isSnapshot = detail.projectDataSource === 'Snapshot';
  const isCurrentFallback = detail.projectDataSource === 'CurrentProject';
  const sourceWarning = isCurrentFallback
    ? 'Hồ sơ cũ không có bản chụp nội dung tại thời điểm thẩm định. Nội dung dự án bên dưới là bản hiện tại, không phải minh chứng cho phiên bản đã thẩm định.'
    : !isSnapshot ? 'Không xác định được nguồn dữ liệu dự án. Không thể xác thực nội dung lịch sử.' : null;
  const versionsDiffer = isSnapshot && versionLabel !== 'Không xác định' && currentVersionLabel !== 'Không xác định' && verification.projectVersion !== detail.currentProjectVersion;
  const resultStatus = finalResult?.status ?? verification.status;
  const finalScore = getFinalVerificationScore(detail);
  const dossierTitle = isSnapshot ? `Nội dung phiên bản đã gửi thẩm định · ${versionLabel}` : isCurrentFallback ? `Nội dung dự án hiện tại · ${currentVersionLabel}` : 'Nội dung dự án (nguồn không xác định)';

  const verificationStatusStyle =
    projectVerificationStatusStyles[resultStatus] ||
    projectVerificationStatusStyles[ProjectVerificationStatus.Pending];
  const bookingStatusStyle =
    verificationBookingStatusStyles[verification.bookingStatus] ||
    verificationBookingStatusStyles[VerificationBookingStatus.None];
  const projectStatusStyle =
    backendProjectStatusStyles[project.status] ||
    backendProjectStatusStyles[BackendProjectStatus.Pending];

  // Logic điều kiện cho phép phân công hoặc thay người:
  const isCasePending =
    verification.status === ProjectVerificationStatus.Pending && !finalResult?.finalizedAt;

  // Xác định phân công đang hoạt động hiện tại (Assigned hoặc Overdue, chưa hoàn thành và chưa bị thay thế)
  const activeAssignment =
    assignments.find(
      (a) =>
        (a.status === VerificationAssignmentStatus.Assigned ||
          a.status === VerificationAssignmentStatus.Overdue) &&
        !a.replacedAt &&
        !a.report
    ) ||
    assignments.find(
      (a) =>
        (a.status === VerificationAssignmentStatus.Assigned ||
          a.status === VerificationAssignmentStatus.Overdue) &&
        !a.replacedAt
    ) ||
    assignments.find(
      (a) =>
        a.status !== VerificationAssignmentStatus.Cancelled &&
        a.status !== VerificationAssignmentStatus.Completed &&
        !a.replacedAt
    ) ||
    null;

  const overviewAssignment =
    activeAssignment ??
    assignments.find(
      (a) => a.status === VerificationAssignmentStatus.Completed && !!a.report && !a.replacedAt
    ) ??
    assignments.find(
      (a) => a.status === VerificationAssignmentStatus.Completed && !a.replacedAt
    ) ??
    null;
  const hasActiveAssignment = Boolean(activeAssignment);
  // Nếu chưa phân công thì hiện nút phân công khi xem chi tiết
  const canAssign = isCasePending && !hasActiveAssignment;
  // Nếu đã phân công rồi thì không hiện phân công nữa, mà thay vào đó khi xem chi tiết sẽ hiện nút thay thế
  const canReplace = isCasePending && Boolean(activeAssignment) && !activeAssignment?.report;
  const canReassign = canReplace;

  // Xây dựng danh sách thành viên hoàn chỉnh bao gồm cả trưởng nhóm
  const combinedMembers = (() => {
    const list: Array<{
      id: string;
      fullName: string;
      nickname?: string | null;
      avatarUrl?: string | null;
      role: string;
      isLeader: boolean;
      joinedAt?: string | null;
    }> = [];

    const existingNames = new Set<string>();
    const existingUserIds = new Set<string>();

    // 1. Thêm trưởng nhóm trước nếu có
    const leader = project.leader;
    const externalLeaderName = project.externalDetails?.leaderName;

    if (leader && leader.fullName) {
      list.push({
        id: leader.userId || 'leader-user',
        fullName: leader.fullName,
        nickname: leader.nickname,
        avatarUrl: leader.avatarUrl,
        role:
          leader.role && leader.role !== 'Creator' && leader.role !== 'Leader'
            ? leader.role
            : 'Trưởng nhóm',
        isLeader: true,
        joinedAt: leader.joinedAt,
      });
      if (leader.userId) existingUserIds.add(leader.userId);
      existingNames.add(leader.fullName.toLowerCase().trim());
    } else if (externalLeaderName) {
      list.push({
        id: 'external-leader',
        fullName: externalLeaderName,
        nickname: null,
        avatarUrl: null,
        role: 'Trưởng nhóm',
        isLeader: true,
        joinedAt: null,
      });
      existingNames.add(externalLeaderName.toLowerCase().trim());
    }

    // 2. Thêm các thành viên có tài khoản hệ thống (loại trừ nếu trùng trưởng nhóm)
    if (project.members && project.members.length > 0) {
      project.members.forEach((m) => {
        const isDuplicate =
          (m.userId && existingUserIds.has(m.userId)) ||
          existingNames.has(m.fullName.toLowerCase().trim());

        if (isDuplicate) {
          const idx = list.findIndex(
            (item) =>
              (m.userId && item.id === m.userId) ||
              item.fullName.toLowerCase().trim() === m.fullName.toLowerCase().trim()
          );
          if (idx !== -1) {
            list[idx].isLeader = true;
            if (m.avatarUrl && !list[idx].avatarUrl) list[idx].avatarUrl = m.avatarUrl;
            if (m.nickname && !list[idx].nickname) list[idx].nickname = m.nickname;
            if (m.joinedAt && !list[idx].joinedAt) list[idx].joinedAt = m.joinedAt;
          }
        } else {
          const isLeaderRole = Boolean(
            m.role?.toLowerCase().includes('leader') || m.role?.toLowerCase().includes('trưởng')
          );
          list.push({
            id: m.userId,
            fullName: m.fullName,
            nickname: m.nickname,
            avatarUrl: m.avatarUrl,
            role: m.role || 'Thành viên',
            isLeader: isLeaderRole,
            joinedAt: m.joinedAt,
          });
          if (m.userId) existingUserIds.add(m.userId);
          existingNames.add(m.fullName.toLowerCase().trim());
        }
      });
    }

    // 3. Thêm các thành viên tự khai báo từ hồ sơ ngoài (nếu chưa có trong danh sách)
    if (project.externalDetails?.members && project.externalDetails.members.length > 0) {
      project.externalDetails.members.forEach((dm, idx) => {
        if (!existingNames.has(dm.name.toLowerCase().trim())) {
          const isLeaderRole = Boolean(
            dm.role?.toLowerCase().includes('leader') || dm.role?.toLowerCase().includes('trưởng')
          );
          list.push({
            id: `declared-${idx}`,
            fullName: dm.name,
            nickname: null,
            avatarUrl: null,
            role: dm.role || 'Thành viên',
            isLeader: isLeaderRole,
            joinedAt: null,
          });
          existingNames.add(dm.name.toLowerCase().trim());
        }
      });
    }

    return list;
  })();

  // Báo cáo thẩm định count
  const reports = getVerificationReports(detail);
  const reportCount = reports.length;

  const recoverablePayment =
    payments.find((p) => isBookingRecoveryEligible(detail, p.transactionId)) || null;

  return (
    <div className="space-y-6 animate-fade-in p-6 max-w-7xl mx-auto">
      {/* Top Navigation & Breadcrumb */}
      <div className="flex items-center justify-between gap-4">
        <button
          onClick={() => navigate(backTarget)}
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors bg-white px-3 py-1.5 rounded-lg border border-slate-200 shadow-sm"
        >
          <ArrowLeft className="w-4 h-4" />
          Danh sách thẩm định
        </button>

        <button
          onClick={handleRefresh}
          className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg shadow-sm transition-colors flex items-center gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Làm mới
        </button>
      </div>

      {/* Main Header Card */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full border border-slate-200 bg-slate-100 text-slate-700">
                Hồ sơ thẩm định dự án
              </span>
              <span
                className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${verificationStatusStyle.bg} ${verificationStatusStyle.text} ${verificationStatusStyle.border}`}
              >
                {projectVerificationStatusLabels[resultStatus] ?? 'Không xác định'}
              </span>
              <span
                className={`text-xs font-medium px-2 py-0.5 rounded border ${bookingStatusStyle.bg} ${bookingStatusStyle.text} ${bookingStatusStyle.border}`}
              >
                Đặt lịch: {verificationBookingStatusLabels[verification.bookingStatus]}
              </span>
            </div>

            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              {verification.projectTitle || project.title}
            </h1>
            <span className="inline-flex rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-800">Phiên bản thẩm định: {versionLabel}</span>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
              <span>
                Lĩnh vực:{' '}
                <strong className="text-slate-700">
                  {project.projectField || 'Chưa phân loại'}
                </strong>
              </span>
              <span>•</span>
              <span className="inline-flex items-center gap-1.5">
                Chuyên ngành:{' '}
                {project.specialization ? (
                  <strong className="text-slate-800">
                    {project.specialization.name}
                  </strong>
                ) : (
                  <span className="text-amber-600 font-medium italic">
                    Chưa gán chuyên ngành
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setIsUpdateSpecializationOpen(true)}
                  className="px-2 py-0.5 text-[11px] font-medium text-blue-600 hover:text-blue-800 hover:bg-blue-50 border border-blue-200 rounded transition inline-flex items-center gap-1"
                  title="Cập nhật chuyên ngành cho dự án này"
                >
                  <BookOpen className="w-3 h-3" />
                  <span>Cập nhật</span>
                </button>
              </span>
              <span>•</span>
              <span className="inline-flex items-center gap-1">
                Trạng thái dự án:
                <span
                  className={`inline-block px-2 py-0.2 rounded text-[11px] font-medium border ${projectStatusStyle.bg} ${projectStatusStyle.text} ${projectStatusStyle.border}`}
                >
                  {backendProjectStatusLabels[project.status]}
                </span>
              </span>
            </div>
          </div>

          {/* Quick Actions */}
          <div className="flex items-center gap-2.5 self-start lg:self-auto flex-wrap">
            <button
              type="button"
              onClick={() => setIsUpdateSpecializationOpen(true)}
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg shadow-sm transition-colors flex items-center gap-1.5"
              title="Cập nhật chuyên ngành của dự án"
            >
              <BookOpen className="w-3.5 h-3.5 text-blue-600" />
              Cập nhật chuyên ngành
            </button>

            {canAssign && (
              <button
                type="button"
                onClick={() => setIsAssignDialogOpen(true)}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-sm transition-colors flex items-center gap-2"
                title="Phân công chuyên gia thẩm định cho hồ sơ này"
              >
                <Users className="w-4 h-4" />
                Phân công người thẩm định
              </button>
            )}

            {canReplace && activeAssignment && (
              <button
                type="button"
                onClick={() => handleOpenReplace(activeAssignment)}
                className="px-4 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg shadow-sm transition-colors flex items-center gap-2"
                title="Thay thế người thẩm định cho hồ sơ này"
              >
                <RefreshCw className="w-4 h-4" />
                Thay thế người thẩm định
              </button>
            )}
          </div>
        </div>

        {/* Schedule & Quick Overview bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 text-xs text-slate-600">
          <div>
            <span className="text-slate-400 block mb-0.5">Thời gian gửi hồ sơ:</span>
            <span className="font-medium text-slate-800">
              {formatDate(verification.submittedAt)}
            </span>
          </div>

          <div>
            <span className="text-slate-400 block mb-0.5">Lịch hẹn dự kiến:</span>
            <span className="font-medium text-slate-800">
              {verification.scheduledStartAt
                ? formatDate(verification.scheduledStartAt)
                : 'Chưa đặt lịch'}
            </span>
          </div>

          <div>
            <span className="text-slate-400 block mb-0.5">Họp thực tế:</span>
            <span className="font-medium text-slate-800">
              {detail.meetingStartAt
                ? `${formatDate(detail.meetingStartAt)} - ${formatDate(detail.meetingEndAt)}`
                : 'Chưa bắt đầu họp'}
            </span>
          </div>

          <div>
            <span className="text-slate-400 block mb-0.5">Gói dịch vụ đăng ký:</span>
            <span className="font-medium text-slate-800">
              {packageName || 'Đang tải thông tin gói...'}
            </span>
          </div>
        </div>
      </div>

      <section className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-3" aria-label="Thông tin phiên bản thẩm định">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
          <div><p className="text-xs text-slate-500">Phiên bản thẩm định</p><p className="font-bold text-slate-900">{versionLabel}</p></div>
          <div><p className="text-xs text-slate-500">Phiên bản hiện tại</p><p className="font-bold text-slate-900">{currentVersionLabel}</p></div>
          <div><p className="text-xs text-slate-500">Kết quả yêu cầu</p><p className={`font-semibold ${projectVerificationStatusStyles[resultStatus]?.text ?? 'text-slate-700'}`}>{projectVerificationStatusLabels[resultStatus] ?? 'Không xác định'}</p></div>
          {finalScore !== null && <div><p className="text-xs text-slate-500">Tổng điểm</p><p className="font-bold text-slate-900">{finalScore}/100</p></div>}
          {finalResult?.finalizedAt && (resultStatus === ProjectVerificationStatus.Verified || resultStatus === ProjectVerificationStatus.Failed) && <div><p className="text-xs text-slate-500">{resultStatus === ProjectVerificationStatus.Verified ? 'Ngày đạt' : 'Ngày kết luận'}</p><p className="font-semibold text-slate-900">{formatDate(finalResult.finalizedAt)}</p></div>}
        </div>
        {sourceWarning ? <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">{sourceWarning}</p> : versionsDiffer ? <p className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-800">Kết quả của yêu cầu này chỉ áp dụng cho {versionLabel}, không đại diện cho phiên bản hiện tại {currentVersionLabel}.</p> : <p className="text-xs text-slate-600">Nội dung hồ sơ là bản lưu tại thời điểm gửi thẩm định.</p>}
        {versionsDiffer && !detail.currentProject && <p className="text-xs text-slate-500">API chưa cung cấp nội dung phiên bản hiện tại.</p>}
      </section>

      <div className="bg-white rounded-xl border border-slate-200 p-4 mt-4" aria-label="Hạn nộp báo cáo">
        <p className="text-xs text-slate-500">{detail.reportDueAtIsEstimated ? 'Hạn nộp báo cáo (dự kiến)' : 'Hạn nộp báo cáo'}</p>
        <p className="font-semibold text-slate-800">{detail.reportDueAt ? formatDate(detail.reportDueAt) : 'Chưa xác định'}</p>
        {detail.reportDueAtIsEstimated && <p className="text-xs text-slate-500">Hạn chính thức được xác định khi kết thúc buổi thẩm định.</p>}
        {detail.reportReminder && now >= Date.parse(detail.reportReminder.remindAt) && (
          <p role="status" className={now >= Date.parse(detail.reportReminder.dueAt) ? 'text-red-700 mt-2 text-sm' : 'text-amber-700 mt-2 text-sm'}>
            {now >= Date.parse(detail.reportReminder.dueAt) ? 'Đã quá hạn nộp báo cáo' : 'Sắp đến hạn nộp báo cáo (trong 24 giờ)'}
          </p>
        )}
      </div>
      {/* Tabs navigation */}
      <div className="flex border-b border-slate-200 gap-1 bg-white px-4 pt-2 rounded-t-xl border-t border-x overflow-x-auto">
        <button
          onClick={() => handleTabChange('overview')}
          className={`py-3 px-4 text-xs font-semibold border-b-2 transition-colors flex items-center gap-2 shrink-0 ${
            activeTab === 'overview'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <FolderKanban className="w-4 h-4" />
          Tổng quan hồ sơ
        </button>

        <button
          onClick={() => handleTabChange('assignments')}
          className={`py-3 px-4 text-xs font-semibold border-b-2 transition-colors flex items-center gap-2 shrink-0 ${
            activeTab === 'assignments'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Users className="w-4 h-4 text-indigo-500" />
          Phân công ({assignments.length})
        </button>

        <button
          onClick={() => handleTabChange('report')}
          className={`py-3 px-4 text-xs font-semibold border-b-2 transition-colors flex items-center gap-2 shrink-0 ${
            activeTab === 'report'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <FileCheck2 className="w-4 h-4 text-blue-500" />
          Báo cáo thẩm định ({reportCount})
        </button>

        <button
          onClick={() => handleTabChange('payments')}
          className={`py-3 px-4 text-xs font-semibold border-b-2 transition-colors flex items-center gap-2 shrink-0 ${
            activeTab === 'payments'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <CreditCard className="w-4 h-4 text-amber-500" />
          Thanh toán & Giao dịch ({payments.length})
        </button>
      </div>

      {/* Tab Contents */}
      <div>
        {activeTab === 'overview' && (
          <div className="space-y-6">
            {/* Assignment Status Card */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-blue-600" />
                  Thông tin phân công thẩm định
                </h3>
                {overviewAssignment && (
                  <span
                    className={`text-xs font-medium px-2.5 py-0.5 rounded-full border ${
                      verificationAssignmentStatusStyles[overviewAssignment.status]?.bg || 'bg-blue-50'
                    } ${
                      verificationAssignmentStatusStyles[overviewAssignment.status]?.text || 'text-blue-700'
                    } ${
                      verificationAssignmentStatusStyles[overviewAssignment.status]?.border || 'border-blue-200'
                    }`}
                  >
                    {verificationAssignmentStatusLabels[overviewAssignment.status] || 'Đang phân công'}
                  </span>
                )}
              </div>

              {overviewAssignment ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 text-xs">
                    <div className="space-y-1">
                      <span className="text-slate-400 font-medium">Người thẩm định phụ trách:</span>
                      <p className="font-bold text-slate-800 text-sm">
                        {overviewAssignment.assignedToFullName ||
                          verificatorNameMap[overviewAssignment.assignedToUserId] ||
                          'Chuyên gia thẩm định'}
                      </p>
                    </div>

                    <div className="space-y-1">
                      <span className="text-slate-400 font-medium">Thời điểm phân công:</span>
                      <p className="font-medium text-slate-700">
                        {formatDate(overviewAssignment.assignedAt)}
                      </p>
                    </div>

                    <div className="space-y-1">
                      <span className="text-slate-400 font-medium">Hạn nộp báo cáo:</span>
                      <p className="font-medium text-slate-700">
                        {formatDate(overviewAssignment.reportDueAt)}
                      </p>
                    </div>

                    <div className="space-y-1">
                      <span className="text-slate-400 font-medium">Tiến độ báo cáo:</span>
                      <p className="font-medium text-slate-700">
                        {overviewAssignment.report ? (
                          <span className="text-emerald-600 font-semibold">Đã gửi báo cáo</span>
                        ) : (
                          <span className="text-amber-600 font-semibold">Chưa nộp báo cáo</span>
                        )}
                      </p>
                    </div>
                  </div>

                  {canReplace && overviewAssignment && (
                    <div className="pt-2 flex items-center justify-between border-t border-slate-100 flex-wrap gap-3">
                      <p className="text-xs text-slate-500">
                        Cần chuyển giao hồ sơ cho người thẩm định khác do bận đột xuất hoặc quá hạn?
                      </p>
                      <button
                        type="button"
                        onClick={() => handleOpenReplace(overviewAssignment)}
                        className="px-3.5 py-1.5 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg shadow-sm transition-colors flex items-center gap-1.5"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Thay thế người thẩm định
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-4 bg-amber-50/70 border border-amber-200/80 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-xs font-bold text-amber-900">
                      {isCasePending ? 'Hồ sơ chưa được phân công người thẩm định' : 'Không có thông tin phân công hoàn thành'}
                    </p>
                    <p className="text-xs text-amber-700">
                      {isCasePending ? 'Vui lòng phân công một chuyên gia thẩm định phù hợp với chuyên ngành dự án để tiến hành đánh giá hồ sơ.' : 'Hồ sơ đã kết thúc. Xem tab Phân công để kiểm tra lịch sử.'}
                    </p>
                  </div>
                  {canAssign && (
                    <button
                      type="button"
                      onClick={() => setIsAssignDialogOpen(true)}
                      className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-sm transition-colors flex items-center gap-2 shrink-0"
                    >
                      <Users className="w-4 h-4" />
                      Phân công người thẩm định
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Project Details */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
              <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                <FolderKanban className="w-4 h-4 text-blue-600" />
                {dossierTitle}
              </h3>
              {sourceWarning && <p className="text-xs text-amber-800">{sourceWarning}</p>}

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 text-xs">
                <div className="space-y-1">
                  <span className="text-slate-400 font-medium">Tên dự án:</span>
                  <p className="font-semibold text-slate-800 text-sm">{project.title}</p>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 font-medium">Lĩnh vực & Chuyên ngành:</span>
                    <button
                      type="button"
                      onClick={() => setIsUpdateSpecializationOpen(true)}
                      className="text-xs font-semibold text-blue-600 hover:text-blue-800 transition-colors inline-flex items-center gap-1"
                      title="Cập nhật chuyên ngành của dự án"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      Cập nhật chuyên ngành
                    </button>
                  </div>
                  <p className="font-medium text-slate-700">
                    {project.projectField || 'Chưa phân loại'}
                    {project.specialization ? (
                      <span className="text-xs text-slate-600 block mt-0.5">
                        Chuyên ngành:{' '}
                        <strong className="text-slate-800">{project.specialization.name}</strong>{' '}
                        <span className="text-[11px] text-slate-400 font-mono">({project.specialization.code})</span>
                      </span>
                    ) : (
                      <span className="text-xs text-amber-600 block mt-0.5 font-medium">
                        Dự án chưa được gán chuyên ngành
                      </span>
                    )}
                  </p>
                </div>


              </div>

              <div className="space-y-1 pt-2 border-t border-slate-100">
                <span className="text-slate-400 font-medium text-xs">Mô tả dự án:</span>
                <p className="text-xs text-slate-700 leading-relaxed bg-slate-50 p-3.5 rounded-lg border border-slate-100 whitespace-pre-wrap">
                  {project.description || 'Không có mô tả bổ sung.'}
                </p>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
              <h3 className="text-sm font-bold text-slate-800">Chi tiết nội dung dự án</h3>
              {detail.projectSnapshotCapturedAt && <p className="text-xs text-slate-500">Thời điểm lưu hồ sơ: {formatDate(detail.projectSnapshotCapturedAt)}</p>}
              <ProjectDossierDetails project={project} />
            </div>
            {/* Project Skills Section */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-500" />
                  Kỹ năng & Công nghệ dự án
                </h3>
                {project.skills && project.skills.length > 0 && (
                  <span className="text-xs text-slate-500 font-medium">
                    {project.skills.length} kỹ năng
                  </span>
                )}
              </div>

              {project.skills && project.skills.length > 0 ? (
                <div className="flex flex-wrap gap-2 pt-1">
                  {project.skills.map((skill) => (
                    <span
                      key={skill.skillId}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200"
                    >
                      {skill.iconUrl && (
                        <img
                          src={skill.iconUrl}
                          alt=""
                          className="w-3.5 h-3.5 object-contain rounded"
                        />
                      )}
                      <span>{skill.skillName}</span>
                      {skill.category && (
                        <span className="text-[10px] text-blue-500/80 bg-blue-100/60 px-1.5 py-0.2 rounded font-normal">
                          {skill.category}
                        </span>
                      )}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400 italic py-2">
                  Dự án chưa gắn danh mục kỹ năng hoặc công nghệ.
                </p>
              )}
            </div>

            {/* Team Members Section */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                  <Users className="w-4 h-4 text-indigo-600" />
                  Danh sách thành viên tham gia ({combinedMembers.length})
                </h3>
              </div>

              {combinedMembers.length === 0 ? (
                <p className="text-xs text-slate-400 italic py-3 text-center">
                  Chưa có thông tin danh sách thành viên cho dự án này.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {combinedMembers.map((member) => (
                    <div
                      key={member.id}
                      className="p-3.5 bg-slate-50/70 rounded-xl border border-slate-200/80 flex items-start gap-3"
                    >
                      {member.avatarUrl ? (
                        <img
                          src={member.avatarUrl}
                          alt=""
                          className="w-9 h-9 rounded-full object-cover border border-slate-200 mt-0.5"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">
                          {member.fullName.charAt(0).toUpperCase()}
                        </div>
                      )}

                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-slate-900 text-xs truncate">
                            {member.fullName}
                          </span>
                          {member.nickname && (
                            <span className="text-[11px] text-slate-400">
                              @{member.nickname}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 flex-wrap text-[11px] text-slate-500">
                          <span>
                            Vai trò: <strong className="text-slate-700">{member.role}</strong>
                          </span>
                        </div>

                        {member.joinedAt && (
                          <p className="text-[11px] text-slate-400">
                            Tham gia: {formatDate(member.joinedAt)}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Submitter contribution info if external project */}
              {project.externalDetails &&
                (project.externalDetails.submitterRole ||
                  project.externalDetails.submitterContribution) && (
                  <div className="p-3.5 bg-blue-50/60 border border-blue-200/80 rounded-xl text-xs space-y-1.5">
                    <span className="font-bold text-blue-900 flex items-center gap-1.5">
                      <Info className="w-3.5 h-3.5 text-blue-600" />
                      Thông tin tự khai báo của người nộp hồ sơ:
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-700">
                      {project.externalDetails.submitterRole && (
                        <p>
                          • Vai trò đảm nhiệm:{' '}
                          <span className="font-semibold text-slate-900">
                            {project.externalDetails.submitterRole}
                          </span>
                        </p>
                      )}
                      {project.externalDetails.submitterIsLeader !== undefined &&
                        project.externalDetails.submitterIsLeader !== null && (
                          <p>
                            • Vị trí nhóm:{' '}
                            <span className="font-semibold text-slate-900">
                              {project.externalDetails.submitterIsLeader
                                ? 'Trưởng nhóm'
                                : 'Thành viên'}
                            </span>
                          </p>
                        )}
                      {project.externalDetails.submitterContribution && (
                        <p className="sm:col-span-2">
                          • Đóng góp trong đề tài:{' '}
                          <span className="font-medium text-slate-800">
                            {project.externalDetails.submitterContribution}
                          </span>
                        </p>
                      )}
                    </div>
                  </div>
                )}
            </div>

            {/* External Links & Draft Details (for imported projects) */}
            {project.externalDetails &&
              (project.externalDetails.repositoryUrl ||
                project.externalDetails.demoUrl ||
                project.externalDetails.startDate ||
                project.externalDetails.endDate ||
                (project.externalDetails.features &&
                  project.externalDetails.features.length > 0)) && (
                <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-3">
                  <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                    <Globe className="w-4 h-4 text-emerald-600" />
                    Liên kết & Thông tin triển khai bổ sung
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    {safeProjectUrl(project.externalDetails.repositoryUrl) && (
                      <div className="space-y-1">
                        <span className="text-slate-400 font-medium">Mã nguồn (Repository):</span>
                        <a
                          href={safeProjectUrl(project.externalDetails.repositoryUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-medium text-blue-600 hover:text-blue-800 flex items-center gap-1 truncate"
                        >
                          <GitBranch className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{project.externalDetails.repositoryUrl}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      </div>
                    )}

                    {safeProjectUrl(project.externalDetails.demoUrl) && (
                      <div className="space-y-1">
                        <span className="text-slate-400 font-medium">Bản trình diễn (Demo):</span>
                        <a
                          href={safeProjectUrl(project.externalDetails.demoUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-medium text-blue-600 hover:text-blue-800 flex items-center gap-1 truncate"
                        >
                          <Globe className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{project.externalDetails.demoUrl}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      </div>
                    )}

                    {(project.externalDetails.startDate || project.externalDetails.endDate) && (
                      <div className="space-y-1">
                        <span className="text-slate-400 font-medium">Thời gian thực hiện:</span>
                        <p className="font-medium text-slate-700">
                          {project.externalDetails.startDate || '—'} đến{' '}
                          {project.externalDetails.endDate || 'Hiện tại'}
                        </p>
                      </div>
                    )}
                  </div>

                  {project.externalDetails.features &&
                    project.externalDetails.features.length > 0 && (
                      <div className="space-y-1.5 pt-2 border-t border-slate-100">
                        <span className="text-slate-400 font-medium text-xs">
                          Tính năng chính đã hoàn thành:
                        </span>
                        <ul className="list-disc pl-5 space-y-1 text-xs text-slate-700">
                          {project.externalDetails.features.map((feature, fIdx) => (
                            <li key={fIdx}>{feature}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                </div>
              )}

            {detail.currentProject && <details key={verification.id} className="bg-slate-50 rounded-xl border border-slate-300 shadow-sm p-6">
              <summary className="font-semibold cursor-pointer">Xem thông tin dự án hiện tại · {currentVersionLabel}</summary>
              <div className="mt-4 space-y-3 text-sm break-words">
                <h4 className="font-semibold text-slate-900">{detail.currentProject.title}</h4>
                <p className="whitespace-pre-wrap">{detail.currentProject.description}</p>
                <p>Chuyên ngành: {detail.currentProject.specialization?.name || 'Chưa xác định'}</p>
                <p>Kỹ năng: {detail.currentProject.skills?.map(x => x.skillName).join(', ') || 'Chưa có'}</p>
                <p>Thành viên: {detail.currentProject.members?.map(x => x.fullName + ' (' + x.role + ')').join(', ') || 'Chưa có'}</p>
                <ProjectDossierDetails project={detail.currentProject} />
                {detail.currentProject.externalDetails && <div className="space-y-2 border-t border-slate-200 pt-3">
                  <h4 className="font-semibold">Thông tin dự án ngoài hệ thống</h4>
                  {detail.currentProject.externalDetails.submitterRole && <p>Vai trò người nộp: {detail.currentProject.externalDetails.submitterRole}</p>}
                  {detail.currentProject.externalDetails.submitterContribution && <p>Đóng góp: {detail.currentProject.externalDetails.submitterContribution}</p>}
                  {detail.currentProject.externalDetails.members?.length ? <p>Thành viên khai báo: {detail.currentProject.externalDetails.members.map(m => `${m.name}${m.role ? ` (${m.role})` : ''}`).join(', ')}</p> : null}
                  {detail.currentProject.externalDetails.features?.length ? <p>Tính năng: {detail.currentProject.externalDetails.features.join(', ')}</p> : null}
                  {[detail.currentProject.externalDetails.repositoryUrl, detail.currentProject.externalDetails.demoUrl].filter(Boolean).map((url, i) => <p key={i}>{safeProjectUrl(url) ? <a href={safeProjectUrl(url)} target="_blank" rel="noopener noreferrer" className="text-blue-700 underline break-words">{url}</a> : 'Không mở được liên kết'}</p>)}
                </div>}
              </div>
            </details>}

            {/* Booking & Meetings Info */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
              <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-indigo-600" />
                Thông tin đặt lịch & Phiên họp
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 text-xs">
                <div className="space-y-1">
                  <span className="text-slate-400 font-medium">Trạng thái đặt lịch:</span>
                  <p>
                    <span
                      className={`inline-block px-2.5 py-0.5 rounded text-[11px] font-semibold border ${bookingStatusStyle.bg} ${bookingStatusStyle.text} ${bookingStatusStyle.border}`}
                    >
                      {verificationBookingStatusLabels[verification.bookingStatus]}
                    </span>
                  </p>
                </div>

                <div className="space-y-1">
                  <span className="text-slate-400 font-medium">Xác nhận lịch lúc:</span>
                  <p className="font-medium text-slate-700">
                    {formatDate(verification.bookingConfirmedAt)}
                  </p>
                </div>

                <div className="space-y-1">
                  <span className="text-slate-400 font-medium">Đủ điều kiện phân công:</span>
                  <p className="font-medium text-slate-700">
                    {formatDate(verification.assignmentEligibleAt)}
                  </p>
                </div>

                <div className="space-y-1">
                  <span className="text-slate-400 font-medium">Lịch bắt đầu dự kiến:</span>
                  <p className="font-medium text-slate-700">
                    {formatDate(verification.scheduledStartAt)}
                  </p>
                </div>

                <div className="space-y-1">
                  <span className="text-slate-400 font-medium">Lịch kết thúc dự kiến:</span>
                  <p className="font-medium text-slate-700">
                    {formatDate(verification.scheduledEndAt)}
                  </p>
                </div>

                <div className="space-y-1">
                  <span className="text-slate-400 font-medium">Tình trạng giữ chỗ lịch hẹn:</span>
                  <p className="font-medium text-slate-700">
                    {verification.reservationId
                      ? 'Đã cấp giữ chỗ lịch hẹn'
                      : 'Không có giữ chỗ'}
                  </p>
                </div>
              </div>

              {/* Booking recovery banner if an eligible payment exists */}
              {recoverablePayment && (
                <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="flex items-start gap-2.5 text-amber-900">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <p className="font-bold">
                        Có giao dịch đã thanh toán đang chờ xử lý khôi phục lịch
                      </p>
                      <p className="text-amber-800">
                        {translatePaymentDiagnostic(recoverablePayment.failureReason, 'payment') ||
                          'Hồ sơ đủ điều kiện khôi phục khung giờ họp ban đầu.'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleTabChange('payments')}
                      className="px-3 py-1.5 text-xs font-semibold text-amber-900 bg-white hover:bg-amber-100 border border-amber-300 rounded-lg transition"
                    >
                      Xem giao dịch
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPaymentDialogState({
                          payment: recoverablePayment,
                          initialStep: 'recover',
                        })
                      }
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg shadow-xs transition flex items-center gap-1.5"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Khôi phục lịch đã thanh toán</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Cancellation Note if any */}
              {detail.cancellationReason && (
                <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 space-y-1">
                  <span className="font-bold">Lý do hủy hồ sơ:</span>
                  <p>{detail.cancellationReason}</p>
                  <p className="text-[11px] text-rose-600">
                    Hủy lúc: {formatDate(detail.cancelledAt)}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'assignments' && (
          <AssignmentHistoryPanel
            assignments={assignments}
            canAssign={canAssign}
            canReassign={canReassign}
            onOpenAssignDialog={() => setIsAssignDialogOpen(true)}
            onOpenReplaceDialog={handleOpenReplace}
            verificatorNameMap={verificatorNameMap}
          />
        )}

        {activeTab === 'report' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-sm font-semibold text-slate-800">Báo cáo của yêu cầu thẩm định · {versionLabel}</p>
              {sourceWarning && <p className="mt-1 text-xs text-amber-800">{sourceWarning}</p>}
            </div>
            <VerificationReportView reports={reports} rubricSnapshot={detail.assessmentRubric} assignmentLabels={Object.fromEntries(assignments.map(a => [a.id, [a.assignedToFullName || verificatorNameMap[a.assignedToUserId], verificationAssignmentStatusLabels[a.status], formatDate(a.assignedAt)].filter(Boolean).join(' · ')]))} />
          </div>
        )}

        {activeTab === 'payments' && (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-amber-600" />
                Lịch sử thanh toán & Hoàn tiền
              </h3>
              <span className="text-xs text-slate-500 font-medium">
                {payments.length} giao dịch
              </span>
            </div>

            {payments.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center italic">
                Chưa có bản ghi thanh toán nào gắn liền với hồ sơ này.
              </p>
            ) : (
              <div className="space-y-4">
                {payments.map((p) => {
                  const paymentStatus = p.status as VerificationPaymentStatus;
                  const pStatusLabel =
                    verificationPaymentStatusLabels[paymentStatus] || 'Không xác định';
                  const pStatusStyle =
                    verificationPaymentStatusStyles[paymentStatus] ||
                    verificationPaymentStatusStyles[VerificationPaymentStatus.Pending];
                  const translatedFailure = translatePaymentDiagnostic(
                    p.failureReason,
                    'payment'
                  );
                  const canRecoverThisPayment = isBookingRecoveryEligible(
                    detail,
                    p.transactionId
                  );

                  return (
                    <div
                      key={p.transactionId}
                      className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200/60 pb-2.5">
                        <div className="space-y-0.5">
                          <span className="font-semibold text-slate-800">
                            {packageName
                              ? `Thanh toán gói: ${packageName}`
                              : 'Thanh toán phí thẩm định'}
                          </span>
                          <p className="text-slate-500 text-[11px]">
                            Thanh toán lúc: {formatDate(p.paidAt)}
                          </p>
                        </div>

                        <div className="text-right space-y-1">
                          <span className="text-base font-bold text-slate-900 block">
                            {p.amount?.toLocaleString('vi-VN')} ₫
                          </span>
                          <span className="block text-[11px] text-slate-500">
                            Thực nhận:{' '}
                            {p.paidAmount !== null && p.paidAmount !== undefined ? (
                              <strong className="text-emerald-700">
                                {p.paidAmount.toLocaleString('vi-VN')} ₫
                              </strong>
                            ) : (
                              <span className="italic">Chưa xác nhận</span>
                            )}
                          </span>
                          {p.excessAmount !== null &&
                            p.excessAmount !== undefined &&
                            p.excessAmount > 0 && (
                              <span className="block text-[11px] font-semibold text-sky-700">
                                Chuyển dư: {p.excessAmount.toLocaleString('vi-VN')} ₫
                              </span>
                            )}
                          {p.remainingAmount !== null &&
                            p.remainingAmount !== undefined &&
                            p.remainingAmount > 0 && (
                              <span className="block text-[11px] font-semibold text-amber-700">
                                Còn thiếu: {p.remainingAmount.toLocaleString('vi-VN')} ₫
                              </span>
                            )}
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold border ${pStatusStyle.bg} ${pStatusStyle.text} ${pStatusStyle.border}`}
                          >
                            {pStatusLabel}
                          </span>
                        </div>
                      </div>

                      {translatedFailure && (
                        <div
                          className={`p-2.5 rounded-lg text-xs border ${
                            p.status === VerificationPaymentStatus.Success
                              ? 'bg-amber-50 text-amber-900 border-amber-200'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          <span className="font-semibold">
                            {p.status === VerificationPaymentStatus.Success
                              ? 'Cần kiểm tra xử lý:'
                              : 'Chẩn đoán:'}
                          </span>{' '}
                          {translatedFailure}
                        </div>
                      )}

                      {/* Action buttons for this payment */}
                      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            setPaymentDialogState({
                              payment: p,
                              initialStep: 'reconcile',
                            })
                          }
                          className="px-3.5 py-1.5 text-xs font-semibold text-blue-700 bg-white hover:bg-blue-50 border border-blue-200 rounded-lg shadow-xs transition inline-flex items-center gap-1.5"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Đối soát thanh toán</span>
                        </button>

                        {canRecoverThisPayment && (
                          <button
                            type="button"
                            onClick={() =>
                              setPaymentDialogState({
                                payment: p,
                                initialStep: 'recover',
                              })
                            }
                            className="px-3.5 py-1.5 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg shadow-xs transition inline-flex items-center gap-1.5"
                          >
                            <Calendar className="w-3.5 h-3.5" />
                            <span>Khôi phục lịch đã thanh toán</span>
                          </button>
                        )}
                      </div>

                      {/* Refunds */}
                      {p.refunds && p.refunds.length > 0 && (
                        <div className="space-y-2 pt-2 border-t border-slate-200/60">
                          <span className="font-semibold text-slate-700 block">
                            Yêu cầu hoàn tiền ({p.refunds.length}):
                          </span>
                          {p.refunds.map((ref) => {
                            const refStatus = ref.status as VerificationPaymentStatus;
                            const refLabel =
                              refStatus === VerificationPaymentStatus.Success
                                ? 'Đã hoàn tiền'
                                : refStatus === VerificationPaymentStatus.Failed
                                ? 'Hoàn tiền thất bại'
                                : 'Đang chờ hoàn tiền';
                            const refStyle =
                              verificationPaymentStatusStyles[refStatus] ||
                              verificationPaymentStatusStyles[VerificationPaymentStatus.Pending];

                            return (
                              <div
                                key={ref.id}
                                className="p-2.5 bg-white rounded border border-slate-200 flex flex-wrap items-center justify-between gap-2"
                              >
                                <div className="space-y-0.5">
                                  <div className="flex items-center gap-2">
                                    <p className="font-medium text-slate-800">
                                      Số tiền: {ref.amount?.toLocaleString('vi-VN')} ₫
                                    </p>
                                    <span
                                      className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold border ${refStyle.bg} ${refStyle.text} ${refStyle.border}`}
                                    >
                                      {refLabel}
                                    </span>
                                  </div>
                                  <p className="text-slate-500 text-[11px]">
                                    Lý do: {ref.reason}
                                  </p>
                                </div>
                                <span className="text-[11px] font-medium text-slate-500">
                                  {formatDate(ref.completedAt || ref.requestedAt)}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Dialogs */}
      <AssignVerificatorDialog
        isOpen={isAssignDialogOpen}
        onClose={() => setIsAssignDialogOpen(false)}
        projectVerificationId={verification.id}
        projectId={project.id}
        projectTitle={project.title}
        scheduledStartAt={verification.scheduledStartAt}
        scheduledEndAt={verification.scheduledEndAt}
        onSuccess={handleRefresh}
      />

      <ReplaceVerificatorDialog
        isOpen={isReplaceDialogOpen}
        onClose={() => {
          setIsReplaceDialogOpen(false);
          setSelectedAssignmentToReplace(null);
        }}
        assignment={selectedAssignmentToReplace}
        projectVerificationId={verification.id}
        projectId={project.id}
        projectTitle={project.title}
        onSuccess={handleRefresh}
      />

      <UpdateProjectSpecializationDialog
        isOpen={isUpdateSpecializationOpen}
        onClose={() => setIsUpdateSpecializationOpen(false)}
        projectId={project.id}
        projectTitle={project.title}
        currentSpecialization={detail.currentProject ? detail.currentProject.specialization : project.specialization}
        onSuccess={handleSpecializationUpdated}
      />

      {paymentDialogState && (
        <PaymentReconcileDialog
          key={`${paymentDialogState.payment.transactionId}:${paymentDialogState.initialStep}`}
          isOpen={Boolean(paymentDialogState)}
          onClose={() => setPaymentDialogState(null)}
          detail={detail}
          payment={paymentDialogState.payment}
          packageName={packageName}
          initialStep={paymentDialogState.initialStep}
          onDetailUpdated={(updatedDetail) => {
            setDetail(updatedDetail);
          }}
        />
      )}
    </div>
  );
};

function ProjectDossierDetails({ project }: { project: VerificationProjectResponse }) {
  const d = project.details;
  const r = d?.results;
  const fields: [string, string | string[] | null | undefined][] = [
    ['Mô tả chi tiết', d?.description],
    ['Tính năng', d?.features], ['Vấn đề', r?.problem], ['Giải pháp', r?.solution],
    ['Mục tiêu', r?.objectives], ['Kết quả đạt được', r?.achievements], ['Sản phẩm dự kiến', r?.expectedProduct],
    ['Giá trị', r?.expectedValue], ['Hướng phát triển', r?.expectedGrowth],
  ];
  const safeUrl = safeProjectUrl;
  const links = [
    ...(d?.documents || []).map(x => ({ name: x.name, url: x.url, kind: 'Tài liệu' })),
    ...(d?.media || []).map(x => ({ name: x.name, url: x.url, kind: 'Hình ảnh / Video' })),
    ...(d?.links || []).map(x => ({ name: x.label, url: x.url, kind: 'Liên kết' })),
  ];
  return <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 text-sm break-words">
    <div className="lg:col-span-2 min-w-0 space-y-4">
    {fields.filter(([,v]) => Array.isArray(v) ? v.length > 0 : !!v).map(([label, v]) => <div key={label}>
      <p className="text-xs font-semibold text-slate-500">{label}</p>
      {Array.isArray(v) ? <ul className="list-disc pl-5">{v.map((x,i) => <li key={i}>{x}</li>)}</ul> : <p className="whitespace-pre-wrap break-words">{v}</p>}
    </div>)}
    {links.length > 0 && <div><p className="font-semibold">Tài liệu và minh chứng</p><ul className="space-y-2 mt-2">
      {links.map((x,i) => <li key={i}>{x.kind}: {safeUrl(x.url) ? <a className="text-blue-700 underline break-words" href={safeUrl(x.url)} target="_blank" rel="noopener noreferrer">{x.name || x.url}</a> : <span className="text-slate-500">{x.name || 'Tệp'} (Không mở được liên kết)</span>}</li>)}
    </ul></div>}
    {project.recruitment && <div><p className="font-semibold">Thông tin tuyển thành viên</p><p>{project.recruitment.description}</p>
      {project.recruitment.deadline && <p className="text-xs text-slate-500">Hạn tuyển: {new Date(project.recruitment.deadline).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</p>}
      {project.recruitment.positions?.map(p => <div key={p.id} className="mt-2 border-t pt-2"><p className="font-medium">{p.name} · {p.quantity} vị trí</p><p>{p.jobDescription}</p><p>{p.technologies?.join(', ')}</p><p>{p.skills?.join(', ')}</p><p>{p.requirements?.join('; ')}</p><p>{p.benefits?.join('; ')}</p></div>)}
    </div>}
    </div>
    <aside className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-4 self-start">
      <ProjectDossierLogo key={project.logoUrl ?? project.id} url={safeUrl(project.logoUrl)} />
      {project.technologies?.length ? <div><p className="text-xs font-semibold text-slate-500 mb-2">Công nghệ</p><div className="flex flex-wrap gap-1.5">{project.technologies.map((tech, i) => <span key={i} className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700">{tech}</span>)}</div></div> : null}
      {(d?.startDate || d?.actualEndDate) && <div className="space-y-2">
        {d.startDate && <div><p className="text-xs text-slate-500">Ngày bắt đầu</p><p>{d.startDate}</p></div>}
        {d.actualEndDate && <div><p className="text-xs text-slate-500">Ngày kết thúc</p><p>{d.actualEndDate}</p></div>}
      </div>}
    </aside>
  </div>;
}

function ProjectDossierLogo({ url }: { url?: string }) {
  const [failed, setFailed] = useState(false);
  return url && !failed ? <img src={url} onError={() => setFailed(true)} alt="Logo dự án" className="max-h-28 max-w-full object-contain rounded" /> : <div className="w-16 h-16 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center" aria-label="Không có logo dự án"><FolderKanban className="w-7 h-7" /></div>;
}
