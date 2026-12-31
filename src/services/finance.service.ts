import { apiClient } from './api';
import axios from 'axios';
export type FinanceReportFilters = { fromDate?: string; toDate?: string; type?: 'Advertisement' | 'ProjectVerification' };

export const FinanceTransactionType = {
  Advertisement: 0,
  ProjectVerification: 1,
} as const;
export type FinanceTransactionType =
  (typeof FinanceTransactionType)[keyof typeof FinanceTransactionType];

export const RefundApproval = {
  NotRequired: 0,
  Pending: 1,
  Approved: 2,
  Rejected: 3,
} as const;
export type RefundApproval = (typeof RefundApproval)[keyof typeof RefundApproval];

export const FinanceStatus = {
  Pending: 0,
  Success: 1,
  Failed: 2,
} as const;
export type FinanceStatus = (typeof FinanceStatus)[keyof typeof FinanceStatus];

export interface FinanceSummary {
  paymentsReceived: string;
  refundsPaid: string;
  withdrawalsPaid: string;
  walletIncome: string;
  pendingWithdrawals: string;
  refundsAwaitingReview: number;
  verificationPlatformRevenue?: string;
  verificationHeldAmount?: string;
  verificationAssessorIncome?: string;
}

export interface VerificationCommission {
  assessorRate: number;
  uninetRate: number;
}

export interface Payment {
  id: string;
  accountId: string;
  email: string;
  fullName: string;
  packageName: string;
  amount: string;
  paidAmount?: string | number | null;
  remainingAmount?: string | number | null;
  excessAmount?: string | number | null;
  diagnosticCode?: string | null;
  status: number;
  paymentMethod: string | null;
  paymentRef: string | null;
  createdAt: string;
  reservedRefund: string;
  type?: FinanceTransactionType | null;
  verificationId?: string | null;
  campaignId?: string | null;
  appliedCommissionRate?: number | null;
  verificationAssessorAmount?: string | null;
}

export interface Refund {
  id: string;
  transactionId: string;
  amount: string;
  status: number;
  approval: number;
  reason: string;
  requestSource?: 'System' | 'Manual' | string | number | null;
  requestedByUserId: string | null;
  requestedAt: string;
  reviewedByAccountId: string | null;
  reviewedAt?: string | null;
  reviewReason: string | null;
  refundRef: string | null;
  failureReason: string | null;
  type?: FinanceTransactionType | null;
  verificationId?: string | null;
  campaignId?: string | null;
  createdAt?: string | null;
}

export const SYSTEM_REFUND_REASON_LABELS: Record<string, string> = {
  VERIFICATION_OVERPAYMENT: 'Hoàn tiền chuyển dư; không hủy thẩm định',
  VERIFICATION_CLOSED_PAYMENT: 'Hoàn tiền thực nhận của checkout đã đóng',
  VERIFICATION_DUPLICATE_PAYMENT: 'Hoàn khoản thanh toán trùng',
};

export function isSystemRefund(refund: Pick<Refund, 'requestSource' | 'reason'>): boolean {
  const src = refund.requestSource;
  if (src === 'System' || src === 1) return true;
  if (typeof src === 'string' && src.trim().toLowerCase() === 'system') return true;
  const normalizedReason = (refund.reason || '').trim().toUpperCase();
  return normalizedReason in SYSTEM_REFUND_REASON_LABELS;
}

export function getRefundReasonLabel(reason?: string | null): string {
  if (!reason || !reason.trim()) return 'Yêu cầu hoàn tiền';
  const normalized = reason.trim().toUpperCase();
  return SYSTEM_REFUND_REASON_LABELS[normalized] || reason;
}

export interface Withdrawal {
  id: string;
  accountId: string;
  amount: string;
  bankName: string;
  bankAccountNumber: string;
  bankAccountHolder: string;
  state: number;
  createdAt: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewReason: string | null;
  orderedBy: string | null;
  orderedAt: string | null;
  confirmedBy: string | null;
  confirmedAt: string | null;
  payingAccount: string | null;
  bankReference: string | null;
  rejectedBy: string | null;
  rejectedAt: string | null;
  rejectionReason: string | null;
}

export interface LedgerEntry {
  id: string;
  accountId: string;
  amount: string;
  sourceReference: string;
  reason: string;
  actorAccountId: string;
  createdAt: string;
}

export interface FinanceList<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export interface Recipient {
  accountId: string;
  email: string;
  fullName: string;
}

