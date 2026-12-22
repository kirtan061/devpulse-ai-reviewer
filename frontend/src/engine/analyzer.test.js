import assert from 'node:assert/strict';
import test from 'node:test';
import { analyzeCodeLocally, exportSarifReport, PR_BUNDLES } from './analyzer.js';

test('flags SQL injection, hardcoded secrets, and shell=True in middleware preset', () => {
  const middleware = PR_BUNDLES[0].files[0];
  const report = analyzeCodeLocally(middleware.code, middleware.language);
  assert.equal(report.summary.critical, 3);
  assert.ok(report.score < 50);
  const fixable = report.findings.filter((f) => Boolean(f.fixLine));
  assert.ok(fixable.length >= 4);
});

test('scores clean parameterized Python query as A+ (100)', () => {
  const cleanFile = PR_BUNDLES[0].files[2];
  const report = analyzeCodeLocally(cleanFile.code, cleanFile.language);
  assert.equal(report.score, 100);
  assert.equal(report.grade, 'A+');
  assert.equal(report.findings.length, 0);
});

test('detects eval and empty catch blocks in JavaScript', () => {
  const jsSample = 'const x = eval(input);\ntry { run(); } catch (e) {}\n';
  const report = analyzeCodeLocally(jsSample, 'javascript');
  assert.equal(report.summary.warning, 2);
});

test('honors inline and previous-line devpulse-ignore suppression comments', () => {
  const pyCode = [
    'API_SECRET = "sk_live_ignored_12345"  # devpulse-ignore',
    '# devpulse-ignore',
    'subprocess.run(cmd, shell=True)',
    'print("kept active")',
  ].join('\n');
  const report = analyzeCodeLocally(pyCode, 'python');
  assert.equal(report.summary.critical, 0);
  assert.equal(report.summary.info, 1);
  assert.equal(report.findings[0].line, 4);

  const jsCode = 'const val = eval(data); // devpulse-ignore\n';
  assert.equal(analyzeCodeLocally(jsCode, 'javascript').findings.length, 0);
});

test('exportSarifReport produces valid SARIF 2.1.0 schema with rule deduplication', () => {
  const bundle = PR_BUNDLES[0];
  const fileAnalyses = bundle.files.map((file) => ({
    ...file,
    report: analyzeCodeLocally(file.code, file.language),
  }));
  const sarif = exportSarifReport(fileAnalyses, { number: bundle.number, headBranch: bundle.headBranch });
  assert.equal(sarif.version, '2.1.0');
  assert.equal(sarif.runs.length, 1);
  const run = sarif.runs[0];
  assert.equal(run.tool.driver.name, 'DevPulse Code Reviewer');
  assert.ok(run.results.length >= 8);
  assert.ok(run.tool.driver.rules.length < run.results.length);
  const errorCount = run.results.filter((r) => r.level === 'error').length;
  assert.equal(errorCount, 4);
  assert.equal(run.results[0].locations[0].physicalLocation.artifactLocation.uri, 'backend/auth/middleware.py');
});
