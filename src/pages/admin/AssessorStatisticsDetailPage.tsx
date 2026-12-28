import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  BarChart3,
  RefreshCw,
  AlertTriangle,
  ShieldAlert,
  TrendingUp,
  TrendingDown,
  Minus,
  Clock,
  Briefcase,
  AlertCircle,
  Calendar,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAdminManagement } from '../../context/admin-management-context';
import { adminAssignmentsService } from '../../services/admin-assignments.service';
import {
  formatGrowthDisplay,
  formatDifference,
  formatStatsDateTime,
  formatStatsDateOnly,
  type AssessorStatistics,
  type CountComparison,
  type StatisticsPeriod,
} from '../../types/assessor-statistics';
import { ManagementSkeleton } from '../../components/management/ManagementUI';

interface KpiCardProps {
  title: string;
  subtitle: string;
  comparison: CountComparison;
  period: StatisticsPeriod;
  timeZone: string;
}

const inclusiveEndDate = (endExclusive: string, timeZone: string) => {
  const end = Date.parse(endExclusive);
  if (!Number.isFinite(end)) return '—';
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(end - 1));
};

const KpiCard: React.FC<KpiCardProps> = ({
  title,
  subtitle,
  comparison,
  period,
  timeZone,
}) => {
  const { text, tone } = formatGrowthDisplay(comparison);
  const diffText = formatDifference(comparison.difference);

  const badgeStyles =
    tone === 'positive'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : tone === 'negative'
      ? 'bg-rose-50 text-rose-700 border-rose-200'
      : 'bg-slate-100 text-slate-600 border-slate-200';

  const Icon = tone === 'positive' ? TrendingUp : tone === 'negative' ? TrendingDown : Minus;

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-bold text-slate-500 uppercase tracking-wide">{title}</p>
          <p className="text-[11px] text-slate-400 mt-0.5">{subtitle}</p>
        </div>
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${badgeStyles}`}
        >
          <Icon className="w-3 h-3" />
          {text}
        </span>
      </div>

      <div className="flex items-baseline gap-3">
        <span className="text-3xl font-bold text-slate-900">{comparison.currentCount}</span>
        <span className="text-xs text-slate-500">
          Kỳ trước: <strong className="text-slate-700">{comparison.previousCount}</strong>
        </span>
        <span
          className={`text-xs font-semibold ${
            tone === 'positive'
              ? 'text-emerald-600'
              : tone === 'negative'
              ? 'text-rose-600'
              : 'text-slate-500'
          }`}
        >
          ({diffText} ca)
        </span>
      </div>

      <div className="pt-3 border-t border-slate-100 space-y-1 text-[11px] text-slate-500">
        <div className="flex items-center gap-1.5">
          <Calendar className="w-3 h-3 text-blue-500 flex-shrink-0" />
          <span>
            Kỳ này: {formatStatsDateOnly(period.currentStart, timeZone)} –{' '}
            {inclusiveEndDate(period.currentEndExclusive, timeZone)}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <Calendar className="w-3 h-3 text-slate-400 flex-shrink-0" />
          <span>
            Kỳ trước: {formatStatsDateOnly(period.previousStart, timeZone)} –{' '}
            {inclusiveEndDate(period.previousEndExclusive, timeZone)}
          </span>
        </div>
        <p className="text-[10px] text-slate-400 pl-4.5">
          Tính từ 00:00 đầu kỳ đến hết ngày cuối kỳ ({timeZone})
        </p>
      </div>
    </div>
  );
};

interface ChartGroup {
  label: string;
  current: number;
  previous: number;
}

const ComparisonBarChart: React.FC<{ groups: ChartGroup[] }> = ({ groups }) => {
  const maxVal = Math.max(
    1,
    ...groups.flatMap((g) => [g.current, g.previous])
  );

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Biểu đồ so sánh kỳ này và kỳ trước</h2>
          <p className="text-xs text-slate-500">Đơn vị: số lượng ca thẩm định</p>
        </div>
        <div className="flex items-center gap-4 text-xs">
          <span className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
            <span className="w-3 h-3 rounded-sm bg-blue-600 inline-block" />
            Kỳ này
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-500 font-medium">
            <span className="w-3 h-3 rounded-sm bg-slate-300 inline-block" />
            Kỳ trước
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 pt-2">
        {groups.map((group) => {
          const currentHeight = `${Math.round((group.current / maxVal) * 100)}%`;
          const previousHeight = `${Math.round((group.previous / maxVal) * 100)}%`;

          return (
            <div key={group.label} className="flex flex-col items-center gap-3">
              <div className="w-full h-40 flex items-end justify-center gap-2.5 px-2 border-b border-slate-200">
                <div className="flex flex-col items-center justify-end h-full w-9">
                  <span className="text-[11px] font-bold text-blue-700 mb-1">
                    {group.current}
                  </span>
                  <div
                    className="w-full bg-blue-600 rounded-t-md transition-all duration-300"
                    style={{ height: group.current > 0 ? currentHeight : '2px' }}
                    title={`Kỳ này: ${group.current}`}
                  />
                </div>
                <div className="flex flex-col items-center justify-end h-full w-9">
                  <span className="text-[11px] font-semibold text-slate-500 mb-1">
                    {group.previous}
                  </span>
                  <div
                    className="w-full bg-slate-300 rounded-t-md transition-all duration-300"
                    style={{ height: group.previous > 0 ? previousHeight : '2px' }}
                    title={`Kỳ trước: ${group.previous}`}
                  />
                </div>
              </div>
              <span className="text-xs font-semibold text-slate-700 text-center">
                {group.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const AssessorStatisticsDetailPage: React.FC = () => {
  const { assessorId } = useParams<{ assessorId: string }>();
  const { currentUser } = useAuth();
  const access = useAdminManagement();

  const [stats, setStats] = useState<AssessorStatistics | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [reloadKey, setReloadKey] = useState<number>(0);

  const isAdmin = currentUser?.role === 'admin';
  const hasPermission =
    isAdmin &&
    (access.has('verification.evidence.review') || access.capabilities === null);

  const loadDetail = useCallback(() => {
    setIsLoading(true);
    setErrorMessage(null);
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    if (!hasPermission) return;
    let ignore = false;
    const controller = new AbortController();

    async function load() {
      if (!assessorId) {
        if (!ignore) {
          setErrorMessage('Đường dẫn thẩm định viên không hợp lệ.');
          setIsLoading(false);
        }
        return;
      }

      try {
        const data = await adminAssignmentsService.getAssessorStatistics(
          assessorId,
          controller.signal
        );
        if (!ignore) {
          setStats(data);
          setErrorMessage(null);
        }
      } catch (err: unknown) {
        if (!ignore && !controller.signal.aborted) {
          const parsed = adminAssignmentsService.extractStatisticsError(err);
          setErrorMessage(parsed.message);
          setStats(null);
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
  }, [assessorId, reloadKey, hasPermission]);

  if (!isAdmin) {
    return (
      <div className="p-8 bg-white border border-slate-200 rounded-2xl text-center space-y-3">
        <ShieldAlert className="w-12 h-12 text-rose-500 mx-auto" />
        <h2 className="text-lg font-bold text-slate-900">Không có quyền truy cập</h2>
        <p className="text-sm text-slate-500 max-w-md mx-auto">
          Bạn không có quyền xem thống kê thẩm định.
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
      <div>
        <nav className="text-xs text-slate-400 mb-2 flex items-center gap-1.5">
          <Link
            to="/admin/assessor-statistics"
            className="text-blue-600 hover:underline flex items-center gap-1"
          >
            <ArrowLeft className="w-3 h-3" />
            <span>Quay lại danh sách thống kê thẩm định</span>
          </Link>
        </nav>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5">
              <BarChart3 className="w-7 h-7 text-blue-600" />
              {stats?.fullName?.trim() || 'Chi tiết thống kê thẩm định viên'}
            </h1>
            {stats && (
              <p className="text-xs text-slate-500 mt-1 flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  Cập nhật lúc: <strong>{formatStatsDateTime(stats.asOf, stats.timeZone)}</strong>
                </span>
                <span className="text-slate-300">•</span>
                <span>Múi giờ: {stats.timeZone}</span>
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => loadDetail()}
            disabled={isLoading}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors shadow-xs disabled:opacity-50 self-start sm:self-center"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-blue-600' : ''}`} />
            Làm mới
          </button>
        </div>
      </div>

      {/* Loading / Error / Content */}
      {isLoading ? (
        <div className="p-16 bg-white border border-slate-200 rounded-2xl text-center space-y-3">
          <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-medium text-slate-500">Đang tải chi tiết thống kê thẩm định viên...</p>
        </div>
      ) : errorMessage ? (
        <div className="p-8 bg-white border border-rose-200 rounded-2xl text-center space-y-4">
          <AlertTriangle className="w-10 h-10 text-rose-500 mx-auto" />
          <h2 className="text-base font-bold text-slate-900">Không thể tải thống kê</h2>
          <p className="text-xs text-rose-700 max-w-lg mx-auto">{errorMessage}</p>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => loadDetail()}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-xs"
            >
              Thử lại
            </button>
            <Link
              to="/admin/assessor-statistics"
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold"
            >
              Quay lại danh sách
            </Link>
          </div>
        </div>
      ) : stats ? (
        <div className="space-y-6">
          {/* Workload (2 KPIs) */}
          <div className="space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
              <h2 className="text-sm font-bold text-slate-800">Khối lượng công việc hiện tại</h2>
              <p className="text-[11px] text-slate-500">
                Quá hạn là tập con của Đang phụ trách — không cộng hai chỉ số này.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-white rounded-2xl border border-blue-200/80 shadow-xs p-5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-bold text-blue-700 uppercase tracking-wide">
                    Đang phụ trách
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Tổng ca đang được giao và quá hạn chưa hoàn thành
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-3xl font-bold text-blue-700">
                    {stats.workload.activeCount}
                  </span>
                  <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                    <Briefcase className="w-5 h-5" />
                  </div>
                </div>
              </div>

              <div
                className={`bg-white rounded-2xl border shadow-xs p-5 flex items-center justify-between gap-4 ${
                  stats.workload.overdueCount > 0 ? 'border-rose-200' : 'border-slate-200/80'
                }`}
              >
                <div>
                  <p
                    className={`text-xs font-bold uppercase tracking-wide ${
                      stats.workload.overdueCount > 0 ? 'text-rose-700' : 'text-slate-600'
                    }`}
                  >
                    Quá hạn
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Các ca chưa hoàn thành đã vượt thời hạn (nằm trong Đang phụ trách)
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span
                    className={`text-3xl font-bold ${
                      stats.workload.overdueCount > 0 ? 'text-rose-700' : 'text-slate-700'
                    }`}
                  >
                    {stats.workload.overdueCount}
                  </span>
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                      stats.workload.overdueCount > 0
                        ? 'bg-rose-50 text-rose-600'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    <AlertCircle className="w-5 h-5" />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 4 Period KPI Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <KpiCard
              title="Ca được giao tuần"
              subtitle="Ca có lịch hẹn trong tuần, không gồm ca hủy/thay thế"
              comparison={stats.weekly}
              period={stats.weekPeriod}
              timeZone={stats.timeZone}
            />
            <KpiCard
              title="Ca được giao tháng"
              subtitle="Ca có lịch hẹn trong tháng, không gồm ca hủy/thay thế"
              comparison={stats.monthly}
              period={stats.monthPeriod}
              timeZone={stats.timeZone}
            />
            <KpiCard
              title="Ca hoàn thành tuần"
              subtitle="Ca thuộc lịch hẹn trong tuần đã hoàn thành (không phân biệt đạt/không đạt)"
              comparison={stats.completedWeekly}
              period={stats.weekPeriod}
              timeZone={stats.timeZone}
            />
            <KpiCard
              title="Ca hoàn thành tháng"
              subtitle="Ca thuộc lịch hẹn trong tháng đã hoàn thành (không phân biệt đạt/không đạt)"
              comparison={stats.completedMonthly}
              period={stats.monthPeriod}
              timeZone={stats.timeZone}
            />
          </div>

          {/* Comparison Chart */}
          <ComparisonBarChart
            groups={[
              {
                label: 'Ca được giao tuần',
                current: stats.weekly.currentCount,
                previous: stats.weekly.previousCount,
              },
              {
                label: 'Ca được giao tháng',
                current: stats.monthly.currentCount,
                previous: stats.monthly.previousCount,
              },
              {
                label: 'Ca hoàn thành tuần',
                current: stats.completedWeekly.currentCount,
                previous: stats.completedWeekly.previousCount,
              },
              {
                label: 'Ca hoàn thành tháng',
                current: stats.completedMonthly.currentCount,
                previous: stats.completedMonthly.previousCount,
              },
            ]}
          />
        </div>
      ) : null}
    </div>
  );
};

export default AssessorStatisticsDetailPage;

