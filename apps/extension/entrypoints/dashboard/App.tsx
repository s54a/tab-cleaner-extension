import {
  type CleanerSettings,
  type CleanSession,
  type CustomTheme,
  dedupeAllSessions,
  DEFAULT_SETTINGS,
  extractTabsByKey,
  findDuplicateTabs,
  isPaused,
  makeId,
  mergeSessions,
  nextMorningTimestamp,
  type PaletteId,
  PAUSED_INDEFINITELY,
  type SavedTab,
  type ThemeMode,
  type TrashedItem,
} from "@tab-cleaner/core";
import {
  compileRules,
  isUrlProtected,
  matchUrl,
  normalizeProtectedUrl,
  promoteNegatives,
} from "@tab-cleaner/rules";
import { Monitor, Moon, Sun } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { ArchiveView } from "@/components/ArchiveView";
import { CustomThemeModal } from "@/components/CustomThemeModal";
import { ImportExportModal } from "@/components/ImportExportModal";
import { type LiveMatchTab, RulesPage } from "@/components/RulesPage";
import { SettingsPage } from "@/components/SettingsPage";
import { Button } from "@/components/ui/primitives";
import { storage } from "@/lib/browser-storage";
import { REPO_URL } from "@/lib/constants";
import {
  DEFAULT_SYNC_CONFIG,
  fetchCurrentUser,
  getSyncConfig,
  pullCloudSync,
  pushCloudSync,
  saveSyncConfig,
  signOutCloud,
  startOAuthSignIn,
  type SyncConfig,
  type SyncUser,
} from "@/lib/sync-client";
import { applyCustomThemeVars, clearCustomThemeVars, resolveColorMode } from "@/lib/theme";
import { cn, formatDate } from "@/lib/utils";

type PageId = "archive" | "rules" | "settings";

interface ToastState {
  message: string;
  undo?: () => Promise<void>;
}

