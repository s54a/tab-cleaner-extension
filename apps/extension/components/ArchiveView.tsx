import {
  type CleanSession,
  formatShortUrl,
  getDomain,
  groupByWebsite,
  type SavedTab,
  tabSelectionKey,
  type TrashedItem,
} from "@tab-cleaner/core";
import { isUrlProtected } from "@tab-cleaner/rules";
import {
  ChevronRight,
  FolderPlus,
  RotateCcw,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { SiteFavicon } from "@/components/SiteFavicon";
import { Button } from "@/components/ui/primitives";
import { cn, formatDate, formatRelative } from "@/lib/utils";

type ViewMode = "sessions" | "websites" | "bin";

interface FlatEntry {
  key: string;
  sessionId: string;
  tab: SavedTab;
  metaLabel: string;
}

interface ArchiveViewProps {
  sessions: CleanSession[];
  trash: TrashedItem[];
  protectedUrls: string[];
  onRestoreTabs: (tabs: SavedTab[], label: string, asGroup?: boolean) => Promise<void>;
  onDeleteByKeys: (keys: Set<string>, label: string) => Promise<void>;
  onDeleteSession: (session: CleanSession) => Promise<void>;
  onDedupeArchive: () => Promise<void>;
  onClearAll: () => Promise<void>;
  onRestoreTrashItem: (item: TrashedItem) => Promise<void>;
  onPurgeTrashItem: (item: TrashedItem) => Promise<void>;
  onEmptyTrash: () => Promise<void>;
  onToggleProtectUrl: (url: string) => Promise<void>;
  onOpenTransfer: (tab: "export" | "import") => void;
}

function SessionFaviconStrip({ tabs }: { tabs: SavedTab[] }) {
  const unique: Array<{ domain: string; tab: SavedTab }> = [];
  const seen = new Set<string>();
  for (const tab of tabs) {
    const domain = getDomain(tab.url);
    if (seen.has(domain)) continue;
    seen.add(domain);
    unique.push({ domain, tab });
  }
  const MAX_ICONS = 6;
  const shown = unique.slice(0, MAX_ICONS);
  const extra = unique.length - shown.length;

  return (
    <span
      className="hidden items-center gap-1 sm:inline-flex"
      aria-label={`Sites: ${unique.map((u) => u.domain).join(", ")}`}
    >
      {shown.map(({ domain, tab }) => (
        <span
          key={domain}
          title={domain}
          className="inline-flex h-[22px] w-[22px] items-center justify-center rounded-[4px] border border-[var(--line)] bg-[var(--surface)]"
        >
          <SiteFavicon url={tab.url} favIconUrl={tab.favIconUrl} />
        </span>
      ))}
      {extra > 0 && (
        <span
          title={unique
            .slice(MAX_ICONS)
            .map((u) => u.domain)
            .join(", ")}
          className="inline-flex h-[22px] items-center rounded-[4px] border border-[var(--line)] bg-[var(--rail)] px-1.5 font-mono text-[11px] text-[var(--muted)] tabular-nums"
        >
          +{extra}
        </span>
      )}
    </span>
  );
}

export function ArchiveView({
  sessions,
  trash,
  protectedUrls,
  onRestoreTabs,
  onDeleteByKeys,
  onDeleteSession,
  onDedupeArchive,
  onClearAll,
  onRestoreTrashItem,
  onPurgeTrashItem,
  onEmptyTrash,
  onToggleProtectUrl,
  onOpenTransfer,
}: ArchiveViewProps) {
  const [view, setView] = useState<ViewMode>("sessions");
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [hasInit, setHasInit] = useState(false);
  const lastClickedKeyRef = useRef<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!hasInit && sessions.length > 0 && sessions[0]) {
      setExpanded(new Set([sessions[0].id]));
      setHasInit(true);
    }
  }, [hasInit, sessions]);

  const trimmedQuery = query.trim().toLowerCase();

  const filteredSessions = useMemo(() => {
    if (!trimmedQuery) return sessions;
    return sessions
      .map((session) => ({
        ...session,
        tabs: session.tabs.filter(
          (t) =>
            t.title.toLowerCase().includes(trimmedQuery) ||
            t.url.toLowerCase().includes(trimmedQuery),
        ),
      }))
      .filter((s) => s.tabs.length > 0);
  }, [sessions, trimmedQuery]);

  const websiteGroups = useMemo(() => groupByWebsite(filteredSessions), [filteredSessions]);

  const visibleEntries = useMemo<FlatEntry[]>(() => {
    if (view === "bin") return [];
    if (view === "sessions") {
      return filteredSessions.flatMap((s) =>
        s.tabs.map((tab) => ({
          key: tabSelectionKey(s.id, tab.id),
          sessionId: s.id,
          tab,
          metaLabel: formatShortUrl(tab.url),
        })),
      );
    }
    return websiteGroups.flatMap((group) =>
      group.tabs.map((entry) => ({
        key: tabSelectionKey(entry.sessionId, entry.tab.id),
        sessionId: entry.sessionId,
        tab: entry.tab,
        metaLabel: formatDate(entry.sessionClosedAt),
      })),
    );
  }, [filteredSessions, websiteGroups, view]);

  useEffect(() => {
    const valid = new Set(sessions.flatMap((s) => s.tabs.map((t) => tabSelectionKey(s.id, t.id))));
    setSelected((prev) => {
      let changed = false;
      const next = new Set<string>();
      for (const k of prev) {
        if (valid.has(k)) next.add(k);
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [sessions]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      const typing = tag === "INPUT" || tag === "TEXTAREA";

      if (e.key === "/" && !typing) {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "Escape") {
        if (document.activeElement === searchRef.current && query) {
          setQuery("");
          searchRef.current?.blur();
        } else if (selected.size > 0) {
          setSelected(new Set());
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "a" && !typing) {
        if (visibleEntries.length > 0) {
          e.preventDefault();
          setSelected(new Set(visibleEntries.map((v) => v.key)));
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [query, selected.size, visibleEntries]);

  const toggleGroupExpand = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const currentGroupIds =
    view === "sessions"
      ? filteredSessions.map((s) => s.id)
      : view === "websites"
        ? websiteGroups.map((g) => `site:${g.domain}`)
        : [];

  const allExpanded = currentGroupIds.length > 0 && currentGroupIds.every((id) => expanded.has(id));

  const toggleAllGroups = () => {
    if (allExpanded) {
      setExpanded((prev) => {
        const next = new Set(prev);
        for (const id of currentGroupIds) next.delete(id);
        return next;
      });
    } else {
      setExpanded((prev) => new Set([...prev, ...currentGroupIds]));
    }
  };

  const toggleSelectKey = (key: string, shiftKey: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (shiftKey && lastClickedKeyRef.current) {
        const order = visibleEntries.map((e) => e.key);
        const start = order.indexOf(lastClickedKeyRef.current);
        const end = order.indexOf(key);
        if (start !== -1 && end !== -1) {
          const [lo, hi] = start < end ? [start, end] : [end, start];
          for (let i = lo; i <= hi; i++) {
            const k = order[i];
            if (k) next.add(k);
          }
          return next;
        }
      }
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
    lastClickedKeyRef.current = key;
  };

  const handleTabRowClick = (e: React.MouseEvent<HTMLAnchorElement>, key: string, url: string) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) {
      e.preventDefault();
      toggleSelectKey(key, e.shiftKey);
      return;
    }
    e.preventDefault();
    void browser.tabs.create({ url });
  };

  const selectedTabs = useMemo(() => {
    const list: SavedTab[] = [];
    for (const s of sessions) {
      for (const tab of s.tabs) {
        if (selected.has(tabSelectionKey(s.id, tab.id))) {
          list.push(tab);
        }
      }
    }
    return list;
  }, [selected, sessions]);

  const handleRestoreAll = () => {
    const allTabs = sessions.flatMap((s) => s.tabs);
    if (!allTabs.length) return;
    if (allTabs.length >= 15 && !confirm(`Open all ${allTabs.length} archived tabs?`)) return;
    void onRestoreTabs(allTabs, "all sessions", false);
  };

  const renderTabRow = (key: string, tab: SavedTab, rightMeta: string) => {
    const isSel = selected.has(key);
    const isProtected = isUrlProtected(tab.url, protectedUrls);
    return (
      <li
        key={key}
        className={cn(
          "group flex items-center gap-2.5 py-1.5 pr-6 pl-9 transition-colors md:pl-12",
          isSel ? "bg-[var(--selected-bg)]" : "hover:bg-[var(--hover)]",
        )}
      >
        <input
          type="checkbox"
          className={cn(
            "tc-checkbox transition-opacity",
            isSel || selected.size > 0
              ? "opacity-100"
              : "opacity-0 group-hover:opacity-100 focus-visible:opacity-100",
          )}
          checked={isSel}
          onChange={(e) => toggleSelectKey(key, (e.nativeEvent as MouseEvent).shiftKey)}
          aria-label={`Select ${tab.title}`}
        />
        <a
          href={tab.url}
          title={`${tab.url}\n(Ctrl/Cmd+Click to select, Shift+Click for range)`}
          onClick={(e) => handleTabRowClick(e, key, tab.url)}
          className="flex min-w-0 flex-1 items-center gap-2.5 py-0.5 text-inherit no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
        >
          <SiteFavicon url={tab.url} favIconUrl={tab.favIconUrl} />
          <span className="max-w-[58%] shrink truncate text-[14px] text-[var(--ink)] group-hover:text-[var(--accent)]">
            {tab.title || tab.url}
          </span>
          <span className="min-w-0 flex-1 truncate font-mono text-[12px] text-[var(--muted)]">
            {rightMeta}
          </span>
        </a>
        <Button
          variant="ghost"
          size="sm"
          className={cn(
            "h-6 w-6 p-0 transition-opacity",
            isProtected
              ? "text-[var(--keep)] opacity-100 hover:bg-[var(--keep-wash)] hover:text-[var(--keep)]"
              : "opacity-0 group-hover:opacity-100 focus-visible:opacity-100",
          )}
          title={
            isProtected
              ? "Protected — never closed (click to remove)"
              : "Never close this specific URL"
          }
          aria-label={isProtected ? `Unprotect ${tab.title}` : `Protect ${tab.title}`}
          onClick={() => void onToggleProtectUrl(tab.url)}
        >
          {isProtected ? (
            <ShieldCheck className="h-3.5 w-3.5" />
          ) : (
            <Shield className="h-3.5 w-3.5" />
          )}
        </Button>
        <Button
          variant="danger"
          size="sm"
          className="h-6 w-6 p-0 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
          title="Move tab to recycle bin"
          aria-label={`Remove ${tab.title}`}
          onClick={() => void onDeleteByKeys(new Set([key]), "tab")}
        >
          <X className="h-3.5 w-3.5" />
        </Button>
      </li>
    );
  };

  return (
    <main className="flex min-w-0 flex-col pb-24" aria-label="Closed tab archive">
      {/* Toolbar */}
      <div className="sticky top-[54px] z-20 flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--line)] bg-[var(--bg)] px-4 py-2.5 md:px-6">
        <div className="flex min-w-[260px] flex-1 items-center gap-2">
          {/* View mode switch */}
          <div className="inline-flex shrink-0 rounded-[5px] border border-[var(--line)] bg-[var(--rail)] p-0.5">
            {(["sessions", "websites", "bin"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => {
                  setView(mode);
                  setSelected(new Set());
                }}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1.5 rounded-[4px] px-3 py-1.5 text-[13px] font-medium capitalize transition-colors",
                  view === mode
                    ? "bg-[var(--surface)] text-[var(--ink)]"
                    : "text-[var(--muted)] hover:text-[var(--ink)]",
                )}
              >
                <span>{mode}</span>
                {mode === "bin" && trash.length > 0 && (
                  <span className="font-mono text-[11px] text-[var(--muted)] tabular-nums">
                    {trash.length}
                  </span>
                )}
              </button>
            ))}
          </div>

          {view !== "bin" && (
            <div className="relative max-w-[360px] min-w-[160px] flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted)]"
                aria-hidden="true"
              />
              <input
                ref={searchRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter titles or URLs"
                className="w-full rounded-[5px] border border-[var(--line)] bg-[var(--surface)] py-1.5 pr-7 pl-8 text-[14px] text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
              />
              {!query && (
                <kbd className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 rounded-[3px] border border-[var(--line-strong)] px-1 py-0.5 font-mono text-[9.5px] leading-none text-[var(--muted)]">
                  /
                </kbd>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-0.5">
          {view === "bin" ? (
            <Button
              variant="danger"
              size="sm"
              disabled={trash.length === 0}
              onClick={() => void onEmptyTrash()}
            >
              Empty bin
            </Button>
          ) : (
            <>
              {currentGroupIds.length > 0 && !trimmedQuery && (
                <Button variant="ghost" size="sm" onClick={toggleAllGroups}>
                  {allExpanded ? "Collapse all" : "Expand all"}
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                disabled={sessions.length === 0}
                onClick={() => void onDedupeArchive()}
                title="Collapse duplicate URLs across sessions"
              >
                Dedupe
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={sessions.length === 0}
                onClick={handleRestoreAll}
              >
                Restore all
              </Button>
              <Button variant="ghost" size="sm" onClick={() => onOpenTransfer("import")}>
                Import
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={sessions.length === 0}
                onClick={() => onOpenTransfer("export")}
              >
                Export
              </Button>
              <Button
                variant="danger"
                size="sm"
                disabled={sessions.length === 0}
                onClick={() => void onClearAll()}
              >
                Clear
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Bin view */}
      {view === "bin" ? (
        trash.length === 0 ? (
          <div className="px-6 py-20 text-center">
            <h3 className="text-[15px] font-semibold text-[var(--ink)]">Recycle bin is empty</h3>
            <p className="mx-auto mt-1.5 max-w-[360px] text-[13px] text-[var(--muted)]">
              Deleted tabs and sessions stay here for 30 days so you can restore them anytime.
            </p>
          </div>
        ) : (
          <div>
            {trash.map((item) => {
              const count = item.sessions.reduce((sum, s) => sum + s.tabs.length, 0);
              return (
                <section
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] px-5 py-3 transition-colors hover:bg-[var(--hover)] md:px-6"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <Trash2 className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" />
                    <span className="truncate text-[14.5px] font-medium text-[var(--ink)]">
                      {item.label}
                    </span>
                    <span className="font-mono text-[12.5px] whitespace-nowrap text-[var(--muted)] tabular-nums">
                      {count} {count === 1 ? "tab" : "tabs"}
                    </span>
                    <span className="text-[13px] whitespace-nowrap text-[var(--muted)]">
                      deleted {formatRelative(item.deletedAt)}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void onRestoreTrashItem(item)}
                    >
                      <RotateCcw className="h-3 w-3" />
                      Restore
                    </Button>
                    <Button variant="danger" size="sm" onClick={() => void onPurgeTrashItem(item)}>
                      Delete forever
                    </Button>
                  </div>
                </section>
              );
            })}
          </div>
        )
      ) : sessions.length === 0 ? (
        <div className="px-6 py-20 text-center">
          <h3 className="text-[15px] font-semibold text-[var(--ink)]">Archive is empty</h3>
          <p className="mx-auto mt-1.5 max-w-[360px] text-[13px] text-[var(--muted)]">
            Tabs closed by your rules will appear here, grouped by session and by website.
          </p>
          <div className="mt-4 flex justify-center gap-2">
            <Button variant="outline" size="sm" onClick={() => onOpenTransfer("import")}>
              Import backup JSON
            </Button>
          </div>
        </div>
      ) : visibleEntries.length === 0 ? (
        <div className="px-6 py-20 text-center">
          <h3 className="text-[15px] font-semibold text-[var(--ink)]">No matching tabs</h3>
          <p className="mx-auto mt-1.5 text-[13px] text-[var(--muted)]">
            Nothing matched &ldquo;{query}&rdquo;.
          </p>
          <Button variant="outline" size="sm" className="mt-4" onClick={() => setQuery("")}>
            Clear filter
          </Button>
        </div>
      ) : view === "sessions" ? (
        <div>
          {filteredSessions.map((session) => {
            const isOpen = Boolean(trimmedQuery) || expanded.has(session.id);
            const reasonClass =
              session.reason === "startup"
                ? "bg-[var(--keep-wash)] text-[var(--keep)]"
                : session.reason === "timer"
                  ? "bg-[var(--warn-wash)] text-[var(--warn)]"
                  : "bg-[var(--accent-wash)] text-[var(--accent)]";
            const keys = new Set(session.tabs.map((t) => tabSelectionKey(session.id, t.id)));

            return (
              <section key={session.id} className="border-b border-[var(--line)]">
                <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 transition-colors hover:bg-[var(--hover)] md:px-6">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => toggleGroupExpand(session.id)}
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                  >
                    <ChevronRight
                      className={cn(
                        "h-3.5 w-3.5 shrink-0 text-[var(--muted)] transition-transform",
                        isOpen && "rotate-90",
                      )}
                    />
                    <span className="text-[14.5px] font-semibold whitespace-nowrap text-[var(--ink)] tabular-nums">
                      {formatDate(session.closedAt)}
                    </span>
                    <span className="text-[13px] whitespace-nowrap text-[var(--muted)]">
                      {formatRelative(session.closedAt)}
                    </span>
                    <span
                      className={cn(
                        "rounded-[3px] px-1.5 py-0.5 font-mono text-[11px] font-semibold tracking-[0.06em] uppercase",
                        reasonClass,
                      )}
                    >
                      {session.reason}
                    </span>
                    <span className="font-mono text-[12.5px] whitespace-nowrap text-[var(--muted)] tabular-nums">
                      {session.tabs.length} {session.tabs.length === 1 ? "tab" : "tabs"}
                    </span>
                    <SessionFaviconStrip tabs={session.tabs} />
                  </button>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        void onRestoreTabs(session.tabs, formatDate(session.closedAt), false)
                      }
                    >
                      Restore
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      title="Restore as a tab group"
                      onClick={() =>
                        void onRestoreTabs(session.tabs, formatDate(session.closedAt), true)
                      }
                    >
                      <FolderPlus className="h-3.5 w-3.5" />
                      Group
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      className="h-7 w-7 p-0"
                      title="Move session to recycle bin"
                      aria-label="Move session to recycle bin"
                      onClick={() => {
                        if (trimmedQuery) {
                          void onDeleteByKeys(keys, `${keys.size} tabs`);
                        } else {
                          void onDeleteSession(session);
                        }
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                {isOpen && (
                  <ul className="pb-1.5">
                    {session.tabs.map((tab) =>
                      renderTabRow(
                        tabSelectionKey(session.id, tab.id),
                        tab,
                        formatShortUrl(tab.url),
                      ),
                    )}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        <div>
          {websiteGroups.map((group) => {
            const gid = `site:${group.domain}`;
            const isOpen = Boolean(trimmedQuery) || expanded.has(gid);
            const groupTabs = group.tabs.map((e) => e.tab);
            const groupKeys = new Set(
              group.tabs.map((e) => tabSelectionKey(e.sessionId, e.tab.id)),
            );
            const firstTab = group.tabs[0]?.tab;

            return (
              <section key={group.domain} className="border-b border-[var(--line)]">
                <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 transition-colors hover:bg-[var(--hover)] md:px-6">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => toggleGroupExpand(gid)}
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                  >
                    <ChevronRight
                      className={cn(
                        "h-3.5 w-3.5 shrink-0 text-[var(--muted)] transition-transform",
                        isOpen && "rotate-90",
                      )}
                    />
                    {firstTab && (
                      <SiteFavicon url={firstTab.url} favIconUrl={firstTab.favIconUrl} />
                    )}
                    <span className="truncate text-[14.5px] font-semibold text-[var(--ink)]">
                      {group.domain}
                    </span>
                    <span className="font-mono text-[12.5px] whitespace-nowrap text-[var(--muted)] tabular-nums">
                      {group.tabs.length} {group.tabs.length === 1 ? "tab" : "tabs"}
                    </span>
                    <span className="text-[13px] whitespace-nowrap text-[var(--muted)]">
                      {formatRelative(group.latestClosedAt)}
                    </span>
                  </button>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void onRestoreTabs(groupTabs, group.domain, false)}
                    >
                      Restore
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      title={`Restore ${group.domain} as a tab group`}
                      onClick={() => void onRestoreTabs(groupTabs, group.domain, true)}
                    >
                      <FolderPlus className="h-3.5 w-3.5" />
                      Group
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      className="h-7 w-7 p-0"
                      title={`Move all ${group.domain} tabs to recycle bin`}
                      aria-label={`Move all ${group.domain} tabs to recycle bin`}
                      onClick={() => void onDeleteByKeys(groupKeys, group.domain)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                {isOpen && (
                  <ul className="pb-1.5">
                    {group.tabs.map((entry) =>
                      renderTabRow(
                        tabSelectionKey(entry.sessionId, entry.tab.id),
                        entry.tab,
                        formatDate(entry.sessionClosedAt),
                      ),
                    )}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Selection action bar */}
      {selected.size > 0 && view !== "bin" && (
        <div
          role="region"
          aria-label="Selected tabs actions"
          className="fixed bottom-5 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-[8px] border border-[var(--line-strong)] bg-[var(--toast-bg)] px-3 py-2 text-[var(--toast-ink)]"
        >
          <span className="px-1.5 font-mono text-[12.5px] font-semibold tabular-nums">
            {selected.size} selected
          </span>
          <span className="h-4 w-px bg-current opacity-20" aria-hidden="true" />
          <button
            type="button"
            onClick={() => {
              void onRestoreTabs(selectedTabs, `${selectedTabs.length} selected`, false);
              setSelected(new Set());
            }}
            className="inline-flex cursor-pointer items-center gap-1 rounded-[4px] px-2 py-1 text-[12px] font-medium hover:bg-white/15"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restore
          </button>
          <button
            type="button"
            onClick={() => {
              void onRestoreTabs(selectedTabs, `Tab Cleaner (${selectedTabs.length})`, true);
              setSelected(new Set());
            }}
            className="inline-flex cursor-pointer items-center gap-1 rounded-[4px] px-2 py-1 text-[12px] font-medium hover:bg-white/15"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            Group
          </button>
          <button
            type="button"
            onClick={() => {
              void onDeleteByKeys(new Set(selected), `${selected.size} tabs`);
              setSelected(new Set());
            }}
            className="inline-flex cursor-pointer items-center gap-1 rounded-[4px] px-2 py-1 text-[12px] font-medium text-[#f87171] hover:bg-white/15"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </button>
          <button
            type="button"
            onClick={() => setSelected(new Set())}
            aria-label="Clear selection"
            className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-[4px] opacity-75 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {selected.size === 0 && visibleEntries.length > 0 && view !== "bin" && (
        <p className="mt-4 px-6 font-mono text-[12px] text-[var(--muted)] opacity-80">
          Tip: Ctrl/Cmd+Click tabs to multi-select · Shift+Click for range · Ctrl/Cmd+A to select
          visible · Ctrl/Cmd+S to save rules
        </p>
      )}
    </main>
  );
}
