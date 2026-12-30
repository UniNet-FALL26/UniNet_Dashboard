import { useEffect, useState } from 'react';
import { AlertCircle, Briefcase, Calendar, Clock, Loader2 } from 'lucide-react';
import { useAdminManagement } from '../../context/admin-management-context';
import { adminAssignmentsService } from '../../services/admin-assignments.service';
import {
  formatDifference,
  formatStatisticsRange,
  formatStatsDateTime,
  type AssessorStatistics,
  type CountComparison,
  type StatisticsPeriod,
} from '../../types/assessor-statistics';

function PeriodCard({ unit, period, assigned, completed, timeZone }: {
  unit: 'Tuần' | 'Tháng';
  period: StatisticsPeriod;
  assigned: CountComparison;
  completed: CountComparison;
  timeZone: string;
}) {
  const rows = [
    { label: 'Ca được giao', data: assigned },
    { label: 'Ca hoàn thành', data: completed },
  ];

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs space-y-4">
      <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800">
        <Calendar className="h-4 w-4 text-blue-600" /> Theo {unit.toLowerCase()}
      </h3>
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-xl bg-blue-50 p-3">
          <p className="font-semibold text-blue-700">{unit} này</p>
          <p className="mt-1 text-[11px] text-blue-800">{formatStatisticsRange(period.currentStart, period.currentEndExclusive, timeZone)}</p>
        </div>
        <div className="rounded-xl bg-slate-100 p-3">
          <p className="font-semibold text-slate-600">{unit} trước</p>
          <p className="mt-1 text-[11px] text-slate-600">{formatStatisticsRange(period.previousStart, period.previousEndExclusive, timeZone)}</p>
        </div>
      </div>
      <table className="w-full text-left text-xs">
        <thead className="border-b border-slate-200 text-slate-500">
          <tr>
            <th scope="col" className="py-2 font-medium">Số ca</th>
            <th scope="col" className="px-1 py-2 text-center font-medium">{unit} này</th>
            <th scope="col" className="px-1 py-2 text-center font-medium">{unit} trước</th>
            <th scope="col" className="py-2 text-right font-medium">Chênh lệch</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map(({ label, data }) => (
            <tr key={label}>
              <th scope="row" className="py-3 font-semibold text-slate-700">{label}</th>
              <td className="px-1 py-3 text-center text-lg font-bold tabular-nums text-blue-700">{data.currentCount}</td>
              <td className="px-1 py-3 text-center text-base font-semibold tabular-nums text-slate-500">{data.previousCount}</td>
              <td className="py-3 text-right">
                <span className="inline-block rounded-lg bg-slate-100 px-2 py-1 font-semibold tabular-nums text-slate-700 whitespace-nowrap">
                  {formatDifference(data.difference)} ca
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function StatisticsContent({ stats }: { stats: AssessorStatistics }) {
  const hasOverdue = stats.workload.overdueCount > 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-slate-800">Khối lượng công việc hiện tại</h2>
        <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
          <Clock className="h-3.5 w-3.5" /> Cập nhật lúc: {formatStatsDateTime(stats.asOf, stats.timeZone)}
        </span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="flex items-center justify-between gap-4 rounded-2xl border border-blue-200 bg-white p-5 shadow-xs">
          <div>
            <p className="text-xs font-semibold text-blue-700">Ca đang phụ trách</p>
            <p className="mt-2 text-3xl font-bold tabular-nums text-blue-700">{stats.workload.activeCount}</p>
            <p className="mt-1 text-xs text-slate-500">Bao gồm cả ca quá hạn</p>
          </div>
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <Briefcase className="h-5 w-5" />
          </div>
        </div>
        <div className={`flex items-center justify-between gap-4 rounded-2xl border bg-white p-5 shadow-xs ${hasOverdue ? 'border-red-200' : 'border-slate-200'}`}>
          <div>
            <p className={`text-xs font-semibold ${hasOverdue ? 'text-red-700' : 'text-slate-600'}`}>Ca quá hạn</p>
            <p className={`mt-2 text-3xl font-bold tabular-nums ${hasOverdue ? 'text-red-600' : 'text-slate-700'}`}>{stats.workload.overdueCount}</p>
            <p className="mt-1 text-xs text-slate-500">{hasOverdue ? 'Ca chưa hoàn thành đã vượt thời hạn' : 'Không có ca quá hạn'}</p>
          </div>
          <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${hasOverdue ? 'bg-red-50 text-red-600' : 'bg-slate-100 text-slate-500'}`}>
            <AlertCircle className="h-5 w-5" />
          </div>
        </div>
      </div>
      <div className="space-y-3">
        <h2 className="text-sm font-bold text-slate-800">So sánh số ca thẩm định</h2>
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <PeriodCard unit="Tuần" period={stats.weekPeriod} assigned={stats.weekly} completed={stats.completedWeekly} timeZone={stats.timeZone} />
          <PeriodCard unit="Tháng" period={stats.monthPeriod} assigned={stats.monthly} completed={stats.completedMonthly} timeZone={stats.timeZone} />
        </div>
        <p className="text-xs text-slate-500">Thống kê theo ngày hẹn (hoặc ngày phân công nếu chưa có lịch hẹn), tính cả tuần/tháng và không bao gồm ca đã hủy hoặc thay thế. Ca hoàn thành không phân biệt kết quả đạt hay không đạt.</p>
      </div>
    </div>
  );
}

function StatisticsLoader({ assessorId }: { assessorId: string }) {
  const [result, setResult] = useState<{ stats: AssessorStatistics } | { error: string } | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      try {
        const stats = await adminAssignmentsService.getAssessorStatistics(assessorId, controller.signal);
        if (!controller.signal.aborted) setResult({ stats });
      } catch (error) {
        if (!controller.signal.aborted) {
          setResult({ error: adminAssignmentsService.extractStatisticsError(error).message });
        }
      }
    }

    void load();
    return () => controller.abort();
  }, [assessorId, retryKey]);

  if (!result) {
    return (
      <div role="status" className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-xs text-slate-500">
        <Loader2 className="mx-auto mb-3 h-7 w-7 animate-spin text-blue-600" /> Đang tải thống kê thẩm định...
      </div>
    );
  }

  if ('error' in result) {
    return (
      <div role="alert" className="rounded-2xl border border-red-200 bg-white p-8 text-center space-y-3">
        <AlertCircle className="mx-auto h-8 w-8 text-red-500" />
        <h2 className="text-sm font-bold text-slate-900">Không thể tải thống kê</h2>
        <p className="text-xs text-slate-600">{result.error}</p>
        <button type="button" onClick={() => { setResult(null); setRetryKey((key) => key + 1); }} className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700">Thử lại</button>
      </div>
    );
  }

  return <StatisticsContent stats={result.stats} />;
}

export function AssessorStatisticsPanel({ assessorId }: { assessorId: string }) {
  const access = useAdminManagement();

  if (access.loading) {
    return <div role="status" className="p-8 text-center text-xs text-slate-500">Đang kiểm tra quyền truy cập...</div>;
  }

  if (access.capabilities !== null && !access.has('verification.evidence.review')) {
    return <div role="alert" className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">Bạn không có quyền xem thống kê thẩm định.</div>;
  }

  return <StatisticsLoader key={assessorId} assessorId={assessorId} />;
}
