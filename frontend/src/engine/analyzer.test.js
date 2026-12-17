import assert from 'node:assert/strict';
import test from 'node:test';
import { analyzeCodeLocally, PR_BUNDLES } from './analyzer.js';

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
