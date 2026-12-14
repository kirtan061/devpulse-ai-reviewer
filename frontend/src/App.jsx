import React, { useMemo, useState } from 'react';
import {
  ShieldAlert,
  AlertTriangle,
  Info,
  Sparkles,
  GitPullRequest,
  Copy,
  Check,
  Terminal,
  CheckCircle2,
  Code2,
} from 'lucide-react';
import { analyzeCodeLocally, PR_PRESETS } from './engine/analyzer';

const SEVERITY_META = {
  critical: {
    label: 'Critical',
    icon: ShieldAlert,
    badge: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
    border: 'border-rose-500/35',
  },
  warning: {
    label: 'Warning',
    icon: AlertTriangle,
    badge: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    border: 'border-amber-500/35',
  },
  info: {
    label: 'Suggestion',
    icon: Info,
    badge: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40',
    border: 'border-cyan-500/35',
  },
};

export function App() {
  const [selectedPresetId, setSelectedPresetId] = useState(PR_PRESETS[0].id);
  const [language, setLanguage] = useState(PR_PRESETS[0].language);
  const [code, setCode] = useState(PR_PRESETS[0].code);
  const [copied, setCopied] = useState(false);

  const report = useMemo(() => analyzeCodeLocally(code, language), [code, language]);

  const handleSelectPreset = (preset) => {
    setSelectedPresetId(preset.id);
    setLanguage(preset.language);
    setCode(preset.code);
  };

  const handleCopyMarkdown = async () => {
    const lines = [
      `## DevPulse AI PR Review — Score: ${report.score}/100 (Grade ${report.grade})`,
      `- Critical: ${report.summary.critical} | Warnings: ${report.summary.warning} | Suggestions: ${report.summary.info}`,
      '',
      ...report.findings.map(
        (f) => `- **[${f.severity.toUpperCase()}] Line ${f.line} (${f.category})**: ${f.title} — _${f.suggestion}_`,
      ),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const scoreColor =
    report.score >= 88 ? '#10B981' : report.score >= 70 ? '#F59E0B' : '#F43F5E';

  return (
    <div className="min-h-screen bg-[#050816] text-slate-100">
      {/* Header */}
      <header className="border-b border-slate-800/80 bg-[#070C1B]/90 backdrop-blur-md sticky top-0 z-30">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500/25 to-violet-500/25 border border-cyan-400/40">
              <Sparkles className="h-5 w-5 text-cyan-300" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold tracking-tight text-white">
                DevPulse <span className="text-cyan-400">AI Reviewer</span>
              </h1>
              <p className="text-xs text-slate-400">
                Static AST + Security &amp; PR Health Inspector
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <a
              href="https://github.com/kirtan061/devpulse-ai-reviewer"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-cyan-400/50 transition-colors"
            >
              <Code2 className="h-4 w-4 text-cyan-400" />
              GitHub Repo
            </a>
            <button
              type="button"
              onClick={handleCopyMarkdown}
              className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-400 transition-colors"
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? 'Copied PR Review' : 'Export Markdown'}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        {/* Preset Selector Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div className="flex flex-wrap gap-2">
            {PR_PRESETS.map((preset) => {
              const active = preset.id === selectedPresetId;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectPreset(preset)}
                  className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold border transition-colors ${
                    active
                      ? 'bg-cyan-500/15 border-cyan-400/60 text-cyan-200'
                      : 'bg-[#0B1120] border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                  }`}
                >
                  <GitPullRequest className="h-3.5 w-3.5" />
                  {preset.title}
                </button>
              );
            })}
          </div>

          <select
            aria-label="Select language"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="rounded-xl border border-slate-800 bg-[#0B1120] px-3 py-2 text-xs font-semibold text-slate-200 focus:border-cyan-400 focus:outline-none"
          >
            <option value="python">Python (AST + Security)</option>
            <option value="javascript">JavaScript / React</option>
          </select>
        </div>

        {/* Main Split Workspace */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Code Editor Panel */}
          <section className="lg:col-span-7 rounded-2xl border border-slate-800 bg-[#0B1120] overflow-hidden shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3 bg-[#0E1629]">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
                <Terminal className="h-4 w-4 text-cyan-400" />
                <span>Paste PR Diff or Source File</span>
              </div>
              <span className="text-xs font-mono text-slate-400">
                {report.lines_analyzed} lines • {language}
              </span>
            </div>
            <textarea
              aria-label="Source code input"
              value={code}
              onChange={(e) => {
                setSelectedPresetId('custom');
                setCode(e.target.value);
              }}
              spellCheck={false}
              rows={18}
              className="w-full resize-y bg-[#070B16] p-4 font-mono text-xs sm:text-sm leading-relaxed text-emerald-100 focus:outline-none"
            />
          </section>

          {/* Review Results Panel */}
          <section className="lg:col-span-5 flex flex-col gap-5">
            {/* Score Summary Card */}
            <div className="rounded-2xl border border-slate-800 bg-[#0B1120] p-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    PR Health Score
                  </span>
                  <div className="mt-1 flex items-baseline gap-2.5">
                    <span className="text-4xl font-black tabular-nums" style={{ color: scoreColor }}>
                      {report.score}
                    </span>
                    <span className="text-sm text-slate-400">/ 100</span>
                    <span className="rounded-lg bg-slate-800 px-2.5 py-0.5 text-sm font-extrabold text-white">
                      Grade {report.grade}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3 py-2">
                    <div className="text-lg font-extrabold text-rose-300 tabular-nums">
                      {report.summary.critical}
                    </div>
                    <div className="text-[10px] font-semibold uppercase text-rose-200/80">
                      Critical
                    </div>
                  </div>
                  <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-3 py-2">
                    <div className="text-lg font-extrabold text-amber-300 tabular-nums">
                      {report.summary.warning}
                    </div>
                    <div className="text-[10px] font-semibold uppercase text-amber-200/80">
                      Warn
                    </div>
                  </div>
                  <div className="rounded-xl bg-cyan-500/10 border border-cyan-500/30 px-3 py-2">
                    <div className="text-lg font-extrabold text-cyan-300 tabular-nums">
                      {report.summary.info}
                    </div>
                    <div className="text-[10px] font-semibold uppercase text-cyan-200/80">
                      Info
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Findings List */}
            <div className="rounded-2xl border border-slate-800 bg-[#0B1120] p-5 flex-1">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300 mb-4">
                Automated Findings ({report.findings.length})
              </h2>

              {report.findings.length === 0 ? (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-5 text-center">
                  <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-400" />
                  <p className="mt-2 text-sm font-bold text-emerald-200">
                    Clean PR — Ready to Merge!
                  </p>
                  <p className="mt-1 text-xs text-emerald-200/75">
                    No hardcoded secrets, SQL injection vectors, or complexity smells detected.
                  </p>
                </div>
              ) : (
                <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                  {report.findings.map((finding) => {
                    const meta = SEVERITY_META[finding.severity] || SEVERITY_META.info;
                    const Icon = meta.icon;
                    return (
                      <article
                        key={finding.id}
                        className={`rounded-xl border ${meta.border} bg-[#070B16] p-3.5`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${meta.badge}`}
                          >
                            <Icon className="h-3 w-3" />
                            {meta.label} • {finding.category}
                          </span>
                          <span className="font-mono text-xs text-slate-400">
                            Line {finding.line}
                          </span>
                        </div>
                        <h3 className="mt-2 text-sm font-bold text-white">{finding.title}</h3>
                        <p className="mt-1 text-xs text-slate-400">{finding.description}</p>
                        <div className="mt-2.5 rounded-lg bg-slate-900/90 px-3 py-2 font-mono text-[11px] text-emerald-300 border border-slate-800">
                          Fix: {finding.suggestion}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

export default App;