export interface FinanceListFilters {
  type?: FinanceTransactionType | 'Advertisement' | 'ProjectVerification';
  approval?: RefundApproval;
  status?: FinanceStatus;
}

export interface CreateRefundRequest {
  requestKey: string;
  transactionId: string;
  amount: number;
  reason: string;
}

export interface ReviewRefundRequest {
  approve: boolean;
  reason: string;
}

export interface PaymentSourceDetails {
  reference: string | null;
  amount: string | null;
  bankId: string | null;
  bankName: string | null;
  accountNumber: string | null;
  accountName: string | null;
}

export interface RefundPaymentSourceResponse {
  transactionId: string;
  refundId: string;
  refundAmount: string;
  paymentSource: PaymentSourceDetails | null;
  requiresManualVerification: boolean;
  diagnosticCode: string | null;
}

export interface ConfirmRefundRequest {
  payingAccount: string;
  bankReference: string;
  destinationBankId: string;
  destinationAccountNumber: string;
  transferredAmount: number;
  sourceEvidenceReference?: string;
}

const base = '/admin/finance';

export const financeService = {
  summary: async (signal?: AbortSignal) =>
    (await apiClient.get<FinanceSummary>(base + '/summary', { signal })).data,

  getVerificationCommission: async (signal?: AbortSignal) =>
    (
      await apiClient.get<VerificationCommission>(
        base + '/verification-commission',
        { signal }
      )
    ).data,

  setVerificationCommission: async (assessorRate: number) =>
    (
      await apiClient.put<VerificationCommission>(
        base + '/verification-commission',
        { assessorRate }
      )
    ).data,

  list: async <T>(
    kind: string,
    page: number,
    signal?: AbortSignal,
    filters?: FinanceListFilters
  ) => {
    const params: Record<string, string | number> = { page };
    if (filters?.type !== undefined) params.type = filters.type;
    if (filters?.approval !== undefined) params.approval = filters.approval;
    if (filters?.status !== undefined) params.status = filters.status;
    return (
      await apiClient.get<FinanceList<T>>(base + '/' + kind, {
        params,
        signal,
      })
    ).data;
  },

  payments: async (
    page: number,
    type?: FinanceTransactionType | 'Advertisement' | 'ProjectVerification',
    signal?: AbortSignal
  ) =>
    financeService.list<Payment>(
      'payments',
      page,
      signal,
      type !== undefined ? { type } : undefined
    ),

  refunds: async (
    page: number,
    filters?: FinanceListFilters,
    signal?: AbortSignal
  ) => financeService.list<Refund>('refunds', page, signal, filters),

  createRefund: async (data: CreateRefundRequest) =>
    (await apiClient.post<Refund>(base + '/refunds', data)).data,

  reviewRefund: async (id: string, data: ReviewRefundRequest) =>
    (
      await apiClient.post<Refund>(
        `${base}/refunds/${encodeURIComponent(id)}/review`,
        data
      )
    ).data,

  getRefundPaymentSource: async (id: string, signal?: AbortSignal) =>
    (
      await apiClient.get<RefundPaymentSourceResponse>(
        `${base}/refunds/${encodeURIComponent(id)}/payment-source`,
        {
          signal,
          headers: { 'Cache-Control': 'no-store' },
        }
      )
    ).data,

  confirmRefund: async (id: string, data: ConfirmRefundRequest) =>
    (
      await apiClient.post<Refund>(
        `${base}/refunds/${encodeURIComponent(id)}/confirm`,
        data
      )
    ).data,

  recipients: async (search: string, signal?: AbortSignal) =>
    (
      await apiClient.get<Recipient[]>(base + '/recipients', {
        params: { search },
        signal,
      })
    ).data,

  mutate: async (path: string, data?: unknown) =>
    (await apiClient.post(base + '/' + path, data)).data,

  report: async (filters?: FinanceReportFilters, format: 'xlsx' | 'csv' = 'xlsx') => {
    try {
      const response = await apiClient.get(base + '/report.' + format, {
        params: format === 'xlsx' ? filters : undefined,
        responseType: 'blob',
      });
      const url = URL.createObjectURL(response.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'bao-cao-tai-chinh.' + format;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.data instanceof Blob) {
        try { error.response.data = JSON.parse(await error.response.data.text()); } catch { /* retain original error */ }
      }
      throw error;
    }
  },
};