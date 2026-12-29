import {
  type CleanerSettings,
  type CleanSession,
  dedupeAllSessions,
  DEFAULT_SETTINGS,
  extractTabsByKey,
  findDuplicateTabs,
  isPaused,
  makeId,
  mergeSessions,
  nextMorningTimestamp,
  PAUSED_INDEFINITELY,
  type SavedTab,
  type TrashedItem,
} from "@tab-cleaner/core";
import { compileRules, matchUrl, promoteNegatives } from "@tab-cleaner/rules";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { ArchiveView } from "@/components/ArchiveView";
import { ImportExportModal } from "@/components/ImportExportModal";
import { type LiveMatchTab, RulesSidebar } from "@/components/RulesSidebar";
import { Button } from "@/components/ui/primitives";
import { storage } from "@/lib/browser-storage";
import { formatDate } from "@/lib/utils";

interface ToastState {
  message: string;
  undo?: () => Promise<void>;
}

export function App() {
  const [savedSettings, setSavedSettings] = useState<CleanerSettings>(DEFAULT_SETTINGS);
  const [draft, setDraft] = useState<CleanerSettings>(DEFAULT_SETTINGS);
  const [sessions, setSessions] = useState<CleanSession[]>([]);
  const [trash, setTrash] = useState<TrashedItem[]>([]);
  const [openMatches, setOpenMatches] = useState<LiveMatchTab[]>([]);
  const [openProtected, setOpenProtected] = useState<LiveMatchTab[]>([]);
  const [duplicateCount, setDuplicateCount] = useState(0);
  const [cleaning, setCleaning] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [transferTab, setTransferTab] = useState<"export" | "import">("export");
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string, undo?: () => Promise<void>) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, undo });
    toastTimerRef.current = setTimeout(() => setToast(null), undo ? 5000 : 2800);
  }, []);

  const loadAll = useCallback(async () => {
    const [settings, loadedSessions, loadedTrash] = await Promise.all([
      storage.getSettings(),
      storage.getSessions(),
      storage.getTrash(),
    ]);
    setSavedSettings(settings);
    setDraft(settings);
    setSessions(loadedSessions);
    setTrash(loadedTrash);
  }, []);

  const refreshOpenMatches = useCallback(async (settings: CleanerSettings) => {
    const rules = compileRules(settings.patterns, settings.excludePatterns);
    try {
      const tabs = await browser.tabs.query({});
      let activeIds = new Set<number>();
      if (settings.skipActive) {
        const active = await browser.tabs.query({ active: true, lastFocusedWindow: true });
        activeIds = new Set(active.map((t) => t.id).filter((id): id is number => id !== undefined));
      }

      const dupCandidates = tabs
        .filter((t): t is Browser.tabs.Tab & { id: number } => {
          const url = t.url || t.pendingUrl || "";
          return t.id !== undefined && Boolean(url);
        })
        .map((t) => ({ ...t, url: t.url || t.pendingUrl || "" }));
      const dups = findDuplicateTabs(dupCandidates, activeIds).filter(
        (t) => !(settings.skipPlaying && t.audible),
      );
      setDuplicateCount(dups.length);

      const matched: LiveMatchTab[] = [];
      const protectedTabs: LiveMatchTab[] = [];
      for (const tab of tabs) {
        const url = tab.url || tab.pendingUrl || "";
        if (!url || tab.id === undefined || tab.pinned) continue;
        if (settings.skipPlaying && tab.audible) continue;
        if (activeIds.has(tab.id)) continue;
        const result = matchUrl(url, rules);
        if (result.action === "close" && result.matchedRule) {
          matched.push({
            id: tab.id,
            title: tab.title || url,
            url,
            matchedRule: result.matchedRule,
            status: "close",
          });
        } else if (result.action === "keep" && result.matchedRule) {
          protectedTabs.push({
            id: tab.id,
            title: tab.title || url,
            url,
            matchedRule: result.matchedRule,
            status: "keep",
          });
        }
      }
      setOpenMatches(matched);
      setOpenProtected(protectedTabs);
    } catch {
      setOpenMatches([]);
      setOpenProtected([]);
      setDuplicateCount(0);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    void refreshOpenMatches(draft);
  }, [draft, refreshOpenMatches]);

  useEffect(() => {
    const onStorageChange = (_changes: unknown, area: string) => {
      if (area === "local") {
        void Promise.all([storage.getSessions(), storage.getTrash()]).then(([s, t]) => {
          setSessions(s);
          setTrash(t);
        });
      } else if (area === "sync") {
        void storage.getSettings().then((s) => {
          setSavedSettings(s);
          setDraft(s);
        });
      }
    };
    const onTabsChange = () => {
      void refreshOpenMatches(draft);
    };

    browser.storage.onChanged.addListener(onStorageChange);
    browser.tabs.onCreated.addListener(onTabsChange);
    browser.tabs.onRemoved.addListener(onTabsChange);
    browser.tabs.onUpdated.addListener(onTabsChange);
    return () => {
      browser.storage.onChanged.removeListener(onStorageChange);
      browser.tabs.onCreated.removeListener(onTabsChange);
      browser.tabs.onRemoved.removeListener(onTabsChange);
      browser.tabs.onUpdated.removeListener(onTabsChange);
    };
  }, [draft, refreshOpenMatches]);

  const isDirty = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(savedSettings),
    [draft, savedSettings],
  );

  const pushToTrash = async (label: string, removedSessions: CleanSession[]) => {
    if (removedSessions.length === 0) return;
    const item: TrashedItem = {
      id: makeId("trash"),
      deletedAt: Date.now(),
      label,
      sessions: removedSessions,
    };
    const nextTrash = [item, ...trash];
    await storage.saveTrash(nextTrash);
    setTrash(nextTrash);
  };

  const handleSave = useCallback(async () => {
    const promoted = promoteNegatives(draft.patterns, draft.excludePatterns);
    const saved = await storage.saveSettings({
      ...draft,
      patterns: promoted.patterns,
      excludePatterns: promoted.excludePatterns,
    });
    setSavedSettings(saved);
    setDraft(saved);
    void browser.runtime.sendMessage({ type: "update-badge" });
    showToast(
      promoted.moved.length > 0
        ? `Saved · moved ${promoted.moved.length} negative ${promoted.moved.length === 1 ? "rule" : "rules"} to Never close`
        : "Rules saved",
    );
  }, [draft, showToast]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void handleSave();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handleSave]);

  const handlePause = async (target: number | null) => {
    const pausedUntil =
      target === null
        ? null
        : target === PAUSED_INDEFINITELY
          ? PAUSED_INDEFINITELY
          : Date.now() + target * 60 * 1000;
    const saved = await storage.saveSettings({ pausedUntil });
    setSavedSettings(saved);
    setDraft(saved);
    void browser.runtime.sendMessage({ type: "update-badge" });
    showToast(
      pausedUntil === null
        ? "Auto-clean resumed"
        : pausedUntil === PAUSED_INDEFINITELY
          ? "Auto-clean paused indefinitely"
          : `Paused for ${target !== null && target >= 60 ? `${target / 60}h` : `${target}m`}`,
    );
  };

  const handlePauseUntilTomorrow = async () => {
    const pausedUntil = nextMorningTimestamp(Date.now(), 9);
    const saved = await storage.saveSettings({ pausedUntil });
    setSavedSettings(saved);
    setDraft(saved);
    void browser.runtime.sendMessage({ type: "update-badge" });
    showToast(`Paused until ${formatDate(pausedUntil)}`);
  };

  const handleCleanNow = async () => {
    setCleaning(true);
    try {
      if (isDirty) {
        await handleSave();
      }
      const res = (await browser.runtime.sendMessage({ type: "clean-now" })) as {
        closed?: number;
      } | null;
      const closed = res?.closed ?? 0;
      const refreshed = await storage.getSessions();
      setSessions(refreshed);
      await refreshOpenMatches(draft);
      showToast(
        closed > 0
          ? `Closed ${closed} ${closed === 1 ? "tab" : "tabs"}`
          : "No matching tabs to close",
      );
    } finally {
      setCleaning(false);
    }
  };

  const handleCloseDuplicates = async () => {
    const res = (await browser.runtime.sendMessage({ type: "close-duplicates" })) as {
      closed?: number;
    } | null;
    const closed = res?.closed ?? 0;
    const refreshed = await storage.getSessions();
    setSessions(refreshed);
    await refreshOpenMatches(draft);
    showToast(
      closed > 0
        ? `Closed ${closed} duplicate ${closed === 1 ? "tab" : "tabs"}`
        : "No duplicate open tabs",
    );
  };

  const handleDedupeArchive = async () => {
    const prev = sessions;
    const result = dedupeAllSessions(sessions);
    if (result.removedCount === 0) {
      showToast("No duplicate URLs in archive");
      return;
    }
    await storage.saveSessions(result.sessions);
    setSessions(result.sessions);
    showToast(
      `Collapsed ${result.removedCount} duplicate ${result.removedCount === 1 ? "tab" : "tabs"}`,
      async () => {
        await storage.saveSessions(prev);
        setSessions(prev);
      },
    );
  };

  const handleRestoreTabs = async (tabs: SavedTab[], label: string, asGroup = false) => {
    const res = (await browser.runtime.sendMessage({
      type: "restore-tabs",
      tabs: tabs.map((t) => ({ url: t.url })),
      asGroup,
      groupTitle: label,
    })) as { restored?: number; grouped?: boolean } | null;

    const count = res?.restored ?? tabs.length;
    showToast(
      res?.grouped
        ? `Restored ${count} tabs into group "${label}"`
        : `Restored ${count} ${count === 1 ? "tab" : "tabs"} · ${label}`,
    );
  };

  const handleDeleteByKeys = async (keys: Set<string>, label: string) => {
    const prev = sessions;
    const prevTrash = trash;
    const result = extractTabsByKey(sessions, keys);
    if (result.removedCount === 0) return;

    await storage.saveSessions(result.remaining);
    setSessions(result.remaining);
    await pushToTrash(label, result.removed);
    showToast(
      `Moved ${result.removedCount} ${result.removedCount === 1 ? "tab" : "tabs"} to Bin`,
      async () => {
        await storage.saveSessions(prev);
        await storage.saveTrash(prevTrash);
        setSessions(prev);
        setTrash(prevTrash);
      },
    );
  };

  const handleDeleteSession = async (session: CleanSession) => {
    const prev = sessions;
    const prevTrash = trash;
    const next = sessions.filter((s) => s.id !== session.id);
    await storage.saveSessions(next);
    setSessions(next);
    await pushToTrash(`Session · ${formatDate(session.closedAt)}`, [session]);
    showToast(`Moved session (${session.tabs.length} tabs) to Bin`, async () => {
      await storage.saveSessions(prev);
      await storage.saveTrash(prevTrash);
      setSessions(prev);
      setTrash(prevTrash);
    });
  };

  const handleClearAll = async () => {
    if (!confirm("Move the entire archive to the Recycle Bin?")) return;
    const prev = sessions;
    const prevTrash = trash;
    await storage.saveSessions([]);
    setSessions([]);
    await pushToTrash(`Cleared archive (${prev.length} sessions)`, prev);
    showToast("Moved archive to Bin", async () => {
      await storage.saveSessions(prev);
      await storage.saveTrash(prevTrash);
      setSessions(prev);
      setTrash(prevTrash);
    });
  };

  const handleRestoreTrashItem = async (item: TrashedItem) => {
    const merged = mergeSessions(sessions, item.sessions, "merge", {
      maxSavedTabs: savedSettings.maxSavedTabs,
      maxSessions: savedSettings.maxSessions,
      maxAgeDays: savedSettings.maxAgeDays,
    });
    const nextTrash = trash.filter((t) => t.id !== item.id);
    await storage.saveSessions(merged);
    await storage.saveTrash(nextTrash);
    setSessions(merged);
    setTrash(nextTrash);
    showToast(`Restored "${item.label}"`);
  };

  const handlePurgeTrashItem = async (item: TrashedItem) => {
    const nextTrash = trash.filter((t) => t.id !== item.id);
    await storage.saveTrash(nextTrash);
    setTrash(nextTrash);
    showToast("Deleted permanently");
  };

  const handleEmptyTrash = async () => {
    if (!confirm("Permanently delete everything in the Recycle Bin?")) return;
    await storage.saveTrash([]);
    setTrash([]);
    showToast("Recycle bin emptied");
  };

  const handleImport = async (incoming: CleanSession[], mode: "merge" | "replace") => {
    const merged = mergeSessions(sessions, incoming, mode, {
      maxSavedTabs: savedSettings.maxSavedTabs,
      maxSessions: savedSettings.maxSessions,
      maxAgeDays: savedSettings.maxAgeDays,
    });
    await storage.saveSessions(merged);
    setSessions(merged);
    const total = merged.reduce((sum, s) => sum + s.tabs.length, 0);
    showToast(`Archive updated (${merged.length} sessions · ${total} tabs)`);
  };

  const totalTabs = sessions.reduce((sum, s) => sum + s.tabs.length, 0);
  const paused = isPaused(draft.pausedUntil);

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--ink)]">
      <header className="sticky top-0 z-30 flex h-[54px] items-center justify-between gap-4 border-b border-[var(--line)] bg-[var(--bg)] px-5 md:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <img
            src="/icons/favicon.svg"
            width={24}
            height={24}
            alt=""
            className="h-6 w-6 shrink-0 rounded-[5px]"
          />
          <span className="text-[14.5px] font-bold tracking-[-0.02em] text-[var(--ink)]">
            Tab Cleaner
          </span>
          <span className="font-mono text-[12px] text-[var(--line-strong)]" aria-hidden="true">
            /
          </span>
          <span className="text-[13px] text-[var(--muted)]">Archive</span>
        </div>

        <div className="flex items-center gap-4">
          <div className="hidden items-center gap-2 font-mono text-[11.5px] text-[var(--muted)] tabular-nums sm:flex">
            <span>
              <strong className="font-semibold text-[var(--ink)]">{sessions.length}</strong>{" "}
              sessions
            </span>
            <span className="text-[var(--line-strong)]">·</span>
            <span>
              <strong className="font-semibold text-[var(--ink)]">{totalTabs}</strong> tabs
            </span>
            <span className="text-[var(--line-strong)]">·</span>
            <span className={paused ? "text-[var(--warn)]" : undefined}>
              {paused
                ? "paused"
                : draft.intervalMinutes > 0
                  ? `${draft.intervalMinutes}m cycle`
                  : "timer off"}
            </span>
          </div>

          <Button variant="accent" disabled={cleaning} onClick={handleCleanNow}>
            {cleaning ? "Cleaning…" : "Clean now"}
          </Button>
        </div>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-[348px_minmax(0,1fr)]">
        <RulesSidebar
          draft={draft}
          isDirty={isDirty}
          openMatches={openMatches}
          openProtected={openProtected}
          duplicateCount={duplicateCount}
          onChange={(patch) => setDraft((prev) => ({ ...prev, ...patch }))}
          onSave={handleSave}
          onPause={handlePause}
          onPauseUntilTomorrow={handlePauseUntilTomorrow}
          onCloseDuplicates={handleCloseDuplicates}
        />

        <ArchiveView
          sessions={sessions}
          trash={trash}
          onRestoreTabs={handleRestoreTabs}
          onDeleteByKeys={handleDeleteByKeys}
          onDeleteSession={handleDeleteSession}
          onDedupeArchive={handleDedupeArchive}
          onClearAll={handleClearAll}
          onRestoreTrashItem={handleRestoreTrashItem}
          onPurgeTrashItem={handlePurgeTrashItem}
          onEmptyTrash={handleEmptyTrash}
          onOpenTransfer={(tab) => {
            setTransferTab(tab);
            setTransferOpen(true);
          }}
        />
      </div>

      <ImportExportModal
        key={transferTab + String(transferOpen)}
        open={transferOpen}
        initialTab={transferTab}
        sessions={sessions}
        onClose={() => setTransferOpen(false)}
        onImport={handleImport}
        onToast={(m) => showToast(m)}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-5 bottom-5 z-50 flex items-center gap-3 rounded-[6px] bg-[var(--toast-bg)] px-3.5 py-2 text-[12.5px] font-medium text-[var(--toast-ink)]"
        >
          <span>{toast.message}</span>
          {toast.undo && (
            <button
              type="button"
              onClick={() => {
                void toast.undo?.();
                setToast(null);
              }}
              className="cursor-pointer rounded-[3px] border border-current/25 px-1.5 py-0.5 font-mono text-[11px] font-semibold uppercase hover:bg-white/15"
            >
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}
