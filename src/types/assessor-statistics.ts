/**
 * Hợp đồng API thống kê Assessor (Admin only)
 * GET /api/assignments/statistics?page=1&pageSize=10
 * GET /api/assignments/statistics/{assessorId}
 * assessorId = UserProfile.Id (không phải AccountId)
 */

export interface CountComparison {
  currentCount: number;
  previousCount: number;
  difference: number;
  growthPercentage: number | null;
}

export interface StatisticsPeriod {
  currentStart: string;
  currentEndExclusive: string;
  previousStart: string;
  previousEndExclusive: string;
}

export interface AssessorWorkload {
  activeCount: number;
  overdueCount: number;
}

export interface AssessorStatistics {
  assessorId: string; // UserProfile.Id
  fullName: string;
  timeZone: string;
  asOf: string;
  weekPeriod: StatisticsPeriod;
  monthPeriod: StatisticsPeriod;
  weekly: CountComparison;
  monthly: CountComparison;
  completedWeekly: CountComparison;
  completedMonthly: CountComparison;
  workload: AssessorWorkload;
}

export interface AssessorStatisticsPage {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  assessors: AssessorStatistics[];
}

export const ASSESSOR_STATS_ERROR_MESSAGES: Record<string, string> = {
  ASSESSOR_NOT_FOUND: 'Không tìm thấy thẩm định viên.',
  FORBIDDEN: 'Bạn không có quyền xem thống kê thẩm định.',
  UNAUTHORIZED: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
};

export type GrowthTone = 'positive' | 'negative' | 'neutral';

export interface GrowthDisplay {
  text: string;
  tone: GrowthTone;
}

/**
 * Định dạng tăng trưởng theo quy ước BE:
 * - growthPercentage đã tính % và làm tròn 2 chữ số (KHÔNG nhân 100)
 * - Kỳ trước 0, kỳ này > 0 (growthPercentage null): hiển thị "Tăng thêm X ca"
 * - Hai kỳ đều 0: hiển thị "0%"
 * - Trường hợp null khác: "—"
 */
export function formatGrowthDisplay(comparison: CountComparison): GrowthDisplay {
  const { currentCount, previousCount, growthPercentage, difference } = comparison;

  if (previousCount === 0 && currentCount === 0) {
    return { text: '0%', tone: 'neutral' };
  }

  if (previousCount === 0 && currentCount > 0) {
    return { text: `Tăng thêm ${currentCount} ca`, tone: 'positive' };
  }

  if (growthPercentage === null || growthPercentage === undefined || Number.isNaN(growthPercentage)) {
    return { text: '—', tone: 'neutral' };
  }

  const formatted = Number.isInteger(growthPercentage)
    ? `${growthPercentage}`
    : growthPercentage.toFixed(2).replace(/\.?0+$/, '');

  if (growthPercentage > 0 || difference > 0) {
    return { text: `${growthPercentage > 0 ? '+' : ''}${formatted}%`, tone: 'positive' };
  }

  if (growthPercentage < 0 || difference < 0) {
    return { text: `${formatted}%`, tone: 'negative' };
  }

  return { text: '0%', tone: 'neutral' };
}

export function formatDifference(difference: number): string {
  if (difference > 0) return `+${difference}`;
  return `${difference}`;
}

export function formatStatsDateTime(
  isoString?: string | null,
  timeZone = 'Asia/Ho_Chi_Minh'
): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      dateStyle: 'short',
      timeStyle: 'short',
      timeZone,
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat('vi-VN', {
      dateStyle: 'short',
      timeStyle: 'short',
      timeZone: 'Asia/Ho_Chi_Minh',
    }).format(date);
  }
}

export function formatStatsDateOnly(
  isoString?: string | null,
  timeZone = 'Asia/Ho_Chi_Minh'
): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      timeZone,
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      timeZone: 'Asia/Ho_Chi_Minh',
    }).format(date);
  }
}

/** Display the API's midnight-exclusive end as the last included calendar day. */
export function formatStatisticsRange(start: string, endExclusive: string, timeZone: string): string {
  const end = Date.parse(endExclusive);
  const inclusiveEnd = Number.isFinite(end) ? new Date(end - 1).toISOString() : null;
  return `${formatStatsDateOnly(start, timeZone)} – ${formatStatsDateOnly(inclusiveEnd, timeZone)}`;
}

