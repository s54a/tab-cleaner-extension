import { type CleanerSettings, isPaused, PAUSED_INDEFINITELY } from "@tab-cleaner/core";
import {
  CLOSE_PRESETS,
  compileRules,
  extractLines,
  isPresetActive,
  KEEP_PRESETS,
  matchUrl,
  togglePresetLines,
} from "@tab-cleaner/rules";
import { ChevronDown, Copy, Pause, Play } from "lucide-react";
import { useState } from "react";

import { Button, SwitchRow } from "@/components/ui/primitives";
import { cn, formatDate } from "@/lib/utils";

export interface LiveMatchTab {
  id: number;
  title: string;
  url: string;
  matchedRule: string;
  status: "close" | "keep";
}

interface RulesSidebarProps {
  draft: CleanerSettings;
  isDirty: boolean;
  openMatches: LiveMatchTab[];
  openProtected: LiveMatchTab[];
  duplicateCount: number;
  onChange: (patch: Partial<CleanerSettings>) => void;
  onSave: () => void;
  onPause: (target: number | null) => void;
  onPauseUntilTomorrow: () => void;
  onCloseDuplicates: () => void;
}

export function RulesSidebar({
  draft,
  isDirty,
  openMatches,
  openProtected,
  duplicateCount,
  onChange,
  onSave,
  onPause,
  onPauseUntilTomorrow,
  onCloseDuplicates,
}: RulesSidebarProps) {
  const [showRetention, setShowRetention] = useState(false);
  const [showMatches, setShowMatches] = useState(false);

  const rules = compileRules(draft.patterns, draft.excludePatterns);
  const closeCount = extractLines(draft.patterns).filter((l) => !l.startsWith("!")).length;
  const keepCount =
    extractLines(draft.excludePatterns).length +
    extractLines(draft.patterns).filter((l) => l.startsWith("!")).length;

  const ytmProtected = matchUrl("https://music.youtube.com/watch?v=test", rules).action !== "close";
  const paused = isPaused(draft.pausedUntil);
  const totalPreviewCount = openMatches.length + openProtected.length;

  return (
    <aside
      aria-label="Cleaner rules and schedule"
      className="flex flex-col gap-4 border-r border-[var(--line)] bg-[var(--rail)] p-5 md:sticky md:top-[54px] md:h-[calc(100vh-54px)] md:overflow-y-auto"
    >
      {/* Close Rules */}
      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <label
            htmlFor="patterns"
            className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold tracking-[0.08em] text-[var(--muted)] uppercase"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" aria-hidden="true" />
            Close rules
          </label>
          <span className="font-mono text-[10.5px] text-[var(--muted)] tabular-nums">
            {closeCount}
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
                  "cursor-pointer rounded-[4px] border px-2 py-0.5 text-[11px] font-medium transition-colors",
                  active
                    ? "border-[var(--accent)] bg-[var(--accent-wash)] text-[var(--accent)]"
                    : "border-[var(--line)] bg-[var(--surface)] text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink)]",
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
          placeholder="*://*.youtube.com/watch*  or  /youtube\.com\/(watch|shorts)/i"
          className="min-h-[126px] w-full resize-y rounded-[6px] border border-[var(--line)] bg-[var(--surface)] px-2.5 py-2 font-mono text-[11.5px] leading-[1.55] text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
        />
      </section>

      {/* Never Close */}
      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <label
            htmlFor="excludePatterns"
            className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold tracking-[0.08em] text-[var(--muted)] uppercase"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--keep)]" aria-hidden="true" />
            Never close
          </label>
          <span className="font-mono text-[10.5px] text-[var(--muted)] tabular-nums">
            {keepCount}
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
                  "cursor-pointer rounded-[4px] border px-2 py-0.5 text-[11px] font-medium transition-colors",
                  active
                    ? "border-[var(--keep)] bg-[var(--keep-wash)] text-[var(--keep)]"
                    : "border-[var(--line)] bg-[var(--surface)] text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink)]",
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
          placeholder="*://music.youtube.com/*"
          className="min-h-[82px] w-full resize-y rounded-[6px] border border-[var(--line)] bg-[var(--surface)] px-2.5 py-2 font-mono text-[11.5px] leading-[1.55] text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
        />

        <p className="text-[11px] leading-[1.45] text-[var(--muted)]">
          <code>/regex/i</code> · <code>*</code> wildcard · plain substring · <code>!rule</code>{" "}
          auto-moves here on save · <code>#</code> comment
        </p>

        {rules.errors.length > 0 && (
          <ul className="space-y-1 rounded-r-[4px] border-l-2 border-[var(--danger)] bg-[var(--danger-wash)] px-2.5 py-1.5 text-[11px] text-[var(--danger)]">
            {rules.errors.map((err, i) => (
              <li key={`${err.source}-${i}`} className="font-mono">
                {err.line}: {err.reason}
              </li>
            ))}
          </ul>
        )}

        {!ytmProtected && (
          <p className="rounded-r-[4px] border-l-2 border-[var(--warn)] bg-[var(--warn-wash)] px-2.5 py-1.5 text-[11.5px] text-[var(--warn)]">
            Your rules currently match <code>music.youtube.com</code>. Click{" "}
            <strong>YouTube Music</strong> above to keep it open.
          </p>
        )}
      </section>

      {/* Schedule & Pause */}
      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <label
            htmlFor="interval"
            className="font-mono text-[10.5px] font-semibold tracking-[0.08em] text-[var(--muted)] uppercase"
          >
            Schedule
          </label>
          <span className="font-mono text-[10.5px] text-[var(--muted)]">0 = off</span>
        </div>

        <div className="flex items-center justify-between rounded-[6px] border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-[13px] text-[var(--ink-2)]">
          <span>Sweep every</span>
          <div className="inline-flex items-center gap-1.5 font-mono text-[12px] text-[var(--muted)]">
            <input
              id="interval"
              type="number"
              min={0}
              step={1}
              value={draft.intervalMinutes}
              onChange={(e) =>
                onChange({ intervalMinutes: Math.max(0, Number.parseInt(e.target.value, 10) || 0) })
              }
              className="w-[64px] rounded-[4px] border border-[var(--line-strong)] bg-[var(--bg)] px-2 py-1 text-right font-mono text-[12px] text-[var(--ink)] tabular-nums focus:border-[var(--accent)] focus:outline-none"
            />
            <span>min</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {paused ? (
            <Button
              variant="outline"
              size="sm"
              className="flex-1 justify-center"
              onClick={() => onPause(null)}
            >
              <Play className="h-3 w-3" />
              Resume
              <span className="font-mono text-[10.5px] text-[var(--muted)]">
                {draft.pausedUntil === PAUSED_INDEFINITELY
                  ? "(paused)"
                  : draft.pausedUntil
                    ? `(until ${formatDate(draft.pausedUntil)})`
                    : ""}
              </span>
            </Button>
          ) : (
            <>
              <Button variant="ghost" size="sm" className="flex-1" onClick={() => onPause(60)}>
                <Pause className="h-3 w-3" />
                1h
              </Button>
              <Button variant="ghost" size="sm" className="flex-1" onClick={onPauseUntilTomorrow}>
                Tomorrow
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="flex-1"
                onClick={() => onPause(PAUSED_INDEFINITELY)}
              >
                Pause
              </Button>
            </>
          )}
        </div>
      </section>

      {/* Guards */}
      <section className="flex flex-col gap-2">
        <span className="font-mono text-[10.5px] font-semibold tracking-[0.08em] text-[var(--muted)] uppercase">
          Guards
        </span>
        <div className="overflow-hidden rounded-[6px] border border-[var(--line)] bg-[var(--surface)]">
          <SwitchRow
            id="startup"
            label="Clean on browser startup"
            checked={draft.cleanOnStartup}
            onChange={(checked) => onChange({ cleanOnStartup: checked })}
          />
          <SwitchRow
            id="playing"
            label="Skip tabs playing sound"
            checked={draft.skipPlaying}
            onChange={(checked) => onChange({ skipPlaying: checked })}
          />
          <SwitchRow
            id="active"
            label="Skip active tab"
            checked={draft.skipActive}
            onChange={(checked) => onChange({ skipActive: checked })}
          />
        </div>

        {duplicateCount > 0 && (
          <Button
            variant="outline"
            size="sm"
            className="justify-center"
            onClick={onCloseDuplicates}
          >
            <Copy className="h-3 w-3" />
            Close {duplicateCount} duplicate open {duplicateCount === 1 ? "tab" : "tabs"}
          </Button>
        )}
      </section>

      {/* Retention */}
      <section className="flex flex-col gap-2">
        <button
          type="button"
          onClick={() => setShowRetention((v) => !v)}
          className="flex cursor-pointer items-center justify-between font-mono text-[10.5px] font-semibold tracking-[0.08em] text-[var(--muted)] uppercase hover:text-[var(--ink)]"
        >
          <span>Retention</span>
          <ChevronDown
            className={cn("h-3.5 w-3.5 transition-transform", showRetention && "rotate-180")}
          />
        </button>

        {showRetention && (
          <div className="flex flex-col gap-2 rounded-[6px] border border-[var(--line)] bg-[var(--surface)] p-3 text-[12.5px] text-[var(--ink-2)]">
            <label className="flex items-center justify-between gap-2">
              <span>Max saved tabs</span>
              <input
                type="number"
                min={50}
                step={50}
                value={draft.maxSavedTabs}
                onChange={(e) =>
                  onChange({
                    maxSavedTabs: Math.max(50, Number.parseInt(e.target.value, 10) || 1000),
                  })
                }
                className="w-[74px] rounded-[4px] border border-[var(--line-strong)] bg-[var(--bg)] px-2 py-0.5 text-right font-mono text-[12px] text-[var(--ink)] tabular-nums"
              />
            </label>
            <label className="flex items-center justify-between gap-2">
              <span>Max sessions</span>
              <input
                type="number"
                min={10}
                step={10}
                value={draft.maxSessions}
                onChange={(e) =>
                  onChange({
                    maxSessions: Math.max(10, Number.parseInt(e.target.value, 10) || 200),
                  })
                }
                className="w-[74px] rounded-[4px] border border-[var(--line-strong)] bg-[var(--bg)] px-2 py-0.5 text-right font-mono text-[12px] text-[var(--ink)] tabular-nums"
              />
            </label>
            <label className="flex items-center justify-between gap-2">
              <span>Max age (days, 0 = ∞)</span>
              <input
                type="number"
                min={0}
                step={1}
                value={draft.maxAgeDays}
                onChange={(e) =>
                  onChange({
                    maxAgeDays: Math.max(0, Number.parseInt(e.target.value, 10) || 0),
                  })
                }
                className="w-[74px] rounded-[4px] border border-[var(--line-strong)] bg-[var(--bg)] px-2 py-0.5 text-right font-mono text-[12px] text-[var(--ink)] tabular-nums"
              />
            </label>
          </div>
        )}
      </section>

      {/* Footer / Live Preview */}
      <div className="mt-auto flex flex-col gap-2 border-t border-[var(--line)] pt-3">
        <button
          type="button"
          onClick={() => setShowMatches((v) => !v)}
          disabled={totalPreviewCount === 0}
          className={cn(
            "flex items-center justify-between text-left font-mono text-[11px] tabular-nums disabled:cursor-default",
            openMatches.length > 0
              ? "cursor-pointer text-[var(--accent)] hover:underline"
              : totalPreviewCount > 0
                ? "cursor-pointer text-[var(--keep)] hover:underline"
                : "text-[var(--muted)]",
          )}
        >
          <span>
            {openMatches.length} close · {openProtected.length} protected
          </span>
          {totalPreviewCount > 0 && (
            <ChevronDown
              className={cn("h-3 w-3 transition-transform", showMatches && "rotate-180")}
            />
          )}
        </button>

        {showMatches && totalPreviewCount > 0 && (
          <ul className="max-h-[168px] space-y-1.5 overflow-y-auto rounded-[5px] border border-[var(--line)] bg-[var(--surface)] p-2 text-[11px]">
            {openMatches.map((tab) => (
              <li
                key={`c-${tab.id}`}
                className="flex flex-col border-b border-[var(--line)] pb-1 last:border-b-0 last:pb-0"
              >
                <span className="truncate font-medium text-[var(--ink)]">{tab.title}</span>
                <span className="truncate font-mono text-[10px] text-[var(--accent)]">
                  close · {tab.matchedRule}
                </span>
              </li>
            ))}
            {openProtected.map((tab) => (
              <li
                key={`k-${tab.id}`}
                className="flex flex-col border-b border-[var(--line)] pb-1 last:border-b-0 last:pb-0"
              >
                <span className="truncate font-medium text-[var(--ink-2)]">{tab.title}</span>
                <span className="truncate font-mono text-[10px] text-[var(--keep)]">
                  protected · {tab.matchedRule}
                </span>
              </li>
            ))}
          </ul>
        )}

        <div className="flex items-center gap-2.5">
          <Button variant="ink" className="flex-1" onClick={onSave}>
            Save rules
          </Button>
          {isDirty && (
            <span className="font-mono text-[10.5px] whitespace-nowrap text-[var(--warn)]">
              Unsaved
            </span>
          )}
        </div>
      </div>
    </aside>
  );
}
