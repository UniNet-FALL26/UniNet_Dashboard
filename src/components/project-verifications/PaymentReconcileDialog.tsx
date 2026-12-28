import React, { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  CreditCard,
  Loader2,
  RefreshCw,
  RotateCcw,
  X,
} from 'lucide-react';
import { adminProjectVerificationsService } from '../../services/admin-project-verifications.service';
import type {
  ProjectVerificationDetailResponse,
  TransactionResponse,
  VerificationPaymentResponse,
} from '../../types/admin-project-verifications';
import {
  VerificationBookingStatus,
  VerificationPaymentStatus,
  verificationBookingStatusLabels,
  verificationBookingStatusStyles,
  verificationPaymentStatusLabels,
  verificationPaymentStatusStyles,
} from '../../types/admin-project-verifications';
import {
  BOOKING_REVIEW_DIAGNOSTIC_CODES,
  isBookingRecoveryEligible,
  parseVerificationPaymentError,
  translatePaymentDiagnostic,
} from '../../utils/admin-verification-helpers';

type DialogStep = 'reconcile' | 'recover' | 'recovered';

interface PaymentReconcileDialogProps {
  isOpen: boolean;
  onClose: () => void;
  detail: ProjectVerificationDetailResponse;
  payment: VerificationPaymentResponse;
  packageName?: string;
  initialStep?: 'reconcile' | 'recover';
  onDetailUpdated: (updatedDetail: ProjectVerificationDetailResponse) => void;
  onRecovered?: () => void;
}

