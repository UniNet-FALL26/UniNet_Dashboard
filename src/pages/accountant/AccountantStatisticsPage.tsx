import { moneyText as money, parseMoneyBigInt } from '../../utils/finance-money';
import { useCallback, useState } from 'react';
import {
  Download,
  RefreshCw,
  Info,
  Wallet,
  Coins,
  Percent,
  Layers,
  Eye,
  ShieldCheck,
  Clock,
  RotateCcw,
} from 'lucide-react';
import {
  FinanceTransactionType,
  financeService,
  type Payment,
} from '../../services/finance.service';
import { useAdminManagement } from '../../context/admin-management-context';
import { useAdminResource } from '../../hooks/useAdminResource';
import {
  FinanceExportDialog,
  ManagementAccess,
  ManagementDialog,
  ManagementError,
  ManagementPagination,
  ManagementSkeleton,
} from '../../components/management/ManagementUI';
import {
  PaymentSnapshotInline,
  PaymentSnapshotSection,
} from '../../components/management/PaymentSnapshotDetails';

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

function formatOptionalMoney(value?: string): string {
  if (value === undefined || value === null || value.trim() === '') return '—';
  return money(value);
}

export function AccountantStatisticsPage() {
  const access = useAdminManagement();
  if (access.loading) return <ManagementSkeleton />;
  return (
    <ManagementAccess permission="finance.view">
      <AccountantStatisticsContent />
    </ManagementAccess>
  );
}

