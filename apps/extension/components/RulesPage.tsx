import { type CleanerSettings } from "@tab-cleaner/core";
import {
  CLOSE_PRESETS,
  compileRules,
  extractLines,
  isPresetActive,
  KEEP_PRESETS,
  matchUrl,
  togglePresetLines,
} from "@tab-cleaner/rules";
import { useState } from "react";

import { Button } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

export interface LiveMatchTab {
  id: number;
  title: string;
  url: string;
  matchedRule: string;
  status: "close" | "keep";
}

interface RulesPageProps {
  draft: CleanerSettings;
  isDirty: boolean;
  openMatches: LiveMatchTab[];
  openProtected: LiveMatchTab[];
  onChange: (patch: Partial<CleanerSettings>) => void;
  onSave: () => void;
  onDiscard: () => void;
}

export function RulesPage({
  draft,
  isDirty,
  openMatches,
  openProtected,
  onChange,
  onSave,
  onDiscard,
}: RulesPageProps) {
  const [previewFilter, setPreviewFilter] = useState<"all" | "close" | "keep">("all");

  const rules = compileRules(draft.patterns, draft.excludePatterns);
  const closeCount = extractLines(draft.patterns).filter((l) => !l.startsWith("!")).length;
  const keepCount =
    extractLines(draft.excludePatterns).length +
    extractLines(draft.patterns).filter((l) => l.startsWith("!")).length;

  const ytmProtected = matchUrl("https://music.youtube.com/watch?v=test", rules).action !== "close";
  const closeErrors = rules.errors.filter((e) => e.source === "close");
  const keepErrors = rules.errors.filter((e) => e.source === "keep");

  const previewTabs =
    previewFilter === "close"
      ? openMatches
      : previewFilter === "keep"
        ? openProtected
        : [...openMatches, ...openProtected];

  return (
    <main className="mx-auto flex w-full max-w-[1160px] flex-col gap-6 px-5 py-6 md:px-8">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--line)] pb-4">
        <div>
          <h1 className="text-[22px] font-bold tracking-[-0.02em] text-[var(--ink)]">Rules</h1>
          <p className="mt-1 text-[14px] text-[var(--muted)]">
            Match URLs with <code>/regex/flags</code>, <code>*</code> wildcards, or plain
            substrings. Inline <code>!rules</code> move to Never close automatically on save.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isDirty && (
            <>
              <span className="font-mono text-[11px] text-[var(--warn)]">Unsaved changes</span>
              <Button variant="ghost" size="sm" onClick={onDiscard}>
                Discard
              </Button>
            </>
          )}
          <Button variant="ink" onClick={onSave}>
            Save rules
          </Button>
        </div>
      </div>

      {/* Side-by-side Close & Never Close editors */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Close rules */}
        <section className="flex flex-col gap-3 rounded-[8px] border border-[var(--line)] bg-[var(--surface)] p-5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="patterns"
              className="inline-flex items-center gap-2 font-mono text-[12px] font-semibold tracking-[0.08em] text-[var(--ink)] uppercase"
            >
              <span className="h-2 w-2 rounded-full bg-[var(--accent)]" aria-hidden="true" />
              Close rules
            </label>
            <span className="font-mono text-[12px] text-[var(--muted)] tabular-nums">
              {closeCount} active
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {CLOSE_PRESETS.map((preset) => {
              const active = isPresetActive(draft.patterns, preset.patterns);
              return (
                <button
                  key={preset.id}
                  type="button"
                  title={preset.description}
                  onClick={() =>
                    onChange({ patterns: togglePresetLines(draft.patterns, preset.patterns) })
                  }
                  className={cn(
                    "cursor-pointer rounded-[4px] border px-2.5 py-1 text-[12.5px] font-medium transition-colors",
                    active
                      ? "border-[var(--accent)] bg-[var(--accent-wash)] text-[var(--accent)]"
                      : "border-[var(--line)] bg-[var(--bg)] text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink)]",
                  )}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <textarea
            id="patterns"
            spellCheck={false}
            value={draft.patterns}
            onChange={(e) => onChange({ patterns: e.target.value })}
            placeholder="*://*.youtube.com/watch*&#10;/reddit\.com\/r\/(memes|funny)/i"
            className="min-h-[260px] w-full resize-y rounded-[6px] border border-[var(--line)] bg-[var(--rail)] px-3.5 py-3 font-mono text-[13.5px] leading-[1.65] text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
          />

          {closeErrors.length > 0 && (
            <ul className="space-y-1 rounded-r-[4px] border-l-2 border-[var(--danger)] bg-[var(--danger-wash)] px-3 py-2 text-[11.5px] text-[var(--danger)]">
              {closeErrors.map((err, i) => (
                <li key={i} className="font-mono">
                  {err.line}: {err.reason}
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Never close rules */}
        <section className="flex flex-col gap-3 rounded-[8px] border border-[var(--line)] bg-[var(--surface)] p-5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="excludePatterns"
              className="inline-flex items-center gap-2 font-mono text-[12px] font-semibold tracking-[0.08em] text-[var(--ink)] uppercase"
            >
              <span className="h-2 w-2 rounded-full bg-[var(--keep)]" aria-hidden="true" />
              Never close
            </label>
            <span className="font-mono text-[12px] text-[var(--muted)] tabular-nums">
              {keepCount} active
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {KEEP_PRESETS.map((preset) => {
              const active = isPresetActive(draft.excludePatterns, preset.patterns);
              return (
                <button
                  key={preset.id}
                  type="button"
                  title={preset.description}
                  onClick={() =>
                    onChange({
                      excludePatterns: togglePresetLines(draft.excludePatterns, preset.patterns),
                    })
                  }
                  className={cn(
                    "cursor-pointer rounded-[4px] border px-2.5 py-1 text-[12.5px] font-medium transition-colors",
                    active
                      ? "border-[var(--keep)] bg-[var(--keep-wash)] text-[var(--keep)]"
                      : "border-[var(--line)] bg-[var(--bg)] text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink)]",
                  )}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <textarea
            id="excludePatterns"
            spellCheck={false}
            value={draft.excludePatterns}
            onChange={(e) => onChange({ excludePatterns: e.target.value })}
            placeholder="*://music.youtube.com/*&#10;*://open.spotify.com/*"
            className="min-h-[260px] w-full resize-y rounded-[6px] border border-[var(--line)] bg-[var(--rail)] px-3.5 py-3 font-mono text-[13.5px] leading-[1.65] text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
          />

          {keepErrors.length > 0 && (
            <ul className="space-y-1 rounded-r-[4px] border-l-2 border-[var(--danger)] bg-[var(--danger-wash)] px-3 py-2 text-[11.5px] text-[var(--danger)]">
              {keepErrors.map((err, i) => (
                <li key={i} className="font-mono">
                  {err.line}: {err.reason}
                </li>
              ))}
            </ul>
          )}

          {!ytmProtected && (
            <p className="rounded-r-[4px] border-l-2 border-[var(--warn)] bg-[var(--warn-wash)] px-3 py-2 text-[12px] text-[var(--warn)]">
              Your current rules match <code>music.youtube.com</code>. Toggle{" "}
              <strong>YouTube Music</strong> above to keep it open.
            </p>
          )}
        </section>
      </div>

      {/* Live Match Preview */}
      <section className="overflow-hidden rounded-[8px] border border-[var(--line)] bg-[var(--surface)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] px-5 py-3">
          <div className="flex items-center gap-3">
            <h2 className="text-[15px] font-semibold text-[var(--ink)]">Live match preview</h2>
            <span className="font-mono text-[12px] text-[var(--muted)] tabular-nums">
              {openMatches.length} close · {openProtected.length} protected
            </span>
          </div>

          <div className="inline-flex rounded-[5px] border border-[var(--line)] bg-[var(--rail)] p-0.5">
            {(
              [
                ["all", `All (${openMatches.length + openProtected.length})`],
                ["close", `Will close (${openMatches.length})`],
                ["keep", `Protected (${openProtected.length})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setPreviewFilter(key)}
                className={cn(
                  "cursor-pointer rounded-[4px] px-2.5 py-1 text-[11.5px] font-medium transition-colors",
                  previewFilter === key
                    ? "bg-[var(--surface)] text-[var(--ink)]"
                    : "text-[var(--muted)] hover:text-[var(--ink)]",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {previewTabs.length === 0 ? (
          <p className="px-5 py-8 text-center text-[13px] text-[var(--muted)]">
            No open tabs match right now.
          </p>
        ) : (
          <ul className="max-h-[340px] divide-y divide-[var(--line)] overflow-y-auto">
            {previewTabs.map((tab) => (
              <li
                key={`${tab.status}-${tab.id}`}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[14px] font-medium text-[var(--ink)]">
                    {tab.title}
                  </div>
                  <div className="truncate font-mono text-[12px] text-[var(--muted)]">
                    {tab.url}
                  </div>
                </div>

                <span
                  className={cn(
                    "shrink-0 rounded-[4px] px-2 py-0.5 font-mono text-[11.5px] font-medium",
                    tab.status === "close"
                      ? "bg-[var(--accent-wash)] text-[var(--accent)]"
                      : "bg-[var(--keep-wash)] text-[var(--keep)]",
                  )}
                >
                  {tab.status === "close" ? "close" : "protected"} · {tab.matchedRule}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
