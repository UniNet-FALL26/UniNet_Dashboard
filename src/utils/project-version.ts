import type { ProjectVerificationDetailResponse, VerificationReportResponse } from '../types/admin-project-verifications';

export function formatProjectVersion(version?: number | null): string {
  return typeof version === 'number' && Number.isInteger(version) && version > 0
    ? `v${version}.0`
    : 'Không xác định';
}

export function getVerificationReports(detail: ProjectVerificationDetailResponse): VerificationReportResponse[] {
  const reports = new Map<string, VerificationReportResponse>();
  for (const assignment of detail.assignments) {
    if (assignment.report) reports.set(assignment.report.id, assignment.report);
  }
  for (const report of detail.finalResult?.reports ?? []) reports.set(report.id, report);
  return [...reports.values()];
}

// Only a single, explicitly finalized report with the corresponding outcome can
// supply the header score. Never infer the official result from report order.
export function getFinalVerificationScore(detail: ProjectVerificationDetailResponse): number | null {
  const result = detail.finalResult;
  if (!result?.finalizedAt || (result.status !== 1 && result.status !== 2) || result.reports?.length !== 1) return null;
  const report = result.reports[0];
  if ((report.outcome ?? report.assessment?.outcome) !== result.status) return null;
  const score = report.assessment?.totalScore;
  return typeof score === 'number' && Number.isFinite(score) ? score : null;
}

export function safeProjectUrl(value?: string | null): string | undefined {
  try {
    const url = new URL(value ?? '');
    return ['http:', 'https:'].includes(url.protocol) ? url.href : undefined;
  } catch { return undefined; }
}
