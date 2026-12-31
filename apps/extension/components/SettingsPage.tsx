import {
  type CleanerSettings,
  type CustomTheme,
  formatShortUrl,
  isPaused,
  type PaletteId,
  PAUSED_INDEFINITELY,
  type ThemeMode,
} from "@tab-cleaner/core";
import {
  Cloud,
  Copy,
  Download,
  ExternalLink,
  LogOut,
  Monitor,
  Moon,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sun,
  Upload,
  X,
} from "lucide-react";
import { useState } from "react";

import { SiteFavicon } from "@/components/SiteFavicon";
import { Button, SwitchRow } from "@/components/ui/primitives";
import { APP_VERSION, ISSUES_URL, RELEASES_URL, REPO_URL } from "@/lib/constants";
import type { SyncConfig, SyncUser } from "@/lib/sync-client";
import { cn, formatDate } from "@/lib/utils";

const PALETTES: Array<{
  id: PaletteId;
  name: string;
  desc: string;
  light: [string, string, string];
  dark: [string, string, string];
}> = [
  {
    id: "monochrome",
    name: "Pure Monochrome",
    desc: "Crisp ink & paper",
    light: ["#fafafa", "#18181b", "#15803d"],
    dark: ["#0a0a0a", "#f4f4f5", "#4ade80"],
  },
  {
    id: "cobalt",
    name: "Zinc & Cobalt",
    desc: "Neutral zinc & blue",
    light: ["#f4f4f6", "#2563eb", "#059669"],
    dark: ["#0e0f12", "#3b82f6", "#34d399"],
  },
  {
    id: "emerald",
    name: "Obsidian & Emerald",
    desc: "Charcoal & green",
    light: ["#f6f7f6", "#0f766e", "#16a34a"],
    dark: ["#0d0f0e", "#10b981", "#34d399"],
  },
  {
    id: "slate",
    name: "Steel & Ice",
    desc: "Soft Tokyo slate",
    light: ["#f2f4f8", "#3d59a1", "#2b7a5b"],
    dark: ["#161821", "#7aa2f7", "#9ece6a"],
  },
  {
    id: "teal",
    name: "Warm Stone & Teal",
    desc: "Stationery & teal",
    light: ["#f5f3ee", "#1d6a73", "#3f7d4c"],
    dark: ["#141311", "#4db6ac", "#81c784"],
  },
];

interface SettingsPageProps {
  draft: CleanerSettings;
  customThemes: CustomTheme[];
  isDirty: boolean;
  duplicateCount: number;
  sessionCount: number;
  totalTabs: number;
  onChange: (patch: Partial<CleanerSettings>) => void;
  onSave: () => void;
  onDiscard: () => void;
  onPause: (target: number | null) => void;
  onPauseUntilTomorrow: () => void;
  onPauseUntilTimestamp: (ts: number) => void;
  onCloseDuplicates: () => void;
  onThemeChange: (theme: ThemeMode) => void;
  onPaletteChange: (palette: PaletteId) => void;
  onCreateCustomTheme: () => void;
  onEditCustomTheme: (theme: CustomTheme) => void;
  onAddProtectedUrls: (raw: string) => Promise<void>;
  onRemoveProtectedUrl: (url: string) => Promise<void>;
  onOpenTransfer: (tab: "export" | "import") => void;
  syncConfig: SyncConfig;
  syncUser: SyncUser | null;
  syncBusy: boolean;
  onSaveSyncUrl: (url: string) => Promise<void>;
  onCloudSignIn: (provider: "google" | "github") => Promise<void>;
  onCloudSignOut: () => Promise<void>;
  onCloudPush: () => Promise<void>;
  onCloudPull: () => Promise<void>;
}

