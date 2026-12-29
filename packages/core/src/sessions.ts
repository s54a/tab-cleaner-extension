import type { CleanReason, CleanSession, SavedTab, WebsiteGroup } from "./types";

export function makeId(prefix = "id", ts = Date.now()): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  return `${prefix}-${ts}-${Math.random().toString(36).slice(2, 10)}`;
}

export function normalizeReason(value: unknown): CleanReason {
  if (value === "startup" || value === "timer" || value === "manual") {
    return value;
  }
  return "manual";
}

export function getDomain(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return "other";
  }
}

export function formatShortUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.replace(/^www\./i, "");
    const rest = u.pathname + u.search;
    return host + (rest === "/" ? "" : rest);
  } catch {
    return rawUrl;
  }
}

export function trimSessions(
  sessions: CleanSession[],
  limits: { maxSavedTabs: number; maxSessions: number; maxAgeDays: number },
  now = Date.now(),
): CleanSession[] {
  const maxTabs = Math.max(1, limits.maxSavedTabs || 1000);
  const maxSessions = Math.max(1, limits.maxSessions || 200);
  const cutoff =
    limits.maxAgeDays > 0 ? now - limits.maxAgeDays * 24 * 60 * 60 * 1000 : null;

  const sorted = [...sessions]
    .filter((s) => {
      if (!s || !Array.isArray(s.tabs) || s.tabs.length === 0) return false;
      if (cutoff !== null && (s.closedAt || 0) < cutoff) return false;
      return true;
    })
    .sort((a, b) => (b.closedAt || 0) - (a.closedAt || 0));

  const kept: CleanSession[] = [];
  let totalTabs = 0;

  for (const session of sorted) {
    if (kept.length >= maxSessions) break;
    const remaining = maxTabs - totalTabs;
    if (remaining <= 0) break;

    if (session.tabs.length <= remaining) {
      kept.push(session);
      totalTabs += session.tabs.length;
    } else if (kept.length === 0) {
      kept.push({ ...session, tabs: session.tabs.slice(0, remaining) });
      totalTabs += remaining;
      break;
    } else {
      break;
    }
  }

  return kept;
}

export function groupByWebsite(sessions: CleanSession[]): WebsiteGroup[] {
  const map = new Map<string, WebsiteGroup>();

  for (const session of sessions) {
    for (const tab of session.tabs) {
      const domain = getDomain(tab.url);
      let group = map.get(domain);
      if (!group) {
        group = { domain, tabs: [], latestClosedAt: session.closedAt };
        map.set(domain, group);
      }
      group.tabs.push({
        sessionId: session.id,
        sessionClosedAt: session.closedAt,
        sessionReason: session.reason,
        tab,
      });
      if (session.closedAt > group.latestClosedAt) {
        group.latestClosedAt = session.closedAt;
      }
    }
  }

  return [...map.values()].sort(
    (a, b) => b.tabs.length - a.tabs.length || b.latestClosedAt - a.latestClosedAt,
  );
}

export function removeTabsByKey(
  sessions: CleanSession[],
  selectedKeys: ReadonlySet<string>,
): { sessions: CleanSession[]; removedCount: number } {
  let removedCount = 0;
  const next: CleanSession[] = [];

  for (const session of sessions) {
    const remaining = session.tabs.filter((tab) => {
      const key = tabSelectionKey(session.id, tab.id);
      if (selectedKeys.has(key)) {
        removedCount += 1;
        return false;
      }
      return true;
    });

    if (remaining.length > 0) {
      next.push({ ...session, tabs: remaining });
    }
  }

  return { sessions: next, removedCount };
}

export function getTabsByKey(
  sessions: CleanSession[],
  selectedKeys: ReadonlySet<string>,
): SavedTab[] {
  const found: SavedTab[] = [];
  for (const session of sessions) {
    for (const tab of session.tabs) {
      if (selectedKeys.has(tabSelectionKey(session.id, tab.id))) {
        found.push(tab);
      }
    }
  }
  return found;
}

export function tabSelectionKey(sessionId: string, tabId: string): string {
  return `${sessionId}::${tabId}`;
}

export function dedupeSessionTabs(tabs: SavedTab[]): SavedTab[] {
  const seen = new Set<string>();
  const out: SavedTab[] = [];
  for (const tab of tabs) {
    const key = tab.url.trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(tab);
  }
  return out;
}

export function isPaused(pausedUntil: number | null, now = Date.now()): boolean {
  return typeof pausedUntil === "number" && pausedUntil > now;
}
