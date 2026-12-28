import { moneyText as money, refundableVnd } from '../../utils/finance-money';
import { getDiagnosticLabel, getFinanceErrorMessage } from '../../utils/finance-errors';
import { translatePaymentDiagnostic } from '../../utils/admin-verification-helpers';
import { useCallback, useEffect, useState } from 'react';
import { ArrowDownToLine, Eye, Plus, RefreshCw, Wallet } from 'lucide-react';
import {
  FinanceStatus,
  FinanceTransactionType,
  financeService,
  getRefundReasonLabel,
  isSystemRefund,
  type FinanceListFilters,
  type FinanceSummary,
  type LedgerEntry,
  type Payment,
  type Refund,
  type RefundApproval,
  type Withdrawal,
} from '../../services/finance.service';
import { useAdminManagement } from '../../context/admin-management-context';
import { useAuth } from '../../context/AuthContext';
import { useAdminResource } from '../../hooks/useAdminResource';
import {
  ManagementAccess,
  ManagementDialog,
  ManagementError,
  ManagementPagination,
  ManagementSkeleton,
} from '../../components/management/ManagementUI';
import { managementButton, managementInput } from '../../utils/management';
import {
  FinanceActionDialog,
  type FinanceAction,
} from '../../components/management/FinanceActionDialog';
import {
  PaymentSnapshotInline,
  PaymentSnapshotSection,
} from '../../components/management/PaymentSnapshotDetails';