export function SettingsPage({
  draft,
  customThemes,
  isDirty,
  duplicateCount,
  sessionCount,
  totalTabs,
  onChange,
  onSave,
  onDiscard,
  onPause,
  onPauseUntilTomorrow,
  onPauseUntilTimestamp,
  onCloseDuplicates,
  onThemeChange,
  onPaletteChange,
  onCreateCustomTheme,
  onEditCustomTheme,
  onAddProtectedUrls,
  onRemoveProtectedUrl,
  onOpenTransfer,
  syncConfig,
  syncUser,
  syncBusy,
  onSaveSyncUrl,
  onCloudSignIn,
  onCloudSignOut,
  onCloudPush,
  onCloudPull,
}: SettingsPageProps) {
  const paused = isPaused(draft.pausedUntil);
  const [apiUrlInput, setApiUrlInput] = useState(syncConfig.apiUrl);
  const [protectedInput, setProtectedInput] = useState("");
  const [showCustomPause, setShowCustomPause] = useState(false);
  const [customPauseValue, setCustomPauseValue] = useState(() => {
    const d = new Date(Date.now() + 2 * 60 * 60 * 1000);
    d.setMinutes(Math.ceil(d.getMinutes() / 5) * 5, 0, 0);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  });
  const [customPauseError, setCustomPauseError] = useState("");

  const handleApplyCustomPause = () => {
    const ts = Date.parse(customPauseValue);
    if (!Number.isFinite(ts) || ts <= Date.now()) {
      setCustomPauseError("Pick a date and time in the future.");
      return;
    }
    setCustomPauseError("");
    setShowCustomPause(false);
    onPauseUntilTimestamp(ts);
  };

  return (
    <main className="mx-auto flex w-full max-w-[780px] flex-col gap-6 px-5 py-6 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--line)] pb-4">
        <div>
          <h1 className="text-[22px] font-bold tracking-[-0.02em] text-[var(--ink)]">Settings</h1>
          <p className="mt-1 text-[14px] text-[var(--muted)]">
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
      <section className="flex flex-col gap-4 rounded-[8px] border border-[var(--line)] bg-[var(--surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-[15.5px] font-semibold text-[var(--ink)]">Appearance</h2>
            <p className="mt-0.5 text-[13.5px] text-[var(--muted)]">
              Choose light/dark mode and your color palette.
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
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {PALETTES.map((p) => {
            const active = (draft.palette || "monochrome") === p.id;
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={active}
                onClick={() => onPaletteChange(p.id)}
                className={cn(
                  "flex cursor-pointer flex-col gap-2 rounded-[6px] border p-3 text-left transition-colors",
                  active
                    ? "border-[var(--accent)] bg-[var(--accent-wash)]"
                    : "border-[var(--line)] bg-[var(--rail)] hover:border-[var(--line-strong)]",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13.5px] font-semibold text-[var(--ink)]">{p.name}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] text-[var(--muted)]">{p.desc}</span>
                  <div className="flex items-center gap-1">
                    {p.dark.map((hex) => (
                      <span
                        key={`d-${hex}`}
                        style={{ backgroundColor: hex }}
                        className="h-3 w-3 rounded-[2px] border border-black/15"
                      />
                    ))}
                    <span className="mx-0.5 h-3 w-px bg-[var(--line-strong)]" aria-hidden="true" />
                    {p.light.map((hex) => (
                      <span
                        key={`l-${hex}`}
                        style={{ backgroundColor: hex }}
                        className="h-3 w-3 rounded-[2px] border border-black/15"
                      />
                    ))}
                  </div>
                </div>
              </button>
            );
          })}

          {customThemes.map((ct) => {
            const active = draft.palette === ct.id;
            const darkSwatches = [ct.dark.bg, ct.dark.accent, ct.dark.keep];
            const lightSwatches = [ct.light.bg, ct.light.accent, ct.light.keep];
            return (
              <div
                key={ct.id}
                role="button"
                tabIndex={0}
                aria-pressed={active}
                onClick={() => onPaletteChange(ct.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onPaletteChange(ct.id);
                  }
                }}
                className={cn(
                  "group flex cursor-pointer flex-col gap-2 rounded-[6px] border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]",
                  active
                    ? "border-[var(--accent)] bg-[var(--accent-wash)]"
                    : "border-[var(--line)] bg-[var(--rail)] hover:border-[var(--line-strong)]",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[13.5px] font-semibold text-[var(--ink)]">
                    {ct.name}
                  </span>
                  <button
                    type="button"
                    aria-label={`Edit ${ct.name}`}
                    title={`Edit ${ct.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onEditCustomTheme(ct);
                    }}
                    className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-[4px] text-[var(--muted)] opacity-70 transition-colors hover:bg-[var(--hover)] hover:text-[var(--ink)] hover:opacity-100"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] text-[var(--muted)]">Custom theme</span>
                  <div className="flex items-center gap-1">
                    {darkSwatches.map((hex, i) => (
                      <span
                        key={`d-${i}-${hex}`}
                        style={{ backgroundColor: hex }}
                        className="h-3 w-3 rounded-[2px] border border-black/15"
                      />
                    ))}
                    <span className="mx-0.5 h-3 w-px bg-[var(--line-strong)]" aria-hidden="true" />
                    {lightSwatches.map((hex, i) => (
                      <span
                        key={`l-${i}-${hex}`}
                        style={{ backgroundColor: hex }}
                        className="h-3 w-3 rounded-[2px] border border-black/15"
                      />
                    ))}
                  </div>
                </div>
              </div>
            );
          })}

          <button
            type="button"
            onClick={onCreateCustomTheme}
            className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-[6px] border border-dashed border-[var(--line-strong)] bg-transparent p-3 text-[var(--muted)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-wash)] hover:text-[var(--accent)]"
          >
            <Plus className="h-4 w-4" />
            <span className="text-[13px] font-semibold">Custom theme</span>
          </button>
        </div>
      </section>

      {/* Schedule & Pause */}
      <section className="flex flex-col gap-3 rounded-[8px] border border-[var(--line)] bg-[var(--surface)] p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-[15.5px] font-semibold text-[var(--ink)]">Schedule</h2>
          <span className="font-mono text-[12px] text-[var(--muted)]">0 = disable timer</span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-[var(--line)] bg-[var(--rail)] px-4 py-3">
          <div>
            <div className="text-[14.5px] font-medium text-[var(--ink)]">Auto-clean interval</div>
            <div className="text-[13px] text-[var(--muted)]">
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
                <Button
                  variant="outline"
                  size="sm"
                  aria-expanded={showCustomPause}
                  onClick={() => {
                    setCustomPauseError("");
                    setShowCustomPause((v) => !v);
                  }}
                >
                  Custom…
                </Button>
              </>
            )}
          </div>
        </div>

        {!paused && showCustomPause && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-[var(--line)] bg-[var(--rail)] px-4 py-3">
            <label
              htmlFor="customPauseUntil"
              className="text-[13px] font-medium text-[var(--ink-2)]"
            >
              Pause until
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <input
                id="customPauseUntil"
                type="datetime-local"
                value={customPauseValue}
                onChange={(e) => {
                  setCustomPauseValue(e.target.value);
                  setCustomPauseError("");
                }}
                className="rounded-[5px] border border-[var(--line-strong)] bg-[var(--surface)] px-2.5 py-1.5 font-mono text-[13px] text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
              />
              <Button variant="ink" size="sm" onClick={handleApplyCustomPause}>
                Pause
              </Button>
            </div>
            {customPauseError && (
              <p className="w-full text-[12px] text-[var(--danger)]">{customPauseError}</p>
            )}
          </div>
        )}
      </section>

      {/* Guards */}
      <section className="flex flex-col gap-3 rounded-[8px] border border-[var(--line)] bg-[var(--surface)] p-5">
        <h2 className="text-[15.5px] font-semibold text-[var(--ink)]">Safety guards</h2>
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

      {/* Never close specific URLs */}
      <section className="flex flex-col gap-3 rounded-[8px] border border-[var(--line)] bg-[var(--surface)] p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[var(--keep)]" />
            <h2 className="text-[15.5px] font-semibold text-[var(--ink)]">
              Never close specific URLs
            </h2>
          </div>
          <span className="font-mono text-[12px] text-[var(--muted)] tabular-nums">
            {(draft.protectedUrls ?? []).length} pinned
          </span>
        </div>

        <p className="text-[13px] text-[var(--muted)]">
          Keep specific YouTube videos, podcasts, or articles open even when your close rules match
          the site. Ignores <code>#hash</code> and YouTube timestamps (<code>&amp;t=</code>).
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="url"
            value={protectedInput}
            onChange={(e) => setProtectedInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && protectedInput.trim()) {
                e.preventDefault();
                void onAddProtectedUrls(protectedInput).then(() => setProtectedInput(""));
              }
            }}
            placeholder="https://www.youtube.com/watch?v=... (paste a link)"
            spellCheck={false}
            className="min-w-[240px] flex-1 rounded-[5px] border border-[var(--line-strong)] bg-[var(--rail)] px-3 py-1.5 font-mono text-[13px] text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
          />
          <Button
            variant="outline"
            size="sm"
            disabled={!protectedInput.trim()}
            onClick={() =>
              void onAddProtectedUrls(protectedInput).then(() => setProtectedInput(""))
            }
          >
            <Plus className="h-3.5 w-3.5" />
            Add URL
          </Button>
        </div>

        {(draft.protectedUrls ?? []).length > 0 && (
          <ul className="divide-y divide-[var(--line)] overflow-hidden rounded-[6px] border border-[var(--line)] bg-[var(--rail)]">
            {(draft.protectedUrls ?? []).map((url) => (
              <li key={url} className="flex items-center gap-2.5 px-3.5 py-2">
                <SiteFavicon url={url} />
                <a
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  title={url}
                  className="min-w-0 flex-1 truncate font-mono text-[12.5px] text-[var(--ink)] no-underline hover:text-[var(--accent)]"
                >
                  {formatShortUrl(url)}
                </a>
                <Button
                  variant="danger"
                  size="sm"
                  className="h-6 w-6 p-0"
                  title="Remove URL protection"
                  aria-label={`Remove ${url}`}
                  onClick={() => void onRemoveProtectedUrl(url)}
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Open duplicate cleanup */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-[8px] border border-[var(--line)] bg-[var(--surface)] p-5">
        <div>
          <h2 className="text-[15.5px] font-semibold text-[var(--ink)]">Duplicate open tabs</h2>
          <p className="mt-0.5 text-[13.5px] text-[var(--muted)]">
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
        <h2 className="text-[15.5px] font-semibold text-[var(--ink)]">Archive retention</h2>
        <div className="divide-y divide-[var(--line)] rounded-[6px] border border-[var(--line)] bg-[var(--rail)]">
          <label className="flex items-center justify-between gap-3 px-4 py-3 text-[14px] text-[var(--ink-2)]">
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
          <label className="flex items-center justify-between gap-3 px-4 py-3 text-[14px] text-[var(--ink-2)]">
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
          <label className="flex items-center justify-between gap-3 px-4 py-3 text-[14px] text-[var(--ink-2)]">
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
          <h2 className="text-[15.5px] font-semibold text-[var(--ink)]">Backup & transfer</h2>
          <p className="mt-0.5 font-mono text-[12.5px] text-[var(--muted)] tabular-nums">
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
        <h2 className="text-[15.5px] font-semibold text-[var(--ink)]">Keyboard shortcuts</h2>
        <div className="grid grid-cols-1 gap-2 text-[13.5px] text-[var(--ink-2)] sm:grid-cols-2">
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
      {/* Cloud Sync (Optional self-hosted Cloudflare Worker) */}
      <section className="flex flex-col gap-3 rounded-[8px] border border-[var(--line)] bg-[var(--surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cloud className="h-4 w-4 text-[var(--muted)]" />
            <h2 className="text-[15.5px] font-semibold text-[var(--ink)]">
              Cloud sync{" "}
              <span className="font-mono text-[11px] font-normal text-[var(--muted)]">
                (optional)
              </span>
            </h2>
          </div>
          {syncConfig.lastSyncedAt && (
            <span className="font-mono text-[11.5px] text-[var(--muted)]">
              Last synced {formatDate(syncConfig.lastSyncedAt)}
            </span>
          )}
        </div>

        <p className="text-[13.5px] text-[var(--muted)]">
          Connect your own self-hosted Cloudflare Workers + D1 API (see <code>apps/api</code>) to
          sync rules, custom themes, sessions, and Recycle Bin across devices. Leave blank to stay
          100% local.
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="url"
            value={apiUrlInput}
            onChange={(e) => setApiUrlInput(e.target.value)}
            placeholder="https://tab-cleaner-api.your-subdomain.workers.dev"
            spellCheck={false}
            className="min-w-[240px] flex-1 rounded-[5px] border border-[var(--line-strong)] bg-[var(--rail)] px-3 py-1.5 font-mono text-[13px] text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
          />
          <Button
            variant="outline"
            size="sm"
            disabled={syncBusy}
            onClick={() => void onSaveSyncUrl(apiUrlInput)}
          >
            {syncConfig.apiUrl ? "Update URL" : "Connect"}
          </Button>
        </div>

        {syncConfig.apiUrl &&
          (syncUser ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-[var(--line)] bg-[var(--rail)] px-4 py-3">
              <div className="min-w-0">
                <div className="truncate text-[13.5px] font-medium text-[var(--ink)]">
                  {syncUser.name}
                </div>
                <div className="truncate font-mono text-[12px] text-[var(--muted)]">
                  {syncUser.email}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={syncBusy}
                  onClick={() => void onCloudPull()}
                >
                  <Download className="h-3.5 w-3.5" />
                  Pull
                </Button>
                <Button
                  variant="ink"
                  size="sm"
                  disabled={syncBusy}
                  onClick={() => void onCloudPush()}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Push
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={syncBusy}
                  onClick={() => void onCloudSignOut()}
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign out
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button
                variant="outline"
                size="sm"
                disabled={syncBusy}
                onClick={() => void onCloudSignIn("google")}
              >
                Sign in with Google
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={syncBusy}
                onClick={() => void onCloudSignIn("github")}
              >
                Sign in with GitHub
              </Button>
            </div>
          ))}
      </section>

      {/* About */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-[8px] border border-[var(--line)] bg-[var(--surface)] p-5">
        <div>
          <h2 className="text-[15.5px] font-semibold text-[var(--ink)]">About Tab Cleaner</h2>
          <p className="mt-0.5 font-mono text-[12.5px] text-[var(--muted)]">
            v{APP_VERSION} · Local-first, MIT licensed
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={REPO_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-[5px] border border-[var(--line-strong)] px-3 py-1.5 text-[13px] font-medium text-[var(--ink)] no-underline transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-wash)] hover:text-[var(--accent)]"
          >
            GitHub
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <a
            href={RELEASES_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-[5px] px-3 py-1.5 text-[13px] font-medium text-[var(--muted)] no-underline transition-colors hover:bg-[var(--hover)] hover:text-[var(--ink)]"
          >
            Releases
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <a
            href={ISSUES_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-[5px] px-3 py-1.5 text-[13px] font-medium text-[var(--muted)] no-underline transition-colors hover:bg-[var(--hover)] hover:text-[var(--ink)]"
          >
            Report issue
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </section>
    </main>
  );
}
