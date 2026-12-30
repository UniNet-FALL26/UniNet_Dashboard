import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { formatStatisticsRange, formatDifference } from '../src/types/assessor-statistics.ts';

test('statistics ranges respect Vietnam time and exclusive end across year and month boundaries', () => {
  const zone = 'Asia/Ho_Chi_Minh';
  assert.equal(formatStatisticsRange('2026-12-28T00:00:00+07:00', '2027-01-04T00:00:00+07:00', zone), '28/12/2026 – 03/01/2027');
  assert.equal(formatStatisticsRange('2026-12-01T00:00:00+07:00', '2027-01-01T00:00:00+07:00', zone), '01/12/2026 – 31/12/2026');
  assert.equal(formatStatisticsRange('2026-11-01T00:00:00+07:00', '2026-12-01T00:00:00+07:00', zone), '01/11/2026 – 30/11/2026');
});

test('count comparison is readable even when percentage growth is undefined or counts are zero', () => {
  assert.equal(formatDifference(1), '+1');
  assert.equal(formatDifference(0), '0');
  assert.equal(formatDifference(-3), '-3');
});

test('assessor detail statistics tab follows history and loads by profile ID only when selected', () => {
  const page = readFileSync('src/pages/admin/AssessorDetailPage.tsx', 'utf8');
  const panel = readFileSync('src/components/admin/AssessorStatisticsPanel.tsx', 'utf8');
  const service = readFileSync('src/services/admin-assignments.service.ts', 'utf8');
  assert.ok(page.indexOf('<span>Lịch sử thẩm định</span>') < page.indexOf('<span>Thống kê thẩm định</span>'));
  assert.match(page, /rawTab === 'statistics'/);
  assert.match(page, /activeTab === 'statistics' && profileId && \(\s*<AssessorStatisticsPanel[^>]+assessorId=\{profileId\}/);
  assert.match(page, /setStatisticsReloadKey\(\(k\) => k \+ 1\)/);
  assert.match(panel, /getAssessorStatistics\(assessorId, controller.signal\)/);
  assert.match(panel, /return \(\) => controller.abort\(\)/);
  assert.match(service, /`\/assignments\/statistics\/\$\{encodeURIComponent\(assessorId\)\}`/);
  for (const field of ['weekly', 'monthly', 'completedWeekly', 'completedMonthly', 'workload.activeCount', 'workload.overdueCount']) {
    assert.ok(panel.includes(`stats.${field}`), `Expected statistic: ${field}`);
  }
  assert.doesNotMatch(panel, /growthPercentage/);
});
