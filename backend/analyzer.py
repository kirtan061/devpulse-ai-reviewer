"""Static & AST-based PR / source code analyzer for DevPulse AI."""

from __future__ import annotations

import ast
import re
from dataclasses import asdict, dataclass


@dataclass
class Finding:
    id: str
    severity: str  # "critical" | "warning" | "info"
    category: str
    line: int
    title: str
    description: str
    suggestion: str


SECRET_PATTERN = re.compile(
    r"""(?i)(api_key|api_secret|secret_key|auth_secret|password|token|private_key)\s*[:=]\s*['"][^'"]{6,}['"]"""
)
SQL_CONCAT_PATTERN = re.compile(
    r"""(?i)(SELECT|INSERT|UPDATE|DELETE)\s+.+?(?:\+\s*\w+|\{[^}]+\}|['"]\s*%\s*[\w(])"""
)
SHELL_TRUE_PATTERN = re.compile(r"""subprocess\.(run|Popen|call)\([^)]*shell\s*=\s*True""")
EVAL_EXEC_PATTERN = re.compile(r"""\b(eval|exec|dangerouslySetInnerHTML)\b""")
DEBUG_LOG_PATTERN = re.compile(r"""\b(console\.log|print)\s*\(""")


def analyze_code(code: str, language: str = "python") -> dict:
    """Analyze source code or PR snippet and compute health score + findings."""
    lines = code.splitlines()
    findings: list[Finding] = []

    for idx, line in enumerate(lines, start=1):
        stripped = line.strip()
        if not stripped or stripped.startswith(("#", "//")):
            continue

        if SECRET_PATTERN.search(line):
            findings.append(
                Finding(
                    id=f"sec-secret-{idx}",
                    severity="critical",
                    category="Security",
                    line=idx,
                    title="Hardcoded credential or API secret",
                    description="Sensitive credentials should never be committed in source code.",
                    suggestion='Load via os.environ.get("SECRET_KEY") or import.meta.env.',
                )
            )

        if SQL_CONCAT_PATTERN.search(line):
            findings.append(
                Finding(
                    id=f"sec-sql-{idx}",
                    severity="critical",
                    category="Security",
                    line=idx,
                    title="Potential SQL injection via string interpolation",
                    description="Interpolating variables directly into SQL statements exposes query structure.",
                    suggestion='Use parameterized queries: cursor.execute("SELECT ... WHERE id = %s", [user_id]).',
                )
            )

        if SHELL_TRUE_PATTERN.search(line):
            findings.append(
                Finding(
                    id=f"sec-shell-{idx}",
                    severity="critical",
                    category="Security",
                    line=idx,
                    title="Unsafe subprocess invocation with shell=True",
                    description="shell=True enables command injection if arguments include user input.",
                    suggestion="Pass an argument list with shell=False.",
                )
            )

        if EVAL_EXEC_PATTERN.search(line):
            findings.append(
                Finding(
                    id=f"sec-eval-{idx}",
                    severity="warning",
                    category="Security",
                    line=idx,
                    title="Dynamic code/DOM execution detected",
                    description="eval/exec or raw HTML injection creates XSS or arbitrary code execution risk.",
                    suggestion="Replace with JSON.parse, ast.literal_eval, or sanitized rendering.",
                )
            )

        if DEBUG_LOG_PATTERN.search(line):
            findings.append(
                Finding(
                    id=f"clean-debug-{idx}",
                    severity="info",
                    category="Maintainability",
                    line=idx,
                    title="Debug output statement left in PR",
                    description="Avoid shipping raw console.log/print calls in production code paths.",
                    suggestion="Use structured logging (logger.info) or remove before merge.",
                )
            )

        if len(line) - len(line.lstrip()) >= 16:
            findings.append(
                Finding(
                    id=f"arch-nest-{idx}",
                    severity="warning",
                    category="Complexity",
                    line=idx,
                    title="Deep control-flow nesting (>= 4 levels)",
                    description="Deeply nested blocks reduce readability and testability.",
                    suggestion="Extract a helper function or use early-return guard clauses.",
                )
            )

    if language == "python":
        try:
            tree = ast.parse(code)
            for node in ast.walk(tree):
                if isinstance(node, ast.ExceptHandler) and node.type is None:
                    findings.append(
                        Finding(
                            id=f"rel-except-{node.lineno}",
                            severity="warning",
                            category="Reliability",
                            line=node.lineno,
                            title="Bare except clause catches system exits",
                            description="A bare except hides KeyboardInterrupt and masks real bugs.",
                            suggestion="Catch explicit exception types such as except ValueError as exc:.",
                        )
                    )
        except SyntaxError as exc:
            findings.append(
                Finding(
                    id=f"syn-{exc.lineno or 1}",
                    severity="critical",
                    category="Syntax",
                    line=exc.lineno or 1,
                    title="Python syntax error",
                    description=str(exc.msg),
                    suggestion="Fix syntax before merging PR.",
                )
            )

    penalty = sum(
        22 if f.severity == "critical" else 9 if f.severity == "warning" else 3
        for f in findings
    )
    score = max(12, 100 - penalty)
    grade = (
        "A+" if score >= 95 else
        "A" if score >= 88 else
        "B" if score >= 75 else
        "C" if score >= 60 else
        "D"
    )

    return {
        "score": score,
        "grade": grade,
        "lines_analyzed": len(lines),
        "summary": {
            "critical": sum(1 for f in findings if f.severity == "critical"),
            "warning": sum(1 for f in findings if f.severity == "warning"),
            "info": sum(1 for f in findings if f.severity == "info"),
        },
        "findings": [asdict(f) for f in findings],
    }
