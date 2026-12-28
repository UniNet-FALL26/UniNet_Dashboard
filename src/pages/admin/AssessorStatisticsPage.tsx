import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  RefreshCw,
  Eye,
  AlertTriangle,
  ShieldAlert,
  ChevronLeft,
  ChevronRight,
  Search,
  TrendingUp,
  TrendingDown,
  Minus,
  Info,
  Clock,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAdminManagement } from '../../context/admin-management-context';
import { adminAssignmentsService } from '../../services/admin-assignments.service';
import {
  formatGrowthDisplay,
  formatDifference,
  formatStatsDateTime,
  type AssessorStatisticsPage as AssessorStatisticsPageData,
  type CountComparison,
} from '../../types/assessor-statistics';
import { ManagementSkeleton } from '../../components/management/ManagementUI';

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

const GrowthBadge: React.FC<{ comparison: CountComparison }> = ({ comparison }) => {
  const { text, tone } = formatGrowthDisplay(comparison);
  const diffText = formatDifference(comparison.difference);

  const colorClasses =
    tone === 'positive'
      ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
      : tone === 'negative'
      ? 'text-rose-700 bg-rose-50 border-rose-200'
      : 'text-slate-600 bg-slate-100 border-slate-200';

  const Icon = tone === 'positive' ? TrendingUp : tone === 'negative' ? TrendingDown : Minus;

  return (
    <div className="mt-1 flex flex-wrap items-center gap-1">
      <span
        className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-semibold border ${colorClasses}`}
        title={`Kỳ này: ${comparison.currentCount} | Kỳ trước: ${comparison.previousCount} | Chênh lệch: ${diffText}`}
      >
        <Icon className="w-2.5 h-2.5" />
        {text}
      </span>
      <span className="text-[10px] text-slate-400">
        (trước: {comparison.previousCount})
      </span>
    </div>
  );
};

export const AssessorStatisticsPage: React.FC = () => {
  const { currentUser } = useAuth();
  const access = useAdminManagement();

  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [searchTerm, setSearchTerm] = useState<string>('');

  const [data, setData] = useState<AssessorStatisticsPageData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [reloadKey, setReloadKey] = useState<number>(0);

  const isAdmin = currentUser?.role === 'admin';
  const hasPermission =
    isAdmin &&
    (access.has('verification.evidence.review') || access.capabilities === null);

  const fetchStatistics = useCallback(() => {
    setIsLoading(true);
    setErrorMessage(null);
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    if (!hasPermission) return;
    let ignore = false;
    const controller = new AbortController();

    async function load() {
      try {
        const result = await adminAssignmentsService.getStatistics(
          page,
          pageSize,
          controller.signal
        );
        if (!ignore) {
          setData(result);
          setErrorMessage(null);
        }
      } catch (err: unknown) {
        if (!ignore && !controller.signal.aborted) {
          const parsed = adminAssignmentsService.extractStatisticsError(err);
          setErrorMessage(parsed.message);
          setData(null);
        }
      } finally {
        if (!ignore && !controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }

    load();
    return () => {
      ignore = true;
      controller.abort();
    };
  }, [page, pageSize, reloadKey, hasPermission]);

  const rows = useMemo(() => {
    const list = data?.assessors ?? [];
    if (!searchTerm.trim()) return list;
    const q = searchTerm.trim().toLowerCase();
    return list.filter((item) => item.fullName.toLowerCase().includes(q));
  }, [data, searchTerm]);

  const referenceRow = data?.assessors?.[0];

  if (!isAdmin) {
    return (
      <div className="p-8 bg-white border border-slate-200 rounded-2xl text-center space-y-3">
        <ShieldAlert className="w-12 h-12 text-rose-500 mx-auto" />
        <h2 className="text-lg font-bold text-slate-900">Không có quyền truy cập</h2>
        <p className="text-sm text-slate-500 max-w-md mx-auto">
          Bạn không có quyền xem thống kê thẩm định. Chức năng này chỉ dành cho Quản trị viên.
        </p>
      </div>
    );
  }

  if (access.loading) {
    return <ManagementSkeleton />;
  }

  if (!hasPermission) {
    return (
      <div className="p-8 bg-white border border-rose-200 rounded-2xl text-center space-y-3">
        <ShieldAlert className="w-12 h-12 text-rose-500 mx-auto" />
        <h2 className="text-lg font-bold text-rose-900">Thiếu quyền xem thống kê thẩm định</h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          Bạn không có quyền xem thống kê thẩm định (
          <code className="bg-slate-100 px-1.5 py-0.5 rounded text-rose-700 font-mono">
            verification.evidence.review
          </code>
          ).
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <nav className="text-xs text-slate-400 mb-1">
            <span>Quản lý &amp; Xác minh</span>
            <span className="mx-2">&gt;</span>
            <span className="text-slate-700 font-medium">Thống kê thẩm định</span>
          </nav>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5">
            <BarChart3 className="w-7 h-7 text-blue-600" />
            Thống kê thẩm định viên
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Theo dõi số ca nhận, ca hoàn thành theo tuần/tháng và khối lượng công việc hiện tại của từng thẩm định viên để điều phối.
          </p>
        </div>

        <button
          type="button"
          onClick={() => fetchStatistics()}
          disabled={isLoading}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors shadow-xs disabled:opacity-50 self-start sm:self-center"
        >
          <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-blue-600' : ''}`} />
          Làm mới
        </button>
      </div>

      {/* Scope / Convention Notice */}
      <div className="bg-blue-50/70 border border-blue-200/80 rounded-2xl p-4 flex items-start gap-3 text-xs text-blue-900">
        <Info className="w-4 h-4 text-blue-600 flex-shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-semibold">
            Quy ước số liệu thống kê (số lượng ca thẩm định, không phải doanh thu/hoa hồng):
          </p>
          <ul className="list-disc pl-4 space-y-0.5 text-blue-800">
            <li>
              Múi giờ Việt Nam (UTC+7). Thống kê theo lịch hẹn trong toàn bộ tuần hoặc tháng, so sánh với toàn bộ kỳ trước.
              {referenceRow?.asOf && (
                <span className="ml-1 inline-flex items-center gap-1 font-medium text-blue-900">
                  <Clock className="w-3 h-3" />
                  Cập nhật lúc: {formatStatsDateTime(referenceRow.asOf, referenceRow.timeZone)}
                </span>
              )}
            </li>
            <li>
              <strong>Quá hạn</strong> là tập con của <strong>Đang phụ trách</strong> — không cộng hai chỉ số này. Danh sách gồm cả thẩm định viên bị khóa và có 0 ca.
            </li>
          </ul>
        </div>
      </div>

      {/* Search (current page only) & Page Size */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative w-full sm:w-96">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Lọc theo tên thẩm định viên (trên trang hiện tại)..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 justify-end">
          <label className="flex items-center gap-2">
            <span>Số dòng/trang:</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {PAGE_SIZE_OPTIONS.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
          {data && (
            <span className="font-medium text-slate-600">
              Tổng danh sách: <strong>{data.totalItems}</strong> thẩm định viên
            </span>
          )}
        </div>
      </div>

      {/* Error State — Never show 0 stats on error */}
      {errorMessage && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-800 flex items-start justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchStatistics()}
            className="underline font-semibold hover:text-rose-950 flex-shrink-0"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* Table */}
      <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/80 text-slate-600 font-bold border-b border-slate-200/80">
              <tr>
                <th className="p-3.5 pl-4 min-w-[180px]">Tên</th>
                <th className="p-3.5 whitespace-nowrap">Ca được giao tuần</th>
                <th className="p-3.5 whitespace-nowrap">Ca được giao tháng</th>
                <th className="p-3.5 whitespace-nowrap">Ca hoàn thành tuần</th>
                <th className="p-3.5 whitespace-nowrap">Ca hoàn thành tháng</th>
                <th className="p-3.5 whitespace-nowrap text-center">Đang phụ trách</th>
                <th className="p-3.5 whitespace-nowrap text-center">Quá hạn</th>
                <th className="p-3.5 pr-4 whitespace-nowrap text-center">Xem chi tiết</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="p-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-3">
                      <div className="w-7 h-7 border-3 border-blue-600 border-t-transparent rounded-full animate-spin" />
                      <span className="text-xs font-medium">Đang tải thống kê thẩm định viên...</span>
                    </div>
                  </td>
                </tr>
              ) : errorMessage ? (
                <tr>
                  <td colSpan={8} className="p-12 text-center text-slate-500">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <AlertTriangle className="w-8 h-8 text-rose-400" />
                      <span className="text-sm font-medium text-slate-700">
                        Không thể hiển thị dữ liệu thống kê do lỗi tải API.
                      </span>
                    </div>
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <BarChart3 className="w-8 h-8 text-slate-300" />
                      <span className="text-sm font-medium text-slate-500">
                        {searchTerm.trim()
                          ? 'Không tìm thấy thẩm định viên phù hợp trong trang hiện tại.'
                          : 'Chưa có thẩm định viên nào trong danh sách.'}
                      </span>
                    </div>
                  </td>
                </tr>
              ) : (
                rows.map((item) => (
                  <tr key={item.assessorId} className="hover:bg-slate-50/70 transition-colors">
                    <td className="p-3.5 pl-4">
                      <div className="font-semibold text-slate-900">
                        {item.fullName?.trim() || 'Chưa cập nhật tên'}
                      </div>
                    </td>

                    <td className="p-3.5 align-top">
                      <div className="text-sm font-bold text-slate-900">
                        {item.weekly.currentCount}
                      </div>
                      <GrowthBadge comparison={item.weekly} />
                    </td>

                    <td className="p-3.5 align-top">
                      <div className="text-sm font-bold text-slate-900">
                        {item.monthly.currentCount}
                      </div>
                      <GrowthBadge comparison={item.monthly} />
                    </td>

                    <td className="p-3.5 align-top">
                      <div className="text-sm font-bold text-slate-900">
                        {item.completedWeekly.currentCount}
                      </div>
                      <GrowthBadge comparison={item.completedWeekly} />
                    </td>

                    <td className="p-3.5 align-top">
                      <div className="text-sm font-bold text-slate-900">
                        {item.completedMonthly.currentCount}
                      </div>
                      <GrowthBadge comparison={item.completedMonthly} />
                    </td>

                    <td className="p-3.5 text-center">
                      <span className="inline-flex items-center justify-center min-w-[2.25rem] px-2.5 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
                        {item.workload.activeCount}
                      </span>
                    </td>

                    <td className="p-3.5 text-center">
                      <span
                        className={`inline-flex items-center justify-center min-w-[2.25rem] px-2.5 py-1 rounded-full text-xs font-bold border ${
                          item.workload.overdueCount > 0
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-slate-50 text-slate-500 border-slate-200'
                        }`}
                      >
                        {item.workload.overdueCount}
                      </span>
                    </td>

                    <td className="p-3.5 pr-4 text-center whitespace-nowrap">
                      <Link
                        to={`/admin/assessor-statistics/${encodeURIComponent(item.assessorId)}`}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 transition-colors border border-blue-200"
                      >
                        <Eye className="w-3.5 h-3.5 text-blue-600" />
                        <span>Xem chi tiết</span>
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="p-4 border-t border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <div>
            Trang <span className="font-semibold text-slate-800">{data?.page ?? page}</span>
            {data && data.totalPages > 0 ? (
              <>
                {' '}
                / <span className="font-semibold text-slate-800">{data.totalPages}</span>
              </>
            ) : null}
            {searchTerm.trim() && data && (
              <span className="ml-2 text-slate-400">
                (Đang lọc {rows.length}/{data.assessors.length} dòng trong trang này)
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1 || isLoading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Trước</span>
            </button>
            <button
              type="button"
              disabled={!data || page >= data.totalPages || data.totalPages === 0 || isLoading}
              onClick={() => setPage((p) => p + 1)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <span>Sau</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AssessorStatisticsPage;