function formatOptionalSummaryMoney(value?: string | number): string {
  if (value === undefined || value === null || String(value).trim() === '') {
    return '—';
  }
  return money(value);
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const formatLedgerSourceReference = (value?: string | null) => {
  if (!value) return '—';
  if (value.startsWith('WITHDRAWAL:')) return 'Lệnh chi rút tiền';
  if (uuidPattern.test(value.trim())) return 'Chứng từ hệ thống';
  return value;
};
const formatDate = (value?: string | null) =>
  value ? new Date(value).toLocaleString('vi-VN') : '—';

const withdrawalStates = [
  'Chờ duyệt',
  'Đã duyệt',
  'Đã lập lệnh chi',
  'Đã chuyển tiền',
  'Từ chối',
  'Đã hủy',
];
const paymentStates = ['Đang xử lý', 'Thành công', 'Thất bại'];
const refundStatusStates: Record<number, { label: string; className: string }> = {
  [FinanceStatus.Pending]: {
    label: 'Chờ hoàn tiền',
    className: 'bg-amber-50 text-amber-800 border border-amber-200',
  },
  [FinanceStatus.Success]: {
    label: 'Đã hoàn tiền',
    className: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  },
  [FinanceStatus.Failed]: {
    label: 'Hoàn tiền thất bại',
    className: 'bg-rose-50 text-rose-700 border border-rose-200',
  },
};
const approvalStates: Record<number, { label: string; className: string }> = {
  0: {
    label: 'Không cần duyệt',
    className: 'bg-slate-100 text-slate-700 border border-slate-200',
  },
  1: {
    label: 'Chờ người khác duyệt',
    className: 'bg-amber-50 text-amber-800 border border-amber-200',
  },
  2: {
    label: 'Đã duyệt (chưa hoàn tiền)',
    className: 'bg-blue-50 text-blue-800 border border-blue-200',
  },
  3: {
    label: 'Từ chối',
    className: 'bg-rose-50 text-rose-700 border border-rose-200',
  },
};
const typeLabels: Record<number, { label: string; className: string }> = {
  [FinanceTransactionType.Advertisement]: {
    label: 'Quảng cáo',
    className: 'bg-violet-50 text-violet-700 border border-violet-200',
  },
  [FinanceTransactionType.ProjectVerification]: {
    label: 'Thẩm định',
    className: 'bg-sky-50 text-sky-700 border border-sky-200',
  },
};

function renderTypeBadge(type?: number | null) {
  const cfg = type !== undefined && type !== null ? typeLabels[type] : null;
  if (!cfg) {
    return (
      <span className="inline-block rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600">
        Dữ liệu cũ
      </span>
    );
  }
  return (
    <span
      className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-medium ${cfg.className}`}
    >
      {cfg.label}
    </span>
  );
}

export type FinanceTab = 'payments' | 'withdrawals' | 'refunds' | 'ledger';
type Row = Payment | Withdrawal | Refund | LedgerEntry;

export function FinancePage({ initialTab = 'withdrawals' }: { initialTab?: FinanceTab }) {
  const access = useAdminManagement();
  if (access.loading) return <ManagementSkeleton />;
  return (
    <ManagementAccess permission="finance.view">
      <FinanceContent initialTab={initialTab} />
    </ManagementAccess>
  );
}

function FinanceContent({ initialTab }: { initialTab: FinanceTab }) {
  const access = useAdminManagement();
  const { currentUser } = useAuth();
  const [tab, setTab] = useState<FinanceTab>(initialTab);
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);

  // Server-side filters
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [approvalFilter, setApprovalFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const [action, setAction] = useState<FinanceAction | null>(null);
  const [detail, setDetail] = useState<Withdrawal | null>(null);
  const [paymentDetail, setPaymentDetail] = useState<Payment | null>(null);
  const [refundDetail, setRefundDetail] = useState<Refund | null>(null);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    setTab(initialTab);
    setPage(1);
  }, [initialTab]);

  const loadSummary = useCallback((signal: AbortSignal) => financeService.summary(signal), []);
  const summary = useAdminResource(loadSummary, revision);

  const load = useCallback(
    async (signal: AbortSignal) => {
      const filters: FinanceListFilters = {};
      if (tab === 'payments' || tab === 'refunds') {
        if (typeFilter === '0') filters.type = FinanceTransactionType.Advertisement;
        else if (typeFilter === '1') filters.type = FinanceTransactionType.ProjectVerification;
      }
      if (tab === 'refunds') {
        if (approvalFilter !== 'all') {
          filters.approval = Number(approvalFilter) as RefundApproval;
        }
        if (statusFilter !== 'all') {
          filters.status = Number(statusFilter) as FinanceStatus;
        }
      }
      const queryKey = `${tab}|${page}|${typeFilter}|${approvalFilter}|${statusFilter}`;
      return {
        queryKey,
        result: await financeService.list<Row>(tab, page, signal, filters),
      };
    },
    [tab, page, typeFilter, approvalFilter, statusFilter]
  );
  const resource = useAdminResource(load, revision);
  const currentQueryKey = `${tab}|${page}|${typeFilter}|${approvalFilter}|${statusFilter}`;
  const list = resource.data?.queryKey === currentQueryKey ? resource.data.result : null;

  const done = () => {
    setAction(null);
    setNotice('Đã ghi nhận thao tác.');
    setRevision((v) => v + 1);
  };

  const report = async () => {
    setExporting(true);
    setError('');
    try {
      await financeService.report();
    } catch (e) {
      setError(getFinanceErrorMessage(e));
    } finally {
      setExporting(false);
    }
  };

  const switchTab = (next: FinanceTab) => {
    setTab(next);
    setPage(1);
    setError('');
  };

  const cards: [string, keyof FinanceSummary][] = [
    ['Tổng tiền thanh toán đã thu', 'paymentsReceived'],
    ['Đã hoàn tiền', 'refundsPaid'],
    ['Đã chi trả rút tiền', 'withdrawalsPaid'],
    ['Tổng thu nhập ví đã ghi nhận', 'walletIncome'],
    ['Tiền đang chờ rút', 'pendingWithdrawals'],
  ];

  const verificationCards: [string, keyof FinanceSummary, string][] = [
    [
      'Tiền thẩm định đang tạm giữ',
      'verificationHeldAmount',
      'Tiền thực nhận chưa quyết toán hoặc hoàn trả (gồm thiếu/dư)',
    ],
    [
      'Doanh thu nền tảng từ thẩm định',
      'verificationPlatformRevenue',
      'Tính theo phí gói từ hồ sơ hoàn tất hợp lệ (không gồm tiền dư)',
    ],
    [
      'Hoa hồng thẩm định đã ghi nhận',
      'verificationAssessorIncome',
      'Tổng bút toán hoa hồng theo phí gói đã cộng ví',
    ],
  ];

  const tabs: [FinanceTab, string][] = [
    ['withdrawals', 'Yêu cầu rút tiền'],
    ['refunds', 'Hoàn tiền'],
    ['payments', 'Thanh toán'],
    ['ledger', 'Sổ ví thu nhập'],
  ];

  return (
    <div className="space-y-6" data-testid="finance-page">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-blue-600">
            Quản trị tài chính
          </p>
          <h1 className="text-2xl font-bold text-slate-900">Giao dịch & dòng tiền</h1>
          <p className="mt-2 text-sm text-slate-500">
            Quản lý thống nhất giao dịch thanh toán, yêu cầu hoàn tiền, rút tiền và ví thu nhập.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            className={managementButton}
            aria-label="Tải lại tài chính"
            onClick={() => setRevision((v) => v + 1)}
          >
            <RefreshCw size={16} />
          </button>
          {access.has('finance.report.export') && (
            <button
              className={managementButton}
              disabled={exporting}
              onClick={() => void report()}
            >
              <ArrowDownToLine size={16} />
              Xuất báo cáo
            </button>
          )}
          {access.has('finance.wallet.credit') && (
            <button
              className={managementButton}
              onClick={() => setAction({ kind: 'credit' })}
            >
              <Plus size={16} />
              Ghi nhận thu nhập
            </button>
          )}
        </div>
      </div>

      {error && <ManagementError message={error} />}
      {notice && (
        <p role="status" className="text-sm text-emerald-700">
          {notice}
        </p>
      )}

      {summary.error ? (
        <ManagementError message={summary.error} retry={summary.reload} />
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-5">
            {cards.map(([label, key]) => (
              <div key={key} className="rounded-2xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500">{label}</p>
                <p className="mt-3 overflow-x-auto whitespace-nowrap text-xl font-bold text-slate-900">
                  {summary.data ? formatOptionalSummaryMoney(summary.data[key]) : '—'}
                </p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {verificationCards.map(([label, key, hint]) => (
              <div
                key={key}
                className="rounded-2xl border border-sky-200/80 bg-sky-50/40 p-4"
              >
                <p className="text-xs font-medium text-sky-900">{label}</p>
                <p className="mt-2 overflow-x-auto whitespace-nowrap text-xl font-bold text-slate-900">
                  {summary.data ? formatOptionalSummaryMoney(summary.data[key]) : '—'}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">{hint}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      <p className="rounded-xl bg-blue-50 px-4 py-3 text-sm text-blue-900">
        <Wallet className="mr-2 inline" size={17} />
        Kế toán chuyển khoản ngoài UniNet qua ngân hàng rồi xác nhận kết quả tại đây.
        <strong> Duyệt yêu cầu hoàn tiền</strong> hoặc lập lệnh chi{' '}
        <strong>chưa đồng nghĩa đã chuyển tiền</strong>.
      </p>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Nghiệp vụ tài chính" className="flex flex-wrap gap-2">
          {tabs.map(([value, label]) => (
            <button
              key={value}
              role="tab"
              aria-selected={tab === value}
              className={
                managementButton + (tab === value ? ' !bg-blue-600 !text-white' : '')
              }
              onClick={() => switchTab(value)}
            >
              {label}
              {value === 'refunds' &&
                !!summary.data?.refundsAwaitingReview &&
                ` (${summary.data.refundsAwaitingReview})`}
            </button>
          ))}
        </div>

        {(tab === 'payments' || tab === 'refunds') && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              aria-label="Lọc theo loại giao dịch"
              className={managementInput + ' !w-auto !py-2 !text-xs'}
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">Tất cả loại</option>
              <option value="0">Quảng cáo</option>
              <option value="1">Thẩm định</option>
            </select>

            {tab === 'refunds' && (
              <>
                <select
                  aria-label="Lọc theo trạng thái duyệt"
                  className={managementInput + ' !w-auto !py-2 !text-xs'}
                  value={approvalFilter}
                  onChange={(e) => {
                    setApprovalFilter(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="all">Tất cả duyệt</option>
                  <option value="0">Không cần duyệt</option>
                  <option value="1">Chờ người khác duyệt</option>
                  <option value="2">Đã duyệt</option>
                  <option value="3">Từ chối</option>
                </select>

                <select
                  aria-label="Lọc theo trạng thái hoàn tiền"
                  className={managementInput + ' !w-auto !py-2 !text-xs'}
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="all">Tất cả trạng thái</option>
                  <option value="0">Chờ hoàn tiền</option>
                  <option value="1">Đã hoàn tiền</option>
                  <option value="2">Hoàn tiền thất bại</option>
                </select>
              </>
            )}
          </div>
        )}
      </div>

      {resource.loading || (!list && !resource.error) ? (
        <ManagementSkeleton />
      ) : resource.error ? (
        <ManagementError message={resource.error} retry={resource.reload} />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              {tab === 'payments' ? (
                <tr>
                  <th className="p-4">Giao dịch / tài khoản</th>
                  <th className="p-4">Phí thẩm định</th>
                  <th className="p-4">Thực nhận</th>
                  <th className="p-4">Chênh lệch</th>
                  <th className="p-4">Trạng thái / nội dung</th>
                  <th className="p-4">Thao tác</th>
                </tr>
              ) : (
                <tr>
                  <th className="p-4">Giao dịch / tài khoản</th>
                  <th className="p-4">Số tiền</th>
                  <th className="p-4">Trạng thái / nội dung</th>
                  <th className="p-4">Thao tác</th>
                </tr>
              )}
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list?.items.map((item) => {
                if (tab === 'withdrawals') {
                  const w = item as Withdrawal;
                  return (
                    <tr key={w.id}>
                      <td className="p-4">
                        <button
                          className="font-medium text-blue-700 underline"
                          onClick={() => setDetail(w)}
                        >
                          {w.bankAccountHolder}
                        </button>
                        <p className="mt-1 text-xs text-slate-500">
                          {w.bankName} · {w.bankAccountNumber}
                        </p>
                        <p className="mt-1 text-xs text-slate-400">
                          {formatDate(w.createdAt)}
                        </p>
                      </td>
                      <td className="whitespace-nowrap p-4 font-semibold">
                        {money(w.amount)}
                      </td>
                      <td className="p-4">
                        {withdrawalStates[w.state] || 'Không xác định'}
                        <p className="mt-1 max-w-xs text-xs text-slate-500">
                          {w.rejectionReason || w.reviewReason}
                        </p>
                        {w.bankReference && (
                          <p className="text-xs text-slate-500">Mã: {w.bankReference}</p>
                        )}
                      </td>
                      <td className="p-4">
                        <div className="flex flex-wrap gap-2">
                          {w.state === 0 && access.has('finance.withdrawal.review') && (
                            <button
                              className={managementButton}
                              onClick={() =>
                                setAction({ kind: 'withdrawal-review', row: w, approve: true })
                              }
                            >
                              Duyệt
                            </button>
                          )}
                          {[0, 1].includes(w.state) &&
                            access.has('finance.withdrawal.review') && (
                              <button
                                className={managementButton}
                                onClick={() =>
                                  setAction({
                                    kind: 'withdrawal-review',
                                    row: w,
                                    approve: false,
                                  })
                                }
                              >
                                Từ chối
                              </button>
                            )}
                          {w.state === 1 && access.has('finance.payout.create') && (
                            <button
                              className={managementButton}
                              onClick={() => setAction({ kind: 'order', row: w })}
                            >
                              Lập lệnh chi
                            </button>
                          )}
                          {w.state === 2 && access.has('finance.payout.confirm') && (
                            <button
                              className={managementButton}
                              onClick={() => setAction({ kind: 'withdrawal-confirm', row: w })}
                            >
                              Xác nhận đã chuyển
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                }

                if (tab === 'payments') {
                  const p = item as Payment;
                  const canCreateRefund =
                    p.status === FinanceStatus.Success &&
                    BigInt(refundableVnd(p.amount, p.reservedRefund)) > 0n &&
                    access.has('finance.refund.create');
                  const hasPaidAmount = p.paidAmount !== null && p.paidAmount !== undefined;
                  const rem = p.remainingAmount !== null && p.remainingAmount !== undefined ? Number(p.remainingAmount) : 0;
                  const exc = p.excessAmount !== null && p.excessAmount !== undefined ? Number(p.excessAmount) : 0;
                  const diagLabel = translatePaymentDiagnostic(p.diagnosticCode, 'payment');
                  return (
                    <tr key={p.id}>
                      <td className="p-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-medium">{p.fullName || p.email}</p>
                          {renderTypeBadge(p.type)}
                        </div>
                        <p className="text-xs text-slate-500">{p.email}</p>
                        <p className="mt-1 text-xs text-slate-400">
                          {p.packageName} · {formatDate(p.createdAt)}
                        </p>
                        <PaymentSnapshotInline payment={p} />
                      </td>
                      <td className="p-4 whitespace-nowrap">
                        <p className="font-semibold">{money(p.amount)}</p>
                        <p className="mt-1 text-xs text-slate-500">
                          Đã giữ hoàn: {money(p.reservedRefund)}
                        </p>
                      </td>
                      <td className="p-4 whitespace-nowrap">
                        {hasPaidAmount ? (
                          <p className="font-semibold text-emerald-700">{money(p.paidAmount as string | number)}</p>
                        ) : (
                          <div>
                            <p className="text-xs font-medium text-slate-500">Chưa xác nhận</p>
                            <p className="text-[11px] text-slate-400">Ước tính theo phí gói</p>
                          </div>
                        )}
                      </td>
                      <td className="p-4 whitespace-nowrap text-xs">
                        {!hasPaidAmount ? (
                          <span className="text-slate-400">—</span>
                        ) : exc > 0 ? (
                          <span className="font-semibold text-sky-700">Dư {money(exc)}</span>
                        ) : rem > 0 ? (
                          <span className="font-semibold text-amber-700">Thiếu {money(rem)}</span>
                        ) : (
                          <span className="text-emerald-700">Đủ phí</span>
                        )}
                      </td>
                      <td className="p-4">
                        {paymentStates[p.status] || 'Không xác định'}
                        <p className="text-xs text-slate-500">
                          {p.paymentRef || p.paymentMethod || '—'}
                        </p>
                        {diagLabel && (
                          <p className="mt-1 max-w-xs text-xs font-medium text-amber-800">
                            {diagLabel}
                          </p>
                        )}
                      </td>
                      <td className="p-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            className={managementButton}
                            aria-label="Xem chi tiết giao dịch thanh toán"
                            onClick={() => setPaymentDetail(p)}
                          >
                            <Eye size={15} />
                            Chi tiết
                          </button>
                          {canCreateRefund && (
                            <button
                              className={managementButton}
                              onClick={() => setAction({ kind: 'refund-create', row: p })}
                            >
                              Tạo hoàn tiền
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                }

                if (tab === 'refunds') {
                  const r = item as Refund;
                  const self = Boolean(
                    r.requestedByUserId &&
                      currentUser?.profile?.id &&
                      r.requestedByUserId === currentUser.profile.id
                  );
                  const systemGenerated = isSystemRefund(r);
                  const approvalInfo = approvalStates[r.approval] || {
                    label: 'Không xác định',
                    className: 'bg-slate-100 text-slate-700 border border-slate-200',
                  };
                  const statusInfo = refundStatusStates[r.status] || {
                    label: 'Không xác định',
                    className: 'bg-slate-100 text-slate-700 border border-slate-200',
                  };
                  const canConfirm =
                    (r.approval === 0 || r.approval === 2) &&
                    r.status === FinanceStatus.Pending &&
                    access.has('finance.payout.confirm');
                  const diagnosticLabel = getDiagnosticLabel(r.failureReason);

                  return (
                    <tr key={r.id}>
                      <td className="p-4">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          {renderTypeBadge(r.type)}
                          {systemGenerated && (
                            <span className="inline-block rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                              Hệ thống tự tạo
                            </span>
                          )}
                        </div>
                        <p className="max-w-64 break-words text-sm font-medium text-slate-800">
                          {getRefundReasonLabel(r.reason)}
                        </p>
                        <p className="mt-1 text-xs text-slate-400">
                          {formatDate(r.requestedAt || r.createdAt)}
                        </p>
                      </td>
                      <td className="whitespace-nowrap p-4 font-semibold">
                        {money(r.amount)}
                      </td>
                      <td className="p-4 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-medium ${approvalInfo.className}`}
                          >
                            {approvalInfo.label}
                          </span>
                          <span
                            className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-medium ${statusInfo.className}`}
                          >
                            {statusInfo.label}
                          </span>
                        </div>
                        {r.refundRef && (
                          <p className="text-xs text-slate-500">
                            Mã hoàn tiền: <span className="font-mono">{r.refundRef}</span>
                          </p>
                        )}
                        {r.reviewReason && (
                          <p className="max-w-xs text-xs text-slate-500">
                            Ghi chú: {r.reviewReason}
                          </p>
                        )}
                        {diagnosticLabel && r.status === FinanceStatus.Pending && (
                          <p className="max-w-xs text-xs font-medium text-amber-800">
                            Chờ đối soát: {diagnosticLabel}
                          </p>
                        )}
                      </td>
                      <td className="p-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            className={managementButton}
                            aria-label="Xem chi tiết hoàn tiền"
                            onClick={() => setRefundDetail(r)}
                          >
                            <Eye size={15} />
                            Chi tiết
                          </button>

                          {r.approval === 1 &&
                            r.status === FinanceStatus.Pending &&
                            access.has('finance.refund.review') &&
                            (self ? (
                              <span className="text-xs text-amber-700 font-medium">
                                Cần nhân viên khác duyệt
                              </span>
                            ) : (
                              <>
                                <button
                                  className={managementButton}
                                  onClick={() =>
                                    setAction({ kind: 'refund-review', row: r, approve: true })
                                  }
                                >
                                  Duyệt
                                </button>
                                {!systemGenerated && (
                                  <button
                                    className={managementButton}
                                    onClick={() =>
                                      setAction({ kind: 'refund-review', row: r, approve: false })
                                    }
                                  >
                                    Từ chối
                                  </button>
                                )}
                              </>
                            ))}

                          {canConfirm && (
                            <button
                              className={managementButton + ' !border-blue-300 !text-blue-700'}
                              onClick={() => setAction({ kind: 'refund-confirm', row: r })}
                            >
                              Xác nhận đã hoàn
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                }

                const e = item as LedgerEntry;
                return (
                  <tr key={e.id}>
                    <td className="p-4">
                      <p className="font-medium text-slate-800">Ví thu nhập</p>
                      <p className="mt-1 text-xs text-slate-400">
                        {formatDate(e.createdAt)}
                      </p>
                    </td>
                    <td
                      className={
                        'p-4 font-semibold ' +
                        (BigInt(e.amount) > 0n ? 'text-emerald-700' : 'text-slate-700')
                      }
                    >
                      {BigInt(e.amount) > 0n && '+'}
                      {money(e.amount)}
                    </td>
                    <td className="p-4">
                      <p>{e.reason}</p>
                      <p className="text-xs text-slate-500">
                        {formatLedgerSourceReference(e.sourceReference)}
                      </p>
                    </td>
                    <td className="p-4 text-xs text-slate-400">Đã ghi sổ</td>
                  </tr>
                );
              })}
              {list?.items.length === 0 && (
                <tr>
                  <td colSpan={tab === 'payments' ? 6 : 4} className="p-10 text-center text-slate-500">
                    Chưa có giao dịch.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {list && (
        <ManagementPagination
          page={page}
          pageSize={list.pageSize || 30}
          total={list.total}
          onPage={setPage}
          disabled={resource.loading}
        />
      )}

      {action && (
        <FinanceActionDialog
          action={action}
          onClose={() => setAction(null)}
          onDone={done}
        />
      )}

      {detail && (
        <ManagementDialog
          title="Chi tiết lệnh rút tiền"
          onClose={() => setDetail(null)}
        >
          <dl className="space-y-3 text-sm">
            {[
              ['Số tiền', money(detail.amount)],
              ['Ngân hàng', detail.bankName],
              ['Số tài khoản', detail.bankAccountNumber],
              ['Người nhận', detail.bankAccountHolder],
              ['Trạng thái', withdrawalStates[detail.state]],
              ['Duyệt lúc', formatDate(detail.reviewedAt)],
              ['Lập lệnh lúc', formatDate(detail.orderedAt)],
              ['Xác nhận lúc', formatDate(detail.confirmedAt)],
              ['Tài khoản chi', detail.payingAccount],
              ['Mã ngân hàng', detail.bankReference],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-slate-500">{label}</dt>
                <dd className="break-words font-medium">{value || '—'}</dd>
              </div>
            ))}
          </dl>
        </ManagementDialog>
      )}

      {paymentDetail && (
        <ManagementDialog
          title="Chi tiết giao dịch thanh toán"
          onClose={() => setPaymentDetail(null)}
        >
          <div className="space-y-4 text-sm">
            <dl className="space-y-3">
              {[
                ['Người thanh toán', paymentDetail.fullName || paymentDetail.email],
                ['Email', paymentDetail.email],
                [
                  'Loại giao dịch',
                  paymentDetail.type !== undefined && paymentDetail.type !== null
                    ? typeLabels[paymentDetail.type]?.label || 'Không xác định'
                    : 'Dữ liệu cũ',
                ],
                ['Gói dịch vụ', paymentDetail.packageName],
                ['Phí thẩm định', money(paymentDetail.amount)],
                [
                  'Thực nhận (PayOS xác nhận)',
                  paymentDetail.paidAmount !== null && paymentDetail.paidAmount !== undefined
                    ? money(paymentDetail.paidAmount)
                    : 'Chưa xác nhận (số liệu lịch sử ước tính theo phí gói)',
                ],
                [
                  'Còn thiếu',
                  paymentDetail.remainingAmount !== null &&
                  paymentDetail.remainingAmount !== undefined
                    ? money(paymentDetail.remainingAmount)
                    : '—',
                ],
                [
                  'Chuyển dư',
                  paymentDetail.excessAmount !== null &&
                  paymentDetail.excessAmount !== undefined
                    ? money(paymentDetail.excessAmount)
                    : '—',
                ],
                ['Đã giữ hoàn', money(paymentDetail.reservedRefund)],
                ['Trạng thái', paymentStates[paymentDetail.status] || 'Không xác định'],
                [
                  'Chẩn đoán',
                  translatePaymentDiagnostic(paymentDetail.diagnosticCode, 'payment') || '—',
                ],
                ['Phương thức', paymentDetail.paymentMethod || 'PayOS'],
                ['Mã tham chiếu', paymentDetail.paymentRef],
                ['Thời gian tạo', formatDate(paymentDetail.createdAt)],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-slate-500">{label}</dt>
                  <dd className="break-words font-medium">{value || '—'}</dd>
                </div>
              ))}
            </dl>
            <PaymentSnapshotSection payment={paymentDetail} />
          </div>
        </ManagementDialog>
      )}

      {refundDetail && (
        <ManagementDialog
          title="Chi tiết yêu cầu hoàn tiền"
          onClose={() => setRefundDetail(null)}
        >
          <dl className="space-y-3 text-sm">
            {[
              [
                'Loại giao dịch',
                refundDetail.type !== undefined && refundDetail.type !== null
                  ? typeLabels[refundDetail.type]?.label || 'Không xác định'
                  : 'Dữ liệu cũ',
              ],
              ['Số tiền hoàn', money(refundDetail.amount)],
              [
                'Nguồn yêu cầu',
                isSystemRefund(refundDetail) ? 'Hệ thống tự tạo' : 'Thủ công',
              ],
              [
                'Trạng thái duyệt',
                approvalStates[refundDetail.approval]?.label || 'Không xác định',
              ],
              [
                'Trạng thái hoàn tiền',
                refundStatusStates[refundDetail.status]?.label || 'Không xác định',
              ],
              ['Lý do hoàn tiền', getRefundReasonLabel(refundDetail.reason)],
              ['Thời gian yêu cầu', formatDate(refundDetail.requestedAt || refundDetail.createdAt)],
              ['Thời gian duyệt', formatDate(refundDetail.reviewedAt)],
              ['Ghi chú duyệt / đối soát', refundDetail.reviewReason],
              ['Mã hoàn tiền ngân hàng', refundDetail.refundRef],
              [
                'Trạng thái lỗi / đối soát',
                refundDetail.failureReason
                  ? getDiagnosticLabel(refundDetail.failureReason)
                  : null,
              ],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-slate-500">{label}</dt>
                <dd className="break-words font-medium">{value || '—'}</dd>
              </div>
            ))}
          </dl>
        </ManagementDialog>
      )}
    </div>
  );
}
