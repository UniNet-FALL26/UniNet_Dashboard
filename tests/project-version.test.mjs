import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { formatProjectVersion, getFinalVerificationScore, getVerificationReports, safeProjectUrl } from '../src/utils/project-version.ts';

test('version is only displayed for positive integers; legacy records are not v1', () => {
  assert.equal(formatProjectVersion(1), 'v1.0');
  assert.equal(formatProjectVersion(3), 'v3.0');
  for (const value of [null, undefined, 0, -1, 1.5, NaN, Infinity, '1']) {
    assert.equal(formatProjectVersion(value), 'Không xác định');
  }
});

const report = (id, score, outcome = 1) => ({ id, assignmentId: id, outcome, assessment: { totalScore: score, outcome } });
const detail = (reports, status = 1) => ({ assignments: [], finalResult: { status, finalizedAt: '2026-12-20T15:00:00+07:00', reports } });

test('header score belongs to a single finalized report, not latest or highest score', () => {
  assert.equal(getFinalVerificationScore(detail([report('a', 85)])), 85);
  assert.equal(getFinalVerificationScore(detail([report('a', 0, 2)], 2)), 0);
  assert.equal(getFinalVerificationScore(detail([report('a', 90, 2)], 2)), 90);
  assert.equal(getFinalVerificationScore(detail([report('a', null)])), null);
  assert.equal(getFinalVerificationScore(detail([report('a', 85), report('b', 92)])), null);
  assert.equal(getFinalVerificationScore(detail([report('a', 85, 2)])), null);
  assert.equal(getFinalVerificationScore(detail([report('a', 85)], 0)), null);
  assert.equal(getFinalVerificationScore({ assignments: [{ report: report('a', 85) }] }), null);
});

test('report list retains separate assignments and deduplicates the same report', () => {
  const old = report('old', 20, 2);
  const final = report('final', 85);
  assert.deepEqual(getVerificationReports({ ...detail([final]), assignments: [{ report: old }, { report: final }] }), [old, final]);
  assert.deepEqual(getVerificationReports({ ...detail([]), assignments: [{ report: old }] }), [old]);
});

test('project links only permit HTTP(S)', () => {
  assert.equal(safeProjectUrl('https://example.com/file'), 'https://example.com/file');
  for (const url of [null, '', 'javascript:alert(1)', 'file:///C:/file', '/relative', 'data:text/html,hi']) assert.equal(safeProjectUrl(url), undefined);
});

test('version comes from request or assignment root and no history/diff endpoints are fetched', () => {
  const list = readFileSync('src/pages/admin/ProjectVerificationsPage.tsx', 'utf8');
  const dossier = readFileSync('src/pages/admin/ProjectVerificationDetailPage.tsx', 'utf8');
  const history = readFileSync('src/pages/admin/AssessorDetailPage.tsx', 'utf8');
  assert.match(list, /formatProjectVersion\(item\.projectVersion\)/);
  assert.match(dossier, /formatProjectVersion\(verification\.projectVersion\)/);
  assert.match(dossier, /detail\.projectDataSource === 'CurrentProject'/);
  assert.match(dossier, /ProjectDossierDetails project=\{detail\.currentProject\}/);
  assert.match(history, /formatProjectVersion\(assignmentDetail\.projectVersion\)/);
  assert.doesNotMatch(list + dossier + history, /\/versions\/|\/verified-version/);
});
