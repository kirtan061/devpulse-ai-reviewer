const SECRET_PATTERN = /(api_key|api_secret|secret_key|auth_secret|password|token|private_key)\s*[:=]\s*['"][^'"]{6,}['"]/i;
const SQL_CONCAT_PATTERN = /(SELECT|INSERT|UPDATE|DELETE)\s+.+?(?:\+\s*\w+|\{[^}]+\}|\$\{[^}]+\}|['"]\s*%\s*[\w(])/i;
const SHELL_TRUE_PATTERN = /subprocess\.(run|Popen|call)\([^)]*shell\s*=\s*True/;
const EVAL_EXEC_PATTERN = /\b(eval|exec|dangerouslySetInnerHTML)\b/;
const DEBUG_LOG_PATTERN = /\b(console\.log|print)\s*\(/;
const BARE_EXCEPT_PATTERN = /^\s*except\s*:/;
const EMPTY_CATCH_PATTERN = /catch\s*\([^)]*\)\s*\{\s*\}/;

export const PR_BUNDLES = [
  {
    id: 'pr-42',
    number: 42,
    title: 'feat: add JWT session middleware and webhook signature check',
    author: 'kirtan061',
    baseBranch: 'develop',
    headBranch: 'feat/jwt-auth',
    files: [
      {
        path: 'backend/auth/middleware.py',
        language: 'python',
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
        path: 'web/billing/ReceiptView.jsx',
        language: 'javascript',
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
        path: 'backend/bookings/queries.py',
        language: 'python',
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
    ],
  },
];

const IGNORE_DIRECTIVE_PATTERN = /(?:#|\/\/)\s*devpulse-ignore\b/i;

export function analyzeCodeLocally(code, language = 'python') {
  const lines = code.split('\n');
  const findings = [];

  lines.forEach((line, index) => {
    const lineNum = index + 1;
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('//')) return;

    const prevLine = index > 0 ? lines[index - 1].trim() : '';
    const isSuppressed =
      IGNORE_DIRECTIVE_PATTERN.test(line) ||
      ((prevLine.startsWith('#') || prevLine.startsWith('//')) && IGNORE_DIRECTIVE_PATTERN.test(prevLine));
    if (isSuppressed) return;

    if (SECRET_PATTERN.test(line)) {
      findings.push({
        id: `sec-secret-${lineNum}`,
        severity: 'critical',
        category: 'Security',
        line: lineNum,
        title: 'Hardcoded secret committed in source',
        description: 'Move credentials to environment variables instead of committing string literals.',
        suggestion: 'Load via os.environ.get("API_SECRET", "") or import.meta.env.',
        fixLine: language === 'python'
          ? 'API_SECRET = os.environ.get("API_SECRET", "")'
          : 'const STRIPE_TOKEN = import.meta.env.VITE_STRIPE_PUBLIC_KEY || "";',
      });
    }

    if (SQL_CONCAT_PATTERN.test(line)) {
      findings.push({
        id: `sec-sql-${lineNum}`,
        severity: 'critical',
        category: 'Security',
        line: lineNum,
        title: 'SQL injection via string interpolation',
        description: 'Pass user parameters separately rather than formatting into SQL strings.',
        suggestion: 'Use parameterized query binding: cursor.execute("SELECT ... WHERE id = %s", [user_id])',
        fixLine: '    query = "SELECT id, email, role FROM core_users WHERE id = %s"',
      });
    }

    if (SHELL_TRUE_PATTERN.test(line)) {
      findings.push({
        id: `sec-shell-${lineNum}`,
        severity: 'critical',
        category: 'Security',
        line: lineNum,
        title: 'Subprocess called with shell=True',
        description: 'Avoid shell=True to prevent OS command injection.',
        suggestion: 'Pass command arguments as a list with shell=False.',
        fixLine: '                    subprocess.run([cmd], shell=False, check=True)',
      });
    }

    if (EVAL_EXEC_PATTERN.test(line)) {
      findings.push({
        id: `sec-eval-${lineNum}`,
        severity: 'warning',
        category: 'Security',
        line: lineNum,
        title: 'Dynamic code / raw HTML execution',
        description: 'eval() and raw HTML injection expose XSS and arbitrary code execution vectors.',
        suggestion: 'Replace eval with JSON.parse() and render escaped JSX.',
        fixLine: line.includes('eval')
          ? '  const parsed = JSON.parse(payload);'
          : '      textContent: htmlSnippet,',
      });
    }

    if (DEBUG_LOG_PATTERN.test(line)) {
      findings.push({
        id: `clean-debug-${lineNum}`,
        severity: 'info',
        category: 'Maintainability',
        line: lineNum,
        title: 'Debug log statement left in diff',
        description: 'Replace stdout debug logs with structured logging before merging.',
        suggestion: 'Remove debug print/console.log or use structured logger.',
        fixLine: language === 'python'
          ? '    # structured logging handled by middleware'
          : '  // webhook event audited server-side',
      });
    }

    if (language === 'python' && BARE_EXCEPT_PATTERN.test(line)) {
      findings.push({
        id: `rel-except-${lineNum}`,
        severity: 'warning',
        category: 'Reliability',
        line: lineNum,
        title: 'Bare except catches SystemExit & KeyboardInterrupt',
        description: 'Catching all exceptions silently hides real runtime failures.',
        suggestion: 'Catch explicit exception classes such as except (ValueError, RuntimeError) as exc:',
        fixLine: '    except (ValueError, OSError) as exc:',
      });
    }

    if (EMPTY_CATCH_PATTERN.test(line)) {
      findings.push({
        id: `rel-catch-${lineNum}`,
        severity: 'warning',
        category: 'Reliability',
        line: lineNum,
        title: 'Swallowed exception in empty catch block',
        description: 'Silent catch blocks obscure failures in production.',
        suggestion: 'Return an explicit fallback or rethrow typed errors.',
        fixLine: '  } catch (err) { return { error: err.message }; }',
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
        description: 'Deeply nested conditions reduce clarity and test coverage.',
        suggestion: 'Flatten with early returns or extract a helper.',
        fixLine: null,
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

export function exportSarifReport(fileAnalyses = [], prMeta = {}) {
  const rulesMap = new Map();
  const results = [];

  for (const file of fileAnalyses) {
    const findings = file.report?.findings || [];
    for (const f of findings) {
      const ruleId = f.id.replace(/-\d+$/, '');
      if (!rulesMap.has(ruleId)) {
        rulesMap.set(ruleId, {
          id: ruleId,
          shortDescription: { text: f.title },
          fullDescription: { text: f.description },
          help: { text: f.suggestion },
          properties: { category: f.category },
        });
      }

      results.push({
        ruleId,
        level:
          f.severity === 'critical'
            ? 'error'
            : f.severity === 'warning'
              ? 'warning'
              : 'note',
        message: { text: `${f.title} — ${f.suggestion}` },
        locations: [
          {
            physicalLocation: {
              artifactLocation: { uri: file.path },
              region: { startLine: f.line },
            },
          },
        ],
      });
    }
  }

  return {
    version: '2.1.0',
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    runs: [
      {
        tool: {
          driver: {
            name: 'DevPulse Code Reviewer',
            informationUri: 'https://github.com/kirtan061/devpulse-ai-reviewer',
            rules: Array.from(rulesMap.values()),
          },
        },
        invocations: [
          {
            executionSuccessful: true,
            properties: {
              prNumber: prMeta.number ?? null,
              headBranch: prMeta.headBranch || '',
            },
          },
        ],
        results,
      },
    ],
  };
}