function AccountantStatisticsContent() {
  const access = useAdminManagement();
  const [selectedPayment, setSelectedPayment] = useState<Payment | null>(null);
  const [page, setPage] = useState(1);
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [revision, setRevision] = useState(0);
  const [exporting, setExporting] = useState(false);

  // 1. Tải toàn bộ chỉ số từ API /api/admin/finance/summary
  const loadSummary = useCallback(
    (signal: AbortSignal) => financeService.summary(signal),
    []
  );
  const summaryResource = useAdminResource(loadSummary, revision);
  const summary = summaryResource.data;

  // 2. Tải danh sách giao dịch từ API /api/admin/finance/payments
  const loadPayments = useCallback(
    (signal: AbortSignal) => {
      const type =
        typeFilter === '1'
          ? 'ProjectVerification'
          : typeFilter === '0'
          ? 'Advertisement'
          : undefined;
      return financeService.payments(page, type, signal);
    },
    [page, typeFilter]
  );
  const paymentsResource = useAdminResource(loadPayments, revision);
  const paymentsList = paymentsResource.data?.items || [];
  const paymentsTotal = paymentsResource.data?.total || 0;

  // Ánh xạ chính xác các trường từ summary API (không dùng fallback '0 ₫' cho field chưa có)
  const verificationHeldAmount = formatOptionalMoney(summary?.verificationHeldAmount);
  const verificationPlatformRevenue = formatOptionalMoney(
    summary?.verificationPlatformRevenue
  );
  const verificationAssessorIncome = formatOptionalMoney(
    summary?.verificationAssessorIncome
  );
  const pendingWithdrawals = formatOptionalMoney(summary?.pendingWithdrawals);
  const totalPaymentsReceived = formatOptionalMoney(summary?.paymentsReceived);
  const refundsPaid = formatOptionalMoney(summary?.refundsPaid);
  const withdrawalsPaid = formatOptionalMoney(summary?.withdrawalsPaid);
  const walletIncome = formatOptionalMoney(summary?.walletIncome);

  // Cơ cấu phân chia thẩm định đã ghi nhận: CHỈ so sánh verificationAssessorIncome & verificationPlatformRevenue
  const assessorIncomeBigInt = parseMoneyBigInt(summary?.verificationAssessorIncome);
  const platformRevenueBigInt = parseMoneyBigInt(summary?.verificationPlatformRevenue);
  const hasSplitFields =
    assessorIncomeBigInt !== null && platformRevenueBigInt !== null;
  const splitTotalBigInt = hasSplitFields
    ? assessorIncomeBigInt + platformRevenueBigInt
    : 0n;

  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const assessorArc =
    hasSplitFields && splitTotalBigInt > 0n && assessorIncomeBigInt > 0n
      ? (Number((assessorIncomeBigInt * 10000n) / splitTotalBigInt) / 10000) *
        circumference
      : 0;
  const platformArc =
    hasSplitFields && splitTotalBigInt > 0n && platformRevenueBigInt > 0n
      ? (Number((platformRevenueBigInt * 10000n) / splitTotalBigInt) / 10000) *
        circumference
      : 0;

  const assessorPctText =
    hasSplitFields && splitTotalBigInt > 0n
      ? `${(Number((assessorIncomeBigInt * 1000n) / splitTotalBigInt) / 10).toFixed(1).replace(/\.0$/, '')}%`
      : '—';
  const platformPctText =
    hasSplitFields && splitTotalBigInt > 0n
      ? `${(Number((platformRevenueBigInt * 1000n) / splitTotalBigInt) / 10).toFixed(1).replace(/\.0$/, '')}%`
      : '—';

  return (
    <div className="space-y-6" data-testid="finance-page">
      {/* Breadcrumb & Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-1.5 text-xs text-slate-400 mb-1">
            <span>Tài chính</span>
            <span>&gt;</span>
            <span className="text-slate-600 font-medium">Thống kê tài chính</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Thống kê tài chính
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Tổng quan tiền tạm giữ thẩm định, doanh thu nền tảng, hoa hồng đã ghi nhận và dòng tiền toàn hệ thống.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setRevision((v) => v + 1)}
            aria-label="Tải lại thống kê tài chính"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-xs transition-colors"
          >
            <RefreshCw size={15} className="text-slate-500" />
            <span>Tải lại</span>
          </button>

          {exporting && <FinanceExportDialog onClose={() => setExporting(false)} />}
          {access.has('finance.report.export') && (
            <button
              type="button"
              onClick={() => setExporting(true)}
              disabled={exporting}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60 shadow-xs transition-colors"
            >
              <Download size={16} className="text-slate-500" />
              <span>{exporting ? 'Đang xuất…' : 'Xuất báo cáo'}</span>
            </button>
          )}
        </div>
      </div>

      {summaryResource.error && (
        <ManagementError
          message={summaryResource.error}
          retry={summaryResource.reload}
        />
      )}

      {/* 5 Thẻ chỉ số chính */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600">
              Tiền thẩm định đang tạm giữ
            </span>
            <div className="size-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <ShieldCheck size={18} />
            </div>
          </div>
          <div className="mt-4">
            <p className="text-xl font-extrabold text-slate-900 tracking-tight break-words">
              {verificationHeldAmount}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              Đã thu chưa quyết toán, trừ hoàn tiền đã chi
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600">
              Doanh thu nền tảng từ thẩm định
            </span>
            <div className="size-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <Percent size={18} />
            </div>
          </div>
          <div className="mt-4">
            <p className="text-xl font-extrabold text-slate-900 tracking-tight break-words">
              {verificationPlatformRevenue}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              Phần UniNet từ hồ sơ hoàn tất hợp lệ
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600">
              Hoa hồng Assessor đã ghi nhận
            </span>
            <div className="size-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <Coins size={18} />
            </div>
          </div>
          <div className="mt-4">
            <p className="text-xl font-extrabold text-slate-900 tracking-tight break-words">
              {verificationAssessorIncome}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              Tổng bút toán hoa hồng đã cộng ví
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600">
              Đang chờ rút
            </span>
            <div className="size-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <Clock size={18} />
            </div>
          </div>
          <div className="mt-4">
            <p className="text-xl font-extrabold text-slate-900 tracking-tight break-words">
              {pendingWithdrawals}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              Khoản giữ cho yêu cầu rút của Assessor
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600">
              Tổng tiền thanh toán đã thu
            </span>
            <div className="size-9 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
              <Layers size={18} />
            </div>
          </div>
          <div className="mt-4">
            <p className="text-xl font-extrabold text-slate-900 tracking-tight break-words">
              {totalPaymentsReceived}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              Gồm quảng cáo & thẩm định, chưa trừ hoàn tiền
            </p>
          </div>
        </div>
      </div>

      {/* Hàng giữa: Tổng hợp dòng tiền & Cơ cấu phân chia thẩm định đã ghi nhận */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Cột trái: Thống kê dòng tiền, tạm giữ và hoàn tiền tách riêng */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs flex flex-col justify-between space-y-5">
          <div>
            <div className="flex items-center gap-1.5 font-bold text-slate-900 text-sm">
              <span>Tổng hợp dòng tiền & khoản đang giữ</span>
              <Info size={14} className="text-slate-400" />
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Số liệu lũy kế toàn hệ thống tách riêng giữa khoản đã quyết toán, khoản tạm giữ và hoàn/rút tiền.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-4">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <RotateCcw size={14} className="text-rose-500" />
                <span>Đã hoàn tiền</span>
              </div>
              <p className="mt-2 text-lg font-bold text-slate-900">{refundsPaid}</p>
              <p className="mt-1 text-[11px] text-slate-400">
                Yêu cầu hoàn chờ duyệt:{' '}
                <span className="font-semibold text-slate-600">
                  {summary?.refundsAwaitingReview ?? '—'}
                </span>
              </p>
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-4">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Wallet size={14} className="text-emerald-600" />
                <span>Đã chi trả rút tiền</span>
              </div>
              <p className="mt-2 text-lg font-bold text-slate-900">
                {withdrawalsPaid}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">
                Tiền đã chuyển cho Assessor (không cộng vào cơ cấu hoa hồng)
              </p>
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-4">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Coins size={14} className="text-blue-600" />
                <span>Tổng thu nhập ví đã ghi nhận</span>
              </div>
              <p className="mt-2 text-lg font-bold text-slate-900">{walletIncome}</p>
              <p className="mt-1 text-[11px] text-slate-400">
                Tổng bút toán ghi có (gồm cả ghi có thủ công)
              </p>
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-4">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <ShieldCheck size={14} className="text-amber-600" />
                <span>Tiền thẩm định đang tạm giữ</span>
              </div>
              <p className="mt-2 text-lg font-bold text-slate-900">
                {verificationHeldAmount}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">
                Gồm thanh toán trễ/trùng/chờ xử lý hoặc hủy chưa hoàn
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-blue-50/70 border border-blue-100 px-3.5 py-2.5 text-[11px] text-blue-800 flex items-start gap-2">
            <Info size={14} className="text-blue-500 shrink-0 mt-0.5" />
            <span>
              Tổng tiền thanh toán đã thu chưa tách theo từng loại dịch vụ trên API summary, không đại diện cho doanh thu ròng hay số dư ngân hàng thực tế.
            </span>
          </div>
        </div>

        {/* Cột phải: Cơ cấu phân chia thẩm định đã ghi nhận */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="font-bold text-slate-900 text-sm">
              Cơ cấu phân chia thẩm định đã ghi nhận
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Chỉ so sánh hoa hồng Assessor và doanh thu UniNet từ hồ sơ đã quyết toán.
            </p>
          </div>

          <div className="relative flex items-center justify-center py-4">
            <svg className="size-44 -rotate-90" viewBox="0 0 100 100">
              <circle
                cx="50"
                cy="50"
                r={radius}
                fill="transparent"
                stroke="#f1f5f9"
                strokeWidth="15"
              />
              {hasSplitFields && splitTotalBigInt > 0n && (
                <>
                  {assessorArc > 0 && (
                    <circle
                      cx="50"
                      cy="50"
                      r={radius}
                      fill="transparent"
                      stroke="#10b981"
                      strokeWidth="15"
                      strokeDasharray={`${assessorArc} ${circumference}`}
                      strokeDashoffset="0"
                    />
                  )}
                  {platformArc > 0 && (
                    <circle
                      cx="50"
                      cy="50"
                      r={radius}
                      fill="transparent"
                      stroke="#2563eb"
                      strokeWidth="15"
                      strokeDasharray={`${platformArc} ${circumference}`}
                      strokeDashoffset={`-${assessorArc}`}
                    />
                  )}
                </>
              )}
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
              {hasSplitFields && splitTotalBigInt > 0n ? (
                <>
                  <span className="text-xs sm:text-sm font-extrabold text-slate-900 break-words max-w-full">
                    {money(splitTotalBigInt.toString())}
                  </span>
                  <span className="text-[10px] text-slate-400 mt-0.5">
                    Tổng đã quyết toán
                  </span>
                </>
              ) : (
                <span className="text-xs font-medium text-slate-400">
                  Chưa có dữ liệu
                </span>
              )}
            </div>
          </div>

          <div className="space-y-2.5 pt-4 border-t border-slate-100">
            <div className="flex items-center justify-between text-xs gap-2">
              <div className="flex items-center gap-2">
                <span className="size-2.5 rounded-xs bg-emerald-500 shrink-0" />
                <span className="text-slate-600 font-medium">
                  Hoa hồng Assessor ({assessorPctText})
                </span>
              </div>
              <span className="font-bold text-slate-800 whitespace-nowrap">
                {verificationAssessorIncome}
              </span>
            </div>

            <div className="flex items-center justify-between text-xs gap-2">
              <div className="flex items-center gap-2">
                <span className="size-2.5 rounded-xs bg-blue-600 shrink-0" />
                <span className="text-slate-600 font-medium">
                  Doanh thu UniNet ({platformPctText})
                </span>
              </div>
              <span className="font-bold text-slate-800 whitespace-nowrap">
                {verificationPlatformRevenue}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Hàng dưới: Bảng Giao dịch */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-slate-900">
            Giao dịch thanh toán gần đây ({paymentsTotal} bản ghi)
          </h2>

          <select
            aria-label="Lọc theo loại giao dịch"
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">Tất cả loại</option>
            <option value="1">Thẩm định</option>
            <option value="0">Quảng cáo</option>
          </select>
        </div>

        {paymentsResource.loading ? (
          <ManagementSkeleton />
        ) : paymentsResource.error ? (
          <ManagementError
            message={paymentsResource.error}
            retry={paymentsResource.reload}
          />
        ) : paymentsList.length === 0 ? (
          <div className="p-10 text-center text-slate-400 text-xs sm:text-sm">
            Chưa có giao dịch thanh toán nào được ghi nhận từ hệ thống.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-slate-50 text-slate-500 font-semibold uppercase text-[11px]">
                <tr>
                  <th className="p-3.5">Thời gian</th>
                  <th className="p-3.5">Khách hàng</th>
                  <th className="p-3.5">Loại & gói dịch vụ</th>
                  <th className="p-3.5">Số tiền</th>
                  <th className="p-3.5">Phương thức</th>
                  <th className="p-3.5">Trạng thái</th>
                  <th className="p-3.5 text-right">Chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paymentsList.map((p) => {
                  const isSuccess = p.status === 1;
                  const isPending = p.status === 0;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="p-3.5 text-slate-500 whitespace-nowrap">
                        {new Date(p.createdAt).toLocaleString('vi-VN')}
                      </td>

                      <td className="p-3.5">
                        <p className="font-semibold text-slate-900">
                          {p.fullName || p.email}
                        </p>
                        {p.fullName && p.email && (
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            {p.email}
                          </p>
                        )}
                      </td>

                      <td className="p-3.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-slate-800">
                            {p.packageName}
                          </span>
                          {renderTypeBadge(p.type)}
                        </div>
                        <PaymentSnapshotInline payment={p} />
                      </td>

                      <td className="p-3.5 whitespace-nowrap font-bold text-slate-900">
                        +{money(p.amount)}
                      </td>

                      <td className="p-3.5 text-slate-600">
                        {p.paymentMethod || 'PayOS'}
                      </td>

                      <td className="p-3.5">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                            isSuccess
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-100'
                              : isPending
                              ? 'bg-amber-50 text-amber-700 border border-amber-100'
                              : 'bg-rose-50 text-rose-700 border border-rose-100'
                          }`}
                        >
                          {isSuccess
                            ? 'Thành công'
                            : isPending
                            ? 'Đang xử lý'
                            : 'Thất bại'}
                        </span>
                      </td>

                      <td className="p-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedPayment(p)}
                          aria-label="Xem chi tiết giao dịch"
                          title="Xem chi tiết"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors inline-flex items-center justify-center"
                        >
                          <Eye size={17} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <div className="pt-4 border-t border-slate-100">
              <ManagementPagination
                page={page}
                pageSize={30}
                total={paymentsTotal}
                disabled={paymentsResource.loading}
                onPage={setPage}
              />
            </div>
          </div>
        )}
      </div>

      {/* Modal chi tiết thanh toán */}
      {selectedPayment && (
        <ManagementDialog
          title="Chi tiết giao dịch thanh toán"
          onClose={() => setSelectedPayment(null)}
        >
          <div className="space-y-4 text-sm">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5 text-xs sm:text-sm">
              <div className="flex items-center justify-between gap-4">
                <span className="text-slate-500">Thời gian tạo:</span>
                <span className="font-medium text-slate-800">
                  {new Date(selectedPayment.createdAt).toLocaleString('vi-VN')}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-slate-500">Người thanh toán:</span>
                <span className="font-semibold text-slate-900">
                  {selectedPayment.fullName || '—'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-slate-500">Email:</span>
                <span className="font-mono text-slate-700">
                  {selectedPayment.email}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-slate-500">Loại giao dịch:</span>
                {renderTypeBadge(selectedPayment.type)}
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-slate-500">Gói dịch vụ:</span>
                <span className="font-bold text-blue-700">
                  {selectedPayment.packageName}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 border-t border-slate-200/80 pt-2">
                <span className="text-slate-500">Số tiền:</span>
                <span className="text-base font-extrabold text-slate-900">
                  +{money(selectedPayment.amount)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-slate-500">Phương thức & Mã PayOS:</span>
                <span className="font-mono text-slate-700">
                  {selectedPayment.paymentMethod || 'PayOS'}{' '}
                  {selectedPayment.paymentRef
                    ? `(${selectedPayment.paymentRef})`
                    : ''}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-slate-500">Trạng thái:</span>
                <span
                  className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                    selectedPayment.status === 1
                      ? 'bg-emerald-50 text-emerald-700'
                      : selectedPayment.status === 0
                      ? 'bg-amber-50 text-amber-700'
                      : 'bg-rose-50 text-rose-700'
                  }`}
                >
                  {selectedPayment.status === 1
                    ? 'Thành công'
                    : selectedPayment.status === 0
                    ? 'Đang xử lý'
                    : 'Thất bại'}
                </span>
              </div>
            </div>

            <PaymentSnapshotSection payment={selectedPayment} />

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setSelectedPayment(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Đóng
              </button>
            </div>
          </div>
        </ManagementDialog>
      )}
    </div>
  );
}
