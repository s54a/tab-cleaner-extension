import {
  type CleanerSettings,
  isPaused,
  PAUSED_INDEFINITELY,
  type ThemeMode,
} from "@tab-cleaner/core";
import { Copy, Download, Monitor, Moon, Pause, Play, Sun, Upload } from "lucide-react";

import { Button, SwitchRow } from "@/components/ui/primitives";
import { cn, formatDate } from "@/lib/utils";

interface SettingsPageProps {
  draft: CleanerSettings;
  isDirty: boolean;
  duplicateCount: number;
  sessionCount: number;
  totalTabs: number;
  onChange: (patch: Partial<CleanerSettings>) => void;
  onSave: () => void;
  onDiscard: () => void;
  onPause: (target: number | null) => void;
  onPauseUntilTomorrow: () => void;
  onCloseDuplicates: () => void;
  onThemeChange: (theme: ThemeMode) => void;
  onOpenTransfer: (tab: "export" | "import") => void;
}

export function SettingsPage({
  draft,
  isDirty,
  duplicateCount,
  sessionCount,
  totalTabs,
  onChange,
  onSave,
  onDiscard,
  onPause,
  onPauseUntilTomorrow,
  onCloseDuplicates,
  onThemeChange,
  onOpenTransfer,
}: SettingsPageProps) {
  const paused = isPaused(draft.pausedUntil);

  return (
    <main className="mx-auto flex w-full max-w-[780px] flex-col gap-6 px-5 py-6 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--line)] pb-4">
        <div>
          <h1 className="text-[19px] font-bold tracking-[-0.02em] text-[var(--ink)]">Settings</h1>
          <p className="mt-1 text-[13px] text-[var(--muted)]">
            Schedule automatic cleanups, safety guards, archive retention, and backups.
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
            Save settings
          </Button>
        </div>
      </div>

      {/* Appearance */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-[8px] border border-[var(--line)] bg-[var(--surface)] p-5">
        <div>
          <h2 className="text-[14px] font-semibold text-[var(--ink)]">Appearance</h2>
          <p className="mt-0.5 text-[12.5px] text-[var(--muted)]">
            Match your OS theme or lock to light or dark mode.
          </p>
        </div>

        <div className="inline-flex rounded-[5px] border border-[var(--line)] bg-[var(--rail)] p-0.5">
          {(
            [
              ["system", "System", Monitor],
              ["light", "Light", Sun],
              ["dark", "Dark", Moon],
            ] as const
          ).map(([mode, label, Icon]) => (
            <button
              key={mode}
              type="button"
              aria-pressed={draft.theme === mode}
              onClick={() => onThemeChange(mode)}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1.5 rounded-[4px] px-2.5 py-1 text-[12px] font-medium transition-colors",
                draft.theme === mode
                  ? "bg-[var(--surface)] text-[var(--ink)]"
                  : "text-[var(--muted)] hover:text-[var(--ink)]",
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>
      </section>

      {/* Schedule & Pause */}
      <section className="flex flex-col gap-3 rounded-[8px] border border-[var(--line)] bg-[var(--surface)] p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-[14px] font-semibold text-[var(--ink)]">Schedule</h2>
          <span className="font-mono text-[11px] text-[var(--muted)]">0 = disable timer</span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-[var(--line)] bg-[var(--rail)] px-4 py-3">
          <div>
            <div className="text-[13.5px] font-medium text-[var(--ink)]">Auto-clean interval</div>
            <div className="text-[12px] text-[var(--muted)]">
              Runs in the background while the browser is open.
            </div>
          </div>

          <div className="inline-flex items-center gap-2 font-mono text-[12.5px] text-[var(--muted)]">
            <input
              id="interval"
              type="number"
              min={0}
              step={1}
              value={draft.intervalMinutes}
              onChange={(e) =>
                onChange({ intervalMinutes: Math.max(0, Number.parseInt(e.target.value, 10) || 0) })
              }
              className="w-[74px] rounded-[5px] border border-[var(--line-strong)] bg-[var(--surface)] px-2.5 py-1.5 text-right font-mono text-[13px] text-[var(--ink)] tabular-nums focus:border-[var(--accent)] focus:outline-none"
            />
            <span>min</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <span className="text-[12.5px] text-[var(--muted)]">
            {paused
              ? draft.pausedUntil === PAUSED_INDEFINITELY
                ? "Auto-clean is currently paused indefinitely."
                : `Auto-clean is paused until ${formatDate(draft.pausedUntil!)}.`
              : "Temporarily pause automatic cleaning:"}
          </span>

          <div className="flex flex-wrap items-center gap-1.5">
            {paused ? (
              <Button variant="outline" size="sm" onClick={() => onPause(null)}>
                <Play className="h-3.5 w-3.5" />
                Resume auto-clean
              </Button>
            ) : (
              <>
                <Button variant="outline" size="sm" onClick={() => onPause(60)}>
                  <Pause className="h-3.5 w-3.5" />
                  Pause 1h
                </Button>
                <Button variant="outline" size="sm" onClick={onPauseUntilTomorrow}>
                  Until tomorrow
                </Button>
                <Button variant="outline" size="sm" onClick={() => onPause(PAUSED_INDEFINITELY)}>
                  Indefinitely
                </Button>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Guards */}
      <section className="flex flex-col gap-3 rounded-[8px] border border-[var(--line)] bg-[var(--surface)] p-5">
        <h2 className="text-[14px] font-semibold text-[var(--ink)]">Safety guards</h2>
        <div className="overflow-hidden rounded-[6px] border border-[var(--line)] bg-[var(--rail)]">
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
            label="Skip the tab I'm currently viewing"
            checked={draft.skipActive}
            onChange={(checked) => onChange({ skipActive: checked })}
          />
        </div>
      </section>

      {/* Open duplicate cleanup */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-[8px] border border-[var(--line)] bg-[var(--surface)] p-5">
        <div>
          <h2 className="text-[14px] font-semibold text-[var(--ink)]">Duplicate open tabs</h2>
          <p className="mt-0.5 text-[12.5px] text-[var(--muted)]">
            {duplicateCount === 0
              ? "No duplicate URLs currently open."
              : `${duplicateCount} duplicate open ${duplicateCount === 1 ? "tab" : "tabs"} found (keeps pinned, active, and audible tabs).`}
          </p>
        </div>

        <Button variant="outline" disabled={duplicateCount === 0} onClick={onCloseDuplicates}>
          <Copy className="h-3.5 w-3.5" />
          Close duplicates{duplicateCount > 0 ? ` (${duplicateCount})` : ""}
        </Button>
      </section>

      {/* Retention */}
      <section className="flex flex-col gap-3 rounded-[8px] border border-[var(--line)] bg-[var(--surface)] p-5">
        <h2 className="text-[14px] font-semibold text-[var(--ink)]">Archive retention</h2>
        <div className="divide-y divide-[var(--line)] rounded-[6px] border border-[var(--line)] bg-[var(--rail)]">
          <label className="flex items-center justify-between gap-3 px-4 py-3 text-[13px] text-[var(--ink-2)]">
            <span>Maximum saved tabs</span>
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
              className="w-[84px] rounded-[5px] border border-[var(--line-strong)] bg-[var(--surface)] px-2.5 py-1 text-right font-mono text-[12.5px] text-[var(--ink)] tabular-nums"
            />
          </label>
          <label className="flex items-center justify-between gap-3 px-4 py-3 text-[13px] text-[var(--ink-2)]">
            <span>Maximum sessions</span>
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
              className="w-[84px] rounded-[5px] border border-[var(--line-strong)] bg-[var(--surface)] px-2.5 py-1 text-right font-mono text-[12.5px] text-[var(--ink)] tabular-nums"
            />
          </label>
          <label className="flex items-center justify-between gap-3 px-4 py-3 text-[13px] text-[var(--ink-2)]">
            <span>Auto-delete sessions older than (days, 0 = never)</span>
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
              className="w-[84px] rounded-[5px] border border-[var(--line-strong)] bg-[var(--surface)] px-2.5 py-1 text-right font-mono text-[12.5px] text-[var(--ink)] tabular-nums"
            />
          </label>
        </div>
      </section>

      {/* Backups */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-[8px] border border-[var(--line)] bg-[var(--surface)] p-5">
        <div>
          <h2 className="text-[14px] font-semibold text-[var(--ink)]">Backup & transfer</h2>
          <p className="mt-0.5 font-mono text-[11.5px] text-[var(--muted)] tabular-nums">
            {sessionCount} sessions · {totalTabs} tabs stored locally
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => onOpenTransfer("import")}>
            <Upload className="h-3.5 w-3.5" />
            Import JSON
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={sessionCount === 0}
            onClick={() => onOpenTransfer("export")}
          >
            <Download className="h-3.5 w-3.5" />
            Export / Copy
          </Button>
        </div>
      </section>

      {/* Shortcuts */}
      <section className="flex flex-col gap-2.5 rounded-[8px] border border-[var(--line)] bg-[var(--surface)] p-5">
        <h2 className="text-[14px] font-semibold text-[var(--ink)]">Keyboard shortcuts</h2>
        <div className="grid grid-cols-1 gap-2 text-[12.5px] text-[var(--ink-2)] sm:grid-cols-2">
          {[
            ["Alt+Shift+C", "Clean matching tabs now"],
            ["Alt+Shift+O", "Open Tab Cleaner tab"],
            ["/", "Focus archive search"],
            ["Ctrl/Cmd+S", "Save rules & settings"],
            ["Ctrl/Cmd+Click", "Multi-select tabs"],
            ["Shift+Click", "Select range of tabs"],
          ].map(([key, desc]) => (
            <div
              key={key}
              className="flex items-center justify-between rounded-[5px] border border-[var(--line)] bg-[var(--rail)] px-3 py-1.5"
            >
              <span>{desc}</span>
              <kbd className="rounded-[3px] border border-[var(--line-strong)] bg-[var(--surface)] px-1.5 py-0.5 font-mono text-[10.5px] text-[var(--ink)]">
                {key}
              </kbd>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
