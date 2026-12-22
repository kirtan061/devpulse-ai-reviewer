import React, { useMemo, useState } from 'react';
import {
  GitPullRequest,
  FileCode2,
  ShieldAlert,
  AlertTriangle,
  Info,
  CheckCircle2,
  Copy,
  Check,
  Wand2,
  RotateCcw,
  GitBranch,
  ExternalLink,
  Plus,
  Download,
  EyeOff,
} from 'lucide-react';
import { analyzeCodeLocally, exportSarifReport, PR_BUNDLES } from './engine/analyzer';

const SEVERITY_STYLE = {
  critical: {
    pill: 'bg-[#F85149]/15 text-[#FF7B72] border-[#F85149]/40',
    row: 'bg-[#F85149]/10',
    icon: ShieldAlert,
    label: 'Critical',
  },
  warning: {
    pill: 'bg-[#D29922]/15 text-[#E3B341] border-[#D29922]/40',
    row: 'bg-[#D29922]/10',
    icon: AlertTriangle,
    label: 'Warning',
  },
  info: {
    pill: 'bg-[#388BFD]/15 text-[#79C0FF] border-[#388BFD]/40',
    row: 'bg-[#388BFD]/5',
    icon: Info,
    label: 'Note',
  },
};

export function App() {
  const pr = PR_BUNDLES[0];
  const [files, setFiles] = useState(pr.files);
  const [activePath, setActivePath] = useState(pr.files[0].path);
  const [viewMode, setViewMode] = useState('review'); // 'review' | 'editor'
  const [severityFilter, setSeverityFilter] = useState('all');
  const [showNewFile, setShowNewFile] = useState(false);
  const [newFileName, setNewFileName] = useState('custom_check.py');
  const [newFileLang, setNewFileLang] = useState('python');
  const [copied, setCopied] = useState(false);

  const fileAnalyses = useMemo(
    () =>
      files.map((file) => ({
        ...file,
        report: analyzeCodeLocally(file.code, file.language),
      })),
    [files],
  );

  const activeFile =
    fileAnalyses.find((f) => f.path === activePath) || fileAnalyses[0];

  const totalFindings = fileAnalyses.reduce(
    (acc, f) => ({
      critical: acc.critical + f.report.summary.critical,
      warning: acc.warning + f.report.summary.warning,
      info: acc.info + f.report.summary.info,
    }),
    { critical: 0, warning: 0, info: 0 },
  );

  const overallScore = Math.round(
    fileAnalyses.reduce((acc, f) => acc + f.report.score, 0) / fileAnalyses.length,
  );
  const readyToMerge = totalFindings.critical === 0;

  const applyFix = (lineNum, replacementLine) => {
    if (!replacementLine) return;
    setFiles((prev) =>
      prev.map((file) => {
        if (file.path !== activeFile.path) return file;
        const nextLines = file.code.split('\n');
        nextLines[lineNum - 1] = replacementLine;
        return { ...file, code: nextLines.join('\n') };
      }),
    );
  };

  const suppressLine = (lineNum) => {
    const marker = activeFile.language === 'python' ? '# devpulse-ignore' : '// devpulse-ignore';
    setFiles((prev) =>
      prev.map((file) => {
        if (file.path !== activeFile.path) return file;
        const nextLines = file.code.split('\n');
        const target = nextLines[lineNum - 1] || '';
        if (!target.includes('devpulse-ignore')) {
          nextLines[lineNum - 1] = `${target}  ${marker}`;
        }
        return { ...file, code: nextLines.join('\n') };
      }),
    );
  };

  const handleExportSarif = () => {
    const sarif = exportSarifReport(fileAnalyses, pr);
    const blob = new Blob([JSON.stringify(sarif, null, 2)], { type: 'application/sarif+json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `devpulse-pr-${pr.number}.sarif.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const applyAllFixes = () => {
    const fixable = activeFile.report.findings.filter((f) => Boolean(f.fixLine));
    if (fixable.length === 0) return;
    setFiles((prev) =>
      prev.map((file) => {
        if (file.path !== activeFile.path) return file;
        const nextLines = file.code.split('\n');
        fixable.forEach((f) => {
          nextLines[f.line - 1] = f.fixLine;
        });
        return { ...file, code: nextLines.join('\n') };
      }),
    );
  };

  const handleAddCustomFile = (e) => {
    e.preventDefault();
    const cleaned = newFileName.trim();
    if (!cleaned) return;
    const exists = files.some((f) => f.path === cleaned);
    const finalPath = exists ? `${Date.now()}_${cleaned}` : cleaned;
    const starter =
      newFileLang === 'python'
        ? 'def verify_input(user_id):\n    return str(user_id).strip()\n'
        : 'export function formatCurrency(amount) {\n  return Number(amount).toFixed(2);\n}\n';
    setFiles((prev) => [...prev, { path: finalPath, language: newFileLang, code: starter }]);
    setActivePath(finalPath);
    setViewMode('editor');
    setShowNewFile(false);
  };

  const resetFiles = () => {
    setFiles(pr.files);
    setActivePath(pr.files[0].path);
    setSeverityFilter('all');
  };

  const handleCopyReview = async () => {
    const lines = [
      `### DevPulse Review Summary — Overall Score: ${overallScore}/100`,
      `Status: ${readyToMerge ? 'Approved (No blocking issues)' : 'Changes Requested'}`,
      '',
      ...fileAnalyses.flatMap((f) =>
        f.report.findings.map(
          (item) => `- \`${f.path}:${item.line}\` **[${item.severity.toUpperCase()}]** ${item.title} — ${item.suggestion}`,
        ),
      ),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  const lines = activeFile.code.split('\n');
  const visibleFindings =
    severityFilter === 'all'
      ? activeFile.report.findings
      : activeFile.report.findings.filter((f) => f.severity === severityFilter);
  const findingsByLine = visibleFindings.reduce((map, f) => {
    map[f.line] = map[f.line] || [];
    map[f.line].push(f);
    return map;
  }, {});
  const autoFixableCount = activeFile.report.findings.filter((f) => Boolean(f.fixLine)).length;

  return (
    <div className="min-h-screen bg-[#0D1117] text-[#E6EDF3] font-sans">
      {/* Top GitHub-style Header */}
      <header className="border-b border-[#30363D] bg-[#161B22]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-[#21262D] border border-[#30363D] text-[#E6EDF3] font-mono text-xs font-bold">
              DP
            </span>
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <span>DevPulse</span>
                <span className="text-[#7D8590]">/</span>
                <span className="font-mono text-xs text-[#7D8590]">
                  PR #{pr.number}
                </span>
              </div>
              <p className="text-xs text-[#7D8590]">
                {pr.title}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
                readyToMerge
                  ? 'bg-[#238636]/15 border-[#2EA043]/50 text-[#3FB950]'
                  : 'bg-[#F85149]/15 border-[#F85149]/40 text-[#FF7B72]'
              }`}
            >
              {readyToMerge ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <GitPullRequest className="h-3.5 w-3.5" />
              )}
              {readyToMerge ? 'Checks Passing' : `${totalFindings.critical} Blocking`}
            </span>

            <button
              type="button"
              onClick={resetFiles}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#30363D] bg-[#21262D] px-3 py-1.5 text-xs font-medium text-[#E6EDF3] hover:bg-[#30363D] transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Diff
            </button>

            <button
              type="button"
              onClick={handleExportSarif}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#30363D] bg-[#21262D] px-3 py-1.5 text-xs font-medium text-[#E6EDF3] hover:bg-[#30363D] transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              Export SARIF
            </button>

            <button
              type="button"
              onClick={handleCopyReview}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#238636] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2EA043] transition-colors"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy Review'}
            </button>

            <a
              href="https://github.com/kirtan061/devpulse-ai-reviewer"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-1 rounded-md border border-[#30363D] px-2.5 py-1.5 text-xs font-medium text-[#7D8590] hover:text-white transition-colors"
            >
              Source
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>

        {/* Branch & Summary Sub-bar */}
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 border-t border-[#21262D] px-4 py-2 text-xs text-[#7D8590] sm:px-6">
          <div className="flex items-center gap-2 font-mono">
            <GitBranch className="h-3.5 w-3.5" />
            <span className="rounded bg-[#21262D] px-1.5 py-0.5 text-[#79C0FF]">{pr.headBranch}</span>
            <span>→</span>
            <span className="rounded bg-[#21262D] px-1.5 py-0.5 text-[#E6EDF3]">{pr.baseBranch}</span>
            <span className="hidden sm:inline">by @{pr.author}</span>
          </div>
          <div className="flex items-center gap-4 tabular-nums">
            <span>PR Score: <strong className="text-[#E6EDF3]">{overallScore}/100</strong></span>
            <span>Critical: <strong className="text-[#FF7B72]">{totalFindings.critical}</strong></span>
            <span>Warnings: <strong className="text-[#E3B341]">{totalFindings.warning}</strong></span>
          </div>
        </div>
      </header>

      {/* Main Workbench */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Changed Files Tree */}
          <aside className="lg:col-span-3 space-y-3">
            <div className="rounded-md border border-[#30363D] bg-[#161B22] overflow-hidden">
              <div className="flex items-center justify-between border-b border-[#30363D] px-3 py-2 text-xs font-semibold text-[#E6EDF3]">
                <span>Files changed ({fileAnalyses.length})</span>
                <button
                  type="button"
                  onClick={() => setShowNewFile((p) => !p)}
                  className="inline-flex items-center gap-1 rounded border border-[#30363D] bg-[#21262D] px-2 py-0.5 text-[11px] font-medium text-[#79C0FF] hover:bg-[#30363D]"
                >
                  <Plus className="h-3 w-3" />
                  Custom
                </button>
              </div>
              {showNewFile && (
                <form onSubmit={handleAddCustomFile} className="border-b border-[#30363D] bg-[#0D1117] p-2.5 space-y-2">
                  <input
                    type="text"
                    value={newFileName}
                    onChange={(e) => setNewFileName(e.target.value)}
                    placeholder="filename.py"
                    className="w-full rounded border border-[#30363D] bg-[#161B22] px-2 py-1 font-mono text-xs text-white focus:border-[#1F6FEB] focus:outline-none"
                  />
                  <div className="flex gap-1.5">
                    <select
                      value={newFileLang}
                      onChange={(e) => setNewFileLang(e.target.value)}
                      className="flex-1 rounded border border-[#30363D] bg-[#161B22] px-2 py-1 text-xs text-white"
                    >
                      <option value="python">Python</option>
                      <option value="javascript">JavaScript</option>
                    </select>
                    <button
                      type="submit"
                      className="rounded bg-[#238636] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#2EA043]"
                    >
                      Add
                    </button>
                  </div>
                </form>
              )}
              <div className="divide-y divide-[#21262D]">
                {fileAnalyses.map((file) => {
                  const active = file.path === activeFile.path;
                  const issues =
                    file.report.summary.critical + file.report.summary.warning;
                  return (
                    <button
                      key={file.path}
                      type="button"
                      onClick={() => setActivePath(file.path)}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-left text-xs transition-colors ${
                        active
                          ? 'bg-[#1F6FEB]/15 border-l-2 border-l-[#1F6FEB] text-white'
                          : 'text-[#7D8590] hover:bg-[#21262D]/60 hover:text-[#E6EDF3]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 truncate font-mono">
                        <FileCode2 className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{file.path}</span>
                      </span>
                      {issues > 0 ? (
                        <span className="shrink-0 rounded-full bg-[#F85149]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#FF7B72] tabular-nums">
                          {issues}
                        </span>
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#3FB950]" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-md border border-[#30363D] bg-[#161B22] p-3 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[#7D8590]">File Health</span>
                <span className="font-mono font-semibold text-white">
                  {activeFile.report.score}/100 ({activeFile.report.grade})
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[#21262D] overflow-hidden">
                <div
                  style={{ width: `${activeFile.report.score}%` }}
                  className={`h-full transition-all duration-300 ${
                    activeFile.report.score >= 88
                      ? 'bg-[#2EA043]'
                      : activeFile.report.score >= 70
                        ? 'bg-[#D29922]'
                        : 'bg-[#F85149]'
                  }`}
                />
              </div>
              <p className="text-[11px] text-[#7D8590]">
                Click <strong>Apply Fix</strong> on inline comments to patch the code and re-run checks live.
              </p>
            </div>
          </aside>

          {/* Code & Inline Diff Review */}
          <section className="lg:col-span-9 rounded-md border border-[#30363D] bg-[#0D1117] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#30363D] bg-[#161B22] px-4 py-2.5">
              <div className="flex items-center gap-2 font-mono text-xs text-[#E6EDF3]">
                <FileCode2 className="h-4 w-4 text-[#7D8590]" />
                <span>{activeFile.path}</span>
                <span className="rounded border border-[#30363D] px-1.5 py-0.5 text-[10px] text-[#7D8590]">
                  {activeFile.language}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {autoFixableCount > 0 && viewMode === 'review' && (
                  <button
                    type="button"
                    onClick={applyAllFixes}
                    className="inline-flex items-center gap-1 rounded-md border border-[#2EA043]/50 bg-[#238636]/20 px-2.5 py-1 text-xs font-semibold text-[#3FB950] hover:bg-[#238636]/35 transition-colors"
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                    Apply All ({autoFixableCount})
                  </button>
                )}

                <div className="inline-flex rounded-md border border-[#30363D] bg-[#0D1117] p-0.5 text-xs">
                  {['all', 'critical', 'warning', 'info'].map((sev) => (
                    <button
                      key={sev}
                      type="button"
                      onClick={() => setSeverityFilter(sev)}
                      className={`rounded px-2 py-1 capitalize font-medium ${
                        severityFilter === sev ? 'bg-[#21262D] text-white' : 'text-[#7D8590]'
                      }`}
                    >
                      {sev}
                    </button>
                  ))}
                </div>

                <div className="inline-flex rounded-md border border-[#30363D] bg-[#0D1117] p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setViewMode('review')}
                    className={`rounded px-2.5 py-1 font-medium ${
                      viewMode === 'review' ? 'bg-[#21262D] text-white' : 'text-[#7D8590]'
                    }`}
                  >
                    Annotated Review
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('editor')}
                    className={`rounded px-2.5 py-1 font-medium ${
                      viewMode === 'editor' ? 'bg-[#21262D] text-white' : 'text-[#7D8590]'
                    }`}
                  >
                    Edit Code
                  </button>
                </div>
              </div>
            </div>

            {viewMode === 'editor' ? (
              <textarea
                aria-label="Edit file code"
                value={activeFile.code}
                onChange={(e) => {
                  const val = e.target.value;
                  setFiles((prev) =>
                    prev.map((f) => (f.path === activeFile.path ? { ...f, code: val } : f)),
                  );
                }}
                rows={18}
                spellCheck={false}
                className="w-full bg-[#0D1117] p-4 font-mono text-xs sm:text-sm leading-6 text-[#E6EDF3] focus:outline-none"
              />
            ) : (
              <div className="overflow-x-auto font-mono text-xs leading-6">
                {lines.map((lineText, idx) => {
                  const lineNum = idx + 1;
                  const lineFindings = findingsByLine[lineNum] || [];
                  const topSev = lineFindings[0]?.severity;
                  const rowHighlight = topSev ? SEVERITY_STYLE[topSev].row : '';

                  return (
                    <React.Fragment key={lineNum}>
                      <div className={`flex hover:bg-[#161B22]/80 ${rowHighlight}`}>
                        <span className="w-12 shrink-0 select-none border-r border-[#21262D] px-3 text-right text-[#6E7681]">
                          {lineNum}
                        </span>
                        <pre className="flex-1 px-4 whitespace-pre text-[#E6EDF3]">
                          {lineText || ' '}
                        </pre>
                      </div>

                      {lineFindings.map((finding) => {
                        const meta = SEVERITY_STYLE[finding.severity] || SEVERITY_STYLE.info;
                        const Icon = meta.icon;
                        return (
                          <div
                            key={finding.id}
                            className="border-y border-[#30363D] bg-[#161B22] px-4 py-3 font-sans"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${meta.pill}`}
                                >
                                  <Icon className="h-3 w-3" />
                                  {meta.label}
                                </span>
                                <span className="text-xs font-semibold text-white">
                                  {finding.title}
                                </span>
                              </div>

                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => suppressLine(finding.line)}
                                  title="Add inline devpulse-ignore comment"
                                  className="inline-flex items-center gap-1 rounded-md border border-[#30363D] bg-[#21262D] px-2 py-1 text-[11px] font-medium text-[#C9D1D9] hover:bg-[#30363D] transition-colors"
                                >
                                  <EyeOff className="h-3 w-3" />
                                  Suppress
                                </button>
                                {finding.fixLine && (
                                  <button
                                    type="button"
                                    onClick={() => applyFix(finding.line, finding.fixLine)}
                                    className="inline-flex items-center gap-1 rounded-md border border-[#2EA043]/50 bg-[#238636]/20 px-2.5 py-1 text-[11px] font-semibold text-[#3FB950] hover:bg-[#238636]/35 transition-colors"
                                  >
                                    <Wand2 className="h-3 w-3" />
                                    Apply Fix
                                  </button>
                                )}
                              </div>
                            </div>
                            <p className="mt-1.5 text-xs text-[#8B949E]">
                              {finding.description} — <span className="text-[#E6EDF3]">{finding.suggestion}</span>
                            </p>
                          </div>
                        );
                      })}
                    </React.Fragment>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}

export default App;