export const PaymentReconcileDialog: React.FC<PaymentReconcileDialogProps> = ({
  isOpen,
  onClose,
  detail,
  payment,
  packageName,
  initialStep = 'reconcile',
  onDetailUpdated,
  onRecovered,
}) => {
  const [step, setStep] = useState<DialogStep>(initialStep);
  const [refreshedDetail, setRefreshedDetail] =
    useState<ProjectVerificationDetailResponse | null>(null);
  const [reconcileResult, setReconcileResult] = useState<TransactionResponse | null>(null);

  const [isReconciling, setIsReconciling] = useState<boolean>(false);
  const [isRefreshingDetail, setIsRefreshingDetail] = useState<boolean>(false);
  const [isRecovering, setIsRecovering] = useState<boolean>(false);

  const [reconcileError, setReconcileError] = useState<string | null>(null);
  const [reconcileNeedsReload, setReconcileNeedsReload] = useState<boolean>(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  const [reason, setReason] = useState<string>('');
  const [recoverError, setRecoverError] = useState<string | null>(null);
  const [recoverNeedsReload, setRecoverNeedsReload] = useState<boolean>(false);

  const currentDetail = refreshedDetail ?? detail;

  if (!isOpen) return null;

  const isBusy = isReconciling || isRefreshingDetail || isRecovering;

  const formatDateTime = (dateStr?: string | null) => {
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

  const formatSchedule = (start?: string | null, end?: string | null) => {
    if (!start) return 'Chưa có lịch hẹn';
    return `${formatDateTime(start)} – ${end ? formatDateTime(end) : '—'}`;
  };

  const latestPayment =
    currentDetail.payments.find((p) => p.transactionId === payment.transactionId) || payment;

  const displayStatus = (
    reconcileResult ? reconcileResult.status : latestPayment.status
  ) as VerificationPaymentStatus;
  const displayAmount = reconcileResult ? reconcileResult.amountVnd : latestPayment.amount;
  const displayPaidAmount = reconcileResult
    ? reconcileResult.paidAmount
    : latestPayment.paidAmount;
  const displayRemainingAmount = reconcileResult
    ? reconcileResult.remainingAmount
    : latestPayment.remainingAmount;
  const displayExcessAmount = reconcileResult
    ? reconcileResult.excessAmount
    : latestPayment.excessAmount;
  const displayPaidAt = reconcileResult ? reconcileResult.paidAt : latestPayment.paidAt;
  const displayDiagnosticCode = reconcileResult
    ? reconcileResult.diagnosticCode
    : latestPayment.failureReason;
  const translatedDiagnostic = translatePaymentDiagnostic(
    displayDiagnosticCode,
    reconcileResult ? 'reconcile' : 'payment'
  );

  const statusLabel = verificationPaymentStatusLabels[displayStatus] || 'Không xác định';
  const statusStyle =
    verificationPaymentStatusStyles[displayStatus] ||
    verificationPaymentStatusStyles[VerificationPaymentStatus.Pending];

  const bookingStatus = currentDetail.verification.bookingStatus;
  const bookingLabel = verificationBookingStatusLabels[bookingStatus] || 'Chưa xác định';
  const bookingStyle =
    verificationBookingStatusStyles[bookingStatus] ||
    verificationBookingStatusStyles[VerificationBookingStatus.None];

  const isBookingReviewDiagnostic = Boolean(
    reconcileResult?.diagnosticCode &&
      BOOKING_REVIEW_DIAGNOSTIC_CODES.has(reconcileResult.diagnosticCode)
  );

  // Eligibility check based strictly on fresh detail (and reconcileResult when reconciled)
  const canRecoverAfterReconcile = Boolean(
    reconcileResult &&
      !refreshError &&
      reconcileResult.status === VerificationPaymentStatus.Success &&
      reconcileResult.requiresReview === true &&
      isBookingReviewDiagnostic &&
      isBookingRecoveryEligible(currentDetail, payment.transactionId, reconcileResult)
  );

  const canRecoverFromDetail = Boolean(
    !reconcileResult &&
      !refreshError &&
      isBookingRecoveryEligible(currentDetail, payment.transactionId)
  );

  const showRecoverButton = canRecoverAfterReconcile || canRecoverFromDetail;

  const refreshDetail = async (): Promise<ProjectVerificationDetailResponse | null> => {
    setIsRefreshingDetail(true);
    setRefreshError(null);
    try {
      const fresh = await adminProjectVerificationsService.getDetail(
        currentDetail.verification.id
      );
      setRefreshedDetail(fresh);
      onDetailUpdated(fresh);
      return fresh;
    } catch (err) {
      const parsed = parseVerificationPaymentError(err, 'reconcile');
      setRefreshError(parsed.message);
      return null;
    } finally {
      setIsRefreshingDetail(false);
    }
  };

  const handleReconcile = async () => {
    if (isBusy) return;
    setIsReconciling(true);
    setReconcileError(null);
    setReconcileNeedsReload(false);
    setRefreshError(null);

    try {
      const txResult = await adminProjectVerificationsService.reconcilePayment(
        currentDetail.verification.id,
        payment.transactionId
      );
      // Keep popup open and reload fresh detail after 200
      setReconcileResult(txResult);
      setIsReconciling(false);
      await refreshDetail();
    } catch (err) {
      const parsed = parseVerificationPaymentError(err, 'reconcile');
      setReconcileError(parsed.message);
      setReconcileNeedsReload(parsed.isConflict || parsed.isUncertain);
      if (parsed.isConflict) {
        await refreshDetail();
      }
      setIsReconciling(false);
    }
  };

  const handleSubmitRecover = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;

    const trimmedReason = reason.trim();
    if (trimmedReason.length < 1 || trimmedReason.length > 2000) {
      setRecoverError('Nhập lý do khôi phục từ 1 đến 2000 ký tự.');
      return;
    }

    setIsRecovering(true);
    setRecoverError(null);
    setRecoverNeedsReload(false);

    try {
      const updatedVerification = await adminProjectVerificationsService.recoverPaidBooking(
        currentDetail.verification.id,
        {
          transactionId: payment.transactionId,
          reason: trimmedReason,
        }
      );

      setIsRecovering(false);
      setStep('recovered');

      // Reload fresh case detail and notify parent
      const fresh = await refreshDetail();
      if (!fresh) {
        const optimisticDetail: ProjectVerificationDetailResponse = {
          ...currentDetail,
          verification: updatedVerification,
        };
        setRefreshedDetail(optimisticDetail);
        onDetailUpdated(optimisticDetail);
      }
      onRecovered?.();
    } catch (err) {
      const parsed = parseVerificationPaymentError(err, 'recover');
      setRecoverError(parsed.message);
      setRecoverNeedsReload(parsed.isUncertain);
      setIsRecovering(false);

      if (parsed.isConflict) {
        await refreshDetail();
      }
    }
  };

  const renderReconcileOutcome = () => {
    if (!reconcileResult) return null;

    if (refreshError) {
      return (
        <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 space-y-2">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold">
                Đã nhận kết quả đối soát, nhưng chưa tải lại được trạng thái lịch mới nhất.
              </p>
              <p className="text-amber-800">{refreshError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void refreshDetail()}
            disabled={isBusy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-amber-300 rounded-lg text-[11px] font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingDetail ? 'animate-spin' : ''}`} />
            <span>Tải lại trạng thái lịch</span>
          </button>
        </div>
      );
    }

    // Branch 1: Status 0 (Pending) or 2 (Failed)
    if (
      reconcileResult.status === VerificationPaymentStatus.Pending ||
      reconcileResult.status === VerificationPaymentStatus.Failed
    ) {
      return (
        <div
          className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
            reconcileResult.status === VerificationPaymentStatus.Pending
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <p className="font-bold">
            Kết quả đối soát: {verificationPaymentStatusLabels[reconcileResult.status]}
          </p>
          {translatedDiagnostic ? (
            <p className="leading-relaxed">{translatedDiagnostic}</p>
          ) : (
            <p className="leading-relaxed">
              {reconcileResult.status === VerificationPaymentStatus.Pending
                ? 'Giao dịch vẫn đang chờ hoàn tất thanh toán từ PayOS.'
                : 'Giao dịch thanh toán chưa thành công.'}
            </p>
          )}
        </div>
      );
    }

    // Branch 2: Status 1 (Success) and bookingStatus === 2 (Confirmed)
    if (
      reconcileResult.status === VerificationPaymentStatus.Success &&
      bookingStatus === VerificationBookingStatus.Confirmed
    ) {
      return (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex items-start gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold">Đã thanh toán và xác nhận lịch</p>
            <p className="text-emerald-800">
              Giao dịch đã được ghi nhận thành công và lịch thẩm định đang ở trạng thái Đã xác nhận.
            </p>
          </div>
        </div>
      );
    }

    // Branch 3: Status 1, requiresReview true, booking review code, and eligible
    if (canRecoverAfterReconcile) {
      return (
        <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-950 space-y-2.5">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold">Cần xử lý khôi phục lịch đã thanh toán</p>
              <p className="leading-relaxed">
                {translatedDiagnostic ||
                  'Đã ghi nhận thanh toán thành công nhưng lịch hẹn chưa được tự động xác nhận.'}
              </p>
              <p className="text-[11px] text-amber-800">
                Hồ sơ và khung giờ họp ban đầu đủ điều kiện khôi phục lịch thẩm định.
              </p>
            </div>
          </div>
        </div>
      );
    }

    // Branch 4: Remaining Status 1 cases
    return (
      <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-950 space-y-1.5">
        <p className="font-bold">Đã ghi nhận thanh toán</p>
        {translatedDiagnostic ? (
          <p className="leading-relaxed">
            Lý do cần kiểm tra: <span className="font-medium">{translatedDiagnostic}</span>
          </p>
        ) : reconcileResult.requiresReview ? (
          <p className="leading-relaxed">
            Giao dịch được ghi nhận thành công nhưng cần rà soát thêm trước khi xử lý lịch.
          </p>
        ) : (
          <p className="leading-relaxed">
            Thanh toán đã được ghi nhận trên hệ thống.
          </p>
        )}
        {isBookingReviewDiagnostic && reconcileResult.requiresReview && !canRecoverAfterReconcile && (
          <p className="text-[11px] text-blue-800">
            Hồ sơ hiện không đủ điều kiện khôi phục lịch tự động/thủ công (kiểm tra trạng thái hồ
            sơ, giữ chỗ, giờ họp tương lai, phân công hoặc hoàn tiền).
          </p>
        )}
      </div>
    );
  };

  const trimmedReasonLen = reason.trim().length;
  const isReasonOverLimit = trimmedReasonLen > 2000;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !isBusy) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-fade-in"
    >
      <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/70 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="p-2 bg-amber-100 text-amber-700 rounded-xl">
              {step === 'reconcile' ? (
                <CreditCard className="w-5 h-5" />
              ) : step === 'recover' ? (
                <Calendar className="w-5 h-5" />
              ) : (
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              )}
            </span>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {step === 'reconcile'
                  ? 'Đối soát thanh toán phí thẩm định'
                  : step === 'recover'
                  ? 'Khôi phục lịch đã thanh toán'
                  : 'Khôi phục lịch thành công'}
              </h3>
              <p className="text-xs text-slate-500">
                {step === 'reconcile'
                  ? 'Kiểm tra và đồng bộ trạng thái giao dịch với cổng PayOS'
                  : step === 'recover'
                  ? 'Xác nhận giữ lại khung giờ họp ban đầu cho hồ sơ đã thanh toán'
                  : 'Lịch thẩm định đã được xác nhận lại trên hệ thống'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            aria-label="Đóng hộp thoại"
            className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {step === 'reconcile' && (
            <>
              {/* Payment & Schedule Info (NO raw UUID IDs shown) */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-2.5">
                <div className="flex justify-between gap-4 border-b border-slate-200/70 pb-2">
                  <span className="text-slate-500 shrink-0">Tên dự án:</span>
                  <span className="font-bold text-slate-900 text-right">
                    {currentDetail.verification.projectTitle || currentDetail.project.title}
                  </span>
                </div>

                {packageName && (
                  <div className="flex justify-between gap-4 border-b border-slate-200/70 pb-2">
                    <span className="text-slate-500 shrink-0">Gói thẩm định:</span>
                    <span className="font-semibold text-slate-800 text-right">{packageName}</span>
                  </div>
                )}

                <div className="flex justify-between gap-4 border-b border-slate-200/70 pb-2">
                  <span className="text-slate-500 shrink-0">Phí thẩm định:</span>
                  <span className="font-bold text-slate-900 text-right">
                    {displayAmount?.toLocaleString('vi-VN')} ₫
                  </span>
                </div>

                <div className="flex justify-between gap-4 border-b border-slate-200/70 pb-2">
                  <span className="text-slate-500 shrink-0">Thực nhận (PayOS):</span>
                  <span className="font-semibold text-right">
                    {displayPaidAmount !== null && displayPaidAmount !== undefined ? (
                      <span className="text-emerald-700">
                        {displayPaidAmount.toLocaleString('vi-VN')} ₫
                      </span>
                    ) : (
                      <span className="text-slate-500 italic">Chưa xác nhận</span>
                    )}
                  </span>
                </div>

                {displayRemainingAmount !== null &&
                  displayRemainingAmount !== undefined &&
                  displayRemainingAmount > 0 && (
                    <div className="flex justify-between gap-4 border-b border-slate-200/70 pb-2">
                      <span className="text-slate-500 shrink-0">Còn thiếu:</span>
                      <span className="font-semibold text-amber-700 text-right">
                        {displayRemainingAmount.toLocaleString('vi-VN')} ₫
                      </span>
                    </div>
                  )}

                {displayExcessAmount !== null &&
                  displayExcessAmount !== undefined &&
                  displayExcessAmount > 0 && (
                    <div className="flex justify-between gap-4 border-b border-slate-200/70 pb-2">
                      <span className="text-slate-500 shrink-0">Chuyển dư:</span>
                      <span className="font-semibold text-sky-700 text-right">
                        {displayExcessAmount.toLocaleString('vi-VN')} ₫
                      </span>
                    </div>
                  )}

                {reconcileResult?.providerOrderCode && (
                  <div className="flex justify-between gap-4 border-b border-slate-200/70 pb-2">
                    <span className="text-slate-500 shrink-0">Mã đơn PayOS:</span>
                    <span className="font-mono font-semibold text-slate-800 text-right">
                      {reconcileResult.providerOrderCode}
                    </span>
                  </div>
                )}

                <div className="flex justify-between items-center gap-4 border-b border-slate-200/70 pb-2">
                  <span className="text-slate-500 shrink-0">Trạng thái thanh toán:</span>
                  <span
                    className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold border ${statusStyle.bg} ${statusStyle.text} ${statusStyle.border}`}
                  >
                    {statusLabel}
                  </span>
                </div>

                {displayPaidAt && (
                  <div className="flex justify-between gap-4 border-b border-slate-200/70 pb-2">
                    <span className="text-slate-500 shrink-0">Thời điểm thanh toán:</span>
                    <span className="font-medium text-slate-700 text-right">
                      {formatDateTime(displayPaidAt)}
                    </span>
                  </div>
                )}

                <div className="flex justify-between gap-4 border-b border-slate-200/70 pb-2">
                  <span className="text-slate-500 shrink-0">Lịch gốc dự kiến:</span>
                  <span className="font-semibold text-slate-800 text-right">
                    {formatSchedule(
                      currentDetail.verification.scheduledStartAt,
                      currentDetail.verification.scheduledEndAt
                    )}
                  </span>
                </div>

                <div className="flex justify-between items-center gap-4">
                  <span className="text-slate-500 shrink-0">Trạng thái đặt lịch:</span>
                  <span
                    className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold border ${bookingStyle.bg} ${bookingStyle.text} ${bookingStyle.border}`}
                  >
                    {bookingLabel}
                  </span>
                </div>
              </div>

              {/* Pre-reconcile diagnostic notice if available from detail.payments */}
              {!reconcileResult && translatedDiagnostic && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>{translatedDiagnostic}</span>
                </div>
              )}

              {/* Reconcile Outcome */}
              {renderReconcileOutcome()}

              {/* Reconcile API Error */}
              {reconcileError && (
                <div
                  role="alert"
                  className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 space-y-2"
                >
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    <span className="leading-relaxed font-medium">{reconcileError}</span>
                  </div>
                  {reconcileNeedsReload && (
                    <button
                      type="button"
                      onClick={() => void refreshDetail()}
                      disabled={isBusy}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-red-300 rounded-lg text-[11px] font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${isRefreshingDetail ? 'animate-spin' : ''}`}
                      />
                      <span>Tải lại chi tiết</span>
                    </button>
                  )}
                </div>
              )}

              {/* Footer Actions for Reconcile Step */}
              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isBusy}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition disabled:opacity-50"
                >
                  Đóng
                </button>

                <button
                  type="button"
                  onClick={() => void handleReconcile()}
                  disabled={isBusy}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-xs transition flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isReconciling ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RotateCcw className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isReconciling
                      ? 'Đang đối soát...'
                      : reconcileResult
                      ? 'Đối soát lại'
                      : 'Xác nhận đối soát'}
                  </span>
                </button>

                {showRecoverButton && (
                  <button
                    type="button"
                    onClick={() => {
                      setRecoverError(null);
                      setRecoverNeedsReload(false);
                      setStep('recover');
                    }}
                    disabled={isBusy}
                    className="px-4 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-xl shadow-xs transition flex items-center gap-2 disabled:opacity-50"
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Khôi phục lịch đã thanh toán</span>
                  </button>
                )}
              </div>
            </>
          )}

          {step === 'recover' && (
            <form onSubmit={handleSubmitRecover} className="space-y-4">
              {/* Original schedule & payment summary (NO UUIDs) */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-2">
                <div className="flex justify-between gap-4 border-b border-slate-200/70 pb-2">
                  <span className="text-slate-500 shrink-0">Tên dự án:</span>
                  <span className="font-bold text-slate-900 text-right">
                    {currentDetail.verification.projectTitle || currentDetail.project.title}
                  </span>
                </div>
                <div className="flex justify-between gap-4 border-b border-slate-200/70 pb-2">
                  <span className="text-slate-500 shrink-0">Lịch gốc cần khôi phục:</span>
                  <span className="font-semibold text-slate-800 text-right">
                    {formatSchedule(
                      currentDetail.verification.scheduledStartAt,
                      currentDetail.verification.scheduledEndAt
                    )}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500 shrink-0">Số tiền đã thanh toán:</span>
                  <span className="font-bold text-slate-900 text-right">
                    {displayAmount?.toLocaleString('vi-VN')} ₫
                  </span>
                </div>
                {reconcileResult?.providerOrderCode && (
                  <div className="flex justify-between gap-4 border-t border-slate-200/70 pt-2">
                    <span className="text-slate-500 shrink-0">Mã đơn PayOS:</span>
                    <span className="font-mono font-semibold text-slate-800 text-right">
                      {reconcileResult.providerOrderCode}
                    </span>
                  </div>
                )}
              </div>

              {recoverError && (
                <div
                  role="alert"
                  className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 space-y-2"
                >
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    <span className="leading-relaxed font-medium">{recoverError}</span>
                  </div>
                  {recoverNeedsReload && (
                    <button
                      type="button"
                      onClick={() => void refreshDetail()}
                      disabled={isBusy}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-red-300 rounded-lg text-[11px] font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${isRefreshingDetail ? 'animate-spin' : ''}`}
                      />
                      <span>Tải lại chi tiết</span>
                    </button>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="recover-booking-reason"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Lý do khôi phục <span className="text-rose-500">*</span>
                  </label>
                  <span
                    className={`text-[11px] ${
                      isReasonOverLimit ? 'text-rose-600 font-semibold' : 'text-slate-400'
                    }`}
                  >
                    {trimmedReasonLen}/2000 ký tự
                  </span>
                </div>
                <textarea
                  id="recover-booking-reason"
                  rows={4}
                  value={reason}
                  onChange={(e) => {
                    setReason(e.target.value);
                    if (recoverError) setRecoverError(null);
                  }}
                  disabled={isBusy}
                  placeholder="Nhập lý do xác nhận khôi phục lịch thẩm định (từ 1 đến 2000 ký tự)..."
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 disabled:opacity-60"
                />
              </div>

              {/* Footer Actions for Recover Step */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setRecoverError(null);
                    setRecoverNeedsReload(false);
                    setStep('reconcile');
                  }}
                  disabled={isBusy}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition flex items-center gap-1.5 disabled:opacity-50"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Quay lại</span>
                </button>

                <button
                  type="submit"
                  disabled={isBusy || isReasonOverLimit}
                  className="px-4 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-xl shadow-xs transition flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isRecovering && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isRecovering ? 'Đang khôi phục...' : 'Xác nhận khôi phục'}</span>
                </button>
              </div>
            </form>
          )}

          {step === 'recovered' && (
            <div className="space-y-4">
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-3 text-xs text-emerald-900">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold text-sm">
                    Đã khôi phục và xác nhận lịch thẩm định
                  </p>
                  <p className="text-emerald-800 leading-relaxed">
                    Khung giờ họp ban đầu đã được khôi phục thành công. Bạn có thể tiếp tục phân
                    công thẩm định viên nếu hồ sơ chưa có phân công.
                  </p>
                </div>
              </div>

              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-2">
                <div className="flex justify-between gap-4 border-b border-slate-200/70 pb-2">
                  <span className="text-slate-500">Tên dự án:</span>
                  <span className="font-bold text-slate-900 text-right">
                    {currentDetail.verification.projectTitle || currentDetail.project.title}
                  </span>
                </div>
                <div className="flex justify-between gap-4 border-b border-slate-200/70 pb-2">
                  <span className="text-slate-500">Lịch thẩm định:</span>
                  <span className="font-semibold text-slate-800 text-right">
                    {formatSchedule(
                      currentDetail.verification.scheduledStartAt,
                      currentDetail.verification.scheduledEndAt
                    )}
                  </span>
                </div>
                <div className="flex justify-between items-center gap-4">
                  <span className="text-slate-500">Trạng thái đặt lịch:</span>
                  <span
                    className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold border ${bookingStyle.bg} ${bookingStyle.text} ${bookingStyle.border}`}
                  >
                    {bookingLabel}
                  </span>
                </div>
              </div>

              {refreshError && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-center justify-between gap-2">
                  <span>{refreshError}</span>
                  <button
                    type="button"
                    onClick={() => void refreshDetail()}
                    disabled={isBusy}
                    className="px-2.5 py-1 bg-white border border-amber-300 rounded-lg font-semibold hover:bg-amber-100 shrink-0"
                  >
                    Tải lại chi tiết
                  </button>
                </div>
              )}

              <div className="flex justify-end pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isBusy}
                  className="px-5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition disabled:opacity-50"
                >
                  Đóng
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default PaymentReconcileDialog;
