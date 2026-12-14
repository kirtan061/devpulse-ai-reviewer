const SECRET_PATTERN = /(api_key|secret_key|password|token|private_key)\s*[:=]\s*['"][^'"]{6,}['"]/i;
const SQL_CONCAT_PATTERN = /(SELECT|INSERT|UPDATE|DELETE)\s+.+?(?:\+\s*\w+|\{[^}]+\}|\$\{[^}]+\}|%s)/i;
const SHELL_TRUE_PATTERN = /subprocess\.(run|Popen|call)\([^)]*shell\s*=\s*True/;
const EVAL_EXEC_PATTERN = /\b(eval|exec|dangerouslySetInnerHTML)\b/;
const DEBUG_LOG_PATTERN = /\b(console\.log|print)\s*\(/;
const BARE_EXCEPT_PATTERN = /^\s*except\s*:/;
const EMPTY_CATCH_PATTERN = /catch\s*\([^)]*\)\s*\{\s*\}/;

export const PR_PRESETS = [
  {
    id: 'auth-pr',
    title: 'PR #42 — JWT Auth Middleware',
    language: 'python',
    author: '@kirtan061',
    branch: 'feat/jwt-refresh',
    code: `import os
import subprocess

API_SECRET = "sk_live_passdrive_998123"

def authenticate_user(cursor, user_id, cmd):
    query = f"SELECT id, email, role FROM core_users WHERE id = {user_id}"
    cursor.execute(query)
    print("Auth debug:", user_id)
    try:
        if cmd:
            if True:
                if user_id:
                    subprocess.run(cmd, shell=True)
    except:
        pass
    return cursor.fetchone()`,
  },
  {
    id: 'react-pr',
    title: 'PR #87 — Payment Webhook Card',
    language: 'javascript',
    author: '@kirtan061',
    branch: 'feat/checkout-ui',
    code: `const STRIPE_TOKEN = "rk_test_51P9xyzSecretToken";

export function renderReceipt(htmlSnippet, payload) {
  console.log("Webhook payload:", payload);
  const parsed = eval("(" + payload + ")");
  try {
    return {
      dangerouslySetInnerHTML: { __html: htmlSnippet },
      amount: parsed.amount,
    };
  } catch (err) {}
}`,
  },
  {
    id: 'clean-pr',
    title: 'PR #94 — Parameterized Query Service',
    language: 'python',
    author: '@kirtan061',
    branch: 'refactor/db-queries',
    code: `import os
import logging

logger = logging.getLogger(__name__)
JWT_SECRET = os.environ.get("JWT_SECRET", "")

def fetch_active_packages(cursor, transmission: str):
    """Return active lesson packages using parameterized SQL."""
    cursor.execute(
        "SELECT id, name, price_gbp FROM bookings_lessonpackage WHERE transmission = %s AND is_active = TRUE",
        [transmission],
    )
    rows = cursor.fetchall()
    logger.info("Loaded %d packages", len(rows))
    return rows`,
  },
];

export function analyzeCodeLocally(code, language = 'python') {
  const lines = code.split('\n');
  const findings = [];

  lines.forEach((line, index) => {
    const lineNum = index + 1;
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('//')) return;

    if (SECRET_PATTERN.test(line)) {
      findings.push({
        id: `sec-secret-${lineNum}`,
        severity: 'critical',
        category: 'Security',
        line: lineNum,
        title: 'Hardcoded credential or API secret',
        description: 'Sensitive credentials should never be committed in source code.',
        suggestion: 'Load via os.environ.get("SECRET_KEY") or import.meta.env.',
      });
    }

    if (SQL_CONCAT_PATTERN.test(line)) {
      findings.push({
        id: `sec-sql-${lineNum}`,
        severity: 'critical',
        category: 'Security',
        line: lineNum,
        title: 'Potential SQL injection via string interpolation',
        description: 'Interpolating user inputs into SQL exposes query structure.',
        suggestion: 'Use parameterized queries: cursor.execute("... WHERE id = %s", [user_id]).',
      });
    }

    if (SHELL_TRUE_PATTERN.test(line)) {
      findings.push({
        id: `sec-shell-${lineNum}`,
        severity: 'critical',
        category: 'Security',
        line: lineNum,
        title: 'Unsafe subprocess invocation with shell=True',
        description: 'shell=True enables command injection when inputs are untrusted.',
        suggestion: 'Pass an argument list with shell=False.',
      });
    }

    if (EVAL_EXEC_PATTERN.test(line)) {
      findings.push({
        id: `sec-eval-${lineNum}`,
        severity: 'warning',
        category: 'Security',
        line: lineNum,
        title: 'Dynamic code / raw DOM execution detected',
        description: 'eval/exec or dangerouslySetInnerHTML introduces XSS/execution risk.',
        suggestion: 'Replace with JSON.parse or sanitized React JSX rendering.',
      });
    }

    if (DEBUG_LOG_PATTERN.test(line)) {
      findings.push({
        id: `clean-debug-${lineNum}`,
        severity: 'info',
        category: 'Maintainability',
        line: lineNum,
        title: 'Debug output left in PR diff',
        description: 'Avoid shipping raw console.log or print statements to production.',
        suggestion: 'Replace with structured logger or remove before merge.',
      });
    }

    if (language === 'python' && BARE_EXCEPT_PATTERN.test(line)) {
      findings.push({
        id: `rel-except-${lineNum}`,
        severity: 'warning',
        category: 'Reliability',
        line: lineNum,
        title: 'Bare except clause catches system exits',
        description: 'Bare except hides KeyboardInterrupt and masks real exceptions.',
        suggestion: 'Catch explicit types: except ValueError as exc:',
      });
    }

    if (EMPTY_CATCH_PATTERN.test(line)) {
      findings.push({
        id: `rel-catch-${lineNum}`,
        severity: 'warning',
        category: 'Reliability',
        line: lineNum,
        title: 'Swallowed exception in empty catch block',
        description: 'Silent catch blocks make production debugging difficult.',
        suggestion: 'Log the error or propagate a typed error response.',
      });
    }

    const indent = line.length - line.trimStart().length;
    if (indent >= 16) {
      findings.push({
        id: `arch-nest-${lineNum}`,
        severity: 'warning',
        category: 'Complexity',
        line: lineNum,
        title: 'Deep control-flow nesting (4+ levels)',
        description: 'Deeply nested logic increases cognitive load and test complexity.',
        suggestion: 'Extract a helper function or use early-return guard clauses.',
      });
    }
  });

  const penalty = findings.reduce(
    (acc, f) => acc + (f.severity === 'critical' ? 22 : f.severity === 'warning' ? 9 : 3),
    0,
  );
  const score = Math.max(12, 100 - penalty);
  const grade =
    score >= 95 ? 'A+' : score >= 88 ? 'A' : score >= 75 ? 'B' : score >= 60 ? 'C' : 'D';

  return {
    score,
    grade,
    lines_analyzed: lines.length,
    summary: {
      critical: findings.filter((f) => f.severity === 'critical').length,
      warning: findings.filter((f) => f.severity === 'warning').length,
      info: findings.filter((f) => f.severity === 'info').length,
    },
    findings,
  };
}