function readPageFromHash(): PageId {
  const hash = window.location.hash.replace(/^#\/?/, "").toLowerCase();
  if (hash === "rules" || hash === "settings" || hash === "archive") return hash;
  return "archive";
}

export function App() {
  const [page, setPage] = useState<PageId>(() => readPageFromHash());
  const [savedSettings, setSavedSettings] = useState<CleanerSettings>(DEFAULT_SETTINGS);
  const [draft, setDraft] = useState<CleanerSettings>(DEFAULT_SETTINGS);
  const [sessions, setSessions] = useState<CleanSession[]>([]);
  const [trash, setTrash] = useState<TrashedItem[]>([]);
  const [customThemes, setCustomThemes] = useState<CustomTheme[]>([]);
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [editingTheme, setEditingTheme] = useState<CustomTheme | null>(null);
  const [syncConfig, setSyncConfig] = useState<SyncConfig>(DEFAULT_SYNC_CONFIG);
  const [syncUser, setSyncUser] = useState<SyncUser | null>(null);
  const [syncBusy, setSyncBusy] = useState(false);
  const [osDark, setOsDark] = useState(
    () => window.matchMedia("(prefers-color-scheme: dark)").matches,
  );
  const [openMatches, setOpenMatches] = useState<LiveMatchTab[]>([]);
  const [openProtected, setOpenProtected] = useState<LiveMatchTab[]>([]);
  const [duplicateCount, setDuplicateCount] = useState(0);
  const [cleaning, setCleaning] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [transferTab, setTransferTab] = useState<"export" | "import">("export");
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const navigate = useCallback((next: PageId) => {
    setPage(next);
    window.history.replaceState(null, "", `#/${next}`);
  }, []);

  useEffect(() => {
    const onHash = () => setPage(readPageFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const showToast = useCallback((message: string, undo?: () => Promise<void>) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, undo });
    toastTimerRef.current = setTimeout(() => setToast(null), undo ? 5000 : 2800);
  }, []);

  const loadAll = useCallback(async () => {
    const [settings, loadedSessions, loadedTrash, loadedThemes, loadedSync] = await Promise.all([
      storage.getSettings(),
      storage.getSessions(),
      storage.getTrash(),
      storage.getCustomThemes(),
      getSyncConfig(),
    ]);
    setSavedSettings(settings);
    setDraft(settings);
    setSessions(loadedSessions);
    setTrash(loadedTrash);
    setCustomThemes(loadedThemes);
    setSyncConfig(loadedSync);
    if (loadedSync.apiUrl) {
      void fetchCurrentUser(loadedSync.apiUrl).then(setSyncUser);
    }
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
        if (isUrlProtected(url, settings.protectedUrls)) {
          protectedTabs.push({
            id: tab.id,
            title: tab.title || url,
            url,
            matchedRule: "pinned URL",
            status: "keep",
          });
          continue;
        }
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
        void Promise.all([
          storage.getSessions(),
          storage.getTrash(),
          storage.getCustomThemes(),
        ]).then(([s, t, th]) => {
          setSessions(s);
          setTrash(t);
          setCustomThemes(th);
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

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (e: MediaQueryListEvent) => setOsDark(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (draft.theme === "light" || draft.theme === "dark") {
      root.dataset.theme = draft.theme;
    } else {
      delete root.dataset.theme;
    }

    const activePalette = draft.palette || "monochrome";
    const custom = customThemes.find((t) => t.id === activePalette);
    if (custom) {
      root.dataset.palette = "custom";
      const resolved =
        draft.theme === "light" || draft.theme === "dark"
          ? draft.theme
          : osDark
            ? "dark"
            : resolveColorMode(draft.theme);
      applyCustomThemeVars(root, custom, resolved);
    } else {
      clearCustomThemeVars(root);
      root.dataset.palette = activePalette;
    }
  }, [draft.theme, draft.palette, customThemes, osDark]);

  const handleSaveCustomTheme = async (theme: CustomTheme) => {
    const exists = customThemes.some((t) => t.id === theme.id);
    const next = exists
      ? customThemes.map((t) => (t.id === theme.id ? theme : t))
      : [...customThemes, theme];
    await storage.saveCustomThemes(next);
    setCustomThemes(next);
    setDraft((prev) => ({ ...prev, palette: theme.id }));
    setSavedSettings((prev) => ({ ...prev, palette: theme.id }));
    await storage.saveSettings({ palette: theme.id });
    showToast(exists ? `Updated "${theme.name}"` : `Saved "${theme.name}"`);
  };

  const handleDeleteCustomTheme = async (themeId: string) => {
    const next = customThemes.filter((t) => t.id !== themeId);
    await storage.saveCustomThemes(next);
    setCustomThemes(next);
    if (draft.palette === themeId) {
      setDraft((prev) => ({ ...prev, palette: "monochrome" }));
      setSavedSettings((prev) => ({ ...prev, palette: "monochrome" }));
      await storage.saveSettings({ palette: "monochrome" });
    }
    showToast("Custom theme deleted");
  };

  const handleSetTheme = async (theme: ThemeMode) => {
    setDraft((prev) => ({ ...prev, theme }));
    setSavedSettings((prev) => ({ ...prev, theme }));
    await storage.saveSettings({ theme });
  };

  const handleSetPalette = async (palette: PaletteId) => {
    setDraft((prev) => ({ ...prev, palette }));
    setSavedSettings((prev) => ({ ...prev, palette }));
    await storage.saveSettings({ palette });
  };

  const handleCycleTheme = () => {
    const order: ThemeMode[] = ["system", "light", "dark"];
    const next = order[(order.indexOf(draft.theme) + 1) % order.length] ?? "system";
    void handleSetTheme(next);
    showToast(`Theme: ${next}`);
  };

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
        : "Saved",
    );
  }, [draft, showToast]);

  const handleDiscard = () => {
    setDraft(savedSettings);
    showToast("Changes discarded");
  };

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

  const handlePauseUntilTimestamp = async (pausedUntil: number) => {
    const saved = await storage.saveSettings({ pausedUntil });
    setSavedSettings(saved);
    setDraft(saved);
    void browser.runtime.sendMessage({ type: "update-badge" });
    showToast(`Paused until ${formatDate(pausedUntil)}`);
  };

  const handlePauseUntilTomorrow = () =>
    handlePauseUntilTimestamp(nextMorningTimestamp(Date.now(), 9));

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

  const handleAddProtectedUrls = async (raw: string) => {
    const incoming = raw
      .split(/[\n,\s]+/)
      .map((s) => s.trim())
      .filter((s) => Boolean(s) && /^https?:\/\//i.test(s));
    if (incoming.length === 0) {
      showToast("Enter a valid http:// or https:// URL");
      return;
    }
    const existing = draft.protectedUrls ?? [];
    const seen = new Set(existing.map((u) => normalizeProtectedUrl(u)));
    const added: string[] = [];
    for (const url of incoming) {
      const norm = normalizeProtectedUrl(url);
      if (norm && !seen.has(norm)) {
        seen.add(norm);
        added.push(url);
      }
    }
    if (added.length === 0) {
      showToast("URL is already protected");
      return;
    }
    const next = [...added, ...existing];
    setDraft((prev) => ({ ...prev, protectedUrls: next }));
    setSavedSettings((prev) => ({ ...prev, protectedUrls: next }));
    await storage.saveSettings({ protectedUrls: next });
    void browser.runtime.sendMessage({ type: "update-badge" });
    showToast(`Protected ${added.length} ${added.length === 1 ? "URL" : "URLs"}`);
  };

  const handleRemoveProtectedUrl = async (urlToRemove: string) => {
    const target = normalizeProtectedUrl(urlToRemove);
    const next = (draft.protectedUrls ?? []).filter((u) => normalizeProtectedUrl(u) !== target);
    setDraft((prev) => ({ ...prev, protectedUrls: next }));
    setSavedSettings((prev) => ({ ...prev, protectedUrls: next }));
    await storage.saveSettings({ protectedUrls: next });
    void browser.runtime.sendMessage({ type: "update-badge" });
    showToast("Removed URL protection");
  };

  const handleToggleProtectUrl = async (url: string) => {
    if (isUrlProtected(url, draft.protectedUrls)) {
      await handleRemoveProtectedUrl(url);
    } else {
      await handleAddProtectedUrls(url);
    }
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

  const handleSaveSyncUrl = async (url: string) => {
    setSyncBusy(true);
    try {
      const next = await saveSyncConfig({ apiUrl: url });
      setSyncConfig(next);
      if (next.apiUrl) {
        const user = await fetchCurrentUser(next.apiUrl);
        setSyncUser(user);
        showToast(user ? `Connected as ${user.email}` : "API URL saved — sign in below");
      } else {
        setSyncUser(null);
        showToast("Cloud sync disconnected (local-only mode)");
      }
    } finally {
      setSyncBusy(false);
    }
  };

  const handleCloudSignIn = async (provider: "google" | "github") => {
    if (!syncConfig.apiUrl) return;
    setSyncBusy(true);
    try {
      await startOAuthSignIn(syncConfig.apiUrl, provider);
      showToast(`Complete ${provider} sign-in in the new tab`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Sign-in failed");
    } finally {
      setSyncBusy(false);
    }
  };

  const handleCloudSignOut = async () => {
    setSyncBusy(true);
    try {
      await signOutCloud(syncConfig.apiUrl);
      setSyncUser(null);
      showToast("Signed out of cloud sync");
    } finally {
      setSyncBusy(false);
    }
  };

  const handleCloudPush = async () => {
    if (!syncConfig.apiUrl) return;
    setSyncBusy(true);
    try {
      const res = await pushCloudSync(syncConfig.apiUrl, {
        settings: savedSettings,
        sessions,
        trash,
        customThemes,
      });
      const nextCfg = await saveSyncConfig({ lastSyncedAt: res.updatedAt });
      setSyncConfig(nextCfg);
      showToast("Pushed archive, rules, and themes to cloud");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Push failed");
    } finally {
      setSyncBusy(false);
    }
  };

  const handleCloudPull = async () => {
    if (!syncConfig.apiUrl) return;
    setSyncBusy(true);
    try {
      const snap = await pullCloudSync(syncConfig.apiUrl);
      if (snap.settings) {
        const saved = await storage.saveSettings(snap.settings);
        setSavedSettings(saved);
        setDraft(saved);
      }
      if (snap.sessions.length > 0) {
        await storage.saveSessions(snap.sessions);
        setSessions(snap.sessions);
      }
      if (snap.trash.length > 0) {
        await storage.saveTrash(snap.trash);
        setTrash(snap.trash);
      }
      if (snap.customThemes.length > 0) {
        await storage.saveCustomThemes(snap.customThemes);
        setCustomThemes(snap.customThemes);
      }
      const nextCfg = await saveSyncConfig({ lastSyncedAt: snap.updatedAt || Date.now() });
      setSyncConfig(nextCfg);
      showToast("Pulled latest snapshot from cloud");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Pull failed");
    } finally {
      setSyncBusy(false);
    }
  };

  const totalTabs = sessions.reduce((sum, s) => sum + s.tabs.length, 0);
  const paused = isPaused(draft.pausedUntil);

  const navItems: Array<{ id: PageId; label: string; badge?: string; dot?: "warn" | "accent" }> = [
    { id: "archive", label: "Archive", badge: totalTabs > 0 ? String(totalTabs) : undefined },
    {
      id: "rules",
      label: "Rules",
      badge: openMatches.length > 0 ? String(openMatches.length) : undefined,
      dot: isDirty ? "warn" : undefined,
    },
    {
      id: "settings",
      label: "Settings",
      dot: paused ? "warn" : undefined,
    },
  ];

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--ink)]">
      <header className="sticky top-0 z-30 flex h-[54px] items-center justify-between gap-4 border-b border-[var(--line)] bg-[var(--bg)] px-5 md:px-7">
        <div className="flex min-w-0 items-center gap-6">
          <button
            type="button"
            onClick={() => navigate("archive")}
            className="flex shrink-0 cursor-pointer items-center gap-2.5"
          >
            <img
              src="/icons/favicon.svg"
              width={24}
              height={24}
              alt=""
              className="h-6 w-6 shrink-0 rounded-[5px]"
            />
            <span className="text-[16px] font-bold tracking-[-0.02em] text-[var(--ink)]">
              Tab Cleaner
            </span>
          </button>

          <nav aria-label="Primary" className="flex h-[54px] items-stretch gap-1">
            {navItems.map((item) => {
              const active = page === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? "page" : undefined}
                  onClick={() => navigate(item.id)}
                  className={cn(
                    "relative inline-flex cursor-pointer items-center gap-1.5 px-3 text-[14px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent)]",
                    active ? "text-[var(--ink)]" : "text-[var(--muted)] hover:text-[var(--ink)]",
                  )}
                >
                  <span>{item.label}</span>
                  {item.badge && (
                    <span
                      className={cn(
                        "rounded-[3px] px-1.5 py-0.5 font-mono text-[11px] leading-none tabular-nums",
                        item.id === "rules" && openMatches.length > 0
                          ? "bg-[var(--accent-wash)] text-[var(--accent)]"
                          : "bg-[var(--rail)] text-[var(--muted)]",
                      )}
                    >
                      {item.badge}
                    </span>
                  )}
                  {item.dot && (
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-[var(--warn)]"
                    />
                  )}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute right-2 bottom-0 left-2 h-[2px] bg-[var(--accent)]"
                    />
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          <div className="hidden items-center gap-2 font-mono text-[12.5px] whitespace-nowrap text-[var(--muted)] tabular-nums xl:flex">
            <span>
              <strong className="font-semibold text-[var(--ink)]">{sessions.length}</strong>{" "}
              sessions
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

          <a
            href={REPO_URL}
            target="_blank"
            rel="noreferrer"
            aria-label="Open GitHub repository"
            title="GitHub repository"
            className="inline-flex h-8 w-8 items-center justify-center rounded-[5px] text-[var(--muted)] transition-colors hover:bg-[var(--hover)] hover:text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
          >
            <svg viewBox="0 0 16 16" fill="currentColor" className="h-4 w-4" aria-hidden="true">
              <path d="M8 0C3.58 0 0 3.58 0 8a8 8 0 0 0 5.47 7.59c.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.5 7.5 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
            </svg>
          </a>

          <Button
            variant="ghost"
            size="sm"
            onClick={handleCycleTheme}
            aria-label={`Theme: ${draft.theme}. Click to switch`}
            title={`Theme: ${draft.theme} (click to cycle)`}
            className="h-8 w-8 p-0"
          >
            {draft.theme === "light" ? (
              <Sun className="h-4 w-4" />
            ) : draft.theme === "dark" ? (
              <Moon className="h-4 w-4" />
            ) : (
              <Monitor className="h-4 w-4" />
            )}
          </Button>

          <Button variant="accent" disabled={cleaning} onClick={handleCleanNow}>
            {cleaning ? "Cleaning…" : "Clean now"}
          </Button>
        </div>
      </header>

      {page === "archive" && (
        <ArchiveView
          sessions={sessions}
          trash={trash}
          protectedUrls={draft.protectedUrls ?? []}
          onRestoreTabs={handleRestoreTabs}
          onDeleteByKeys={handleDeleteByKeys}
          onDeleteSession={handleDeleteSession}
          onDedupeArchive={handleDedupeArchive}
          onClearAll={handleClearAll}
          onRestoreTrashItem={handleRestoreTrashItem}
          onPurgeTrashItem={handlePurgeTrashItem}
          onEmptyTrash={handleEmptyTrash}
          onToggleProtectUrl={handleToggleProtectUrl}
          onOpenTransfer={(tab) => {
            setTransferTab(tab);
            setTransferOpen(true);
          }}
        />
      )}

      {page === "rules" && (
        <RulesPage
          draft={draft}
          isDirty={isDirty}
          openMatches={openMatches}
          openProtected={openProtected}
          onChange={(patch) => setDraft((prev) => ({ ...prev, ...patch }))}
          onSave={handleSave}
          onDiscard={handleDiscard}
        />
      )}

      {page === "settings" && (
        <SettingsPage
          draft={draft}
          customThemes={customThemes}
          isDirty={isDirty}
          duplicateCount={duplicateCount}
          sessionCount={sessions.length}
          totalTabs={totalTabs}
          onChange={(patch) => setDraft((prev) => ({ ...prev, ...patch }))}
          onSave={handleSave}
          onDiscard={handleDiscard}
          onPause={handlePause}
          onPauseUntilTomorrow={handlePauseUntilTomorrow}
          onPauseUntilTimestamp={(ts) => void handlePauseUntilTimestamp(ts)}
          onCloseDuplicates={handleCloseDuplicates}
          onThemeChange={(theme) => void handleSetTheme(theme)}
          onPaletteChange={(palette) => void handleSetPalette(palette)}
          onCreateCustomTheme={() => {
            setEditingTheme(null);
            setCustomModalOpen(true);
          }}
          onEditCustomTheme={(theme) => {
            setEditingTheme(theme);
            setCustomModalOpen(true);
          }}
          onAddProtectedUrls={handleAddProtectedUrls}
          onRemoveProtectedUrl={handleRemoveProtectedUrl}
          onOpenTransfer={(tab) => {
            setTransferTab(tab);
            setTransferOpen(true);
          }}
          syncConfig={syncConfig}
          syncUser={syncUser}
          syncBusy={syncBusy}
          onSaveSyncUrl={handleSaveSyncUrl}
          onCloudSignIn={handleCloudSignIn}
          onCloudSignOut={handleCloudSignOut}
          onCloudPush={handleCloudPush}
          onCloudPull={handleCloudPull}
        />
      )}

      <CustomThemeModal
        key={editingTheme?.id ?? (customModalOpen ? "new-open" : "closed")}
        open={customModalOpen}
        editing={editingTheme}
        onClose={() => {
          setCustomModalOpen(false);
          setEditingTheme(null);
        }}
        onSave={handleSaveCustomTheme}
        onDelete={handleDeleteCustomTheme}
      />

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
          className="fixed right-5 bottom-5 z-50 flex items-center gap-3 rounded-[6px] bg-[var(--toast-bg)] px-4 py-2.5 text-[13.5px] font-medium text-[var(--toast-ink)]"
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
